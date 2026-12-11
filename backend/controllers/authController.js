import { body, validationResult } from "express-validator";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
import { signAccessToken } from "../utils/jwt.js";

export const loginValidation = [
  body("email").isEmail().normalizeEmail(),
  body("password").isString().isLength({ min: 8 })
];

export const registerValidation = [
  body("name").trim().isLength({ min: 2, max: 100 }),
  body("email").isEmail().normalizeEmail(),
  body("password").isString().isLength({ min: 8, max: 72 }),
  body("confirmPassword").custom((value, { req }) => value === req.body.password)
];

export async function register(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      message: "Please check the registration details",
      errors: errors.array()
    });
  }

  const existingUser = await User.findOne({ email: req.body.email });
  if (existingUser) {
    return res.status(409).json({ message: "An account with this email already exists" });
  }

  const passwordHash = await bcrypt.hash(req.body.password, 12);
  const user = await User.create({
    name: req.body.name,
    email: req.body.email,
    passwordHash,
    role: "EMPLOYEE",
    isActive: true,
    isDemo: false
  });

  res.status(201).json({
    token: signAccessToken(user),
    user: user.toPublicJSON()
  });
}

export async function login(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: "Invalid credentials", errors: errors.array() });
  }

  const user = await User.findOne({ email: req.body.email, isActive: true }).select("+passwordHash");
  if (!user) {
    return res.status(401).json({ message: "Invalid email or password" });
  }

  const validPassword = await user.comparePassword(req.body.password);
  if (!validPassword) {
    return res.status(401).json({ message: "Invalid email or password" });
  }

  user.lastLoginAt = new Date();
  await user.save();

  res.json({
    token: signAccessToken(user),
    user: user.toPublicJSON()
  });
}

export async function getCurrentUser(req, res) {
  res.json({ user: req.user.toPublicJSON() });
}

export function logout(_req, res) {
  res.json({ message: "Logged out successfully" });
}
