import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", default: null, index: true },
    type: {
      type: String,
      enum: ["LEAD_ASSIGNED", "LEAD_REASSIGNED", "FOLLOW_UP_CREATED", "FOLLOW_UP_REMINDER", "FOLLOW_UP_OVERDUE", "CALL_EVENT", "SYSTEM"],
      required: true
    },
    message: { type: String, required: true, maxlength: 300 },
    entityId: { type: mongoose.Schema.Types.ObjectId, default: null },
    readAt: { type: Date, default: null }
  },
  { timestamps: true }
);

notificationSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.model("Notification", notificationSchema);
