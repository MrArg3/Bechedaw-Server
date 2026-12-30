import "dotenv/config";
import { connectDB, closeDB } from "./config/db.js";
import { createApp } from "./app.js";

const port = process.env.PORT || 7000;
await connectDB();
const app = await createApp();
const server = app.listen(port, () => console.log(`Bechedaw API listening on http://localhost:${port}`));
process.on("SIGINT", async () => { server.close(); await closeDB(); process.exit(0); });
