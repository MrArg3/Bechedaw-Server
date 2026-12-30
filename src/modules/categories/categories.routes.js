import { Router } from "express";
import { ObjectId } from "mongodb";
import { getDB } from "../../config/db.js";
import { requireAuth, requireAdmin } from "../../middleware/auth.js";
import { ApiError, asyncHandler, ok } from "../../utils/http.js";

const r = Router();
const col = () => getDB().collection("categories");
r.get("/", asyncHandler(async (req, res) => {
  const docs = await col().find({ isActive: { $ne: false } }).sort({ name: 1 }).toArray();
  // attach live listing counts via aggregation-friendly count
  const counts = await getDB().collection("listings").aggregate([
    { $match: { status: { $in: ["approved", "active"] } } },
    { $group: { _id: "$categoryId", count: { $sum: 1 } } },
  ]).toArray();
  const map = Object.fromEntries(counts.map(c => [String(c._id), c.count]));
  ok(res, docs.map(d => ({ ...d, id: String(d._id), listingCount: map[String(d._id)] || 0 })));
}));
r.post("/", requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  const { name, description = "", image = "", isActive = true } = req.body || {};
  if (!name?.trim()) throw new ApiError(400, "Category name is required");
  const doc = { name: name.trim(), description, image, isActive: !!isActive, createdAt: new Date(), updatedAt: new Date() };
  const { insertedId } = await col().insertOne(doc);
  ok(res, { ...doc, id: String(insertedId) }, 201);
}));
r.put("/:id", requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  const { name, description, image, isActive } = req.body || {};
  const set = { updatedAt: new Date() };
  if (name !== undefined) set.name = name; if (description !== undefined) set.description = description;
  if (image !== undefined) set.image = image; if (isActive !== undefined) set.isActive = !!isActive;
  await col().updateOne({ _id: new ObjectId(req.params.id) }, { $set: set });
  ok(res, { updated: true });
}));
r.delete("/:id", requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  const referenced = await getDB().collection("listings").countDocuments({ categoryId: req.params.id });
  if (referenced > 0) throw new ApiError(409, `Category is used by ${referenced} listing(s); reassign or remove those listings first`);
  await col().deleteOne({ _id: new ObjectId(req.params.id) });
  ok(res, { deleted: true });
}));
export default r;
