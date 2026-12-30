import { getDB } from "../config/db.js";
export async function notify(userId, title, message, type = "info", link = "") {
  if (!userId) return;
  try {
    await getDB().collection("notifications").insertOne({
      userId: String(userId), title, message, type, link, isRead: false, createdAt: new Date(),
    });
  } catch (e) { console.warn("notify failed", e.message); }
}
