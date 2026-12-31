import { MongoClient } from "mongodb";

let client, db, connecting;
export async function connectDB() {
  if (db) return db;
  // Cache the in-flight promise: on serverless cold starts several requests
  // can arrive concurrently and must share a single MongoClient.
  if (connecting) return connecting;
  connecting = (async () => {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error("MONGODB_URI is not set (see app/.env.example)");
    client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
    await client.connect();
    db = client.db(process.env.MONGODB_DB || "Bechedaw");
    await createIndexes(db);
    console.log("Connected to MongoDB:", db.databaseName);
    return db;
  })();
  try {
    return await connecting;
  } catch (e) {
    connecting = null;
    client = null;
    throw e;
  }
}
export const getDB = () => db;
export async function closeDB() { await client?.close().catch(() => {}); client = null; db = null; connecting = null; }

async function createIndexes(db) {
  await Promise.all([
    db.collection("users").createIndex({ email: 1 }, { unique: true }),
    db.collection("categories").createIndex({ name: 1 }, { unique: true }),
    db.collection("listings").createIndex({ sellerId: 1, createdAt: -1 }),
    db.collection("listings").createIndex({ status: 1, isFeatured: -1, createdAt: -1 }),
    db.collection("listings").createIndex({ title: "text", description: "text" }),
    db.collection("orders").createIndex({ buyerId: 1, createdAt: -1 }),
    db.collection("orders").createIndex({ sellerId: 1, createdAt: -1 }),
    db.collection("payments").createIndex({ transactionId: 1 }, { unique: true, sparse: true }),
    db.collection("payments").createIndex({ orderId: 1 }),
    db.collection("payments").createIndex({ stripeSessionId: 1 }, { sparse: true }),
    db.collection("reviews").createIndex({ orderId: 1 }, { unique: true }),
    db.collection("reviews").createIndex({ sellerId: 1, createdAt: -1 }),
    db.collection("sellerApplications").createIndex({ userId: 1, createdAt: -1 }),
    db.collection("notifications").createIndex({ userId: 1, createdAt: -1 }),
  ].map(p => p.catch(e => console.warn("index:", e.message))));
}
