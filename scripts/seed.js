import "dotenv/config";
import { connectDB, getDB, closeDB } from "../src/config/db.js";
import { hashPassword } from "../src/utils/security.js";

await connectDB();
const db = getDB();
const pw = await hashPassword("Test123");
const mkUser = async (email, doc) => {
  const existing = await db.collection("users").findOne({ email });
  if (existing) return existing;
  const { insertedId } = await db.collection("users").insertOne({ email, passwordHash: pw, wishlist: [], isBanned: false, createdAt: new Date(), updatedAt: new Date(), ...doc });
  return { _id: insertedId, email, ...doc };
};
const admin = await mkUser("admin@bechedaw.test", { name: "Bechedaw Admin", role: "admin", sellerStatus: "not_applied", profileImage: "", phone: "", address: "Dhaka", businessName: "", businessDescription: "" });
const buyer = await mkUser("buyer@bechedaw.test", { name: "Test Buyer", role: "user", sellerStatus: "not_applied", profileImage: "", phone: "01700000000", address: "Dhaka", businessName: "", businessDescription: "" });
const seller = await mkUser("seller@bechedaw.test", { name: "Test Seller", role: "seller", sellerStatus: "approved", profileImage: "", phone: "01800000000", address: "Chattogram", businessName: "Karim Electronics", businessDescription: "Trusted second-hand electronics seller." });
console.log("Users ready: admin@ / buyer@ / seller@bechedaw.test  password: Test123");

const catDefs = [
  ["Electronics", "Phones, laptops and gadgets", "https://images.unsplash.com/photo-1498049794561-7780e7231661?w=800&q=80"],
  ["Furniture", "Tables, chairs, beds and more", "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=800&q=80"],
  ["Vehicles", "Cars, bikes and parts", "https://images.unsplash.com/photo-1494976388531-d1058494cdd8?w=800&q=80"],
  ["Books", "Textbooks and novels", "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=800&q=80"],
  ["Fashion", "Clothing, shoes and accessories", "https://images.unsplash.com/photo-1445205170230-053b83016050?w=800&q=80"],
  ["Home Appliances", "Fridges, washers and kitchen gear", "https://images.unsplash.com/photo-1556911220-bff31c812dba?w=800&q=80"],
];
const cats = {};
for (const [name, description, image] of catDefs) {
  let c = await db.collection("categories").findOne({ name });
  if (!c) { const { insertedId } = await db.collection("categories").insertOne({ name, description, image, isActive: true, createdAt: new Date() }); c = { _id: insertedId, name }; }
  cats[name] = String(c._id);
}
const samples = [
  ["iPhone 12 (128GB) — excellent condition", "Battery health 89%, includes box and cable. No scratches.", 32000, "Electronics", "like-new", "Dhaka", "https://images.unsplash.com/photo-1510557880182-3d4d3cba35a5?w=900&q=80", true, 140],
  ["Solid wood dining table for 6", "Sturdy sheesham wood table, minor signs of use.", 14500, "Furniture", "used", "Chattogram", "https://images.unsplash.com/photo-1577140917170-285929fb55b7?w=900&q=80", false, 42],
  ["MacBook Air M1 (2020)", "8GB RAM, 256GB SSD. Fresh battery cycle count low.", 58000, "Electronics", "used", "Dhaka", "https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=900&q=80", true, 210],
  ["HSC Physics complete set (12 books)", "All chapters covered, highlighted important topics.", 1800, "Books", "used", "Rajshahi", "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=900&q=80", false, 17],
  ["Samsung double-door fridge 320L", "Cooling perfect, serviced last month.", 27000, "Home Appliances", "refurbished", "Khulna", "https://images.unsplash.com/photo-1571175443880-49e1d25b2bc5?w=900&q=80", false, 66],
  ["Yamaha FZ-S (2019)", "Single hand, all papers up to date.", 185000, "Vehicles", "used", "Dhaka", "https://images.unsplash.com/photo-1558981403-c5f9899a28bc?w=900&q=80", true, 98],
];
for (const [title, description, price, cat, condition, location, img, featured, views] of samples) {
  const exists = await db.collection("listings").findOne({ title });
  if (!exists) await db.collection("listings").insertOne({ title, description, price, categoryId: cats[cat], condition, location, images: [img], sellerId: String(seller._id), status: "approved", isFeatured: featured, views, createdAt: new Date(), updatedAt: new Date() });
}
console.log("Seed complete. Sample approved listings:", samples.length);
await closeDB();
