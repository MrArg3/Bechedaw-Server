import express from "express";
import cors from "cors";
import { errorHandler, asyncHandler, ok } from "./utils/http.js";
import { getDB, connectDB } from "./config/db.js";
import authRoutes from "./modules/auth/auth.routes.js";
import usersRoutes from "./modules/users/users.routes.js";
import categoriesRoutes from "./modules/categories/categories.routes.js";
import listingsRoutes from "./modules/listings/listings.routes.js";
import ordersRoutes from "./modules/orders/orders.routes.js";
import reviewsRoutes from "./modules/reviews/reviews.routes.js";
import sellerApplicationsRoutes from "./modules/sellerApplications/sellerApplications.routes.js";
import notificationsRoutes from "./modules/notifications/notifications.routes.js";
import dashboardRoutes from "./modules/dashboard/dashboard.routes.js";
import aiRoutes from "./modules/aiAssistant/aiAssistant.routes.js";

export async function createApp() {
  const app = express();
  const origins = (process.env.CORS_ORIGINS || "http://localhost:3000").split(",").map(s => s.trim()).filter(Boolean);
  app.use(cors({ origin: (origin, cb) => cb(null, !origin || origins.includes(origin) || process.env.NODE_ENV !== "production"), credentials: true }));
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", asyncHandler(async (req, res) => {
    let dbOk = false;
    try { await getDB().command({ ping: 1 }); dbOk = true; } catch {}
    ok(res, { status: "ok", database: dbOk ? "connected" : "down", payments: process.env.STRIPE_SECRET_KEY ? "stripe configured" : "stripe not configured", ai: process.env.GEMINI_API_KEY ? "gemini configured" : "database-only assistant" });
  }));
  app.get("/", (req, res) => res.redirect("/api/health"));

  app.use("/api/auth", authRoutes);
  // BetterAuth (Mongo adapter + JWT plugin) mounted as compat/fallback layer.
  // Our HS256 JWT routes above take precedence for /register|/login|/me.
  try {
    const { createBetterAuth } = await import("./config/betterAuth.js");
    const { toNodeHandler } = await import("better-auth/node");
    const handler = toNodeHandler(createBetterAuth());
    app.use("/api/auth", (req, res, next) => {
      if (["/register", "/login", "/me", "/logout", "/profile"].includes(req.path)) return next();
      return handler(req, res).catch(next);
    });
  } catch (e) { console.warn("BetterAuth mount skipped:", e.message); }

  app.use("/api/users", usersRoutes);
  app.use("/api/categories", categoriesRoutes);
  app.use("/api/listings", listingsRoutes);
  app.use("/api/orders", ordersRoutes);
  app.use("/api/payments", ordersRoutes); // verify/status also reachable under /payments
  app.use("/api/reviews", reviewsRoutes);
  app.use("/api/seller-applications", sellerApplicationsRoutes);
  app.use("/api/notifications", notificationsRoutes);
  app.use("/api/dashboard", dashboardRoutes);
  app.use("/api/ai", aiRoutes);
  app.post("/api/contact", asyncHandler(async (req, res) => {
    const { name, email, subject, message } = req.body || {};
    if (!name || !email || !message) return res.status(400).json({ success: false, message: "Name, email and message are required" });
    await getDB().collection("contactMessages").insertOne({ name, email, subject: subject || "", message, createdAt: new Date() });
    ok(res, { sent: true }, 201);
  }));

  app.use((req, res) => res.status(404).json({ success: false, message: "API route not found" }));
  app.use(errorHandler);
  return app;
}

// Serverless (Vercel) entry point: Vercel loads this module directly and
// requires the *default* export to be a function or server. `createApp` is
// async and routes expect a live DB (getDB()), so lazily connect + build the
// Express app once per cold start, then delegate each request to it.
// Local/traditional hosting still uses src/server.js (+ named createApp).
let cachedAppPromise;
export default async function handler(req, res) {
  if (!cachedAppPromise) {
    cachedAppPromise = (async () => {
      await connectDB();
      return createApp();
    })();
    // Don't cache a rejected cold start — let the next request retry.
    cachedAppPromise.catch(() => { cachedAppPromise = null; });
  }
  const app = await cachedAppPromise;
  return app(req, res);
}
