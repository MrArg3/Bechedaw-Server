const B = "http://localhost:7000/api";
const j = async (method, path, body, token) => {
  const r = await fetch(B + path, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  return { status: r.status, body: d };
};
const assert = (cond, msg) => { console.log((cond ? "PASS" : "FAIL") + " " + msg); if (!cond) process.exitCode = 1; };

const buyer = await j("POST", "/auth/login", { email: "buyer@bechedaw.test", password: "Test123" });
assert(buyer.status === 200 && buyer.body.data.token, "buyer login");
const bt = buyer.body.data.token;
const sellerL = await j("POST", "/auth/login", { email: "seller@bechedaw.test", password: "Test123" });
const st = sellerL.body.data.token;
const adminL = await j("POST", "/auth/login", { email: "admin@bechedaw.test", password: "Test123" });
const at = adminL.body.data.token;

const listings = await j("GET", "/listings?limit=3&sort=price-asc");
assert(listings.body.pagination?.total >= 3, `server pagination total=${listings.body.pagination?.total}`);
const lid = listings.body.data[0].id;

const co = await j("POST", "/orders/checkout", { listingId: lid, shippingAddress: { name: "Buyer", address: "Dhaka" } }, bt);
assert(co.status === 201, `checkout created order (mock=${co.body.data?.mock})`);
const oid = co.body.data.orderId, sid = co.body.data.sessionId;

const v1 = await j("POST", "/orders/verify-payment", { orderId: oid, sessionId: sid }, bt);
if (!co.body.data?.mock) {
  // Real Stripe mode: an unpaid hosted-checkout session must stay unpaid.
  assert(v1.body.data?.unpaid === true && v1.body.data?.order?.paymentStatus === "unpaid", "real Stripe: unpaid session stays unpaid (complete payment in browser to go further; see stripe-test.mjs)");
  console.log("SKIP ship/deliver/review chain (requires a paid Stripe session)");
  process.exit(process.exitCode || 0);
}
assert(v1.body.data?.order?.paymentStatus === "paid" && v1.body.data?.order?.status === "confirmed", "verify marks paid+confirmed");
const v2 = await j("POST", "/orders/verify-payment", { orderId: oid, sessionId: sid }, bt);
assert(v2.body.data?.alreadyPaid === true, "verify idempotent (no duplicate processing)");

const ship = await j("PATCH", `/orders/${oid}/status`, { status: "shipped" }, st);
assert(ship.body.data?.status === "shipped", "seller marks shipped");
const badTrans = await j("PATCH", `/orders/${oid}/status`, { status: "confirmed" }, st);
assert(badTrans.status === 409, `invalid transition rejected (${badTrans.status})`);
const del = await j("PATCH", `/orders/${oid}/status`, { status: "delivered" }, bt);
assert(del.body.data?.status === "delivered", "buyer marks delivered");

const rev = await j("POST", "/reviews", { orderId: oid, rating: 5, comment: "Great item, fast delivery" }, bt);
assert(rev.status === 201, "review after delivery");
const revDup = await j("POST", "/reviews", { orderId: oid, rating: 4, comment: "dup" }, bt);
assert(revDup.status === 409, `duplicate review rejected (${revDup.status})`);

const stats = await j("GET", "/dashboard/admin", null, at);
assert(stats.body.data?.totalUsers >= 3 && stats.body.data?.totalRevenue > 0, `admin aggregation revenue=${stats.body.data?.totalRevenue}`);
const forbidden = await j("GET", "/dashboard/admin", null, bt);
assert(forbidden.status === 403, "buyer blocked from admin API");
const pendingCreate = await j("POST", "/listings", { title: "x", price: 10, categoryId: lid }, bt);
assert(pendingCreate.status === 403, "buyer blocked from seller listing creation");

const ai = await j("POST", "/ai/chat", { message: "used iPhone under 40000" }, bt);
assert(Array.isArray(ai.body.data?.listings), `AI assistant returns real listings (${ai.body.data?.listings?.length})`);

const reg = await j("POST", "/auth/register", { name: "Weak Pass", email: "weak@test.dev", password: "weak" });
assert(reg.status === 400, "weak password rejected");
const dup = await j("POST", "/auth/register", { name: "Dup", email: "buyer@bechedaw.test", password: "Test123" });
assert(dup.status === 409, "duplicate email rejected");

console.log("SMOKE DONE");
