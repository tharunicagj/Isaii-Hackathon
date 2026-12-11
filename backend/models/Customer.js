import mongoose from "mongoose";

const customerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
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
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    leadId: { type: mongoose.Schema.Types.ObjectId, ref: "Lead", required: true, unique: true },
    convertedAt: { type: Date, default: Date.now },
    isDemo: { type: Boolean, default: false }
  },
  { timestamps: true }
);

customerSchema.index({ branchId: 1, phone: 1 });
customerSchema.index({ name: "text", phone: "text", email: "text", companyName: "text" });

export default mongoose.model("Customer", customerSchema);
