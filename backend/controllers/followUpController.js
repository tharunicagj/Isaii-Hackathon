import { body, param, query, validationResult } from "express-validator";
import Branch from "../models/Branch.js";
import FollowUp from "../models/FollowUp.js";
import Lead from "../models/Lead.js";
import User from "../models/User.js";
import { createNotification } from "../services/notificationService.js";

function validationFailed(req, res) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return false;
  res.status(400).json({ message: "Invalid follow-up request", errors: errors.array() });
  return true;
}

export const followUpQueryValidation = [
  query("branchId").optional().isMongoId(),
  query("filter").optional().isIn(["pending", "today", "overdue", "completed", "all"]),
  query("page").optional().isInt({ min: 1 }),
  query("limit").optional().isInt({ min: 1, max: 100 })
];
export const followUpIdValidation = [param("followUpId").isMongoId()];
export const followUpCreateValidation = [
  body("leadId").optional({ nullable: true, checkFalsy: true }).isMongoId(),
  body("assignedTo").optional({ nullable: true, checkFalsy: true }).isMongoId(),
  body("branchId").optional({ checkFalsy: true }).isMongoId(),
  body("dueAt").isISO8601(),
  body("note").trim().isLength({ min: 1, max: 1000 }),
  body("priority").optional().isIn(["Low", "Medium", "High"])
];
export const followUpUpdateValidation = [
  body("dueAt").optional().isISO8601(),
  body("note").optional().trim().isLength({ min: 1, max: 1000 }),
  body("priority").optional().isIn(["Low", "Medium", "High"]),
  body("assignedTo").optional({ nullable: true, checkFalsy: true }).isMongoId()
];

function startOfTodayUTC() {
  const today = new Date();
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
}

async function branchForRequest(req, res, submittedBranchId) {
  const branchId = req.user.role === "SUPER_ADMIN"
    ? submittedBranchId || req.query.branchId
    : req.user.branchId;
  if (!branchId) {
    res.status(400).json({ message: "A branch must be selected" });
    return null;
  }
  if (req.user.role !== "SUPER_ADMIN" && submittedBranchId && String(submittedBranchId) !== String(req.user.branchId)) {
    res.status(403).json({ message: "Cross-branch follow-up access denied" });
    return null;
  }
  const branch = await Branch.findById(branchId);
  if (!branch) {
    res.status(404).json({ message: "Branch not found" });
    return null;
  }
  return branch;
}

function followUpScope(req, branchId) {
  const filter = {};
  if (req.user.role !== "SUPER_ADMIN") filter.branchId = req.user.branchId;
  else if (branchId) filter.branchId = branchId;
  if (req.user.role === "EMPLOYEE") filter.assignedTo = req.user._id;
  return filter;
}

async function findFollowUp(req, res) {
  const filter = { _id: req.params.followUpId };
  if (req.user.role !== "SUPER_ADMIN") filter.branchId = req.user.branchId;
  if (req.user.role === "EMPLOYEE") filter.assignedTo = req.user._id;
  if (req.user.role === "TEAM_LEADER") {
    if (!req.user.teamId) filter.assignedTo = req.user._id;
    else {
      const members = await User.find({ teamId: req.user.teamId, isActive: true }).select("_id").lean();
      filter.assignedTo = { $in: [req.user._id, ...members.map((member) => member._id)] };
    }
  }
  const followUp = await FollowUp.findOne(filter)
    .populate("leadId", "customerName phone")
    .populate("assignedTo", "name employeeId")
    .populate("createdBy", "name")
    .populate("branchId", "name code");
  if (!followUp) {
    res.status(404).json({ message: "Follow-up not found in your permitted scope" });
    return null;
  }
  return followUp;
}

async function validateAssignee(req, res, branchId, assignedTo) {
  const targetId = assignedTo || req.user._id;
  const target = await User.findOne({
    _id: targetId,
    branchId,
    isActive: true,
    role: { $in: ["TEAM_LEADER", "EMPLOYEE"] }
  });
  if (!target) {
    res.status(400).json({ message: "Select an active employee in this branch" });
    return undefined;
  }
  if (req.user.role === "EMPLOYEE" && String(target._id) !== String(req.user._id)) {
    res.status(403).json({ message: "Employees can only assign follow-ups to themselves" });
    return undefined;
  }
  if (req.user.role === "TEAM_LEADER" && (!req.user.teamId || String(target.teamId) !== String(req.user.teamId))) {
    res.status(403).json({ message: "You can only assign follow-ups within your team" });
    return undefined;
  }
  return target;
}

export async function listFollowUps(req, res) {
  if (validationFailed(req, res)) return;
  const filter = followUpScope(req, req.query.branchId);
  const state = req.query.filter || "pending";
  const now = new Date();
  if (state === "pending") filter.status = "PENDING";
  if (state === "completed") filter.status = "COMPLETED";
  if (state === "today") {
    filter.status = "PENDING";
    filter.dueAt = { $gte: startOfTodayUTC(), $lt: new Date(startOfTodayUTC().getTime() + 86400000) };
  }
  if (state === "overdue") {
    filter.status = "PENDING";
    filter.dueAt = { $lt: now };
  }
  if (req.user.role === "TEAM_LEADER") {
    if (!req.user.teamId) filter.assignedTo = req.user._id;
    else {
      const members = await User.find({ teamId: req.user.teamId, isActive: true }).select("_id").lean();
      filter.assignedTo = { $in: [req.user._id, ...members.map((member) => member._id)] };
    }
  }

  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 50;
  const [followUps, total] = await Promise.all([
    FollowUp.find(filter)
      .populate("leadId", "customerName phone status")
      .populate("assignedTo", "name employeeId")
      .populate("createdBy", "name")
      .populate("branchId", "name code")
      .sort({ dueAt: 1 })
      .skip((page - 1) * limit)
      .limit(limit),
    FollowUp.countDocuments(filter)
  ]);
  res.json({ followUps, total, page, pages: Math.ceil(total / limit) });
}

export async function createFollowUp(req, res) {
  if (validationFailed(req, res)) return;
  const branch = await branchForRequest(req, res, req.body.branchId);
  if (!branch) return;
  let lead = null;
  if (req.body.leadId) {
    const leadFilter = { _id: req.body.leadId, branchId: branch._id, isArchived: false };
    if (req.user.role === "EMPLOYEE") leadFilter.assignedTo = req.user._id;
    if (req.user.role === "TEAM_LEADER") {
      if (!req.user.teamId) return res.status(403).json({ message: "You must be assigned to a team to create a team follow-up" });
      const members = await User.find({ teamId: req.user.teamId, isActive: true }).select("_id").lean();
      leadFilter.assignedTo = { $in: [req.user._id, ...members.map((member) => member._id)] };
    }
    lead = await Lead.findOne(leadFilter);
    if (!lead) return res.status(404).json({ message: "Lead not found in your permitted scope" });
  }

  const assignee = await validateAssignee(
    req,
    res,
    branch._id,
    req.body.assignedTo || lead?.assignedTo || req.user._id
  );
  if (assignee === undefined) return;

  const dueAt = new Date(req.body.dueAt);
  const followUp = await FollowUp.create({
    branchId: branch._id,
    leadId: lead?._id || null,
    assignedTo: assignee._id,
    createdBy: req.user._id,
    dueAt,
    reminderAt: new Date(dueAt.getTime() - 15 * 60 * 1000),
    note: req.body.note,
    priority: req.body.priority || "Medium"
  });
  req.app.get("io")?.to(`user:${assignee._id}`).emit("followup:created", {
    followUpId: followUp._id,
    leadId: followUp.leadId,
    dueAt: followUp.dueAt
  });
  await createNotification({
    io: req.app.get("io"),
    userId: assignee._id,
    branchId: branch._id,
    type: "FOLLOW_UP_CREATED",
    message: "A new follow-up has been assigned to you",
    entityId: followUp._id
  });
  res.status(201).json({ followUp });
}

export async function updateFollowUp(req, res) {
  if (validationFailed(req, res)) return;
  const followUp = await findFollowUp(req, res);
  if (!followUp) return;
  if (followUp.status !== "PENDING") return res.status(409).json({ message: "Only pending follow-ups can be edited" });

  if (req.body.assignedTo && String(req.body.assignedTo) !== String(followUp.assignedTo._id)) {
    const target = await validateAssignee(req, res, followUp.branchId._id, req.body.assignedTo);
    if (target === undefined) return;
    followUp.assignedTo = target._id;
  }
  if (req.body.dueAt) {
    followUp.dueAt = new Date(req.body.dueAt);
    followUp.reminderAt = new Date(followUp.dueAt.getTime() - 15 * 60 * 1000);
    followUp.reminderSentAt = null;
    followUp.overdueNotifiedAt = null;
  }
  if (req.body.note !== undefined) followUp.note = req.body.note;
  if (req.body.priority) followUp.priority = req.body.priority;
  await followUp.save();
  res.json({ followUp });
}

export async function completeFollowUp(req, res) {
  const followUp = await findFollowUp(req, res);
  if (!followUp) return;
  if (req.user.role === "EMPLOYEE" && String(followUp.assignedTo._id) !== String(req.user._id)) {
    return res.status(403).json({ message: "You can only complete your own follow-ups" });
  }
  if (followUp.status !== "PENDING") return res.status(409).json({ message: "Follow-up is no longer pending" });
  followUp.status = "COMPLETED";
  followUp.completedAt = new Date();
  await followUp.save();
  res.json({ followUp });
}

export async function cancelFollowUp(req, res) {
  const followUp = await findFollowUp(req, res);
  if (!followUp) return;
  if (req.user.role === "EMPLOYEE" && String(followUp.assignedTo._id) !== String(req.user._id)) {
    return res.status(403).json({ message: "You can only cancel your own follow-ups" });
  }
  followUp.status = "CANCELLED";
  await followUp.save();
  res.json({ message: "Follow-up cancelled" });
}
