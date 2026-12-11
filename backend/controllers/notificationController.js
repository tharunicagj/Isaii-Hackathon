import { param, validationResult } from "express-validator";
import Notification from "../models/Notification.js";

export const notificationIdValidation = [param("notificationId").isMongoId()];

export async function listNotifications(req, res) {
  const notifications = await Notification.find({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  const unreadCount = await Notification.countDocuments({ userId: req.user._id, readAt: null });
  res.json({ notifications, unreadCount });
}

export async function markNotificationRead(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: "Invalid notification ID", errors: errors.array() });
  }
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.notificationId, userId: req.user._id, readAt: null },
    { $set: { readAt: new Date() } },
    { returnDocument: "after" }
  );
  if (!notification) return res.status(404).json({ message: "Unread notification not found" });
  res.json({ notification });
}

export async function markAllNotificationsRead(req, res) {
  await Notification.updateMany(
    { userId: req.user._id, readAt: null },
    { $set: { readAt: new Date() } }
  );
  res.json({ message: "Notifications marked as read" });
}
