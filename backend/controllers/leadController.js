import { body, param, query, validationResult } from "express-validator";
import Branch from "../models/Branch.js";
import Customer from "../models/Customer.js";
import Lead from "../models/Lead.js";
import Team from "../models/Team.js";
import User from "../models/User.js";
import { createNotification } from "../services/notificationService.js";
import { recordsToCsv } from "../utils/csv.js";
import { parseLeadImport } from "../utils/leadImport.js";

const leadStatuses = ["New", "Assigned", "Contacted", "Interested", "Not Interested", "Follow-up", "Lost"];
const priorities = ["Low", "Medium", "High"];
const managers = ["SUPER_ADMIN", "BRANCH_ADMIN"];
const staffRoles = [...managers, "TEAM_LEADER", "EMPLOYEE"];

function validationFailed(req, res) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return false;
  res.status(400).json({ message: "Invalid CRM request", errors: errors.array() });
  return true;
}

export const leadQueryValidation = [
  query("branchId").optional().isMongoId(),
  query("assignedTo").optional().isMongoId(),
  query("status").optional().isIn([...leadStatuses, "Converted"]),
  query("priority").optional().isIn(priorities),
  query("page").optional().isInt({ min: 1 }),
  query("limit").optional().isInt({ min: 1, max: 100 })
];

export const leadIdValidation = [param("leadId").isMongoId()];

export const leadCreateValidation = [
  body("customerName").trim().isLength({ min: 2, max: 150 }),
  body("phone").trim().matches(/^\+?[0-9 ()-]{7,24}$/),
  body("email").optional({ checkFalsy: true }).isEmail().normalizeEmail(),
  body("companyName").optional().trim().isLength({ max: 150 }),
  body("location").optional().trim().isLength({ max: 200 }),
  body("source").optional().trim().isLength({ max: 80 }),
  body("branchId").optional({ checkFalsy: true }).isMongoId(),
  body("assignedTo").optional({ nullable: true, checkFalsy: true }).isMongoId(),
  body("priority").optional().isIn(priorities),
  body("nextFollowUpAt").optional({ nullable: true, checkFalsy: true }).isISO8601(),
  body("notes").optional().trim().isLength({ max: 5000 })
];

export const leadUpdateValidation = [
  body("customerName").optional().trim().isLength({ min: 2, max: 150 }),
  body("phone").optional().trim().matches(/^\+?[0-9 ()-]{7,24}$/),
  body("email").optional({ checkFalsy: true }).isEmail().normalizeEmail(),
  body("companyName").optional().trim().isLength({ max: 150 }),
  body("location").optional().trim().isLength({ max: 200 }),
  body("source").optional().trim().isLength({ max: 80 }),
  body("priority").optional().isIn(priorities),
  body("status").optional().isIn(leadStatuses),
  body("nextFollowUpAt").optional({ nullable: true, checkFalsy: true }).isISO8601(),
  body("notes").optional().trim().isLength({ max: 5000 })
];

export const leadAssignValidation = [
  body("assignedTo").optional({ nullable: true, checkFalsy: true }).isMongoId()
];

export const leadNoteValidation = [
  body("note").trim().isLength({ min: 1, max: 1000 })
];

async function branchForRequest(req, res, submittedBranchId) {
  const branchId = req.user.role === "SUPER_ADMIN"
    ? submittedBranchId || req.query.branchId
    : req.user.branchId;
  if (!branchId) {
    res.status(400).json({ message: "A branch must be selected" });
    return null;
  }
  if (req.user.role !== "SUPER_ADMIN" && submittedBranchId && String(submittedBranchId) !== String(req.user.branchId)) {
    res.status(403).json({ message: "Cross-branch CRM access denied" });
    return null;
  }
  const branch = await Branch.findById(branchId);
  if (!branch) {
    res.status(404).json({ message: "Branch not found" });
    return null;
  }
  return branch;
}

async function leadScope(req, branchId) {
  const queryFilter = { isArchived: false };
  if (req.user.role !== "SUPER_ADMIN") queryFilter.branchId = req.user.branchId;
  else if (branchId) queryFilter.branchId = branchId;

  if (req.user.role === "TEAM_LEADER") {
    if (!req.user.teamId) return null;
    const members = await User.find({ teamId: req.user.teamId, isActive: true }).select("_id").lean();
    queryFilter.assignedTo = { $in: [req.user._id, ...members.map((member) => member._id)] };
  } else if (req.user.role === "EMPLOYEE") {
    queryFilter.assignedTo = req.user._id;
  }
  return queryFilter;
}

function addLeadInteraction(lead, type, summary, actorId) {
  lead.interactions.push({ type, summary, actorId, createdAt: new Date() });
}

async function findLeadInScope(req, res) {
  const scope = await leadScope(req);
  if (!scope) {
    res.status(403).json({ message: "You are not assigned to a team" });
    return null;
  }
  const lead = await Lead.findOne({ ...scope, _id: req.params.leadId })
    .populate("assignedTo", "name email employeeId")
    .populate("branchId", "name code")
    .populate("interactions.actorId", "name role");
  if (!lead) {
    res.status(404).json({ message: "Lead not found in your permitted scope" });
    return null;
  }
  return lead;
}

async function validateAssignee(req, res, branchId, assignedTo) {
  if (!assignedTo) return null;
  const user = await User.findOne({
    _id: assignedTo,
    branchId,
    isActive: true,
    role: { $in: ["TEAM_LEADER", "EMPLOYEE"] }
  });
  if (!user) {
    res.status(400).json({ message: "Choose an active team member from this branch" });
    return undefined;
  }
  if (req.user.role === "TEAM_LEADER" && (!req.user.teamId || String(user.teamId) !== String(req.user.teamId))) {
    res.status(403).json({ message: "You can only assign leads to your own team" });
    return undefined;
  }
  return user;
}

export async function listLeads(req, res) {
  if (validationFailed(req, res)) return;
  const scope = await leadScope(req, req.query.branchId);
  if (!scope) return res.json({ leads: [], total: 0, page: 1, pages: 0 });

  if (req.query.status) scope.status = req.query.status;
  if (req.query.priority) scope.priority = req.query.priority;
  if (req.query.assignedTo && ["SUPER_ADMIN", "BRANCH_ADMIN", "TEAM_LEADER"].includes(req.user.role)) {
    if (req.user.role === "TEAM_LEADER" && !scope.assignedTo.$in.some((id) => String(id) === req.query.assignedTo)) {
      return res.status(403).json({ message: "You can only filter leads assigned within your team" });
    }
    scope.assignedTo = req.query.assignedTo;
  }
  if (req.query.q) {
    const search = req.query.q.trim().slice(0, 100);
    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    scope.$or = [
      { customerName: regex },
      { phone: regex },
      { email: regex },
      { companyName: regex }
    ];
  }

  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 25;
  const [leads, total] = await Promise.all([
    Lead.find(scope)
      .populate("assignedTo", "name email employeeId")
      .populate("branchId", "name code")
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Lead.countDocuments(scope)
  ]);
  res.json({ leads, total, page, pages: Math.ceil(total / limit) });
}

export async function createLead(req, res) {
  if (validationFailed(req, res)) return;
  const branch = await branchForRequest(req, res, req.body.branchId);
  if (!branch) return;

  let assignee = null;
  if (req.user.role === "EMPLOYEE") {
    assignee = req.user;
  } else if (req.body.assignedTo) {
    assignee = await validateAssignee(req, res, branch._id, req.body.assignedTo);
    if (assignee === undefined) return;
  } else if (req.user.role === "TEAM_LEADER") {
    assignee = req.user;
  }

  const lead = new Lead({
    customerName: req.body.customerName,
    phone: req.body.phone.replace(/[ ()-]/g, ""),
    email: req.body.email || "",
    companyName: req.body.companyName || "",
    location: req.body.location || "",
    source: req.body.source || "Other",
    branchId: branch._id,
    assignedTo: assignee?._id || null,
    createdBy: req.user._id,
    status: assignee ? "Assigned" : "New",
    priority: req.body.priority || "Medium",
    nextFollowUpAt: req.body.nextFollowUpAt || null,
    notes: req.body.notes || "",
    isDemo: false
  });
  addLeadInteraction(lead, "CREATED", `Lead created${assignee ? ` and assigned to ${assignee.name}` : ""}`, req.user._id);
  await lead.save();
  if (assignee && String(assignee._id) !== String(req.user._id)) {
    await createNotification({
      io: req.app.get("io"),
      userId: assignee._id,
      branchId: branch._id,
      type: "LEAD_ASSIGNED",
      message: `A new lead was assigned: ${lead.customerName}`,
      entityId: lead._id
    });
  }
  res.status(201).json({ lead });
}

export async function getLead(req, res) {
  const lead = await findLeadInScope(req, res);
  if (lead) res.json({ lead });
}

export async function updateLead(req, res) {
  if (validationFailed(req, res)) return;
  const lead = await findLeadInScope(req, res);
  if (!lead) return;

  const previousStatus = lead.status;
  const allowedFields = req.user.role === "EMPLOYEE"
    ? ["status", "priority", "nextFollowUpAt", "notes"]
    : ["customerName", "phone", "email", "companyName", "location", "source", "status", "priority", "nextFollowUpAt", "notes"];

  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      lead[field] = field === "phone" ? req.body[field].replace(/[ ()-]/g, "") : req.body[field];
    }
  }
  if (lead.status !== previousStatus) {
    addLeadInteraction(lead, "STATUS_CHANGED", `Status changed from ${previousStatus} to ${lead.status}`, req.user._id);
  } else {
    addLeadInteraction(lead, "UPDATED", "Lead details updated", req.user._id);
  }
  await lead.save();
  res.json({ lead });
}

export async function assignLead(req, res) {
  if (validationFailed(req, res)) return;
  const lead = await findLeadInScope(req, res);
  if (!lead) return;
  if (req.user.role === "EMPLOYEE") return res.status(403).json({ message: "Employees cannot reassign leads" });

  const assignee = await validateAssignee(req, res, lead.branchId?._id || lead.branchId, req.body.assignedTo);
  if (assignee === undefined) return;
  const previousName = lead.assignedTo?.name || "Unassigned";
  lead.assignedTo = assignee?._id || null;
  if (lead.status === "New" && assignee) lead.status = "Assigned";
  addLeadInteraction(
    lead,
    "ASSIGNED",
    assignee ? `Lead reassigned from ${previousName} to ${assignee.name}` : `Lead unassigned from ${previousName}`,
    req.user._id
  );
  await lead.save();
  if (assignee) {
    await createNotification({
      io: req.app.get("io"),
      userId: assignee._id,
      branchId: lead.branchId?._id || lead.branchId,
      type: "LEAD_REASSIGNED",
      message: `A lead was assigned to you: ${lead.customerName}`,
      entityId: lead._id
    });
  }
  res.json({ lead });
}

export async function addLeadNote(req, res) {
  if (validationFailed(req, res)) return;
  const lead = await findLeadInScope(req, res);
  if (!lead) return;
  addLeadInteraction(lead, "NOTE", req.body.note, req.user._id);
  await lead.save();
  res.status(201).json({ lead });
}

export async function convertLead(req, res) {
  const lead = await findLeadInScope(req, res);
  if (!lead) return;
  if (lead.status === "Converted") {
    const customer = await Customer.findOne({ leadId: lead._id });
    return res.json({ lead, customer, alreadyConverted: true });
  }

  const customer = await Customer.findOneAndUpdate(
    { leadId: lead._id },
    {
      $setOnInsert: {
        name: lead.customerName,
        phone: lead.phone,
        email: lead.email,
        companyName: lead.companyName,
        location: lead.location,
        source: lead.source,
        branchId: lead.branchId?._id || lead.branchId,
        ownerId: lead.assignedTo?._id || lead.assignedTo || null,
        leadId: lead._id,
        isDemo: lead.isDemo
      }
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  );
  lead.status = "Converted";
  addLeadInteraction(lead, "CONVERTED", "Lead converted into a customer record", req.user._id);
  await lead.save();
  res.status(201).json({ lead, customer, alreadyConverted: false });
}

export async function archiveLead(req, res) {
  const lead = await findLeadInScope(req, res);
  if (!lead) return;
  if (!managers.includes(req.user.role)) {
    return res.status(403).json({ message: "Only administrators can archive leads" });
  }
  lead.isArchived = true;
  addLeadInteraction(lead, "UPDATED", "Lead archived", req.user._id);
  await lead.save();
  res.json({ message: "Lead archived" });
}

export async function listCustomers(req, res) {
  if (validationFailed(req, res)) return;
  const filter = {};
  if (req.user.role !== "SUPER_ADMIN") filter.branchId = req.user.branchId;
  else if (req.query.branchId) filter.branchId = req.query.branchId;

  if (req.user.role === "EMPLOYEE") filter.ownerId = req.user._id;
  else if (req.user.role === "TEAM_LEADER") {
    if (!req.user.teamId) return res.json({ customers: [], total: 0, page: 1, pages: 0 });
    const members = await User.find({ teamId: req.user.teamId, isActive: true }).select("_id").lean();
    filter.ownerId = { $in: [req.user._id, ...members.map((member) => member._id)] };
  }

  if (req.query.q) {
    const regex = new RegExp(req.query.q.trim().slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ name: regex }, { phone: regex }, { email: regex }, { companyName: regex }];
  }

  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 25;
  const [customers, total] = await Promise.all([
    Customer.find(filter)
      .populate("ownerId", "name employeeId")
      .populate("branchId", "name code")
      .sort({ convertedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Customer.countDocuments(filter)
  ]);
  res.json({ customers, total, page, pages: Math.ceil(total / limit) });
}

function normalizeHeader(header) {
  return String(header || "").replace(/^\uFEFF/, "").trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
}

function readCell(row, names) {
  for (const [key, value] of Object.entries(row)) {
    if (names.includes(normalizeHeader(key)) && value !== undefined && value !== null) {
      return String(value).trim();
    }
  }
  return "";
}

export async function importLeads(req, res) {
  const branch = await branchForRequest(req, res, req.body.branchId || req.query.branchId);
  if (!branch) return;
  if (!req.file) return res.status(400).json({ message: "Select a CSV or Excel file to import" });

  let rows;
  try {
    rows = parseLeadImport(req.file.buffer, req.file.originalname);
  } catch {
    return res.status(400).json({ message: "Unable to read this CSV or XLSX file" });
  }
  if (rows.length === 0) return res.status(400).json({ message: "The selected file has no data rows" });

  const leads = [];
  const rowErrors = [];
  rows.forEach((row, index) => {
    const customerName = readCell(row, ["customer name", "name", "contact name"]);
    const phone = readCell(row, ["phone", "phone number", "mobile", "mobile number"]);
    if (!customerName || !/^\+?[0-9 ()-]{7,24}$/.test(phone)) {
      rowErrors.push({ row: index + 2, message: "Customer name and a valid phone number are required" });
      return;
    }
    leads.push({
      customerName,
      phone: phone.replace(/[ ()-]/g, ""),
      email: readCell(row, ["email", "email address"]).slice(0, 254).toLowerCase(),
      companyName: readCell(row, ["company", "company name"]).slice(0, 150),
      location: readCell(row, ["location", "city"]).slice(0, 200),
      source: (readCell(row, ["source", "lead source"]) || "Import").slice(0, 80),
      branchId: branch._id,
      createdBy: req.user._id,
      assignedTo: null,
      status: "New",
      priority: priorities.includes(readCell(row, ["priority"])) ? readCell(row, ["priority"]) : "Medium",
      notes: readCell(row, ["notes"]).slice(0, 5000),
      interactions: [{ type: "CREATED", summary: "Lead imported from file", actorId: req.user._id }]
    });
  });

  if (leads.length) await Lead.insertMany(leads, { ordered: false });
  res.status(201).json({
    imported: leads.length,
    rejected: rowErrors.length,
    errors: rowErrors.slice(0, 50)
  });
}

export async function exportLeads(req, res) {
  if (validationFailed(req, res)) return;
  const scope = await leadScope(req, req.query.branchId);
  if (!scope) return res.status(403).json({ message: "You are not assigned to a team" });
  if (req.query.status) scope.status = req.query.status;
  const leads = await Lead.find(scope).populate("assignedTo", "name").lean();
  const records = leads.map((lead) => ({
    "Customer Name": lead.customerName,
    Phone: lead.phone,
    Email: lead.email,
    Company: lead.companyName,
    Location: lead.location,
    Source: lead.source,
    Status: lead.status,
    Priority: lead.priority,
    "Assigned To": lead.assignedTo?.name || "",
    "Next Follow-up": lead.nextFollowUpAt?.toISOString() || "",
    Notes: lead.notes
  }));
  const csv = recordsToCsv(records);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", "attachment; filename=my-connect-leads.csv");
  res.send(`\uFEFF${csv}`);
}

export async function assignableUsers(req, res) {
  const branch = await branchForRequest(req, res, req.query.branchId);
  if (!branch) return;
  let filter = {
    branchId: branch._id,
    isActive: true,
    role: { $in: ["TEAM_LEADER", "EMPLOYEE"] }
  };
  if (req.user.role === "TEAM_LEADER") {
    const team = await Team.findOne({ _id: req.user.teamId, leaderId: req.user._id });
    if (!team) return res.status(403).json({ message: "Team leadership is not assigned" });
    filter.teamId = team._id;
  }
  const users = await User.find(filter).select("name email employeeId role teamId").sort({ name: 1 });
  res.json({ users });
}
