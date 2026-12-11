import { Router } from "express";
import multer from "multer";
import { validationResult } from "express-validator";
import {
  addSampleRecordingMetadata,
  listRecordings,
  playbackRecording,
  recordingCallQueryValidation,
  recordingIdValidation,
  recordingListValidation,
  sampleCallValidation,
  uploadRecording
} from "../controllers/recordingController.js";
import { authenticate, authorizeBranch, authorizeRoles } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const extension = file.originalname.toLowerCase().split(".").pop();
    const allowed = ["mp3", "wav", "ogg", "m4a", "webm"];
    if (!allowed.includes(extension) || !file.mimetype.startsWith("audio/")) {
      callback(new Error("Only MP3, WAV, OGG, M4A, or WebM audio files are accepted"));
      return;
    }
    callback(null, true);
  }
});
const checkValidation = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ message: "Invalid recording request", errors: errors.array() });
  next();
};
const managers = ["SUPER_ADMIN", "BRANCH_ADMIN"];

function handleUpload(req, res, next) {
  upload.single("file")(req, res, (error) => {
    if (!error) return next();
    const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    res.status(status).json({ message: error.message });
  });
}

router.use(authenticate, authorizeRoles(...managers));
router.get("/", recordingListValidation, checkValidation, authorizeBranch, asyncHandler(listRecordings));
router.post("/sample-metadata", sampleCallValidation, checkValidation, authorizeBranch, asyncHandler(addSampleRecordingMetadata));
router.post("/:callId/upload", handleUpload, recordingCallQueryValidation, checkValidation, authorizeBranch, asyncHandler(uploadRecording));
router.get("/:recordingId/playback", recordingIdValidation, checkValidation, asyncHandler(playbackRecording));

export default router;
