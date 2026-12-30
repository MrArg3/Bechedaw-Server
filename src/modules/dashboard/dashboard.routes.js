import { Router } from "express";
import { ObjectId } from "mongodb";
import { getDB } from "../../config/db.js";
import { requireAuth, requireAdmin } from "../../middleware/auth.js";
import { asyncHandler, ok } from "../../utils/http.js";

const r = Router();
const monthAgg = (match, dateField = "createdAt") => ([
  { $match: match },
  { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$" + dateField } }, count: { $sum: 1 }, total: { $sum: "$amount" } } },
  { $sort: { _id: 1 } }, { $limit: 12 },
  { $project: { _id: 0, month: "$_id", count: 1, total: 1 } },
]);

r.get("/admin", requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  const db = getDB();
  const [users, sellers, pendingSellers, listings, orders, revenueAgg, monthlyOrders, monthlyListings, monthlyRevenue, listingDist, popularCats] = await Promise.all([
    db.collection("users").countDocuments(),
    db.collection("users").countDocuments({ role: "seller" }),
    db.collection("sellerApplications").countDocuments({ status: "pending" }),
    db.collection("listings").countDocuments(),
    db.collection("orders").countDocuments(),
    db.collection("orders").aggregate([{ $match: { paymentStatus: "paid" } }, { $group: { _id: null, total: { $sum: "$amount" } } }]).toArray(),
    db.collection("orders").aggregate(monthAgg({})).toArray(),
    db.collection("listings").aggregate(monthAgg({})).toArray(),
    db.collection("orders").aggregate(monthAgg({ paymentStatus: "paid" })).toArray(),
    db.collection("listings").aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }, { $project: { _id: 0, status: "$_id", count: 1 } }]).toArray(),
    db.collection("listings").aggregate([
      { $match: { status: { $in: ["approved", "active"] } } },
      { $group: { _id: "$categoryId", count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 6 },
      { $lookup: { from: "categories", localField: "_id", foreignField: "_id", as: "cat" } },
      { $project: { _id: 0, name: { $ifNull: [{ $arrayElemAt: ["$cat.name", 0] }, "Uncategorised"] }, count: 1 } },
    ]).toArray(),
  ]);
  ok(res, {
    totalUsers: users, totalSellers: sellers, pendingSellers, totalListings: listings, totalOrders: orders,
    totalRevenue: revenueAgg[0]?.total || 0, monthlyOrders, monthlyListings, monthlyRevenue, listingStatusDistribution: listingDist, popularCategories: popularCats,
  });
}));
r.get("/seller", requireAuth, asyncHandler(async (req, res) => {
  const db = getDB(); const sid = String(req.user._id);
  const [statusDist, revenueAgg, orderCount, pendingShipments, monthlySales, recent] = await Promise.all([
    db.collection("listings").aggregate([{ $match: { sellerId: sid } }, { $group: { _id: "$status", count: { $sum: 1 } } }]).toArray(),
    db.collection("orders").aggregate([{ $match: { sellerId: sid, paymentStatus: "paid" } }, { $group: { _id: null, total: { $sum: "$amount" } } }]).toArray(),
    db.collection("orders").countDocuments({ sellerId: sid }),
    db.collection("orders").countDocuments({ sellerId: sid, status: "confirmed" }),
    db.collection("orders").aggregate(monthAgg({ sellerId: sid, paymentStatus: "paid" })).toArray(),
    db.collection("orders").find({ sellerId: sid }).sort({ createdAt: -1 }).limit(5).toArray(),
  ]);
  const dist = Object.fromEntries(statusDist.map(s => [s._id, s.count]));
  ok(res, {
    totalListings: statusDist.reduce((a, s) => a + s.count, 0),
    activeListings: dist.approved || 0, pendingListings: dist.pending || 0, soldListings: dist.sold || 0, rejectedListings: dist.rejected || 0,
    totalOrders: orderCount, totalRevenue: revenueAgg[0]?.total || 0, pendingShipments, monthlySales,
    recentOrders: recent.map(o => ({ ...o, id: String(o._id) })),
  });
}));
r.get("/user", requireAuth, asyncHandler(async (req, res) => {
  const db = getDB(); const uid = String(req.user._id);
  const [spent, count, recent] = await Promise.all([
    db.collection("orders").aggregate([{ $match: { buyerId: uid, paymentStatus: "paid" } }, { $group: { _id: null, total: { $sum: "$amount" } } }]).toArray(),
    db.collection("orders").countDocuments({ buyerId: uid }),
    db.collection("orders").find({ buyerId: uid }).sort({ createdAt: -1 }).limit(5).toArray(),
  ]);
  const reviews = await db.collection("reviews").find({ reviewerId: uid }).sort({ createdAt: -1 }).limit(5).toArray();
  ok(res, { totalOrders: count, totalSpent: spent[0]?.total || 0, wishlistCount: (req.user.wishlist || []).length, recentOrders: recent.map(o => ({ ...o, id: String(o._id) })), recentReviews: reviews.map(rv => ({ ...rv, id: String(rv._id) })) });
}));
export default r;
