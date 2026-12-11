import { query, validationResult } from "express-validator";
import mongoose from "mongoose";
import Call from "../models/Call.js";
import FollowUp from "../models/FollowUp.js";
import { recordsToCsv } from "../utils/csv.js";
import Lead from "../models/Lead.js";
import User from "../models/User.js";

export const reportQueryValidation = [
  query("branchId").optional().isMongoId(),
  query("period").optional().isIn(["7d", "30d", "90d"])
];

function validationFailed(req, res) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return false;
  res.status(400).json({ message: "Invalid report query", errors: errors.array() });
  return true;
}

async function reportScope(req) {
  const scope = {};
  if (req.user.role !== "SUPER_ADMIN") scope.branchId = req.user.branchId;
  else if (req.query.branchId) scope.branchId = new mongoose.Types.ObjectId(req.query.branchId);

  if (req.user.role === "EMPLOYEE") scope.employeeId = req.user._id;
  if (req.user.role === "TEAM_LEADER") {
    if (!req.user.teamId) {
      scope.employeeId = req.user._id;
      return scope;
    }
    const members = await User.find({ teamId: req.user.teamId, isActive: true }).select("_id").lean();
    scope.employeeId = { $in: [req.user._id, ...members.map((member) => member._id)] };
  }
  return scope;
}

function periodStart(period) {
  const days = period === "7d" ? 7 : period === "90d" ? 90 : 30;
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

export async function getReportSummary(req, res) {
  if (validationFailed(req, res)) return;
  const scope = await reportScope(req);
  const start = periodStart(req.query.period);
  const callFilter = { ...scope, startedAt: { $gte: start } };
  const leadFilter = {};
  if (req.user.role !== "SUPER_ADMIN") leadFilter.branchId = req.user.branchId;
  else if (req.query.branchId) leadFilter.branchId = new mongoose.Types.ObjectId(req.query.branchId);
  if (req.user.role === "EMPLOYEE") leadFilter.assignedTo = req.user._id;
  if (req.user.role === "TEAM_LEADER") {
    if (!req.user.teamId) leadFilter.assignedTo = req.user._id;
    else {
      const members = await User.find({ teamId: req.user.teamId, isActive: true }).select("_id").lean();
      leadFilter.assignedTo = { $in: [req.user._id, ...members.map((member) => member._id)] };
    }
  }
  const followUpFilter = { ...leadFilter, createdAt: { $gte: start } };
  delete followUpFilter.assignedTo;
  if (scope.employeeId) followUpFilter.assignedTo = scope.employeeId;

  const [
    callTotals,
    dailyCalls,
    leadStatuses,
    employeePerformance,
    followUpTotals,
    branchPerformance
  ] = await Promise.all([
    Call.aggregate([
      { $match: callFilter },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          incoming: { $sum: { $cond: [{ $eq: ["$direction", "INBOUND"] }, 1, 0] } },
          outgoing: { $sum: { $cond: [{ $eq: ["$direction", "OUTBOUND"] }, 1, 0] } },
          completed: { $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] } },
          answered: { $sum: { $cond: [{ $eq: ["$disposition.outcome", "Answered"] }, 1, 0] } },
          missed: { $sum: { $cond: [{ $in: ["$disposition.outcome", ["No Answer", "Busy"]] }, 1, 0] } },
          averageDuration: { $avg: "$durationSeconds" }
        }
      }
    ]),
    Call.aggregate([
      { $match: callFilter },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$startedAt" } },
          incoming: { $sum: { $cond: [{ $eq: ["$direction", "INBOUND"] }, 1, 0] } },
          outgoing: { $sum: { $cond: [{ $eq: ["$direction", "OUTBOUND"] }, 1, 0] } },
          answered: { $sum: { $cond: [{ $eq: ["$disposition.outcome", "Answered"] }, 1, 0] } }
        }
      },
      { $sort: { _id: 1 } }
    ]),
    Lead.aggregate([
      { $match: leadFilter },
      { $group: { _id: "$status", count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]),
    Call.aggregate([
      { $match: callFilter },
      {
        $group: {
          _id: "$employeeId",
          calls: { $sum: 1 },
          answered: { $sum: { $cond: [{ $eq: ["$disposition.outcome", "Answered"] }, 1, 0] } },
          averageDuration: { $avg: "$durationSeconds" }
        }
      },
      { $sort: { calls: -1 } },
      { $limit: 20 },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "employee"
        }
      },
      { $unwind: { path: "$employee", preserveNullAndEmptyArrays: true } },
      { $project: { employeeId: "$_id", name: "$employee.name", calls: 1, answered: 1, averageDuration: 1 } }
    ]),
    FollowUp.aggregate([
      { $match: followUpFilter },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          completed: { $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] } },
          pending: { $sum: { $cond: [{ $eq: ["$status", "PENDING"] }, 1, 0] } },
          overdue: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ["$status", "PENDING"] }, { $lt: ["$dueAt", new Date()] }] },
                1,
                0
              ]
            }
          }
        }
      }
    ]),
    req.user.role === "SUPER_ADMIN" && !req.query.branchId
      ? Call.aggregate([
          { $match: callFilter },
          {
            $group: {
              _id: "$branchId",
              calls: { $sum: 1 },
              answered: { $sum: { $cond: [{ $eq: ["$disposition.outcome", "Answered"] }, 1, 0] } }
            }
          },
          {
            $lookup: {
              from: "branches",
              localField: "_id",
              foreignField: "_id",
              as: "branch"
            }
          },
          { $unwind: { path: "$branch", preserveNullAndEmptyArrays: true } },
          { $project: { branchId: "$_id", name: "$branch.name", calls: 1, answered: 1 } },
          { $sort: { calls: -1 } }
        ])
      : Promise.resolve([])
  ]);

  res.json({
    period: req.query.period || "30d",
    calls: callTotals[0] || { total: 0, incoming: 0, outgoing: 0, completed: 0, answered: 0, missed: 0, averageDuration: 0 },
    dailyCalls,
    leadStatuses,
    employeePerformance,
    followUps: followUpTotals[0] || { total: 0, completed: 0, pending: 0, overdue: 0 },
    branchPerformance
  });
}

export async function exportDailyCalls(req, res) {
  const scope = await reportScope(req);
  const start = periodStart(req.query.period);
  const calls = await Call.find({ ...scope, startedAt: { $gte: start } })
    .populate("employeeId", "name employeeId")
    .populate("branchId", "name code")
    .populate("leadId", "customerName")
    .sort({ startedAt: -1 })
    .lean();
  const rows = calls.map((call) => ({
    Date: call.startedAt.toISOString(),
    Branch: call.branchId?.name || "",
    Employee: call.employeeId?.name || "",
    "Employee ID": call.employeeId?.employeeId || "",
    Direction: call.direction,
    Phone: call.phone,
    Lead: call.leadId?.customerName || "",
    Status: call.status,
    Outcome: call.disposition?.outcome || "",
    "Duration (seconds)": call.durationSeconds
  }));
  const csv = recordsToCsv(rows);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", "attachment; filename=my-connect-call-report.csv");
  res.send(`\uFEFF${csv}`);
}
