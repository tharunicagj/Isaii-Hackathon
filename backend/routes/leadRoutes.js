import { Router } from "express";
import { body, query, validationResult } from "express-validator";
import multer from "multer";
import {
  addLeadNote,
  archiveLead,
  assignLead,
  assignableUsers,
  convertLead,
  createLead,
  exportLeads,
  getLead,
  importLeads,
  leadAssignValidation,
  leadCreateValidation,
  leadIdValidation,
  leadNoteValidation,
  leadQueryValidation,
  leadUpdateValidation,
  listCustomers,
  listLeads,
  updateLead
} from "../controllers/leadController.js";
import { authenticate, authorizeBranch, authorizeRoles } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();
const staffRoles = ["SUPER_ADMIN", "BRANCH_ADMIN", "TEAM_LEADER", "EMPLOYEE"];
const managers = ["SUPER_ADMIN", "BRANCH_ADMIN"];
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const extension = file.originalname.toLowerCase().split(".").pop();
    if (!["csv", "xlsx", "xls"].includes(extension)) {
      callback(new Error("Only CSV and Excel files are accepted"));
      return;
    }
    callback(null, true);
  }
});

function handleUpload(req, res, next) {
  upload.single("file")(req, res, (error) => {
    if (!error) return next();
    const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    res.status(status).json({ message: error.message });
  });
}

function checkValidation(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: "Invalid CRM request", errors: errors.array() });
  }
  next();
}

router.use(authenticate, authorizeRoles(...staffRoles));

router.get("/", leadQueryValidation, checkValidation, authorizeBranch, asyncHandler(listLeads));
router.get("/customers", leadQueryValidation, checkValidation, authorizeBranch, asyncHandler(listCustomers));
router.get("/assignable-users", authorizeRoles("SUPER_ADMIN", "BRANCH_ADMIN", "TEAM_LEADER"), leadQueryValidation, checkValidation, authorizeBranch, asyncHandler(assignableUsers));
router.get("/export", leadQueryValidation, checkValidation, authorizeBranch, asyncHandler(exportLeads));
router.post(
  "/import",
  authorizeRoles(...managers),
  handleUpload,
  [body("branchId").optional({ checkFalsy: true }).isMongoId(), query("branchId").optional().isMongoId()],
  checkValidation,
  authorizeBranch,
  asyncHandler(importLeads)
);
router.post("/", leadCreateValidation, checkValidation, authorizeBranch, asyncHandler(createLead));
router.get("/:leadId", leadIdValidation, checkValidation, asyncHandler(getLead));
router.put("/:leadId", leadIdValidation, leadUpdateValidation, checkValidation, asyncHandler(updateLead));
router.patch("/:leadId/assignment", authorizeRoles("SUPER_ADMIN", "BRANCH_ADMIN", "TEAM_LEADER"), leadIdValidation, leadAssignValidation, checkValidation, asyncHandler(assignLead));
router.post("/:leadId/interactions", leadIdValidation, leadNoteValidation, checkValidation, asyncHandler(addLeadNote));
router.post("/:leadId/convert", leadIdValidation, checkValidation, asyncHandler(convertLead));
router.delete("/:leadId", authorizeRoles(...managers), leadIdValidation, checkValidation, asyncHandler(archiveLead));

export default router;
