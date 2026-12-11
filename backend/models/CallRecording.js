import mongoose from "mongoose";

const callRecordingSchema = new mongoose.Schema(
  {
    callId: { type: mongoose.Schema.Types.ObjectId, ref: "Call", required: true, unique: true },
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    durationSeconds: { type: Number, min: 0, default: 0 },
    recordedAt: { type: Date, required: true },
    storageKey: { type: String, select: false, default: null },
    contentType: { type: String, default: null },
    sizeBytes: { type: Number, default: 0 },
    isSample: { type: Boolean, default: false }
  },
  { timestamps: true }
);

callRecordingSchema.index({ branchId: 1, recordedAt: -1 });

export default mongoose.model("CallRecording", callRecordingSchema);
