import { body, param, query, validationResult } from "express-validator";
import Branch from "../models/Branch.js";
import Call from "../models/Call.js";
import Customer from "../models/Customer.js";
import Lead from "../models/Lead.js";
import Team from "../models/Team.js";
import User from "../models/User.js";
import { createCallFollowUp } from "../services/followUpService.js";
import { createNotification } from "../services/notificationService.js";

const dispositionStatuses = ["New", "Assigned", "Contacted", "Interested", "Not Interested", "Follow-up", "Converted", "Lost"];

function validationFailed(req, res) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return false;
  res.status(400).json({ message: "Invalid call request", errors: errors.array() });
  return true;
}

export const callIdValidation = [param("callId").isMongoId()];
export const callQueryValidation = [
  query("branchId").optional().isMongoId(),
  query("page").optional().isInt({ min: 1 }),
  query("limit").optional().isInt({ min: 1, max: 100 })
];
export const startCallValidation = [
  body("direction").isIn(["INBOUND", "OUTBOUND"]),
  body("phone").optional({ checkFalsy: true }).trim().matches(/^\+?[0-9 ()-]{7,24}$/),
  body("branchId").optional({ checkFalsy: true }).isMongoId(),
  body("leadId").optional({ nullable: true, checkFalsy: true }).isMongoId()
];
export const dispositionValidation = [
  body("outcome").isIn(["Answered", "No Answer", "Busy", "Wrong Number", "Failed"]),
  body("customerResponse").optional().trim().isLength({ max: 500 }),
  body("interest").isIn(["Interested", "Not Interested", "Unknown"]),
  body("followUpRequired").isBoolean(),
  body("followUpAt").optional({ nullable: true, checkFalsy: true }).isISO8601(),
  body("leadStatus").isIn(dispositionStatuses),
  body("notes").optional().trim().isLength({ max: 2000 })
];

async function findCall(req, res) {
  const filter = { _id: req.params.callId };
  if (req.user.role !== "SUPER_ADMIN") filter.branchId = req.user.branchId;
  if (req.user.role === "EMPLOYEE") filter.employeeId = req.user._id;
  if (req.user.role === "TEAM_LEADER") {
    if (!req.user.teamId) filter.employeeId = req.user._id;
    else {
      const members = await User.find({ teamId: req.user.teamId, isActive: true }).select("_id").lean();
      filter.employeeId = { $in: [req.user._id, ...members.map((member) => member._id)] };
    }
  }
  const call = await Call.findOne(filter)
    .populate("employeeId", "name employeeId extension")
    .populate("leadId", "customerName phone status")
    .populate("branchId", "name code");
  if (!call) {
    res.status(404).json({ message: "Call not found in your permitted scope" });
    return null;
  }
  return call;
}

export async function listCalls(req, res) {
  if (validationFailed(req, res)) return;
  const filter = {};
  if (req.user.role !== "SUPER_ADMIN") filter.branchId = req.user.branchId;
  else if (req.query.branchId) filter.branchId = req.query.branchId;
  if (req.user.role === "EMPLOYEE") filter.employeeId = req.user._id;
  if (req.user.role === "TEAM_LEADER") {
    if (!req.user.teamId) filter.employeeId = req.user._id;
    else {
      const members = await User.find({ teamId: req.user.teamId, isActive: true }).select("_id").lean();
      filter.employeeId = { $in: [req.user._id, ...members.map((member) => member._id)] };
    }
  }

  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 25;
  const [calls, total] = await Promise.all([
    Call.find(filter)
      .populate("employeeId", "name employeeId extension")
      .populate("leadId", "customerName phone")
      .populate("branchId", "name code")
      .sort({ startedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Call.countDocuments(filter)
  ]);
  res.json({ calls, total, page, pages: Math.ceil(total / limit) });
}

export async function listPendingDispositions(req, res) {
  const filter = { status: "COMPLETED", dispositionSubmitted: false };
  if (req.user.role !== "SUPER_ADMIN") filter.branchId = req.user.branchId;
  if (req.user.role === "EMPLOYEE") filter.employeeId = req.user._id;
  if (req.user.role === "TEAM_LEADER") {
    if (!req.user.teamId) filter.employeeId = req.user._id;
    else {
      const members = await User.find({ teamId: req.user.teamId, isActive: true }).select("_id").lean();
      filter.employeeId = { $in: [req.user._id, ...members.map((member) => member._id)] };
    }
  }
  const calls = await Call.find(filter)
    .populate("employeeId", "name")
    .populate("leadId", "customerName phone")
    .sort({ endedAt: 1 });
  res.json({ calls });
}

export async function startDemoCall(req, res) {
  if (validationFailed(req, res)) return;
  const branchId = req.user.role === "SUPER_ADMIN" ? req.body.branchId : req.user.branchId;
  if (!branchId) return res.status(400).json({ message: "A branch must be selected" });
  if (req.user.role !== "SUPER_ADMIN" && req.body.branchId && String(req.body.branchId) !== String(req.user.branchId)) {
    return res.status(403).json({ message: "Cross-branch calls are not allowed" });
  }
  const branch = await Branch.findOne({ _id: branchId, status: "ACTIVE" });
  if (!branch) return res.status(404).json({ message: "Active branch not found" });

  const pending = await Call.exists({
    employeeId: req.user._id,
    status: "COMPLETED",
    dispositionSubmitted: false
  });
  if (pending) {
    return res.status(409).json({ message: "Submit the required disposition before starting another call" });
  }

  let lead = null;
  if (req.body.leadId) {
    const leadFilter = { _id: req.body.leadId, branchId: branch._id, isArchived: false };
    if (req.user.role === "EMPLOYEE") leadFilter.assignedTo = req.user._id;
    if (req.user.role === "TEAM_LEADER") {
      if (!req.user.teamId) return res.status(403).json({ message: "You must be assigned to a team to call a team lead" });
      const team = await Team.findOne({ _id: req.user.teamId, leaderId: req.user._id });
      if (!team) return res.status(403).json({ message: "Team leadership is not assigned" });
      const teamMembers = await User.find({ teamId: team._id, isActive: true }).select("_id").lean();
      leadFilter.assignedTo = { $in: [req.user._id, ...teamMembers.map((member) => member._id)] };
    }
    lead = await Lead.findOne(leadFilter);
    if (!lead) return res.status(404).json({ message: "Lead not found in your permitted scope" });
  }
  const phone = lead?.phone || (req.body.phone || "").replace(/[ ()-]/g, "");
  if (!phone) return res.status(400).json({ message: "Enter a phone number or select an assigned lead" });

  const now = new Date();
  const incoming = req.body.direction === "INBOUND";
  const call = await Call.create({
    direction: req.body.direction,
    phone,
    branchId: branch._id,
    employeeId: req.user._id,
    leadId: lead?._id || null,
    status: incoming ? "RINGING" : "CONNECTED",
    startedAt: now,
    connectedAt: incoming ? null : now,
    provider: "DEMO",
    isDemo: true
  });

  const io = req.app.get("io");
  io?.to(`branch:${branch._id}`).emit(incoming ? "call:incoming" : "call:connected", {
    callId: call._id,
    employeeId: req.user._id,
    branchId: branch._id,
    phone: call.phone,
    direction: call.direction,
    status: call.status,
    demo: true
  });
  if (incoming) {
    await createNotification({
      io,
      userId: req.user._id,
      branchId: branch._id,
      type: "CALL_EVENT",
      message: `Simulated incoming call from ${call.phone}`,
      entityId: call._id
    });
  }
  res.status(201).json({ call, demoMode: true });
}

export async function answerCall(req, res) {
  const call = await findCall(req, res);
  if (!call) return;
  if (String(call.employeeId._id) !== String(req.user._id)) {
    return res.status(403).json({ message: "Only the assigned employee can answer this call" });
  }
  if (call.status !== "RINGING") {
    return res.status(409).json({ message: "This call is no longer ringing" });
  }
  call.status = "CONNECTED";
  call.connectedAt = new Date();
  await call.save();
  req.app.get("io")?.to(`branch:${call.branchId._id}`).emit("call:connected", {
    callId: call._id,
    employeeId: call.employeeId._id,
    branchId: call.branchId._id,
    status: call.status,
    demo: true
  });
  res.json({ call });
}

export async function finishCall(req, res) {
  const call = await findCall(req, res);
  if (!call) return;
  if (String(call.employeeId._id) !== String(req.user._id)) {
    return res.status(403).json({ message: "Only the assigned employee can end this call" });
  }
  if (call.status === "COMPLETED") {
    return res.status(409).json({ message: "This call has already ended" });
  }
  const endedAt = new Date();
  call.status = "COMPLETED";
  call.endedAt = endedAt;
  call.durationSeconds = call.connectedAt
    ? Math.max(0, Math.floor((endedAt.getTime() - call.connectedAt.getTime()) / 1000))
    : 0;
  call.dispositionSubmitted = false;
  await call.save();
  req.app.get("io")?.to(`branch:${call.branchId._id}`).emit("call:disconnected", {
    callId: call._id,
    employeeId: call.employeeId._id,
    branchId: call.branchId._id,
    durationSeconds: call.durationSeconds,
    dispositionRequired: true,
    demo: true
  });
  await createNotification({
    io: req.app.get("io"),
    userId: call.employeeId._id,
    branchId: call.branchId._id,
    type: "CALL_EVENT",
    message: "Call ended. Submit the required disposition to continue.",
    entityId: call._id
  });
  res.json({ call, dispositionRequired: true });
}

export async function submitDisposition(req, res) {
  if (validationFailed(req, res)) return;
  if (req.body.followUpRequired && !req.body.followUpAt) {
    return res.status(400).json({ message: "A follow-up date is required when follow-up is selected" });
  }
  const call = await findCall(req, res);
  if (!call) return;
  if (String(call.employeeId._id) !== String(req.user._id)) {
    return res.status(403).json({ message: "Only the employee who made the call can submit its disposition" });
  }
  if (call.status !== "COMPLETED") {
    return res.status(409).json({ message: "Disposition is available after the call ends" });
  }
  if (call.dispositionSubmitted) {
    return res.status(409).json({ message: "Disposition has already been submitted" });
  }

  const leadId = call.leadId?._id || call.leadId;
  let lead = leadId
    ? await Lead.findOne({ _id: leadId, branchId: call.branchId?._id || call.branchId, isArchived: false })
    : null;
  if (lead) {
    const previousStatus = lead.status;
    lead.status = req.body.leadStatus;
    if (req.body.followUpRequired) lead.nextFollowUpAt = new Date(req.body.followUpAt);
    if (req.body.notes) lead.notes = [lead.notes, req.body.notes].filter(Boolean).join("\n");
    const summary = `Call ${req.body.outcome}; ${req.body.interest.toLowerCase()}${req.body.notes ? ` — ${req.body.notes}` : ""}`;
    lead.interactions.push({ type: "CALL", summary, actorId: req.user._id });
    if (previousStatus !== lead.status) {
      lead.interactions.push({
        type: "STATUS_CHANGED",
        summary: `Status changed from ${previousStatus} to ${lead.status} after call`,
        actorId: req.user._id
      });
    }
    await lead.save();
  }

  call.disposition = {
    outcome: req.body.outcome,
    customerResponse: req.body.customerResponse || "",
    interest: req.body.interest,
    followUpRequired: req.body.followUpRequired,
    followUpAt: req.body.followUpAt ? new Date(req.body.followUpAt) : null,
    leadStatus: req.body.leadStatus,
    notes: req.body.notes || "",
    submittedBy: req.user._id,
    submittedAt: new Date()
  };
  call.dispositionSubmitted = true;
  await call.save();

  let followUp = null;
  if (req.body.followUpRequired) {
    followUp = await createCallFollowUp({
      call,
      lead,
      actorId: req.user._id,
      dueAt: new Date(req.body.followUpAt),
      note: req.body.notes || `Call follow-up for ${call.phone}`,
      io: req.app.get("io")
    });
  }

  if (lead && req.body.leadStatus === "Converted") {
    await Customer.findOneAndUpdate(
      { leadId: lead._id },
      {
        $setOnInsert: {
          name: lead.customerName,
          phone: lead.phone,
          email: lead.email,
          companyName: lead.companyName,
          location: lead.location,
          source: lead.source,
          branchId: lead.branchId,
          ownerId: lead.assignedTo,
          leadId: lead._id,
          isDemo: lead.isDemo
        }
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );
  }

  res.json({ call, followUp, dispositionSubmitted: true });
}
