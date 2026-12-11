import { Router } from "express";
import { getTelephonyConfig, telephonyConfigValidation, updateTelephonyConfig } from "../controllers/telephonyController.js";
import { authenticate, authorizeRoles } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.use(authenticate, authorizeRoles("SUPER_ADMIN"));
router.get("/config", asyncHandler(getTelephonyConfig));
router.put("/config", telephonyConfigValidation, asyncHandler(updateTelephonyConfig));

export default router;
