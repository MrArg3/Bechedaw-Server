import { Router } from "express";
import { ObjectId } from "mongodb";
import { getDB } from "../../config/db.js";
import { requireAuth } from "../../middleware/auth.js";
import { asyncHandler, ok } from "../../utils/http.js";
const r = Router();
const col = () => getDB().collection("notifications");
r.get("/", requireAuth, asyncHandler(async (req, res) => {
  const docs = await col().find({ userId: String(req.user._id) }).sort({ createdAt: -1 }).limit(50).toArray();
  ok(res, docs.map(d => ({ ...d, id: String(d._id) })));
}));
r.patch("/read-all", requireAuth, asyncHandler(async (req, res) => {
  await col().updateMany({ userId: String(req.user._id) }, { $set: { isRead: true } });
  ok(res, { updated: true });
}));
r.patch("/:id/read", requireAuth, asyncHandler(async (req, res) => {
  await col().updateOne({ _id: new ObjectId(req.params.id), userId: String(req.user._id) }, { $set: { isRead: true } });
  ok(res, { updated: true });
}));
export default r;
