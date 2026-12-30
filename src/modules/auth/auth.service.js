import { ObjectId } from "mongodb";
import { getDB } from "../../config/db.js";
import { hashPassword, verifyPassword, signToken, publicUser } from "../../utils/security.js";
import { ApiError, validatePassword } from "../../utils/http.js";
import { notify } from "../../services/notify.js";

const users = () => getDB().collection("users");

export async function register({ name, email, password, profileImage, phone, address, roleWanted, businessName, businessDescription }) {
  if (!name?.trim()) throw new ApiError(400, "Name is required");
  email = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(400, "Valid email is required");
  const pwErr = validatePassword(password || "");
  if (pwErr) throw new ApiError(400, pwErr);
  if (await users().findOne({ email })) throw new ApiError(409, "An account with this email already exists");
  const wantsSell = roleWanted === "seller" || roleWanted === "sell";
  const doc = {
    name: name.trim(), email, passwordHash: await hashPassword(password),
    profileImage: profileImage || "", phone: phone || "", address: address || "",
    role: wantsSell ? "seller" : "user",
    sellerStatus: wantsSell ? "pending" : "not_applied",
    businessName: businessName || "", businessDescription: businessDescription || "",
    isBanned: false, wishlist: [], createdAt: new Date(), updatedAt: new Date(),
  };
  const { insertedId } = await users().insertOne(doc);
  const user = await users().findOne({ _id: insertedId });
  return { token: await signToken(user), user: publicUser(user) };
}

export async function login({ email, password }) {
  email = String(email || "").trim().toLowerCase();
  const user = await users().findOne({ email });
  if (!user || !(await verifyPassword(password || "", user.passwordHash)))
    throw new ApiError(401, "Invalid email or password");
  if (user.isBanned) throw new ApiError(403, "This account has been banned");
  return { token: await signToken(user), user: publicUser(await users().findOne({ _id: user._id })) };
}

export async function updateProfile(userId, body) {
  const allowed = {};
  for (const k of ["name", "profileImage", "phone", "address", "businessName", "businessDescription"])
    if (body[k] !== undefined) allowed[k] = body[k];
  allowed.updatedAt = new Date();
  await users().updateOne({ _id: new ObjectId(userId) }, { $set: allowed });
  return publicUser(await users().findOne({ _id: new ObjectId(userId) }));
}
export { notify };
