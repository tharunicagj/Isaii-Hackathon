import mongoose from "mongoose";

const dispositionSchema = new mongoose.Schema(
  {
    outcome: {
      type: String,
      enum: ["Answered", "No Answer", "Busy", "Wrong Number", "Failed"],
      required: true
    },
    customerResponse: { type: String, trim: true, maxlength: 500, default: "" },
    interest: { type: String, enum: ["Interested", "Not Interested", "Unknown"], required: true },
    followUpRequired: { type: Boolean, default: false },
    followUpAt: { type: Date, default: null },
    leadStatus: {
      type: String,
      enum: ["New", "Assigned", "Contacted", "Interested", "Not Interested", "Follow-up", "Converted", "Lost"],
      required: true
    },
    notes: { type: String, trim: true, maxlength: 2000, default: "" },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    submittedAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const callSchema = new mongoose.Schema(
  {
    seedKey: { type: String, unique: true, sparse: true, select: false },
    direction: { type: String, enum: ["INBOUND", "OUTBOUND"], required: true },
    phone: { type: String, required: true, trim: true, maxlength: 24 },
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    leadId: { type: mongoose.Schema.Types.ObjectId, ref: "Lead", default: null, index: true },
    status: { type: String, enum: ["RINGING", "CONNECTED", "COMPLETED"], required: true, index: true },
    provider: { type: String, enum: ["DEMO", "EXOTEL", "PLIVO"], default: "DEMO" },
    startedAt: { type: Date, required: true, default: Date.now },
    connectedAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
    durationSeconds: { type: Number, default: 0, min: 0 },
    disposition: { type: dispositionSchema, default: null },
    dispositionSubmitted: { type: Boolean, default: false, index: true },
    isDemo: { type: Boolean, default: true }
  },
  { timestamps: true }
);

callSchema.index({ branchId: 1, startedAt: -1 });
callSchema.index({ employeeId: 1, startedAt: -1 });

export default mongoose.model("Call", callSchema);
