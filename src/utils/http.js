export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
export const ok = (res, data, status = 200, extra = {}) =>
  res.status(status).json({ success: true, data, ...extra });
export const paginate = (req) => {
  const page = Math.max(1, parseInt(req.query.page || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || req.query.pageSize || "12", 10) || 12));
  return { page, limit, skip: (page - 1) * limit };
};
export const pageMeta = (total, page, limit) => ({
  pagination: { page, totalPages: Math.max(1, Math.ceil(total / limit)), total, pageSize: limit, limit },
});
export const escRe = (s = "") => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function errorHandler(err, req, res, next) {
  const status = err.status || (err.code === 11000 ? 409 : 500);
  const message = status === 500 && process.env.NODE_ENV === "production" ? "Internal server error" : (err.message || "Server error");
  if (status >= 500) console.error(err);
  res.status(status).json({ success: false, message });
}
export const validatePassword = (pw = "") => {
  if (pw.length < 6) return "Password must be at least 6 characters";
  if (!/[A-Z]/.test(pw)) return "Password must contain an uppercase letter";
  if (!/[a-z]/.test(pw)) return "Password must contain a lowercase letter";
  return null;
};
