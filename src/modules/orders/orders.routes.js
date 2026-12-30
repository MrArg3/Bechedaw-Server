import { Router } from "express";
import { ObjectId } from "mongodb";
import { getDB } from "../../config/db.js";
import { requireAuth, requireAdmin } from "../../middleware/auth.js";
import { ApiError, asyncHandler, ok, paginate, pageMeta } from "../../utils/http.js";
import { getStripe, currency, mockPaymentsAllowed } from "../../config/stripe.js";
import { notify } from "../../services/notify.js";
import { randomUUID } from "node:crypto";

const r = Router();
const orders = () => getDB().collection("orders");
const payments = () => getDB().collection("payments");
const listingsCol = () => getDB().collection("listings");
const FRONTEND = () => (process.env.FRONTEND_URL || process.env.CORS_ORIGINS?.split(",")[0] || "http://localhost:3000").trim();

async function enrichOrders(docs) {
  const userIds = [...new Set(docs.flatMap(d => [d.buyerId, d.sellerId]).filter(id => ObjectId.isValid(id)))].map(id => new ObjectId(id));
  const users = userIds.length ? await getDB().collection("users").find({ _id: { $in: userIds } }, { projection: { name: 1, email: 1, profileImage: 1, businessName: 1 } }).toArray() : [];
  const um = Object.fromEntries(users.map(u => [String(u._id), { id: String(u._id), name: u.businessName || u.name, email: u.email, profileImage: u.profileImage }]));
  return docs.map(d => ({ ...d, id: String(d._id), buyer: um[d.buyerId] || null, seller: um[d.sellerId] || null }));
}

// POST /orders/checkout — price/seller/email are ALWAYS taken from the DB/session, never the body.
r.post("/checkout", requireAuth, asyncHandler(async (req, res) => {
  const { listingId, shippingAddress } = req.body || {};
  if (!ObjectId.isValid(listingId)) throw new ApiError(400, "listingId is required");
  const listing = await listingsCol().findOne({ _id: new ObjectId(listingId) });
  if (!listing || !["approved", "active"].includes(listing.status)) throw new ApiError(404, "Listing is not available for purchase");
  if (listing.sellerId === String(req.user._id)) throw new ApiError(400, "You cannot buy your own listing");
  // Reuse an eligible unpaid order for the same buyer+listing instead of duplicating.
  let order = await orders().findOne({ buyerId: String(req.user._id), listingId, status: "pending", paymentStatus: "unpaid" });
  if (!order) {
    const doc = {
      buyerId: String(req.user._id), sellerId: listing.sellerId, listingId,
      listingSnapshot: { title: listing.title, image: listing.images?.[0] || "", price: listing.price },
      amount: listing.price, currency: currency(), status: "pending", paymentStatus: "unpaid",
      shippingAddress: shippingAddress || req.user.address || {}, createdAt: new Date(), updatedAt: new Date(),
    };
    const { insertedId } = await orders().insertOne(doc);
    order = { ...doc, _id: insertedId };
  }
  const stripe = getStripe();
  let payment = await payments().findOne({ orderId: String(order._id), status: "pending" });
  if (!payment) {
    const doc = { orderId: String(order._id), transactionId: `local_${randomUUID()}`, amount: order.amount, currency: currency(), method: stripe ? "stripe" : "mock", status: "pending", gatewayResponse: {}, createdAt: new Date() };
    const { insertedId } = await payments().insertOne(doc);
    payment = { ...doc, _id: insertedId };
  }
  if (!stripe) {
    if (!mockPaymentsAllowed()) throw new ApiError(503, "Stripe is not configured (set STRIPE_SECRET_KEY). In local dev you may set ALLOW_MOCK_PAYMENTS=true.");
    await orders().updateOne({ _id: order._id }, { $set: { stripeSessionId: payment.transactionId } });
    return ok(res, { orderId: String(order._id), url: null, sessionId: payment.transactionId, mock: true }, 201);
  }
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    integration_identifier: "ph0011",
    customer_email: req.user.email,
    client_reference_id: String(order._id),
    metadata: { orderId: String(order._id), listingId, buyerId: String(req.user._id), sellerId: listing.sellerId, buyerEmail: req.user.email, productTitle: listing.title.slice(0, 80), amount: String(order.amount), currency: currency() },
    line_items: [{ quantity: 1, price_data: { currency: currency(), unit_amount: Math.round(order.amount * 100), product_data: { name: listing.title.slice(0, 120), images: listing.images?.filter(Boolean).slice(0, 1) } } }],
    success_url: `${FRONTEND()}/checkout/success?session_id={CHECKOUT_SESSION_ID}&orderId=${order._id}`,
    cancel_url: `${FRONTEND()}/checkout/cancelled?orderId=${order._id}`,
  });
  await payments().updateOne({ _id: payment._id }, { $set: { stripeSessionId: session.id, gatewayResponse: { sessionId: session.id, url: session.url }, updatedAt: new Date() } });
  await orders().updateOne({ _id: order._id }, { $set: { stripeSessionId: session.id, updatedAt: new Date() } });
  ok(res, { orderId: String(order._id), url: session.url, sessionId: session.id }, 201);
}));

// Verify a Stripe Checkout Session server-side (NO webhook). Idempotent.
async function verifySession({ orderId, sessionId, user }) {
  const order = await orders().findOne({ _id: new ObjectId(orderId) });
  if (!order) throw new ApiError(404, "Order not found");
  if (user.role !== "admin" && String(user._id) !== order.buyerId) throw new ApiError(403, "Order does not belong to you");
  if (order.paymentStatus === "paid" && order.status !== "pending") return { order, alreadyPaid: true };
  const stripe = getStripe();
  if (!stripe) {
    if (!mockPaymentsAllowed()) throw new ApiError(503, "Stripe is not configured");
    if (!sessionId?.startsWith("local_")) throw new ApiError(400, "Invalid session");
    await markPaid(order, sessionId, { mock: true });
    return { order: await orders().findOne({ _id: order._id }), alreadyPaid: false };
  }
  let session;
  try { session = await stripe.checkout.sessions.retrieve(sessionId); }
  catch { throw new ApiError(400, "Invalid or expired Stripe session"); }
  if (!session || session.metadata?.orderId !== String(order._id) || session.client_reference_id !== String(order._id))
    throw new ApiError(400, "Stripe session does not match this order");
  if (session.metadata?.buyerId && session.metadata.buyerId !== order.buyerId) throw new ApiError(403, "Stripe session buyer mismatch");
  // Payment info straight from Stripe (shown on the success page; never trusted from the browser).
  const stripeInfo = {
    status: session.status, customer_email: session.customer_email || session.metadata?.buyerEmail || null,
    metadata: session.metadata, payment_intent: session.payment_intent, payment_status: session.payment_status,
  };
  if (session.payment_status !== "paid") return { order, unpaid: true, paymentStatus: session.payment_status, sessionStatus: session.status, stripeInfo };
  const expected = Math.round(order.amount * 100);
  if (session.amount_total !== expected || String(session.currency).toLowerCase() !== currency())
    throw new ApiError(400, "Stripe amount/currency mismatch — payment not applied");
  await markPaid(order, session.id, { paymentIntent: session.payment_intent, amountTotal: session.amount_total });
  return { order: await orders().findOne({ _id: order._id }), alreadyPaid: false, stripeInfo };
}
async function markPaid(order, sessionId, details) {
  // Conditional update: only unpaid→paid, so duplicate verification cannot double-process.
  const res = await orders().updateOne(
    { _id: order._id, paymentStatus: { $ne: "paid" } },
    { $set: { paymentStatus: "paid", status: "confirmed", updatedAt: new Date() } });
  if (res.modifiedCount === 0) return;
  const txn = sessionId?.startsWith("local_") ? sessionId : `stripe_${sessionId}`;
  await payments().updateOne(
    { orderId: String(order._id), status: { $ne: "paid" } },
    { $set: { status: "paid", transactionId: txn, stripeSessionId: sessionId, gatewayResponse: details, updatedAt: new Date() } },
    { upsert: true });
  await listingsCol().updateOne({ _id: new ObjectId(order.listingId) }, { $set: { status: "sold", updatedAt: new Date() } });
  await notify(order.sellerId, "New order received", `Payment confirmed for "${order.listingSnapshot?.title || "your listing"}". Please ship the item.`, "order", "/dashboard/seller/sales");
  await notify(order.buyerId, "Payment successful", `Payment confirmed for "${order.listingSnapshot?.title || ""}".`, "payment", "/dashboard/user/orders");
}

r.post("/verify-payment", requireAuth, asyncHandler(async (req, res) => {
  const { orderId, sessionId, session_id } = req.body || {};
  if (!orderId || !(sessionId || session_id)) throw new ApiError(400, "orderId and sessionId are required");
  const result = await verifySession({ orderId, sessionId: sessionId || session_id, user: req.user });
  ok(res, { order: (await enrichOrders([result.order]))[0], alreadyPaid: !!result.alreadyPaid, unpaid: !!result.unpaid, stripeInfo: result.stripeInfo || null });
}));
r.get("/:id/payment-status", requireAuth, asyncHandler(async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) throw new ApiError(400, "Invalid order id");
  const order = await orders().findOne({ _id: new ObjectId(req.params.id) });
  if (!order) throw new ApiError(404, "Order not found");
  if (String(req.user._id) !== order.buyerId && String(req.user._id) !== order.sellerId && req.user.role !== "admin") throw new ApiError(403, "Forbidden");
  if (order.paymentStatus !== "paid" && order.stripeSessionId && getStripe()) {
    try { await verifySession({ orderId: String(order._id), sessionId: order.stripeSessionId, user: req.user }); }
    catch (e) { /* keep pending; never falsely fail */ console.warn("payment sync:", e.message); }
  }
  const fresh = await orders().findOne({ _id: order._id });
  ok(res, (await enrichOrders([fresh]))[0]);
}));

// Lists
async function listOrders(req, res, extra) {
  const { page, limit, skip } = paginate(req);
  const q = { ...extra };
  if (req.query.status) q.status = req.query.status;
  if (req.query.paymentStatus) q.paymentStatus = req.query.paymentStatus;
  if (req.query.search) q._id = req.query.search; // exact order-id search (admin)
  const total = await orders().countDocuments(q);
  const docs = await orders().find(q).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray();
  ok(res, await enrichOrders(docs), 200, pageMeta(total, page, limit));
}
r.get("/my", requireAuth, asyncHandler((req, res) => listOrders(req, res, { buyerId: String(req.user._id) })));
r.get("/sales", requireAuth, asyncHandler((req, res) => listOrders(req, res, { sellerId: String(req.user._id) })));
r.get("/admin/all", requireAuth, requireAdmin, asyncHandler((req, res) => listOrders(req, res, {})));
r.get("/:id", requireAuth, asyncHandler(async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) throw new ApiError(404, "Order not found");
  const doc = await orders().findOne({ _id: new ObjectId(req.params.id) });
  if (!doc) throw new ApiError(404, "Order not found");
  if (![doc.buyerId, doc.sellerId].includes(String(req.user._id)) && req.user.role !== "admin") throw new ApiError(403, "Forbidden");
  ok(res, (await enrichOrders([doc]))[0]);
}));

// Valid transitions only
const TRANSITIONS = { confirmed: ["shipped", "cancelled", "refunded"], shipped: ["delivered"], pending: ["cancelled"], delivered: ["refunded"] };
r.patch("/:id/status", requireAuth, asyncHandler(async (req, res) => {
  const { status } = req.body || {};
  const doc = await orders().findOne({ _id: new ObjectId(req.params.id) });
  if (!doc) throw new ApiError(404, "Order not found");
  const isBuyer = String(req.user._id) === doc.buyerId, isSeller = String(req.user._id) === doc.sellerId, isAdmin = req.user.role === "admin";
  const allowed = TRANSITIONS[doc.status] || [];
  if (!allowed.includes(status)) throw new ApiError(409, `Cannot move order from ${doc.status} to ${status}`);
  if (status === "shipped" && !isSeller && !isAdmin) throw new ApiError(403, "Only the seller can mark shipped");
  if (status === "delivered" && !isBuyer && !isAdmin) throw new ApiError(403, "Only the buyer can confirm delivery");
  if (["cancelled", "refunded"].includes(status) && !isAdmin && !isBuyer && !isSeller) throw new ApiError(403, "Forbidden");
  if (status === "refunded" && !isAdmin) throw new ApiError(403, "Only an admin can refund");
  const set = { status, updatedAt: new Date() };
  if (status === "refunded") set.paymentStatus = "refunded";
  await orders().updateOne({ _id: doc._id }, { $set: set });
  if (status === "refunded") await payments().updateOne({ orderId: String(doc._id) }, { $set: { status: "refunded", updatedAt: new Date() } });
  await notify(isSeller ? doc.buyerId : doc.sellerId, "Order update", `Order status changed to ${status}.`, "order");
  ok(res, { status });
}));

// Admin transactions
r.get("/admin/transactions", requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req);
  const q = {};
  if (req.query.status) q.status = req.query.status;
  const total = await payments().countDocuments(q);
  const docs = await payments().find(q).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray();
  const enriched = await enrichOrders(await orders().find({ _id: { $in: docs.map(d => ObjectId.isValid(d.orderId) ? new ObjectId(d.orderId) : null).filter(Boolean) } }).toArray());
  const om = Object.fromEntries(enriched.map(o => [String(o._id), o]));
  ok(res, docs.map(d => ({ ...d, id: String(d._id), order: om[d.orderId] || null })), 200, pageMeta(total, page, limit));
}));
export default r;
