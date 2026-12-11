import mongoose from "mongoose";

const teamSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 20 },
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
      required: true,
      index: true
    },
    leaderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },
    isActive: { type: Boolean, default: true },
    isDemo: { type: Boolean, default: false }
  },
  { timestamps: true }
);

teamSchema.index({ branchId: 1, code: 1 }, { unique: true });

export default mongoose.model("Team", teamSchema);
