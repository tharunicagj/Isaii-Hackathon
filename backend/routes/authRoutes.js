import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import { getCurrentUser, login, loginValidation, logout, register, registerValidation } from "../controllers/authController.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.post("/login", loginValidation, asyncHandler(login));
router.post("/register", registerValidation, asyncHandler(register));
router.get("/me", authenticate, asyncHandler(getCurrentUser));
router.post("/logout", authenticate, asyncHandler(logout));

export default router;
