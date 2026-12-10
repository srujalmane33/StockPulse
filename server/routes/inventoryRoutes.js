import express from "express";
import multer from "multer";
import axios from "axios";
import FormData from "form-data";
import fs from "fs/promises";
import path from "path";
import { createHash } from "crypto";
import { fileURLToPath } from "url";

import { ProductForecast } from "../models/ProductForecast.js";
import { PosTransaction } from "../models/PosTransaction.js";
import { PurchaseOrder } from "../models/PurchaseOrder.js";
import { StoreIntelligence } from "../models/StoreIntelligence.js";
import {
  computeSummary,
  recalculateProductMetrics,
} from "../utils/inventoryMetrics.js";
import {
  askInventoryCopilot,
  buildMorningBriefing,
} from "../utils/aiCopilot.js";

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const RAW_ML_URL = (process.env.ML_SERVICE_URL || "").trim().replace(/\/+$/, "");
const ML_SERVICE_URL = RAW_ML_URL
  ? RAW_ML_URL.startsWith("http")
    ? RAW_ML_URL
    : `https://${RAW_ML_URL}`
  : "http://127.0.0.1:8000";

async function forwardCsvBufferToMl(buffer, filename, leadTimeDays = 3) {
  const attempt = async () => {
    const form = new FormData();
    form.append("file", buffer, {
      filename: filename || "sales_data.csv",
      contentType: "text/csv",
    });

    const mlResponse = await axios.post(
      `${ML_SERVICE_URL}/predict-csv?lead_time_days=${Number(leadTimeDays) || 3}`,
      form,
      {
        headers: form.getHeaders(),
        maxContentLength: Infinity,
        maxBodyLength: Infinity,
        timeout: 110000,
      }
    );
    return mlResponse.data;
  };

  try {
    return await attempt();
  } catch (err) {
    const status = err?.response?.status;
    // Retry once if Render ML service was waking up from cold sleep
    if (status === 502 || status === 503 || status === 504 || err?.code === "ECONNRESET") {
      await new Promise((r) => setTimeout(r, 2500));
      return await attempt();
    }
    throw err;
  }
}

function formatMlError(error) {
  const detail = error?.response?.data?.detail;
  if (detail) return detail;
  const status = error?.response?.status;
  const code = error?.code || error?.message || "UNKNOWN_ERROR";
  const host = ML_SERVICE_URL.replace(/^https?:\/\//, "");
  if (!RAW_ML_URL && (code === "ECONNREFUSED" || String(code).includes("ECONNREFUSED"))) {
    return "ML_SERVICE_URL is not configured on the backend server (still pointing to 127.0.0.1:8000).";
  }
  if (status) {
    return `ML service (${host}) returned HTTP ${status}. Check Render ML service logs/memory.`;
  }
  return `Failed to reach ML service (${host}): ${code}`;
}

function computeDatasetBatchId(products = []) {
  const signature = products
    .map((p) => {
      const hist = (p.historical_series || [])
        .map((pt) => `${pt.date}:${pt.units_sold}`)
        .join(",");
      return `${p.product_id}=[${hist}]`;
    })
    .sort()
    .join("|");
  return createHash("sha256")
    .update(signature || "empty-dataset")
    .digest("hex");
}

async function persistForecastBatch(
  products,
  bundles = [],
  schemaInfo = null,
  datasetName = "uploaded.csv"
) {
  const batchId = computeDatasetBatchId(products);
  await ProductForecast.deleteMany({});
  if (products.length > 0) {
    await ProductForecast.insertMany(products);
  }
  await StoreIntelligence.findOneAndUpdate(
    { key: "latest" },
    {
      key: "latest",
      batch_id: batchId,
      dataset_name: datasetName,
      bundles: bundles || [],
      schema_info: schemaInfo || { mapped_columns: {}, warnings: [] },
    },
    { upsert: true, new: true }
  );
  const saved = await ProductForecast.find()
    .sort({
      days_until_stockout: 1,
      predicted_14d_demand: -1,
    })
    .lean();
  return saved;
}

async function buildDashboardPayload() {
  const intel = await StoreIntelligence.findOne({ key: "latest" }).lean();
  const activeBatchId = intel?.batch_id;

  const [products, recentTransactions, purchaseOrders] = await Promise.all([
    ProductForecast.find()
      .sort({ days_until_stockout: 1, predicted_14d_demand: -1 })
      .lean(),
    activeBatchId
      ? PosTransaction.find({ batch_id: activeBatchId })
          .sort({ createdAt: -1 })
          .limit(20)
          .lean()
      : Promise.resolve([]),
    activeBatchId
      ? PurchaseOrder.find({ batch_id: activeBatchId })
          .sort({ createdAt: -1 })
          .limit(20)
          .lean()
      : Promise.resolve([]),
  ]);

  const bundles = intel?.bundles || [];
  const summary = computeSummary(products, bundles);
  const briefing = buildMorningBriefing(products, bundles, summary);

  return {
    summary,
    products,
    bundles,
    briefing,
    datasetName: intel?.dataset_name || null,
    schemaInfo: intel?.schema_info || null,
    recentTransactions,
    purchaseOrders,
  };
}

// GET /api/inventory — load dashboard state from MongoDB
router.get("/", async (_req, res) => {
  try {
    const payload = await buildDashboardPayload();
    res.json(payload);
  } catch (error) {
    console.error("Failed to fetch inventory:", error);
    res.status(500).json({ error: "Failed to load inventory data." });
  }
});

// GET /api/inventory/sample-csv — serve realistic 60-day 15-product CSV template
router.get("/sample-csv", async (_req, res) => {
  try {
    let csvText;
    try {
      const mlRes = await axios.get(`${ML_SERVICE_URL}/sample-csv`, {
        timeout: 10000,
      });
      csvText = mlRes.data;
    } catch {
      const localPath = path.resolve(
        __dirname,
        "../../ml-service/data/sample_retail_sales_60d.csv"
      );
      csvText = await fs.readFile(localPath, "utf-8");
    }

    res.setHeader("Content-Type", "text/csv");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="sample_retail_sales_60d.csv"'
    );
    res.send(csvText);
  } catch (error) {
    console.error("Sample CSV error:", error);
    res.status(500).json({ error: "Could not generate sample CSV." });
  }
});

// POST /api/inventory/upload-csv — forward in-memory CSV to Python ML, persist to MongoDB
router.post("/upload-csv", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No CSV file uploaded." });
    }

    const leadTimeDays = req.query.lead_time_days || 3;
    const mlResult = await forwardCsvBufferToMl(
      req.file.buffer,
      req.file.originalname,
      leadTimeDays
    );

    await persistForecastBatch(
      mlResult.products || [],
      mlResult.bundles || [],
      mlResult.schema_info || null,
      req.file.originalname || "uploaded.csv"
    );
    const payload = await buildDashboardPayload();

    const warnings = mlResult.schema_info?.warnings || [];
    const suffix = warnings.length > 0 ? ` (${warnings[0]})` : "";

    res.json({
      message: `Forecasted ${payload.products.length} products successfully.${suffix}`,
      ...payload,
    });
  } catch (error) {
    const msg = formatMlError(error);
    console.error("CSV upload/forecast failed:", msg);
    res.status(error?.response?.status && error.response.status < 500 ? error.response.status : 502).json({
      error: msg,
    });
  }
});

// POST /api/inventory/load-sample — one-click demo pipeline execution
router.post("/load-sample", async (_req, res) => {
  try {
    let csvBuffer;
    try {
      const mlCsv = await axios.get(`${ML_SERVICE_URL}/sample-csv`, {
        timeout: 10000,
      });
      csvBuffer = Buffer.from(mlCsv.data, "utf-8");
    } catch {
      const localPath = path.resolve(
        __dirname,
        "../../ml-service/data/sample_retail_sales_60d.csv"
      );
      csvBuffer = await fs.readFile(localPath);
    }

    const mlResult = await forwardCsvBufferToMl(
      csvBuffer,
      "sample_retail_sales_60d.csv",
      3
    );

    await persistForecastBatch(
      mlResult.products || [],
      mlResult.bundles || [],
      mlResult.schema_info || null,
      "sample_retail_sales_60d.csv"
    );
    const payload = await buildDashboardPayload();

    res.json({
      message: `Loaded sample dataset (${payload.products.length} products forecasted).`,
      ...payload,
    });
  } catch (error) {
    const msg = formatMlError(error);
    console.error("Load sample failed:", msg);
    res.status(502).json({
      error: msg,
    });
  }
});

// POST /api/inventory/pos-checkout — deduct stock in MongoDB & emit real-time stockout alerts
router.post("/pos-checkout", async (req, res) => {
  try {
    const rawItems = Array.isArray(req.body.items)
      ? req.body.items
      : [{ product_id: req.body.product_id, quantity: req.body.quantity }];

    const validItems = rawItems.filter(
      (i) => i.product_id && Number(i.quantity) > 0
    );

    if (validItems.length === 0) {
      return res
        .status(400)
        .json({ error: "Provide at least one product and positive quantity." });
    }

    const intel = await StoreIntelligence.findOne({ key: "latest" }).lean();
    const activeBatchId = intel?.batch_id || "default-batch";
    const activeDatasetName = intel?.dataset_name || "";

    const transactions = [];
    const alerts = [];

    for (const item of validItems) {
      const qty = Math.floor(Number(item.quantity));
      const product = await ProductForecast.findOne({
        product_id: item.product_id,
      });

      if (!product) {
        return res
          .status(404)
          .json({ error: `Product ${item.product_id} not found.` });
      }
      if (product.current_stock < qty) {
        return res.status(400).json({
          error: `Insufficient stock for ${product.product_name} (available: ${product.current_stock}, requested: ${qty}).`,
        });
      }

      const stockBefore = product.current_stock;
      const statusBefore = product.status;
      product.current_stock = stockBefore - qty;
      recalculateProductMetrics(product);
      await product.save();

      const tx = await PosTransaction.create({
        batch_id: activeBatchId,
        dataset_name: activeDatasetName,
        product_id: product.product_id,
        product_name: product.product_name,
        quantity: qty,
        unit_price: product.price,
        total_amount: Number((qty * product.price).toFixed(2)),
        stock_before: stockBefore,
        stock_after: product.current_stock,
        status_after: product.status,
      });

      transactions.push(tx);

      if (
        product.status === "CRITICAL" ||
        (statusBefore === "HEALTHY" && product.status === "WARNING") ||
        product.current_stock === 0
      ) {
        alerts.push({
          product_id: product.product_id,
          product_name: product.product_name,
          status: product.status,
          current_stock: product.current_stock,
          days_until_stockout: product.days_until_stockout,
          message:
            product.current_stock === 0
              ? `OUT OF STOCK: ${product.product_name} reached 0 units!`
              : `${product.status} ALERT: ${product.product_name} down to ${product.current_stock} units (${product.days_until_stockout} days cover left).`,
        });
      }
    }

    const payload = await buildDashboardPayload();

    res.json({
      message: "POS checkout completed.",
      transactions,
      alerts,
      ...payload,
    });
  } catch (error) {
    console.error("POS checkout failed:", error);
    res.status(500).json({ error: "POS checkout failed." });
  }
});

// POST /api/inventory/purchase-orders — create a Purchase Order (and optionally receive stock)
router.post("/purchase-orders", async (req, res) => {
  try {
    const { product_id, order_qty, supplier_name, notes, receive_now } =
      req.body;

    const qty = Math.floor(Number(order_qty));
    if (!product_id || !qty || qty <= 0) {
      return res
        .status(400)
        .json({ error: "Valid product_id and positive order_qty required." });
    }

    const product = await ProductForecast.findOne({ product_id });
    if (!product) {
      return res.status(404).json({ error: "Product not found." });
    }

    const intel = await StoreIntelligence.findOne({ key: "latest" }).lean();
    const activeBatchId = intel?.batch_id || "default-batch";
    const activeDatasetName = intel?.dataset_name || "";

    const poNumber = `PO-${Date.now().toString().slice(-6)}`;
    // Assume wholesale unit cost is ~65% of retail price
    const unitCost = Number((product.price * 0.65).toFixed(2));

    const po = await PurchaseOrder.create({
      batch_id: activeBatchId,
      dataset_name: activeDatasetName,
      po_number: poNumber,
      product_id: product.product_id,
      product_name: product.product_name,
      order_qty: qty,
      unit_price: unitCost,
      estimated_cost: Number((qty * unitCost).toFixed(2)),
      supplier_name: supplier_name || "Primary Wholesale Supplier",
      notes: notes || "",
      status: receive_now ? "RECEIVED" : "ORDERED",
    });

    if (receive_now) {
      product.current_stock += qty;
      recalculateProductMetrics(product);
      await product.save();
    }

    const payload = await buildDashboardPayload();

    res.status(201).json({
      message: receive_now
        ? `Purchase Order ${poNumber} received (+${qty} units added to stock).`
        : `Purchase Order ${poNumber} generated.`,
      purchaseOrder: po,
      ...payload,
    });
  } catch (error) {
    console.error("Purchase order error:", error);
    res.status(500).json({ error: "Failed to create purchase order." });
  }
});

// PATCH /api/inventory/products/:productId/apply-markdown — apply suggested clearance markdown
router.patch("/products/:productId/apply-markdown", async (req, res) => {
  try {
    const product = await ProductForecast.findOne({
      product_id: req.params.productId,
    });
    if (!product) {
      return res.status(404).json({ error: "Product not found." });
    }
    if (!product.suggested_discount_pct || product.markdown_applied) {
      return res
        .status(400)
        .json({ error: "No active markdown recommendation to apply." });
    }

    product.price = product.markdown_price;
    product.markdown_applied = true;
    // Boost projected velocity slightly due to clearance markdown
    const lift = 1 + product.suggested_discount_pct / 100 * 1.4;
    product.avg_daily_demand = Number((product.avg_daily_demand * lift).toFixed(2));
    product.predicted_14d_demand = Number((product.avg_daily_demand * 14).toFixed(2));
    recalculateProductMetrics(product);
    await product.save();

    const payload = await buildDashboardPayload();

    res.json({
      message: `Applied ${product.suggested_discount_pct}% markdown to ${product.product_name}.`,
      ...payload,
    });
  } catch (error) {
    console.error("Apply markdown error:", error);
    res.status(500).json({ error: "Failed to apply markdown." });
  }
});

// POST /api/inventory/ai-copilot — natural-language retail AI assistant
router.post("/ai-copilot", async (req, res) => {
  try {
    const question = String(req.body?.question || "").trim();
    if (!question) {
      return res.status(400).json({ error: "Please enter a question." });
    }

    const payload = await buildDashboardPayload();
    if (!payload.products.length) {
      return res.json({
        answer:
          "No inventory data is loaded yet. Upload a CSV or click **Load Demo Dataset** first so I can analyze your SKUs!",
        mode: "local-ai",
        suggestedFollowups: [],
      });
    }

    const reply = await askInventoryCopilot({
      question,
      products: payload.products,
      bundles: payload.bundles,
      summary: payload.summary,
    });

    res.json(reply);
  } catch (error) {
    console.error("AI Copilot error:", error);
    res.status(500).json({ error: "AI Copilot could not process your request." });
  }
});

export default router;
