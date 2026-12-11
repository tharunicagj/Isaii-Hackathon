import FollowUp from "../models/FollowUp.js";
import { createNotification } from "./notificationService.js";

export async function createCallFollowUp({ call, lead, actorId, dueAt, note, io }) {
  const dueDate = new Date(dueAt);
  const followUp = await FollowUp.create({
    branchId: call.branchId,
    leadId: lead?._id || call.leadId,
    callId: call._id,
    assignedTo: lead?.assignedTo || call.employeeId,
    createdBy: actorId,
    dueAt: dueDate,
    reminderAt: new Date(dueDate.getTime() - 15 * 60 * 1000),
    note,
    priority: lead?.priority || "Medium",
    isDemo: call.isDemo
  });
  io?.to(`user:${followUp.assignedTo}`).emit("followup:created", {
    followUpId: followUp._id,
    leadId: followUp.leadId,
    dueAt: followUp.dueAt
  });
  await createNotification({
    io,
    userId: followUp.assignedTo,
    branchId: followUp.branchId,
    type: "FOLLOW_UP_CREATED",
    message: "A new follow-up has been assigned to you",
    entityId: followUp._id
  });
  return followUp;
}
