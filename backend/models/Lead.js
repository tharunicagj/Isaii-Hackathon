import mongoose from "mongoose";

const interactionSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["CREATED", "UPDATED", "STATUS_CHANGED", "ASSIGNED", "NOTE", "CONVERTED", "CALL"],
      required: true
    },
    summary: { type: String, required: true, maxlength: 1000 },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    createdAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const leadSchema = new mongoose.Schema(
  {
    customerName: { type: String, required: true, trim: true, maxlength: 150 },
    phone: { type: String, required: true, trim: true, maxlength: 24 },
    email: { type: String, trim: true, lowercase: true, maxlength: 254, default: "" },
    companyName: { type: String, trim: true, maxlength: 150, default: "" },
    location: { type: String, trim: true, maxlength: 200, default: "" },
    source: { type: String, trim: true, maxlength: 80, default: "Other" },
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
      required: true,
      index: true
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    status: {
      type: String,
      enum: ["New", "Assigned", "Contacted", "Interested", "Not Interested", "Follow-up", "Converted", "Lost"],
      default: "New",
      index: true
    },
    priority: { type: String, enum: ["Low", "Medium", "High"], default: "Medium" },
    nextFollowUpAt: { type: Date, default: null },
    notes: { type: String, maxlength: 5000, default: "" },
    interactions: { type: [interactionSchema], default: [] },
    isArchived: { type: Boolean, default: false, index: true },
    isDemo: { type: Boolean, default: false }
  },
  { timestamps: true }
);

leadSchema.index({ branchId: 1, status: 1, createdAt: -1 });
leadSchema.index({ branchId: 1, assignedTo: 1, createdAt: -1 });
leadSchema.index({ branchId: 1, phone: 1 });
leadSchema.index({ customerName: "text", phone: "text", email: "text", companyName: "text" });

export default mongoose.model("Lead", leadSchema);
