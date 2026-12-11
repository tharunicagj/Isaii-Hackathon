import FollowUp from "../models/FollowUp.js";
import { createNotification } from "../services/notificationService.js";

async function emitDueReminders(io) {
  const now = new Date();
  const upcoming = await FollowUp.find({
    status: "PENDING",
    dueAt: { $gte: now },
    reminderAt: { $lte: now },
    reminderSentAt: null
  }).limit(100);

  for (const followUp of upcoming) {
    const result = await FollowUp.updateOne(
      { _id: followUp._id, status: "PENDING", reminderSentAt: null },
      { $set: { reminderSentAt: now } }
    );
    if (result.modifiedCount) {
      io.to(`user:${followUp.assignedTo}`).emit("followup:reminder", {
        followUpId: followUp._id,
        dueAt: followUp.dueAt
      });
      await createNotification({
        io,
        userId: followUp.assignedTo,
        branchId: followUp.branchId,
        type: "FOLLOW_UP_REMINDER",
        message: "A follow-up is due soon",
        entityId: followUp._id
      });
    }
  }

  const overdue = await FollowUp.find({
    status: "PENDING",
    dueAt: { $lt: now },
    overdueNotifiedAt: null
  }).limit(100);
  for (const followUp of overdue) {
    const result = await FollowUp.updateOne(
      { _id: followUp._id, status: "PENDING", overdueNotifiedAt: null },
      { $set: { overdueNotifiedAt: now } }
    );
    if (result.modifiedCount) {
      io.to(`user:${followUp.assignedTo}`).emit("followup:overdue", {
        followUpId: followUp._id,
        dueAt: followUp.dueAt
      });
      await createNotification({
        io,
        userId: followUp.assignedTo,
        branchId: followUp.branchId,
        type: "FOLLOW_UP_OVERDUE",
        message: "A follow-up is overdue",
        entityId: followUp._id
      });
    }
  }
}

export function startFollowUpReminders(io) {
  const timer = setInterval(() => {
    emitDueReminders(io).catch((error) => {
      console.error("Failed to deliver follow-up reminders:", error.message);
    });
  }, 60_000);
  timer.unref();
  emitDueReminders(io).catch((error) => {
    console.error("Failed to deliver follow-up reminders:", error.message);
  });
  return timer;
}
