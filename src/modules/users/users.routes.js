import { Router } from "express";
import { ObjectId } from "mongodb";
import { getDB } from "../../config/db.js";
import { requireAuth, requireAdmin } from "../../middleware/auth.js";
import { ApiError, asyncHandler, ok, paginate, pageMeta, escRe } from "../../utils/http.js";
import { publicUser } from "../../utils/security.js";
import { notify } from "../../services/notify.js";

const r = Router();
const users = () => getDB().collection("users");
const listings = () => getDB().collection("listings");

// ---- Wishlist (any authenticated user) ----
r.get("/wishlist", requireAuth, asyncHandler(async (req, res) => {
  const ids = (req.user.wishlist || []).filter(id => ObjectId.isValid(id)).map(id => new ObjectId(id));
  const items = ids.length ? await listings().find({ _id: { $in: ids } }).toArray() : [];
  ok(res, items.map(i => ({ ...i, id: String(i._id) })));
}));
r.post("/wishlist/:listingId", requireAuth, asyncHandler(async (req, res) => {
  const { listingId } = req.params;
  if (!ObjectId.isValid(listingId)) throw new ApiError(400, "Invalid listing id");
  if (!await listings().findOne({ _id: new ObjectId(listingId) })) throw new ApiError(404, "Listing not found");
  await users().updateOne({ _id: req.user._id }, { $addToSet: { wishlist: listingId } });
  ok(res, { wishlist: [...new Set([...(req.user.wishlist || []), listingId])] });
}));
r.delete("/wishlist/:listingId", requireAuth, asyncHandler(async (req, res) => {
  await users().updateOne({ _id: req.user._id }, { $pull: { wishlist: req.params.listingId } });
  ok(res, { removed: true });
}));

// ---- Admin: user management ----
r.get("/", requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req);
  const q = {};
  if (req.query.search) { const rx = new RegExp(escRe(req.query.search), "i"); q.$or = [{ name: rx }, { email: rx }]; }
  if (req.query.role) q.role = req.query.role;
  if (req.query.sellerStatus) q.sellerStatus = req.query.sellerStatus;
  const total = await users().countDocuments(q);
  const docs = await users().find(q, { projection: { passwordHash: 0 } }).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray();
  ok(res, docs.map(publicUser), 200, pageMeta(total, page, limit));
}));
r.get("/:id", requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) throw new ApiError(400, "Invalid id");
  const u = await users().findOne({ _id: new ObjectId(req.params.id) }, { projection: { passwordHash: 0 } });
  if (!u) throw new ApiError(404, "User not found");
  ok(res, publicUser(u));
}));
r.patch("/:id/ban", requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  if (String(req.user._id) === req.params.id) throw new ApiError(400, "You cannot ban yourself");
  const { isBanned } = req.body || {};
  await users().updateOne({ _id: new ObjectId(req.params.id) }, { $set: { isBanned: !!isBanned, updatedAt: new Date() } });
  await notify(req.params.id, isBanned ? "Account suspended" : "Account restored", isBanned ? "Your account has been suspended by an administrator." : "Your account has been restored.", "account");
  ok(res, { isBanned: !!isBanned });
}));
r.patch("/:id/promote-seller", requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  await users().updateOne({ _id: new ObjectId(req.params.id) }, { $set: { role: "seller", sellerStatus: "approved", updatedAt: new Date() } });
  ok(res, { promoted: true });
}));
export default r;
