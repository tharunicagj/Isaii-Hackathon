import { verifyAccessToken } from "../utils/jwt.js";
import User from "../models/User.js";

export function setupSocket(io) {
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error("Authentication required"));
      const payload = verifyAccessToken(token);
      const user = await User.findById(payload.sub);
      if (!user || !user.isActive) return next(new Error("User account is unavailable"));
      socket.data.user = user;
      next();
    } catch {
      next(new Error("Invalid or expired session"));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.data.user;
    socket.join(`user:${user._id}`);
    if (user.branchId) socket.join(`branch:${user.branchId}`);
    if (user.teamId) socket.join(`team:${user.teamId}`);
  });
}
