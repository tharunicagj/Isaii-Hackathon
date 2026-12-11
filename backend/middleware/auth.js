import { verifyAccessToken } from "../utils/jwt.js";
import User from "../models/User.js";

export async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const payload = verifyAccessToken(header.slice(7));
    const user = await User.findById(payload.sub);
    if (!user || !user.isActive) {
      return res.status(401).json({ message: "User account is unavailable" });
    }

    req.user = user;
    req.auth = payload;
    next();
  } catch (error) {
    return res.status(401).json({ message: "Invalid or expired session" });
  }
}

export function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ message: "Permission denied" });
    }
    next();
  };
}

export function authorizeBranch(req, res, next) {
  if (req.user.role === "SUPER_ADMIN") {
    return next();
  }

  if (!req.user.branchId) {
    return res.status(403).json({ message: "No branch assigned" });
  }

  const requestedBranchId =
    req.params.branchId ||
    req.query.branchId ||
    req.body?.branchId;

  if (requestedBranchId && String(requestedBranchId) !== String(req.user.branchId)) {
    return res.status(403).json({ message: "Cross-branch access denied" });
  }

  req.branchScope = req.user.branchId;
  next();
}
