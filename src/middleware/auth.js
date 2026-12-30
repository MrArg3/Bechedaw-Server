import { ObjectId } from "mongodb";
import { verifyToken } from "../utils/security.js";
import { ApiError, asyncHandler } from "../utils/http.js";
import { getDB } from "../config/db.js";

// Verifies the actual signed JWT, then loads the fresh user record (role/ban state
// is never taken from the unverified/resident token alone).
export const requireAuth = asyncHandler(async (req, res, next) => {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : req.headers["x-auth-token"];
  if (!token) throw new ApiError(401, "Authentication required");
  let payload;
  try { payload = await verifyToken(token); }
  catch { throw new ApiError(401, "Invalid or expired token"); }
  const id = payload.sub || payload.userId;
  if (!id || !ObjectId.isValid(id)) throw new ApiError(401, "Invalid token payload");
  const user = await getDB().collection("users").findOne({ _id: new ObjectId(id) });
  if (!user) throw new ApiError(401, "User not found");
  if (user.isBanned) throw new ApiError(403, "This account has been banned");
  req.user = user;
  next();
});
export const optionalAuth = async (req, res, next) => {
  try { await requireAuth(req, res, () => {}); if (!req.user && req.headers.authorization) return; } catch { /* anonymous */ }
  next();
};
export const requireRole = (...roles) => (req, res, next) =>
  req.user && roles.includes(req.user.role) ? next() : next(new ApiError(403, "You do not have permission to perform this action"));
export const requireAdmin = requireRole("admin");
export const requireApprovedSeller = (req, res, next) =>
  (req.user?.role === "seller" && req.user?.sellerStatus === "approved")
    ? next() : next(new ApiError(403, "Only approved sellers can perform this action"));

// Simple in-memory rate limiter for sensitive endpoints (auth, AI).
export const rateLimit = (max = 20, windowMs = 60_000) => {
  const hits = new Map();
  return (req, res, next) => {
    const key = req.ip + ":" + req.baseUrl + req.path;
    const now = Date.now();
    const arr = (hits.get(key) || []).filter(t => now - t < windowMs);
    if (arr.length >= max) return res.status(429).json({ success: false, message: "Too many requests, please try again shortly" });
    arr.push(now); hits.set(key, arr); next();
  };
};
