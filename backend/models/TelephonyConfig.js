import mongoose from "mongoose";

const telephonyConfigSchema = new mongoose.Schema(
  {
    _id: { type: String, default: "organization" },
    provider: { type: String, enum: ["DEMO", "EXOTEL", "PLIVO"], default: "DEMO" },
    incomingNumber: { type: String, required: true, default: "+1-800-555-0100" },
    outgoingNumber: { type: String, required: true, default: "+1-800-555-0101" },
    isDemo: { type: Boolean, default: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
  },
  { timestamps: true }
);

export default mongoose.model("TelephonyConfig", telephonyConfigSchema);
