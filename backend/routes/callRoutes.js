import { Router } from "express";
import {
  answerCall,
  callIdValidation,
  callQueryValidation,
  dispositionValidation,
  finishCall,
  listCalls,
  listPendingDispositions,
  startCallValidation,
  startDemoCall,
  submitDisposition
} from "../controllers/callController.js";
import { authenticate, authorizeBranch, authorizeRoles } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { validationResult } from "express-validator";

const router = Router();
const staffRoles = ["SUPER_ADMIN", "BRANCH_ADMIN", "TEAM_LEADER", "EMPLOYEE"];
const checkValidation = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ message: "Invalid call request", errors: errors.array() });
  next();
};

router.use(authenticate, authorizeRoles(...staffRoles));
router.get("/", callQueryValidation, checkValidation, authorizeBranch, asyncHandler(listCalls));
router.get("/pending-dispositions", asyncHandler(listPendingDispositions));
router.post("/demo/start", startCallValidation, checkValidation, authorizeBranch, asyncHandler(startDemoCall));
router.post("/:callId/answer", callIdValidation, checkValidation, asyncHandler(answerCall));
router.post("/:callId/finish", callIdValidation, checkValidation, asyncHandler(finishCall));
router.post("/:callId/disposition", callIdValidation, dispositionValidation, checkValidation, asyncHandler(submitDisposition));

export default router;
