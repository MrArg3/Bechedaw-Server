import { Router } from "express";
import { getDB } from "../../config/db.js";
import { requireAuth, rateLimit } from "../../middleware/auth.js";
import { asyncHandler, ok } from "../../utils/http.js";
import { escRe } from "../../utils/http.js";

const r = Router();

// Bechedaw Assistant: retrieval first (real MongoDB listings only), Gemini second
// (grounded strictly in retrieved records). The API key never leaves the backend.
r.post("/chat", requireAuth, rateLimit(20, 60_000), asyncHandler(async (req, res) => {
  const message = String(req.body?.message || "").trim();
  if (!message) return ok(res, { reply: "Tell me what you are looking for — for example, 'used iPhone under 30000 in Dhaka'.", listings: [] });
  const budgetMatch = message.match(/(\d[\d,]*)\s*(k|thousand)?/i);
  let maxPrice = null;
  if (budgetMatch) { let n = parseInt(budgetMatch[1].replace(/,/g, ""), 10); if (/k|thousand/i.test(budgetMatch[2] || "")) n *= 1000; if (n > 100) maxPrice = n; }
  const locationMatch = message.match(/in\s+([A-Z][a-zA-Z ]{2,20})/i);
  const q = { status: { $in: ["approved", "active"] } };
  if (maxPrice) q.price = { $lte: maxPrice };
  if (locationMatch && !/under|budget|price/i.test(locationMatch[1])) q.location = new RegExp(escRe(locationMatch[1].trim()), "i");
  const words = message.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 && !["need", "want", "looking", "for", "under", "used", "please", "dhaka"].includes(w));
  if (words.length) q.$or = words.slice(0, 4).map(w => ({ title: new RegExp(escRe(w), "i") }));
  let listings = await getDB().collection("listings").find(q).sort({ views: -1 }).limit(6).toArray();
  if (!listings.length) listings = await getDB().collection("listings")
    .find({ status: { $in: ["approved", "active"] }, ...(maxPrice ? { price: { $lte: maxPrice } } : {}) })
    .sort({ views: -1 }).limit(6).toArray();
  const safe = listings.map(l => ({ id: String(l._id), title: l.title, description: (l.description || "").slice(0, 160), price: l.price, condition: l.condition, location: l.location, categoryId: l.categoryId, views: l.views || 0 }));
  const faq = /payment|pay|stripe|refund/i.test(message) ? "Payments are completed securely via Stripe Checkout. Your order is only marked paid after our backend verifies the payment with Stripe. You can leave a review after delivery."
    : /sell|seller|list/i.test(message) ? "To sell: create an account, apply under 'Become a Seller', wait for admin approval, then create a listing from your seller dashboard. Listings go live after admin moderation."
    : /deliver|ship|shipping/i.test(message) ? "The seller ships your item after payment is confirmed. Mark the order as delivered from My Orders once it arrives, then you can review the seller." : null;
  let reply;
  const key = process.env.GEMINI_API_KEY;
  if (key && !faq) {
    try {
      const prompt = `You are Bechedaw Assistant for a Bangladeshi buy/sell marketplace. Answer using ONLY the listings JSON below; never invent products or prices. If nothing matches, say so and suggest categories. Listings:\n${JSON.stringify(safe)}\nUser: ${message}\nReply concisely, recommending matches by title and price.`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20_000);
      let resp;
      try {
        resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || "gemini-3.5-flash-lite"}:generateContent?key=${key}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }] }),
        signal: controller.signal,
        });
      } finally {
        clearTimeout(timeout);
      }
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error?.message || `Gemini request failed (${resp.status})`);
      reply = data?.candidates?.[0]?.content?.parts?.map(p => p.text).join("").trim();
      if (!reply) throw new Error("Gemini returned no text");
    } catch (e) { console.warn("Gemini failed:", e.message); }
  }
  if (!reply) {
    reply = faq || (safe.length
      ? `Here are real listings that may match: ${safe.map(l => `"${l.title}" — ৳${Number(l.price).toLocaleString()} (${l.condition}, ${l.location || "location not specified"})`).join("; ")}. Open a listing to see full details before buying. I only recommend approved, available listings.`
      : "I couldn't find approved listings matching that right now. Try broadening your budget or check the Browse page — new moderated listings are added regularly. Popular starting points: Electronics, Furniture, Vehicles, Books, Fashion and Home Appliances.");
  }
  ok(res, { reply, listings: safe });
}));
export default r;
