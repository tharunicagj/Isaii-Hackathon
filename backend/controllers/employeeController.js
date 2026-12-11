import bcrypt from "bcryptjs";
import { body, param, query, validationResult } from "express-validator";
import Branch from "../models/Branch.js";
import Team from "../models/Team.js";
import User from "../models/User.js";
import { generateEmployeeIdentifiers } from "../services/employeeNumberService.js";

export const employeeCreateValidation = [
  body("name").trim().isLength({ min: 2, max: 100 }),
  body("email").isEmail().normalizeEmail(),
  body("password").isString().isLength({ min: 8, max: 72 }),
  body("role").isIn(["BRANCH_ADMIN", "TEAM_LEADER", "EMPLOYEE"]),
  body("branchId").optional({ checkFalsy: true }).isMongoId()
];

export const employeeUpdateValidation = [
  body("name").optional().trim().isLength({ min: 2, max: 100 }),
  body("email").optional().isEmail().normalizeEmail(),
  body("role").optional().isIn(["BRANCH_ADMIN", "TEAM_LEADER", "EMPLOYEE"])
];

export const employeeBranchQueryValidation = [
  query("branchId").optional().isMongoId()
];
export const employeeIdValidation = [param("employeeId").isMongoId()];

function validationFailed(req, res) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return false;
  res.status(400).json({ message: "Invalid employee data", errors: errors.array() });
  return true;
}

function branchFilter(req) {
  if (req.user.role === "SUPER_ADMIN") {
    return req.query.branchId || null;
  }
  return req.user.branchId;
}

function visibleUserQuery(req) {
  const query = {};
  const branchId = branchFilter(req);
  if (branchId) query.branchId = branchId;
  if (req.user.role === "TEAM_LEADER") {
    if (!req.user.teamId) return null;
    query.teamId = req.user.teamId;
  }
  if (req.query.role && ["BRANCH_ADMIN", "TEAM_LEADER", "EMPLOYEE"].includes(req.query.role)) {
    query.role = req.query.role;
  }
  if (req.query.active === "true") query.isActive = true;
  if (req.query.active === "false") query.isActive = false;
  return query;
}

function accountJSON(user) {
  const result = user.toPublicJSON();
  return {
    ...result,
    branch: user.branchId?.name
      ? { id: user.branchId._id, name: user.branchId.name, code: user.branchId.code }
      : null,
    team: user.teamId?.name
      ? { id: user.teamId._id, name: user.teamId.name, code: user.teamId.code }
      : null
  };
}

export async function listEmployees(req, res) {
  if (validationFailed(req, res)) return;
  const query = visibleUserQuery(req);
  if (!query) return res.json({ employees: [] });

  const employees = await User.find(query)
    .populate("branchId", "name code")
    .populate("teamId", "name code")
    .sort({ createdAt: -1 });
  res.json({ employees: employees.map(accountJSON) });
}

export async function createEmployee(req, res) {
  if (validationFailed(req, res)) return;

  const branchId = req.user.role === "SUPER_ADMIN" ? req.body.branchId : req.user.branchId;
  if (!branchId) return res.status(400).json({ message: "A branch must be selected" });
  if (req.user.role !== "SUPER_ADMIN" && req.body.branchId && String(req.body.branchId) !== String(req.user.branchId)) {
    return res.status(403).json({ message: "Cross-branch employee creation denied" });
  }

  const branch = await Branch.findOne({ _id: branchId, status: "ACTIVE" });
  if (!branch) return res.status(404).json({ message: "Active branch not found" });
  if (req.body.role === "BRANCH_ADMIN" && req.user.role !== "SUPER_ADMIN") {
    return res.status(403).json({ message: "Only a super admin can create branch administrators" });
  }

  const passwordHash = await bcrypt.hash(req.body.password, 12);
  const identifiers = await generateEmployeeIdentifiers(branch);

  try {
    const employee = await User.create({
      name: req.body.name,
      email: req.body.email,
      passwordHash,
      role: req.body.role,
      branchId: branch._id,
      ...identifiers,
      isActive: true,
      isDemo: false
    });
    res.status(201).json({ employee: accountJSON(employee) });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "Email, employee ID, or extension is already in use" });
    }
    throw error;
  }
}

async function findManagedEmployee(req, res) {
  const query = { _id: req.params.employeeId };
  if (req.user.role !== "SUPER_ADMIN") query.branchId = req.user.branchId;
  const employee = await User.findOne(query);
  if (!employee) {
    res.status(404).json({ message: "Employee not found in your permitted scope" });
    return null;
  }
  return employee;
}

export async function updateEmployee(req, res) {
  if (validationFailed(req, res)) return;
  const employee = await findManagedEmployee(req, res);
  if (!employee) return;

  if (req.body.role === "BRANCH_ADMIN" && req.user.role !== "SUPER_ADMIN") {
    return res.status(403).json({ message: "Only a super admin can assign branch administrator role" });
  }
  if (req.body.role && req.body.role !== employee.role) {
    const ledTeam = await Team.findOne({ leaderId: employee._id });
    if (employee.role === "TEAM_LEADER" && ledTeam) {
      return res.status(409).json({ message: "Transfer team leadership before changing this role" });
    }
    if (req.body.role !== "EMPLOYEE") employee.teamId = null;
  }

  Object.assign(employee, {
    ...(req.body.name !== undefined && { name: req.body.name }),
    ...(req.body.email !== undefined && { email: req.body.email }),
    ...(req.body.role !== undefined && { role: req.body.role })
  });

  try {
    await employee.save();
    res.json({ employee: accountJSON(employee) });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "That email address is already in use" });
    }
    throw error;
  }
}

export async function deactivateEmployee(req, res) {
  const employee = await findManagedEmployee(req, res);
  if (!employee) return;
  if (String(employee._id) === String(req.user._id)) {
    return res.status(409).json({ message: "You cannot deactivate your own account" });
  }

  employee.isActive = false;
  employee.teamId = null;
  await employee.save();
  await Team.updateMany({ leaderId: employee._id }, { $set: { leaderId: null } });

  res.json({ message: "Employee deactivated; account and historical references are retained" });
}

export async function activateEmployee(req, res) {
  const employee = await findManagedEmployee(req, res);
  if (!employee) return;
  employee.isActive = true;
  await employee.save();
  res.json({ employee: accountJSON(employee) });
}
