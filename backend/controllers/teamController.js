import { body, param, query, validationResult } from "express-validator";
import Branch from "../models/Branch.js";
import Team from "../models/Team.js";
import User from "../models/User.js";

export const teamValidation = [
  body("name").trim().isLength({ min: 2, max: 100 }),
  body("code").trim().isLength({ min: 2, max: 20 }),
  body("branchId").optional().isMongoId(),
  body("leaderId").optional({ nullable: true, checkFalsy: true }).isMongoId()
];

export const teamIdValidation = [param("teamId").isMongoId()];
export const teamBranchQueryValidation = [query("branchId").optional().isMongoId()];

function validationFailed(req, res) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return false;
  res.status(400).json({ message: "Invalid team data", errors: errors.array() });
  return true;
}

function teamJSON(team, memberCount = 0) {
  return {
    id: team._id,
    name: team.name,
    code: team.code,
    branchId: team.branchId?._id || team.branchId,
    branch: team.branchId?.name ? { id: team.branchId._id, name: team.branchId.name, code: team.branchId.code } : null,
    leader: team.leaderId?.name
      ? { id: team.leaderId._id, name: team.leaderId.name, email: team.leaderId.email, isActive: team.leaderId.isActive }
      : null,
    isActive: team.isActive,
    isDemo: team.isDemo,
    memberCount,
    createdAt: team.createdAt
  };
}

function teamScope(req) {
  if (req.user.role === "SUPER_ADMIN") return req.query.branchId ? { branchId: req.query.branchId } : {};
  if (req.user.role === "TEAM_LEADER") return { _id: req.user.teamId, leaderId: req.user._id };
  return { branchId: req.user.branchId };
}

export async function listTeams(req, res) {
  if (validationFailed(req, res)) return;
  const teams = await Team.find(teamScope(req))
    .populate("branchId", "name code")
    .populate("leaderId", "name email isActive")
    .sort({ createdAt: -1 });

  const results = await Promise.all(teams.map(async (team) => {
    const memberCount = await User.countDocuments({
      teamId: team._id,
      role: "EMPLOYEE",
      isActive: true
    });
    return teamJSON(team, memberCount);
  }));
  res.json({ teams: results });
}

async function resolveBranch(req, res) {
  const branchId = req.user.role === "SUPER_ADMIN" ? req.body.branchId : req.user.branchId;
  if (!branchId) {
    res.status(400).json({ message: "A branch must be selected" });
    return null;
  }
  if (req.user.role !== "SUPER_ADMIN" && req.body.branchId && String(req.body.branchId) !== String(req.user.branchId)) {
    res.status(403).json({ message: "Cross-branch team changes denied" });
    return null;
  }
  const branch = await Branch.findOne({ _id: branchId, status: "ACTIVE" });
  if (!branch) {
    res.status(404).json({ message: "Active branch not found" });
    return null;
  }
  return branch;
}

async function resolveLeader(req, res, branch, leaderId, currentTeamId = null) {
  if (!leaderId) return null;
  const leader = await User.findOne({
    _id: leaderId,
    branchId: branch._id,
    role: "TEAM_LEADER",
    isActive: true
  });
  if (!leader) {
    res.status(400).json({ message: "Select an active team leader from this branch" });
    return undefined;
  }
  if (leader.teamId && String(leader.teamId) !== String(currentTeamId)) {
    res.status(409).json({ message: "This team leader is already assigned to another team" });
    return undefined;
  }
  return leader;
}

export async function createTeam(req, res) {
  if (validationFailed(req, res)) return;
  const branch = await resolveBranch(req, res);
  if (!branch) return;
  const leader = await resolveLeader(req, res, branch, req.body.leaderId);
  if (leader === undefined) return;

  try {
    const team = await Team.create({
      name: req.body.name,
      code: req.body.code,
      branchId: branch._id,
      leaderId: leader?._id || null,
      isDemo: false
    });
    if (leader) {
      leader.teamId = team._id;
      await leader.save();
    }
    await team.populate("leaderId", "name email isActive");
    await team.populate("branchId", "name code");
    res.status(201).json({ team: teamJSON(team, 0) });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "A team with this code already exists in the branch" });
    }
    throw error;
  }
}

async function findManagedTeam(req, res) {
  const query = { _id: req.params.teamId };
  if (req.user.role !== "SUPER_ADMIN") query.branchId = req.user.branchId;
  const team = await Team.findOne(query);
  if (!team) {
    res.status(404).json({ message: "Team not found in your permitted scope" });
    return null;
  }
  return team;
}

export async function updateTeam(req, res) {
  if (validationFailed(req, res)) return;
  const team = await findManagedTeam(req, res);
  if (!team) return;
  const branch = await Branch.findById(team.branchId);
  if (!branch || branch.status !== "ACTIVE") {
    return res.status(409).json({ message: "The team's branch is inactive" });
  }

  const nextLeaderId = req.body.leaderId === undefined ? team.leaderId : req.body.leaderId;
  const leader = await resolveLeader(req, res, branch, nextLeaderId, team._id);
  if (leader === undefined) return;

  const previousLeader = team.leaderId
    ? await User.findById(team.leaderId)
    : null;
  team.name = req.body.name;
  team.code = req.body.code;
  team.leaderId = leader?._id || null;

  try {
    await team.save();
    if (previousLeader && (!leader || String(previousLeader._id) !== String(leader._id))) {
      previousLeader.teamId = null;
      await previousLeader.save();
    }
    if (leader) {
      leader.teamId = team._id;
      await leader.save();
    }
    await team.populate("leaderId", "name email isActive");
    await team.populate("branchId", "name code");
    res.json({ team: teamJSON(team) });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "A team with this code already exists in the branch" });
    }
    throw error;
  }
}

export async function setTeamMembers(req, res) {
  const team = await findManagedTeam(req, res);
  if (!team) return;
  if (!Array.isArray(req.body.memberIds) || req.body.memberIds.some((id) =>
    typeof id !== "string" || !/^[a-f\d]{24}$/i.test(id)
  )) {
    return res.status(400).json({ message: "memberIds must be an array of valid user IDs" });
  }

  const memberIds = [...new Set(req.body.memberIds)];
  const employees = await User.find({
    _id: { $in: memberIds },
    branchId: team.branchId,
    role: "EMPLOYEE",
    isActive: true
  }).select("_id");

  if (employees.length !== memberIds.length) {
    return res.status(400).json({ message: "All members must be active employees in this branch" });
  }

  await User.updateMany(
    { teamId: team._id, role: "EMPLOYEE", _id: { $nin: memberIds } },
    { $set: { teamId: null } }
  );
  await User.updateMany(
    { _id: { $in: memberIds } },
    { $set: { teamId: team._id } }
  );

  res.json({
    message: "Team members updated",
    members: await User.find({ teamId: team._id, role: "EMPLOYEE", isActive: true })
      .select("name email employeeId extension")
      .sort({ name: 1 })
  });
}

export async function deleteTeam(req, res) {
  const team = await findManagedTeam(req, res);
  if (!team) return;

  await User.updateMany({ teamId: team._id }, { $set: { teamId: null } });
  await Team.findByIdAndDelete(team._id);
  res.json({ message: "Team deleted; employee accounts and activity history are retained" });
}
