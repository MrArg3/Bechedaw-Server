import { Router } from "express";
import { ObjectId } from "mongodb";
import { getDB } from "../../config/db.js";
import { requireAuth, requireAdmin } from "../../middleware/auth.js";
import { ApiError, asyncHandler, ok } from "../../utils/http.js";
import { notify } from "../../services/notify.js";

const r = Router();
const col = () => getDB().collection("sellerApplications");
r.post("/", requireAuth, asyncHandler(async (req, res) => {
  const { businessName, businessDescription, nidOrDocument } = req.body || {};
  if (!businessName?.trim()) throw new ApiError(400, "Business name is required");
  if (req.user.role === "seller" && req.user.sellerStatus === "approved") throw new ApiError(409, "You are already an approved seller");
  const pending = await col().findOne({ userId: String(req.user._id), status: "pending" });
  if (pending) throw new ApiError(409, "You already have a pending application");
  const doc = { userId: String(req.user._id), businessName: businessName.trim(), businessDescription: businessDescription || "", nidOrDocument: nidOrDocument || "", status: "pending", reviewedBy: null, reviewedAt: null, createdAt: new Date() };
  const { insertedId } = await col().insertOne(doc);
  await getDB().collection("users").updateOne({ _id: req.user._id }, { $set: { role: "seller", sellerStatus: "pending", businessName: doc.businessName, businessDescription: doc.businessDescription, updatedAt: new Date() } });
  ok(res, { ...doc, id: String(insertedId) }, 201);
}));
r.get("/mine", requireAuth, asyncHandler(async (req, res) => {
  ok(res, await col().find({ userId: String(req.user._id) }).sort({ createdAt: -1 }).toArray());
}));
r.get("/", requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  const q = {}; if (req.query.status) q.status = req.query.status;
  const docs = await col().find(q).sort({ createdAt: -1 }).toArray();
  const ids = [...new Set(docs.map(d => d.userId))].filter(id => ObjectId.isValid(id)).map(id => new ObjectId(id));
  const users = ids.length ? await getDB().collection("users").find({ _id: { $in: ids } }, { projection: { name: 1, email: 1, phone: 1, profileImage: 1 } }).toArray() : [];
  const um = Object.fromEntries(users.map(u => [String(u._id), u]));
  ok(res, docs.map(d => ({ ...d, id: String(d._id), user: um[d.userId] || null })));
}));
r.patch("/:id/review", requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  const { status } = req.body || {};
  if (!["approved", "rejected"].includes(status)) throw new ApiError(400, "status must be approved or rejected");
  const app = await col().findOne({ _id: new ObjectId(req.params.id) });
  if (!app) throw new ApiError(404, "Application not found");
  await col().updateOne({ _id: app._id }, { $set: { status, reviewedBy: String(req.user._id), reviewedAt: new Date() } });
  if (status === "approved") {
    await getDB().collection("users").updateOne({ _id: new ObjectId(app.userId) }, { $set: { role: "seller", sellerStatus: "approved", businessName: app.businessName, businessDescription: app.businessDescription, updatedAt: new Date() } });
  } else {
    await getDB().collection("users").updateOne({ _id: new ObjectId(app.userId) }, { $set: { role: "user", sellerStatus: "rejected", updatedAt: new Date() } });
  }
  await notify(app.userId, status === "approved" ? "Seller application approved" : "Seller application rejected",
    status === "approved" ? "Congratulations! You can now list products for sale." : "Your seller application was not approved. You can re-apply with more details.",
    "seller", "/dashboard/seller");
  ok(res, { status });
}));
export default r;
