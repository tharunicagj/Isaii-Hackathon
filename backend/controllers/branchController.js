import { body, validationResult } from "express-validator";
import Branch from "../models/Branch.js";
import User from "../models/User.js";
import Team from "../models/Team.js";
import Lead from "../models/Lead.js";
import Customer from "../models/Customer.js";
import Call from "../models/Call.js";
import FollowUp from "../models/FollowUp.js";

export const branchValidation = [
  body("name").trim().notEmpty().isLength({ max: 100 }),
  body("code").trim().notEmpty().isLength({ max: 20 }),
  body("location").trim().notEmpty().isLength({ max: 200 }),
  body("contact").optional({ nullable: true }).trim().isLength({ max: 50 }),
  body("status").optional().isIn(["ACTIVE", "INACTIVE"])
];

function validationError(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ message: "Invalid branch data", errors: errors.array() });
    return true;
  }
  return false;
}

async function addEmployeeCount(branch) {
  const count = await User.countDocuments({ branchId: branch._id });
  return { ...branch.toObject(), employeeCount: count };
}

export async function listBranches(req, res) {
  let branches;
  if (req.user.role === "SUPER_ADMIN") {
    branches = await Branch.find().sort({ createdAt: -1 });
  } else {
    branches = req.user.branchId
      ? await Branch.find({ _id: req.user.branchId })
      : [];
  }

  const result = await Promise.all(branches.map(addEmployeeCount));
  res.json({ branches: result });
}

export async function getBranch(req, res) {
  const branch = await Branch.findById(req.params.branchId);
  if (!branch) {
    return res.status(404).json({ message: "Branch not found" });
  }
  res.json({ branch: await addEmployeeCount(branch) });
}

export async function createBranch(req, res) {
  if (validationError(req, res)) return;

  const branch = await Branch.create({
    name: req.body.name,
    code: req.body.code,
    location: req.body.location,
    contact: req.body.contact,
    status: req.body.status || "ACTIVE",
    isDemo: false
  });

  res.status(201).json({ branch: await addEmployeeCount(branch) });
}

export async function updateBranch(req, res) {
  if (validationError(req, res)) return;

  const branch = await Branch.findById(req.params.branchId);
  if (!branch) {
    return res.status(404).json({ message: "Branch not found" });
  }

  branch.name = req.body.name;
  branch.code = req.body.code;
  branch.location = req.body.location;
  branch.contact = req.body.contact;
  branch.status = req.body.status || branch.status;
  await branch.save();

  res.json({ branch: await addEmployeeCount(branch) });
}

export async function deleteBranch(req, res) {
  const [employeeCount, teamCount, leadCount, customerCount, callCount, followUpCount] = await Promise.all([
    User.countDocuments({ branchId: req.params.branchId }),
    Team.countDocuments({ branchId: req.params.branchId }),
    Lead.countDocuments({ branchId: req.params.branchId }),
    Customer.countDocuments({ branchId: req.params.branchId }),
    Call.countDocuments({ branchId: req.params.branchId }),
    FollowUp.countDocuments({ branchId: req.params.branchId })
  ]);
  if (employeeCount + teamCount + leadCount + customerCount + callCount + followUpCount > 0) {
    return res.status(409).json({
      message: "Branch cannot be deleted while it contains employees or operational data"
    });
  }

  const branch = await Branch.findByIdAndDelete(req.params.branchId);
  if (!branch) {
    return res.status(404).json({ message: "Branch not found" });
  }
  res.json({ message: "Branch deleted successfully" });
}
