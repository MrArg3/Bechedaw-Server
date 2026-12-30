import { Router } from "express";
import { ObjectId } from "mongodb";
import { getDB } from "../../config/db.js";
import { requireAuth, requireAdmin } from "../../middleware/auth.js";
import { ApiError, asyncHandler, ok } from "../../utils/http.js";

const r = Router();
const col = () => getDB().collection("reviews");
r.get("/", asyncHandler(async (req, res) => {
  const q = {};
  if (req.query.sellerId) q.sellerId = req.query.sellerId;
  if (req.query.listingId) q.listingId = req.query.listingId;
  const docs = await col().find(q).sort({ createdAt: -1 }).limit(50).toArray();
  const ids = [...new Set(docs.map(d => d.reviewerId))].filter(id => ObjectId.isValid(id)).map(id => new ObjectId(id));
  const users = ids.length ? await getDB().collection("users").find({ _id: { $in: ids } }, { projection: { name: 1, profileImage: 1 } }).toArray() : [];
  const um = Object.fromEntries(users.map(u => [String(u._id), u]));
  ok(res, docs.map(d => ({ ...d, id: String(d._id), reviewer: um[d.reviewerId] || null })));
}));
r.get("/mine", requireAuth, asyncHandler(async (req, res) => {
  ok(res, await col().find({ reviewerId: String(req.user._id) }).sort({ createdAt: -1 }).toArray());
}));
r.post("/", requireAuth, asyncHandler(async (req, res) => {
  const { orderId, rating, comment = "" } = req.body || {};
  const rVal = Number(rating);
  if (!(rVal >= 1 && rVal <= 5)) throw new ApiError(400, "Rating must be between 1 and 5");
  if (!ObjectId.isValid(orderId)) throw new ApiError(400, "orderId is required");
  const order = await getDB().collection("orders").findOne({ _id: new ObjectId(orderId) });
  if (!order || order.buyerId !== String(req.user._id)) throw new ApiError(403, "You can only review your own orders");
  if (order.status !== "delivered") throw new ApiError(409, "You can review only after delivery");
  if (await col().findOne({ orderId })) throw new ApiError(409, "This order has already been reviewed");
  const doc = { orderId, reviewerId: String(req.user._id), sellerId: order.sellerId, listingId: order.listingId, rating: rVal, comment, createdAt: new Date() };
  try { const { insertedId } = await col().insertOne(doc); ok(res, { ...doc, id: String(insertedId) }, 201); }
  catch (e) { if (e.code === 11000) throw new ApiError(409, "This order has already been reviewed"); throw e; }
}));
r.delete("/:id", requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  await col().deleteOne({ _id: new ObjectId(req.params.id) });
  ok(res, { deleted: true });
}));
export default r;
