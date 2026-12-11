import { Router } from "express";
import { authenticate, authorizeBranch, authorizeRoles } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  branchValidation,
  createBranch,
  deleteBranch,
  getBranch,
  listBranches,
  updateBranch
} from "../controllers/branchController.js";

const router = Router();

router.use(authenticate);
router.get("/", asyncHandler(listBranches));
router.get("/:branchId", authorizeBranch, asyncHandler(getBranch));
router.post("/", authorizeRoles("SUPER_ADMIN"), branchValidation, asyncHandler(createBranch));
router.put("/:branchId", authorizeRoles("SUPER_ADMIN"), authorizeBranch, branchValidation, asyncHandler(updateBranch));
router.delete("/:branchId", authorizeRoles("SUPER_ADMIN"), authorizeBranch, asyncHandler(deleteBranch));

export default router;
