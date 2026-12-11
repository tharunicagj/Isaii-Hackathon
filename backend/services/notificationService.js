import Notification from "../models/Notification.js";

export async function createNotification({ io, userId, branchId = null, type, message, entityId = null }) {
  const notification = await Notification.create({ userId, branchId, type, message, entityId });
  io?.to(`user:${userId}`).emit("notification", {
    id: notification._id,
    type: notification.type,
    message: notification.message,
    entityId: notification.entityId,
    createdAt: notification.createdAt
  });
  return notification;
}
