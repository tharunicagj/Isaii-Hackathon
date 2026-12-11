import { Router } from "express";
import { validationResult } from "express-validator";
import {
  cancelFollowUp,
  completeFollowUp,
  createFollowUp,
  followUpCreateValidation,
  followUpIdValidation,
  followUpQueryValidation,
  followUpUpdateValidation,
  listFollowUps,
  updateFollowUp
} from "../controllers/followUpController.js";
import { authenticate, authorizeBranch, authorizeRoles } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();
const staffRoles = ["SUPER_ADMIN", "BRANCH_ADMIN", "TEAM_LEADER", "EMPLOYEE"];
const checkValidation = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ message: "Invalid follow-up request", errors: errors.array() });
  next();
};

router.use(authenticate, authorizeRoles(...staffRoles));
router.get("/", followUpQueryValidation, checkValidation, authorizeBranch, asyncHandler(listFollowUps));
router.post("/", followUpCreateValidation, checkValidation, authorizeBranch, asyncHandler(createFollowUp));
router.put("/:followUpId", followUpIdValidation, followUpUpdateValidation, checkValidation, asyncHandler(updateFollowUp));
router.patch("/:followUpId/complete", followUpIdValidation, checkValidation, asyncHandler(completeFollowUp));
router.delete("/:followUpId", followUpIdValidation, checkValidation, asyncHandler(cancelFollowUp));

export default router;
