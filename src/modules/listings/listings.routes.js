import { Router } from "express";
import { ObjectId } from "mongodb";
import { getDB } from "../../config/db.js";
import { requireAuth, requireAdmin, requireApprovedSeller, optionalAuth } from "../../middleware/auth.js";
import { ApiError, asyncHandler, ok, paginate, pageMeta, escRe } from "../../utils/http.js";
import { notify } from "../../services/notify.js";

const r = Router();
const col = () => getDB().collection("listings");
const CONDITIONS = ["new", "like-new", "used", "refurbished"];
const PUBLIC_STATUSES = ["approved", "active"];

async function enrich(docs) {
  const sellerIds = [...new Set(docs.map(d => d.sellerId).filter(id => ObjectId.isValid(id)))].map(id => new ObjectId(id));
  const catIds = [...new Set(docs.map(d => d.categoryId).filter(id => ObjectId.isValid(id)))].map(id => new ObjectId(id));
  const [sellers, cats] = await Promise.all([
    sellerIds.length ? getDB().collection("users").find({ _id: { $in: sellerIds } }, { projection: { name: 1, profileImage: 1, businessName: 1 } }).toArray() : [],
    catIds.length ? getDB().collection("categories").find({ _id: { $in: catIds } }).toArray() : [],
  ]);
  const sm = Object.fromEntries(sellers.map(s => [String(s._id), s]));
  const cm = Object.fromEntries(cats.map(c => [String(c._id), c]));
  return docs.map(d => ({
    ...d, id: String(d._id),
    seller: sm[d.sellerId] ? { id: d.sellerId, name: sm[d.sellerId].businessName || sm[d.sellerId].name, profileImage: sm[d.sellerId].profileImage } : null,
    category: cm[d.categoryId] ? { id: d.categoryId, name: cm[d.categoryId].name } : null,
  }));
}
function sortFor(q) {
  switch (q.sort) {
    case "price-asc": return { price: 1 };
    case "price-desc": return { price: -1 };
    case "popular": return { views: -1, createdAt: -1 };
    default: return { createdAt: -1 };
  }
}
function filterFromQuery(req, { publicOnly = true } = {}) {
  const q = {};
  if (publicOnly) q.status = { $in: PUBLIC_STATUSES };
  if (req.query.search) { const rx = new RegExp(escRe(req.query.search), "i"); q.$or = [{ title: rx }, { description: rx }]; }
  if (req.query.category || req.query.categoryId) q.categoryId = req.query.category || req.query.categoryId;
  if (req.query.condition) q.condition = req.query.condition;
  if (req.query.location) q.location = new RegExp(escRe(req.query.location), "i");
  if (req.query.status && !publicOnly) q.status = req.query.status;
  const price = {};
  if (req.query.minPrice !== undefined && req.query.minPrice !== "") price.$gte = Number(req.query.minPrice);
  if (req.query.maxPrice !== undefined && req.query.maxPrice !== "") price.$lte = Number(req.query.maxPrice);
  if (Object.keys(price).length) q.price = price;
  if (req.query.featured === "true") q.isFeatured = true;
  return q;
}
const validateListing = (b, partial = false) => {
  if (!partial || b.title !== undefined) if (!b.title?.trim()) throw new ApiError(400, "Title is required");
  if (!partial || b.price !== undefined) if (!(Number(b.price) > 0)) throw new ApiError(400, "Valid price is required");
  if (b.condition !== undefined && !CONDITIONS.includes(b.condition)) throw new ApiError(400, "Invalid condition");
};

// Public: featured (homepage)
r.get("/featured", asyncHandler(async (req, res) => {
  const docs = await col().find({ status: { $in: PUBLIC_STATUSES }, isFeatured: true }).sort(sortFor(req.query)).limit(8).toArray();
  ok(res, await enrich(docs));
}));
// Public: advanced search (server-side MongoDB query + sort + pagination)
r.get("/", asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req);
  const q = filterFromQuery(req);
  const total = await col().countDocuments(q);
  const docs = await col().find(q).sort(sortFor(req.query)).skip(skip).limit(limit).toArray();
  ok(res, await enrich(docs), 200, pageMeta(total, page, limit));
}));
// Seller: my listings (registered before /:id)
r.get("/mine", requireAuth, asyncHandler(async (req, res) => {
  const docs = await col().find({ sellerId: String(req.user._id) }).sort({ createdAt: -1 }).toArray();
  ok(res, await enrich(docs));
}));
// Admin: all listings
r.get("/admin/all", requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req);
  const q = filterFromQuery(req, { publicOnly: false });
  const total = await col().countDocuments(q);
  const docs = await col().find(q).sort(sortFor(req.query)).skip(skip).limit(limit).toArray();
  ok(res, await enrich(docs), 200, pageMeta(total, page, limit));
}));
// Public detail (increments views; non-approved visible only to owner/admin)
r.get("/:id", optionalAuth, asyncHandler(async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) throw new ApiError(404, "Listing not found");
  const doc = await col().findOne({ _id: new ObjectId(req.params.id) });
  if (!doc) throw new ApiError(404, "Listing not found");
  const visible = PUBLIC_STATUSES.includes(doc.status) || String(req.user?._id) === doc.sellerId || req.user?.role === "admin";
  if (!visible) throw new ApiError(404, "Listing not found");
  if (PUBLIC_STATUSES.includes(doc.status)) await col().updateOne({ _id: doc._id }, { $inc: { views: 1 } });
  ok(res, (await enrich([{ ...doc, views: (doc.views || 0) + 1 }]))[0]);
}));
// Seller create (approved only) → starts as pending
r.post("/", requireAuth, requireApprovedSeller, asyncHandler(async (req, res) => {
  const b = req.body || {}; validateListing(b);
  if (!b.categoryId || !ObjectId.isValid(b.categoryId)) throw new ApiError(400, "Valid category is required");
  const doc = {
    title: b.title.trim(), description: b.description || "", images: Array.isArray(b.images) ? b.images : [],
    price: Number(b.price), categoryId: b.categoryId, condition: b.condition || "used",
    location: b.location || "", sellerId: String(req.user._id),
    status: "pending", isFeatured: false, views: 0, createdAt: new Date(), updatedAt: new Date(),
  };
  const { insertedId } = await col().insertOne(doc);
  ok(res, { ...doc, id: String(insertedId) }, 201);
}));
// Seller edit own
r.put("/:id", requireAuth, requireApprovedSeller, asyncHandler(async (req, res) => {
  const b = req.body || {}; validateListing(b, true);
  const set = { updatedAt: new Date() };
  for (const k of ["title", "description", "images", "categoryId", "condition", "location"]) if (b[k] !== undefined) set[k] = b[k];
  if (b.price !== undefined) set.price = Number(b.price);
  const doc = await col().findOne({ _id: new ObjectId(req.params.id) });
  if (!doc || doc.sellerId !== String(req.user._id)) throw new ApiError(404, "Listing not found");
  if (doc.status === "sold") throw new ApiError(409, "Sold listings cannot be edited");
  await col().updateOne({ _id: doc._id }, { $set: set });
  ok(res, { updated: true });
}));
// Seller delete own (soft: orders keep their snapshot references)
r.delete("/:id", requireAuth, asyncHandler(async (req, res) => {
  const doc = await col().findOne({ _id: new ObjectId(req.params.id) });
  if (!doc) throw new ApiError(404, "Listing not found");
  if (doc.sellerId !== String(req.user._id) && req.user.role !== "admin") throw new ApiError(403, "You can only delete your own listings");
  await col().updateOne({ _id: doc._id }, { $set: { status: "rejected", deletedBy: req.user.role, updatedAt: new Date() } });
  ok(res, { deleted: true });
}));
// Admin moderation
const adminAction = (fn) => asyncHandler(async (req, res) => {
  const doc = await col().findOne({ _id: new ObjectId(req.params.id) });
  if (!doc) throw new ApiError(404, "Listing not found");
  await fn(doc);
  ok(res, { updated: true });
});
r.patch("/:id/approve", requireAuth, requireAdmin, adminAction(async (doc) => {
  await col().updateOne({ _id: doc._id }, { $set: { status: "approved", updatedAt: new Date() } });
  await notify(doc.sellerId, "Listing approved", `Your listing "${doc.title}" is now live.`, "listing", "/dashboard/seller/listings");
}));
r.patch("/:id/reject", requireAuth, requireAdmin, adminAction(async (doc) => {
  await col().updateOne({ _id: doc._id }, { $set: { status: "rejected", updatedAt: new Date() } });
  await notify(doc.sellerId, "Listing not approved", `Your listing "${doc.title}" was not approved.`, "listing", "/dashboard/seller/listings");
}));
r.patch("/:id/feature", requireAuth, requireAdmin, adminAction(async (doc) => {
  await col().updateOne({ _id: doc._id }, { $set: { isFeatured: !doc.isFeatured, updatedAt: new Date() } });
}));
export { enrich, PUBLIC_STATUSES };
export default r;
