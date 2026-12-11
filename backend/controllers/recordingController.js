import { randomUUID } from "node:crypto";
import { mkdir, unlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { body, param, query, validationResult } from "express-validator";
import { writeFile } from "node:fs/promises";
import Call from "../models/Call.js";
import CallRecording from "../models/CallRecording.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const storageDirectory = path.resolve(process.env.RECORDINGS_DIR || path.join(here, "..", "uploads", "recordings"));

export const recordingIdValidation = [param("recordingId").isMongoId()];
export const recordingCallQueryValidation = [param("callId").isMongoId()];
export const sampleCallValidation = [body("callId").isMongoId()];
export const recordingListValidation = [query("branchId").optional().isMongoId()];

function validationFailed(req, res) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return false;
  res.status(400).json({ message: "Invalid recording request", errors: errors.array() });
  return true;
}

function serializeRecording(recording) {
  return {
    id: recording._id,
    callId: recording.callId?._id || recording.callId,
    employee: recording.employeeId?.name
      ? { id: recording.employeeId._id, name: recording.employeeId.name, employeeId: recording.employeeId.employeeId }
      : recording.employeeId,
    branch: recording.branchId?.name
      ? { id: recording.branchId._id, name: recording.branchId.name, code: recording.branchId.code }
      : recording.branchId,
    durationSeconds: recording.durationSeconds,
    recordedAt: recording.recordedAt,
    sizeBytes: recording.sizeBytes,
    isSample: recording.isSample,
    hasAudio: Boolean(recording.sizeBytes),
    createdAt: recording.createdAt
  };
}

export async function listRecordings(req, res) {
  if (validationFailed(req, res)) return;
  const filter = {};
  if (req.user.role !== "SUPER_ADMIN") filter.branchId = req.user.branchId;
  else if (req.query.branchId) filter.branchId = req.query.branchId;
  const recordings = await CallRecording.find(filter)
    .populate("callId", "direction phone status")
    .populate("employeeId", "name employeeId")
    .populate("branchId", "name code")
    .sort({ recordedAt: -1 })
    .limit(100);
  res.json({ recordings: recordings.map(serializeRecording) });
}

async function findCallForAdmin(req, res, callId = req.params.callId) {
  const filter = { _id: callId, status: "COMPLETED" };
  if (req.user.role !== "SUPER_ADMIN") filter.branchId = req.user.branchId;
  const call = await Call.findOne(filter);
  if (!call) {
    res.status(404).json({ message: "Completed call not found in your branch scope" });
    return null;
  }
  return call;
}

export async function addSampleRecordingMetadata(req, res) {
  if (validationFailed(req, res)) return;
  const call = await findCallForAdmin(req, res, req.body.callId);
  if (!call) return;
  const existing = await CallRecording.findOne({ callId: call._id });
  if (existing) return res.status(409).json({ message: "Recording metadata already exists for this call" });
  const recording = await CallRecording.create({
    callId: call._id,
    employeeId: call.employeeId,
    branchId: call.branchId,
    durationSeconds: call.durationSeconds,
    recordedAt: call.endedAt || call.startedAt,
    isSample: true
  });
  res.status(201).json({ recording: serializeRecording(recording) });
}

export async function uploadRecording(req, res) {
  if (validationFailed(req, res)) return;
  const call = await findCallForAdmin(req, res);
  if (!call) return;
  if (!req.file) return res.status(400).json({ message: "Select an audio recording file" });

  await mkdir(storageDirectory, { recursive: true });
  const extension = path.extname(req.file.originalname).toLowerCase();
  const storageKey = `${randomUUID()}${extension}`;
  const filePath = path.join(storageDirectory, storageKey);
  const contentType = req.file.mimetype;
  try {
    await writeFile(filePath, req.file.buffer, { flag: "wx" });
    const recording = await CallRecording.create({
      callId: call._id,
      employeeId: call.employeeId,
      branchId: call.branchId,
      durationSeconds: call.durationSeconds,
      recordedAt: call.endedAt || call.startedAt,
      storageKey,
      contentType,
      sizeBytes: req.file.size,
      isSample: false
    });
    res.status(201).json({ recording: serializeRecording(recording) });
  } catch (error) {
    await unlink(filePath).catch((cleanupError) => {
      if (cleanupError.code !== "ENOENT") console.error("Could not remove incomplete recording:", cleanupError.message);
    });
    if (error.code === 11000) return res.status(409).json({ message: "Recording metadata already exists for this call" });
    throw error;
  }
}

export async function playbackRecording(req, res) {
  if (validationFailed(req, res)) return;
  const filter = { _id: req.params.recordingId };
  if (req.user.role !== "SUPER_ADMIN") filter.branchId = req.user.branchId;
  const recording = await CallRecording.findOne(filter).select("+storageKey");
  if (!recording) return res.status(404).json({ message: "Recording not found in your branch scope" });
  if (!recording.storageKey || recording.isSample) {
    return res.status(409).json({ message: "This is sample metadata only; no audio file is stored" });
  }

  const resolvedPath = path.resolve(storageDirectory, recording.storageKey);
  if (!resolvedPath.startsWith(`${storageDirectory}${path.sep}`)) {
    return res.status(500).json({ message: "Recording storage reference is invalid" });
  }
  res.setHeader("Content-Type", recording.contentType || "application/octet-stream");
  res.setHeader("Content-Disposition", `inline; filename="call-${recording.callId}.audio"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.sendFile(resolvedPath, (error) => {
    if (error && !res.headersSent) res.status(error.statusCode || 500).json({ message: "Unable to stream recording" });
  });
}
