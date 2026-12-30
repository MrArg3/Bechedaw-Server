import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt);
// HS256 JWT signed with BETTER_AUTH_SECRET (existing env) — verified, never merely decoded.
const secret = () => new TextEncoder().encode(process.env.JWT_SECRET || process.env.BETTER_AUTH_SECRET || "dev-only-change-me-secret");

export async function hashPassword(pw) {
  const salt = randomBytes(16).toString("hex");
  const hash = (await scryptAsync(pw, salt, 64)).toString("hex");
  return `scrypt$${salt}$${hash}`;
}
export async function verifyPassword(pw, stored = "") {
  const [algo, salt, hash] = stored.split("$");
  if (algo !== "scrypt" || !salt || !hash) return false;
  const calc = (await scryptAsync(pw, salt, 64)).toString("hex");
  const a = Buffer.from(calc), b = Buffer.from(hash);
  return a.length === b.length && timingSafeEqual(a, b);
}
export async function signToken(user) {
  return new SignJWT({ sub: String(user._id), email: user.email, role: user.role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(process.env.JWT_EXPIRES || "7d")
    .sign(secret());
}
export async function verifyToken(token) {
  const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
  return payload;
}
export const publicUser = (u) => {
  if (!u) return null;
  const { passwordHash, ...rest } = u;
  return { ...rest, id: String(u._id) };
};
