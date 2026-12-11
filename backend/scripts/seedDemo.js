import "dotenv/config";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDatabase } from "../config/db.js";
import Branch from "../models/Branch.js";
import Call from "../models/Call.js";
import CallRecording from "../models/CallRecording.js";
import Counter from "../models/Counter.js";
import Customer from "../models/Customer.js";
import FollowUp from "../models/FollowUp.js";
import Lead from "../models/Lead.js";
import Team from "../models/Team.js";
import TelephonyConfig from "../models/TelephonyConfig.js";
import User from "../models/User.js";

function requireDemoPassword() {
  if (!process.env.DEMO_PASSWORD) {
    throw new Error("Set DEMO_PASSWORD in backend/.env before seeding demo accounts.");
  }
  if (process.env.DEMO_PASSWORD.length < 8) {
    throw new Error("DEMO_PASSWORD must contain at least 8 characters.");
  }
}

async function seed() {
  requireDemoPassword();
  await connectDatabase();

  const passwordHash = await bcrypt.hash(process.env.DEMO_PASSWORD, 12);
  const branchDefinitions = [
    { name: "Mumbai Central", code: "MUM-CEN", location: "Mumbai, Maharashtra", contact: "+91 22 4000 1000" },
    { name: "Delhi NCR", code: "DEL-NCR", location: "New Delhi, Delhi", contact: "+91 11 4000 2000" },
    { name: "Bengaluru South", code: "BLR-SOU", location: "Bengaluru, Karnataka", contact: "+91 80 4000 3000" }
  ];
  const branches = [];
  for (const definition of branchDefinitions) {
    branches.push(await Branch.findOneAndUpdate(
      { code: definition.code },
      { ...definition, status: "ACTIVE", isDemo: true },
      { upsert: true, returnDocument: "after", runValidators: true }
    ));
  }

  const accounts = [
    { name: "Super Administrator", email: "superadmin@myconnect.com", role: "SUPER_ADMIN", employeeId: "MC-SA-001" },
    { name: "Mumbai Branch Administrator", email: "branchadmin@myconnect.com", role: "BRANCH_ADMIN", employeeId: "MC-BA-001", extension: "1001", branchIndex: 0 },
    { name: "Aarav Team Leader", email: "leader@myconnect.com", role: "TEAM_LEADER", employeeId: "MC-TL-001", extension: "1002", branchIndex: 0, teamCode: "MUM-ALPHA" },
    { name: "Priya Employee", email: "employee@myconnect.com", role: "EMPLOYEE", employeeId: "MC-EMP-001", extension: "1003", branchIndex: 0, teamCode: "MUM-ALPHA" },
    { name: "Ishaan Team Leader", email: "leader2@myconnect.com", role: "TEAM_LEADER", employeeId: "MC-TL-002", extension: "1004", branchIndex: 0, teamCode: "MUM-BRAVO" },
    { name: "Anaya Employee", email: "employee2@myconnect.com", role: "EMPLOYEE", employeeId: "MC-EMP-002", extension: "1005", branchIndex: 0, teamCode: "MUM-ALPHA" },
    { name: "Kabir Employee", email: "employee3@myconnect.com", role: "EMPLOYEE", employeeId: "MC-EMP-003", extension: "1006", branchIndex: 0, teamCode: "MUM-ALPHA" },
    { name: "Diya Employee", email: "employee4@myconnect.com", role: "EMPLOYEE", employeeId: "MC-EMP-004", extension: "1007", branchIndex: 0, teamCode: "MUM-BRAVO" },
    { name: "Meera Team Leader", email: "leader3@myconnect.com", role: "TEAM_LEADER", employeeId: "MC-TL-003", extension: "1015", branchIndex: 1, teamCode: "DEL-CORE" },
    { name: "Arjun Employee", email: "employee5@myconnect.com", role: "EMPLOYEE", employeeId: "MC-EMP-005", extension: "1008", branchIndex: 1, teamCode: "DEL-CORE" },
    { name: "Sana Employee", email: "employee6@myconnect.com", role: "EMPLOYEE", employeeId: "MC-EMP-006", extension: "1009", branchIndex: 1, teamCode: "DEL-CORE" },
    { name: "Rohan Employee", email: "employee7@myconnect.com", role: "EMPLOYEE", employeeId: "MC-EMP-007", extension: "1010", branchIndex: 1, teamCode: "DEL-CORE" },
    { name: "Vikram Team Leader", email: "leader4@myconnect.com", role: "TEAM_LEADER", employeeId: "MC-TL-004", extension: "1016", branchIndex: 2, teamCode: "BLR-CORE" },
    { name: "Tara Employee", email: "employee8@myconnect.com", role: "EMPLOYEE", employeeId: "MC-EMP-008", extension: "1011", branchIndex: 2, teamCode: "BLR-CORE" },
    { name: "Neil Employee", email: "employee9@myconnect.com", role: "EMPLOYEE", employeeId: "MC-EMP-009", extension: "1012", branchIndex: 2, teamCode: "BLR-CORE" },
    { name: "Ira Employee", email: "employee10@myconnect.com", role: "EMPLOYEE", employeeId: "MC-EMP-010", extension: "1013", branchIndex: 2, teamCode: "BLR-CORE" },
    { name: "Dev Employee", email: "employee11@myconnect.com", role: "EMPLOYEE", employeeId: "MC-EMP-011", extension: "1014", branchIndex: 2, teamCode: "BLR-CORE" }
  ];

  const usersByEmail = new Map();
  for (const account of accounts) {
    const { branchIndex, teamCode, ...accountFields } = account;
    const user = await User.findOneAndUpdate(
      { email: account.email },
      {
        ...accountFields,
        branchId: branchIndex === undefined ? null : branches[branchIndex]._id,
        teamId: null,
        passwordHash,
        isActive: true,
        isDemo: true
      },
      { upsert: true, returnDocument: "after", runValidators: true }
    );
    usersByEmail.set(account.email, user);
  }

  const teamDefinitions = [
    { name: "Alpha Sales", code: "MUM-ALPHA", branch: 0, leader: "leader@myconnect.com" },
    { name: "Bravo Retention", code: "MUM-BRAVO", branch: 0, leader: "leader2@myconnect.com" },
    { name: "Delhi Growth", code: "DEL-CORE", branch: 1, leader: "leader3@myconnect.com" },
    { name: "Bengaluru Connect", code: "BLR-CORE", branch: 2, leader: "leader4@myconnect.com" }
  ];
  const teamsByCode = new Map();
  for (const definition of teamDefinitions) {
    const team = await Team.findOneAndUpdate(
      { branchId: branches[definition.branch]._id, code: definition.code },
      {
        name: definition.name,
        code: definition.code,
        branchId: branches[definition.branch]._id,
        leaderId: usersByEmail.get(definition.leader)._id,
        isActive: true,
        isDemo: true
      },
      { upsert: true, returnDocument: "after", runValidators: true }
    );
    teamsByCode.set(definition.code, team);
  }

  for (const account of accounts) {
    if (!account.teamCode) continue;
    const user = usersByEmail.get(account.email);
    user.teamId = teamsByCode.get(account.teamCode)._id;
    await user.save();
  }

  const superAdmin = usersByEmail.get("superadmin@myconnect.com");
  const employeesByBranch = new Map(branches.map((branch) => [String(branch._id), []]));
  for (const account of accounts.filter((item) => item.role === "EMPLOYEE")) {
    employeesByBranch.get(String(branches[account.branchIndex]._id)).push(usersByEmail.get(account.email));
  }

  const leadNames = [
    "Aditi Sharma", "Rahul Mehta", "Neha Kapoor", "Karan Patel", "Simran Kaur",
    "Aditya Rao", "Pooja Nair", "Riya Shah", "Manav Joshi", "Ishita Das"
  ];
  const companies = ["Northstar Retail", "BluePeak Finance", "UrbanLeaf Foods", "BrightPath Health", "CedarWorks", "Nova Learning"];
  const sources = ["Website", "Referral", "Campaign", "Partner", "Inbound", "Trade Show"];
  const leadStatuses = [
    ...Array(20).fill("Converted"),
    ...Array(10).fill("Follow-up"),
    ...Array(10).fill("New"),
    ...Array(10).fill("Contacted")
  ];
  const demoLeads = [];

  for (let index = 0; index < 50; index += 1) {
    const branchIndex = index % branches.length;
    const branch = branches[branchIndex];
    const employees = employeesByBranch.get(String(branch._id));
    const assignedTo = employees[index % employees.length];
    const status = leadStatuses[index];
    const phone = `+9198765${String(10000 + index).padStart(5, "0")}`;
    const data = {
      customerName: `${leadNames[index % leadNames.length]} ${Math.floor(index / leadNames.length) + 1}`,
      phone,
      email: `prospect${index + 1}@example.test`,
      companyName: companies[index % companies.length],
      location: branch.location,
      source: sources[index % sources.length],
      branchId: branch._id,
      assignedTo: assignedTo._id,
      createdBy: superAdmin._id,
      status,
      priority: index % 5 === 0 ? "High" : index % 3 === 0 ? "Low" : "Medium",
      nextFollowUpAt: status === "Follow-up" ? new Date(Date.now() + (index % 2 ? 86400000 : -86400000)) : null,
      notes: `Demo prospect record ${index + 1}.`,
      interactions: [{ type: "CREATED", summary: "Lead added as seeded demonstration data", actorId: superAdmin._id }],
      isDemo: true
    };
    const lead = await Lead.findOneAndUpdate(
      { branchId: branch._id, phone, isDemo: true },
      { $set: data },
      { upsert: true, returnDocument: "after", runValidators: true }
    );
    demoLeads.push(lead);

    if (status === "Converted") {
      await Customer.findOneAndUpdate(
        { leadId: lead._id },
        {
          $set: {
            name: lead.customerName,
            phone: lead.phone,
            email: lead.email,
            companyName: lead.companyName,
            location: lead.location,
            source: lead.source,
            branchId: lead.branchId,
            ownerId: lead.assignedTo,
            leadId: lead._id,
            isDemo: true
          }
        },
        { upsert: true, returnDocument: "after", runValidators: true }
      );
    }
  }

  const now = Date.now();
  const demoCalls = [];
  for (let index = 0; index < 30; index += 1) {
    const lead = demoLeads[index];
    const employee = await User.findById(lead.assignedTo);
    const startedAt = new Date(now - (index + 1) * 86400000 + (index % 8) * 3600000);
    const connectedAt = new Date(startedAt.getTime() + 5000);
    const endedAt = new Date(connectedAt.getTime() + (45 + (index * 19) % 310) * 1000);
    const outcome = index % 7 === 0 ? "No Answer" : index % 5 === 0 ? "Busy" : "Answered";
    const call = await Call.findOneAndUpdate(
      { seedKey: `demo-call-${index + 1}` },
      {
        $set: {
          direction: index % 3 === 0 ? "INBOUND" : "OUTBOUND",
          phone: lead.phone,
          branchId: lead.branchId,
          employeeId: employee._id,
          leadId: lead._id,
          status: "COMPLETED",
          provider: "DEMO",
          startedAt,
          connectedAt,
          endedAt,
          durationSeconds: Math.floor((endedAt.getTime() - connectedAt.getTime()) / 1000),
          disposition: {
            outcome,
            customerResponse: outcome === "Answered" ? "Discussed product information" : "",
            interest: lead.status === "Interested" ? "Interested" : "Unknown",
            followUpRequired: index % 5 === 0,
            followUpAt: index % 5 === 0 ? new Date(now + 86400000) : null,
            leadStatus: lead.status,
            notes: "Seeded demo call; no real phone call was placed.",
            submittedBy: employee._id,
            submittedAt: endedAt
          },
          dispositionSubmitted: true,
          isDemo: true
        },
        $setOnInsert: { seedKey: `demo-call-${index + 1}` }
      },
      { upsert: true, returnDocument: "after", runValidators: true }
    );
    demoCalls.push(call);

    if (index < 4) {
      await CallRecording.findOneAndUpdate(
        { callId: call._id },
        {
          $setOnInsert: {
            employeeId: employee._id,
            branchId: call.branchId,
            durationSeconds: call.durationSeconds,
            recordedAt: endedAt,
            isSample: true,
            sizeBytes: 0
          }
        },
        { upsert: true, returnDocument: "after", runValidators: true }
      );
    }
  }

  for (let index = 0; index < 12; index += 1) {
    const lead = demoLeads[index + 20];
    const dueAt = new Date(now + (index % 3 === 0 ? -86400000 : (index + 1) * 3600000));
    const followUp = await FollowUp.findOneAndUpdate(
      { seedKey: `demo-followup-${index + 1}` },
      {
        $set: {
          branchId: lead.branchId,
          leadId: lead._id,
          callId: demoCalls[index]?._id || null,
          assignedTo: lead.assignedTo,
          createdBy: superAdmin._id,
          dueAt,
          reminderAt: new Date(dueAt.getTime() - 15 * 60 * 1000),
          note: `Demo follow-up ${index + 1}: reconnect about next steps.`,
          priority: lead.priority,
          status: index % 4 === 0 ? "COMPLETED" : "PENDING",
          completedAt: index % 4 === 0 ? new Date(now - 3600000) : null,
          isDemo: true
        },
        $setOnInsert: { seedKey: `demo-followup-${index + 1}` }
      },
      { upsert: true, returnDocument: "after", runValidators: true }
    );
    if (index < 5) lead.nextFollowUpAt = followUp.dueAt;
    await lead.save();
  }

  await TelephonyConfig.findByIdAndUpdate(
    "organization",
    { $setOnInsert: { incomingNumber: "+1-800-555-0100", outgoingNumber: "+1-800-555-0101", provider: "DEMO", isDemo: true } },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  );
  const employeeCounter = await User.countDocuments({ branchId: branches[0]._id, employeeId: /^MC-MUM-CEN-\d+$/ });
  await Counter.updateOne(
    { _id: `employee:${branches[0]._id}` },
    { $max: { value: employeeCounter } },
    { upsert: true }
  );

  console.log("Demo dataset ready: 3 branches, 4 teams, 15 staff, 50 leads, 20 customers, 30 calls, and 12 follow-ups.");
  await mongoose.disconnect();
}

seed().catch(async (error) => {
  console.error("Demo seed failed:", error.message);
  if (mongoose.connection.readyState) await mongoose.disconnect();
  process.exit(1);
});
