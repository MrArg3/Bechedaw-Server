import { Router } from "express";
import { requireAuth, rateLimit } from "../../middleware/auth.js";
import { asyncHandler, ok } from "../../utils/http.js";
import { publicUser } from "../../utils/security.js";
import { getDB } from "../../config/db.js";
import * as svc from "./auth.service.js";

const r = Router();
const lim = rateLimit(30, 60_000);
r.post("/register", lim, asyncHandler(async (req, res) => ok(res, await svc.register(req.body || {}), 201)));
r.post("/login", lim, asyncHandler(async (req, res) => ok(res, await svc.login(req.body || {}))));
// Provider-less session check: frontend calls this on refresh; a 401 here means
// "not logged in". Network failures are handled by the client without clearing tokens.
r.get("/me", requireAuth, asyncHandler(async (req, res) => ok(res, { user: publicUser(req.user) })));
r.post("/logout", requireAuth, asyncHandler(async (req, res) => ok(res, { loggedOut: true })));
r.patch("/profile", requireAuth, asyncHandler(async (req, res) => ok(res, { user: await svc.updateProfile(req.user._id, req.body || {}) })));
export default r;
