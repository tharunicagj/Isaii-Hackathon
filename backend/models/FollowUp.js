import mongoose from "mongoose";

const followUpSchema = new mongoose.Schema(
  {
    seedKey: { type: String, unique: true, sparse: true, select: false },
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    leadId: { type: mongoose.Schema.Types.ObjectId, ref: "Lead", default: null, index: true },
    callId: { type: mongoose.Schema.Types.ObjectId, ref: "Call", default: null },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    dueAt: { type: Date, required: true, index: true },
    note: { type: String, required: true, trim: true, maxlength: 1000 },
    priority: { type: String, enum: ["Low", "Medium", "High"], default: "Medium" },
    status: { type: String, enum: ["PENDING", "COMPLETED", "CANCELLED"], default: "PENDING", index: true },
    completedAt: { type: Date, default: null },
    reminderAt: { type: Date, default: null },
    reminderSentAt: { type: Date, default: null },
    overdueNotifiedAt: { type: Date, default: null },
    isDemo: { type: Boolean, default: false }
  },
  { timestamps: true }
);

followUpSchema.index({ status: 1, dueAt: 1 });
followUpSchema.index({ branchId: 1, dueAt: 1, status: 1 });

export default mongoose.model("FollowUp", followUpSchema);
