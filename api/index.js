// Vercel serverless entry point. Routes everything to the Express app whose
// default export lives in src/app.js (Vercel requires a default-exported
// function/server — a bare named `createApp` export is rejected with
// "Invalid export found in module ... The default export must be a function or server").
import "dotenv/config";
import handler from "../src/app.js";

export default handler;
