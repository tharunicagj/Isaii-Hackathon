import { Router } from "express";
import { validationResult } from "express-validator";
import { exportDailyCalls, getReportSummary, reportQueryValidation } from "../controllers/reportController.js";
import { authenticate, authorizeBranch, authorizeRoles } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();
const reportRoles = ["SUPER_ADMIN", "BRANCH_ADMIN", "TEAM_LEADER", "EMPLOYEE"];
function checkValidation(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ message: "Invalid report query", errors: errors.array() });
  next();
}

router.use(authenticate, authorizeRoles(...reportRoles));
router.get("/summary", reportQueryValidation, checkValidation, authorizeBranch, asyncHandler(getReportSummary));
router.get("/calls.csv", reportQueryValidation, checkValidation, authorizeBranch, asyncHandler(exportDailyCalls));

export default router;
