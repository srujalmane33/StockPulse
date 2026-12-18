import "dotenv/config";
import zlib from "node:zlib";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import axios from "axios";
import inventoryRoutes from "./routes/inventoryRoutes.js";
import { ProductForecast } from "./models/ProductForecast.js";

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI =
  process.env.MONGO_URI || "mongodb://127.0.0.1:27017/retail_inventory_ai";
const RAW_ML_URL = (process.env.ML_SERVICE_URL || "").trim().replace(/\/+$/, "");
const ML_SERVICE_URL = RAW_ML_URL
  ? RAW_ML_URL.startsWith("http")
    ? RAW_ML_URL
    : `https://${RAW_ML_URL}`
  : "http://127.0.0.1:8000";

app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use((req, res, next) => {
  const acceptEnc = String(req.headers["accept-encoding"] || "");
  if (!acceptEnc.includes("gzip")) return next();
  const origJson = res.json.bind(res);
  res.json = (body) => {
    try {
      const jsonStr = JSON.stringify(body);
      if (jsonStr && jsonStr.length >= 2048) {
        const gz = zlib.gzipSync(jsonStr);
        res.setHeader("Content-Encoding", "gzip");
        res.setHeader("Vary", "Accept-Encoding");
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Content-Length", String(gz.length));
        return res.end(gz);
      }
    } catch {
      // Fallback to standard JSON serialization
    }
    return origJson(body);
  };
  return next();
});

app.get("/api/health", async (_req, res) => {
  let mlServiceStatus = "unreachable";
  try {
    const mlRes = await axios.get(`${ML_SERVICE_URL}/health`, { timeout: 5000 });
    if (mlRes.status === 200) mlServiceStatus = "ok";
  } catch (err) {
    mlServiceStatus = err?.response?.status
      ? `http_${err.response.status}`
      : err?.code || "unreachable";
  }

  res.json({
    status: "ok",
    service: "retail-inventory-gateway",
    mongoState: mongoose.connection.readyState,
    mlServiceConfigured: Boolean(RAW_ML_URL),
    mlServiceHost: ML_SERVICE_URL.replace(/^https?:\/\//, ""),
    mlServiceStatus,
  });
});

app.use("/api/inventory", inventoryRoutes);

async function startServer() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log(`Connected to MongoDB at ${MONGO_URI}`);
    // Migrate legacy single-store unique index (product_id_1 -> { store_id, product_id })
    try {
      await ProductForecast.collection.dropIndex("product_id_1");
    } catch {
      // Index did not exist or already migrated
    }
    await ProductForecast.syncIndexes();
    app.listen(PORT, () => {
      console.log(`Node/Express API Gateway running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("Failed to connect to MongoDB:", error.message);
    process.exit(1);
  }
}

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
});

startServer();
