import mongoose from "mongoose";

const branchSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, trim: true, unique: true, uppercase: true },
    location: { type: String, required: true, trim: true },
    contact: { type: String, trim: true },
    status: { type: String, enum: ["ACTIVE", "INACTIVE"], default: "ACTIVE" },
    isDemo: { type: Boolean, default: false }
  },
  { timestamps: true }
);

export default mongoose.model("Branch", branchSchema);
