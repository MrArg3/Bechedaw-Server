import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { jwt } from "better-auth/plugins";
import { getDB } from "./db.js";

// BetterAuth with the MongoDB adapter + JWT plugin, pointing at the same database
// and BETTER_AUTH_SECRET as the Express JWT middleware (HS256 via `jose`).
// The marketplace auth service (modules/auth) issues/verifies HS256 JWTs with the
// same secret so existing sessions keep working; BetterAuth's own endpoints are
// mounted as a fallback/compat layer in app.js.
export function createBetterAuth() {
  const db = getDB();
  return betterAuth({
    appName: "Bechedaw.com",
    secret: process.env.BETTER_AUTH_SECRET || process.env.JWT_SECRET,
    baseURL: process.env.BETTER_AUTH_URL || process.env.BACKEND_URL || "http://localhost:7000",
    database: mongodbAdapter(db),
    emailAndPassword: { enabled: true, minPasswordLength: 6 },
    plugins: [jwt()],
    trustedOrigins: (process.env.CORS_ORIGINS || "http://localhost:3000").split(",").map(s => s.trim()).filter(Boolean),
  });
}
