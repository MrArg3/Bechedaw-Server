import "dotenv/config";
import Stripe from "stripe";
import { MongoClient, ObjectId } from "mongodb";

const B = "http://localhost:7000/api";
const j = async (method, path, body, token) => {
  const r = await fetch(B + path, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
let fails = 0;
const assert = (c, m) => { console.log((c ? "PASS" : "FAIL") + " " + m); if (!c) fails++; };

const health = await j("GET", "/health");
assert(health.body.data?.payments === "stripe configured", `health reports stripe configured (${health.body.data?.payments})`);

const login = await j("POST", "/auth/login", { email: "buyer@bechedaw.test", password: "Test123" });
const bt = login.body.data?.token;
assert(!!bt, "buyer login");

const list = await j("GET", "/listings?search=fridge&limit=1");
const listing = list.body.data?.[0];
assert(!!listing, `found listing to buy (${listing?.title})`);

const co = await j("POST", "/orders/checkout", { listingId: listing.id, shippingAddress: { name: "Buyer", address: "Dhaka" } }, bt);
assert(co.status === 201 && co.body.data?.url?.startsWith("https://checkout.stripe.com"), "checkout returns a REAL Stripe Checkout URL");
assert(!co.body.data?.mock, "response is not mock mode");
const { orderId, sessionId } = co.body.data;
console.log("session:", String(sessionId).slice(0, 14) + "…", "order:", orderId);

// Inspect the actual session server-side with the secret key
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const session = await stripe.checkout.sessions.retrieve(sessionId);
assert(session.metadata?.orderId === orderId, "Stripe metadata orderId matches DB order");
assert(session.metadata?.listingId === listing.id, "Stripe metadata listingId matches");
assert(session.metadata?.amount === String(listing.price), `Stripe metadata amount matches DB price (${session.metadata?.amount})`);
assert(session.amount_total === Math.round(listing.price * 100), `Stripe amount_total = price*100 (${session.amount_total})`);
assert(String(session.currency).toLowerCase() === "usd", `currency usd (${session.currency})`);
assert(session.client_reference_id === orderId, "client_reference_id = orderId");
assert(session.integration_identifier === "ph0011" || session.metadata?.integration_identifier === "ph0011", `integration_identifier ph0011 present (field=${session.integration_identifier})`);

// Verification endpoint on an UNPAID session must NOT mark paid
const v = await j("POST", "/orders/verify-payment", { orderId, sessionId }, bt);
assert(v.body.data?.unpaid === true, `verify-payment reports unpaid (paymentStatus=${v.body.data?.order?.paymentStatus})`);
assert(v.body.data?.order?.paymentStatus === "unpaid" && v.body.data?.order?.status === "pending", "order remains pending/unpaid — success URL alone never marks paid");
assert(v.body.data?.stripeInfo?.payment_status === "unpaid" && v.body.data?.stripeInfo?.customer_email, `verify returns stripeInfo (customer_email=${v.body.data?.stripeInfo?.customer_email})`);

// Tamper: wrong session id must be rejected
const fake = await j("POST", "/orders/verify-payment", { orderId, sessionId: "cs_test_invalid000" }, bt);
assert(fake.status >= 400, `invalid session rejected (${fake.status})`);

// Cleanup: expire the test session and remove the pending test order/payment
await stripe.checkout.sessions.expire(sessionId).catch(() => {});
const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const db = client.db(process.env.MONGODB_DB || "Bechedaw");
await db.collection("orders").deleteOne({ _id: new ObjectId(orderId) });
await db.collection("payments").deleteMany({ orderId });
await client.close();
console.log("cleanup: expired session + removed pending test order");
console.log(fails === 0 ? "STRIPE TEST DONE — ALL PASS" : `STRIPE TEST DONE — ${fails} FAILURES`);
process.exit(fails ? 1 : 0);
