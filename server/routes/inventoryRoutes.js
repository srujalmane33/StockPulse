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
import { DatasetSession } from "../models/DatasetSession.js";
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

function csvCell(value) {
  const str = String(value ?? "");
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function serializeProductsToCsv(products = []) {
  const rows = [];
  for (const prod of products) {
    const hist = Array.isArray(prod.historical_series)
      ? prod.historical_series
      : [];
    for (const pt of hist) {
      rows.push({
        date: pt.date,
        product_id: prod.product_id,
        product_name: prod.product_name,
        units_sold: pt.units_sold,
        price: prod.price,
        current_stock: prod.current_stock,
      });
    }
  }
  rows.sort(
    (a, b) =>
      a.date.localeCompare(b.date) || a.product_id.localeCompare(b.product_id)
  );
  const header = "date,product_id,product_name,units_sold,price,current_stock";
  const lines = rows.map(
    (r) =>
      `${csvCell(r.date)},${csvCell(r.product_id)},${csvCell(
        r.product_name
      )},${r.units_sold},${r.price},${r.current_stock}`
  );
  return [header, ...lines].join("\n");
}

function parseCsvLine(line, delimiter) {
  const result = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function appendProductRowsToExistingCsv(rawCsvText, mappedColumns = {}, newRows = []) {
  const cleanText = String(rawCsvText || "").replace(/^\uFEFF/, "").trimEnd();
  if (!cleanText) return "";

  const firstNewline = cleanText.search(/\r?\n/);
  const headerLine = firstNewline === -1 ? cleanText : cleanText.slice(0, firstNewline);
  const delimiter = headerLine.includes(";")
    ? ";"
    : headerLine.includes("\t")
    ? "\t"
    : headerLine.includes("|")
    ? "|"
    : ",";

  const headers = parseCsvLine(headerLine, delimiter);
  const appendedLines = newRows.map((row) =>
    headers
      .map((origCol) => {
        const canonical =
          mappedColumns?.[origCol] ||
          origCol.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_");
        switch (canonical) {
          case "date":
            return csvCell(row.date);
          case "product_id":
            return csvCell(row.product_id);
          case "product_name":
            return csvCell(row.product_name);
          case "units_sold":
            return row.units_sold;
          case "price":
            return row.price;
          case "revenue":
            return Number((row.units_sold * row.price).toFixed(2));
          case "current_stock":
            return row.current_stock;
          default:
            return "";
        }
      })
      .join(delimiter)
  );

  return [cleanText, ...appendedLines].join("\n") + "\n";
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
  datasetName = "uploaded.csv",
  rawCsvText = ""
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
      raw_csv_text: rawCsvText || serializeProductsToCsv(products),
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

async function processIncomingCsv(csvBuffer, filename, leadTimeDays = 3) {
  const rawFileHash = createHash("sha256").update(csvBuffer).digest("hex");
  let workingText = csvBuffer.toString("utf-8");

  let mlResult = await forwardCsvBufferToMl(csvBuffer, filename, leadTimeDays);
  const uploadedBatchId = computeDatasetBatchId(mlResult.products || []);

  // Check if this CSV previously had products added in-app
  const session = await DatasetSession.findOne({
    known_hashes: { $in: [rawFileHash, uploadedBatchId] },
  }).lean();

  let restoredAddedCount = 0;
  if (session?.added_products?.length) {
    const existingIds = new Set(
      (mlResult.products || []).map((p) => p.product_id.toLowerCase())
    );
    const missingProducts = session.added_products.filter(
      (ap) => !existingIds.has(String(ap.product_id).toLowerCase())
    );
    if (missingProducts.length > 0) {
      const missingRows = missingProducts.flatMap((ap) => ap.rows || []);
      if (missingRows.length > 0) {
        workingText = appendProductRowsToExistingCsv(
          workingText,
          mlResult.schema_info?.mapped_columns || {},
          missingRows
        );
        mlResult = await forwardCsvBufferToMl(
          Buffer.from(workingText, "utf-8"),
          filename,
          leadTimeDays
        );
        restoredAddedCount = missingProducts.length;
      }
    }
  }

  const finalBatchId = computeDatasetBatchId(mlResult.products || []);
  await DatasetSession.findOneAndUpdate(
    {
      known_hashes: { $in: [rawFileHash, uploadedBatchId, finalBatchId] },
    },
    {
      $set: {
        current_batch_id: finalBatchId,
        dataset_name: filename,
      },
      $addToSet: {
        known_hashes: { $each: [rawFileHash, uploadedBatchId, finalBatchId] },
      },
    },
    { upsert: true, new: true }
  );

  await persistForecastBatch(
    mlResult.products || [],
    mlResult.bundles || [],
    mlResult.schema_info || null,
    filename,
    workingText
  );

  return { mlResult, restoredAddedCount };
}

// POST /api/inventory/upload-csv — forward in-memory CSV to Python ML, persist to MongoDB
router.post("/upload-csv", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No CSV file uploaded." });
    }

    const leadTimeDays = req.query.lead_time_days || 3;
    const { mlResult, restoredAddedCount } = await processIncomingCsv(
      req.file.buffer,
      req.file.originalname || "uploaded.csv",
      leadTimeDays
    );
    const payload = await buildDashboardPayload();

    const warnings = mlResult.schema_info?.warnings || [];
    const notes = [];
    if (restoredAddedCount > 0) {
      notes.push(`restored ${restoredAddedCount} previously added product(s)`);
    }
    if (warnings.length > 0) {
      notes.push(warnings[0]);
    }
    const suffix = notes.length > 0 ? ` (${notes.join("; ")})` : "";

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

    const { restoredAddedCount } = await processIncomingCsv(
      csvBuffer,
      "sample_retail_sales_60d.csv",
      3
    );
    const payload = await buildDashboardPayload();

    const suffix =
      restoredAddedCount > 0
        ? ` (restored ${restoredAddedCount} previously added product(s))`
        : "";

    res.json({
      message: `Loaded sample dataset (${payload.products.length} products forecasted).${suffix}`,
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

// GET /api/inventory/export-csv — download active catalog (with added products & updated stock) as CSV
router.get("/export-csv", async (_req, res) => {
  try {
    const [products, intel] = await Promise.all([
      ProductForecast.find().lean(),
      StoreIntelligence.findOne({ key: "latest" }).lean(),
    ]);

    if (!products.length) {
      return res.status(404).json({ error: "No active CSV dataset to export." });
    }

    const csvText = intel?.raw_csv_text || serializeProductsToCsv(products);
    const rawName = (intel?.dataset_name || "updated_inventory.csv").replace(
      /[^a-zA-Z0-9._-]/g,
      "_"
    );
    const filename = rawName.toLowerCase().endsWith(".csv")
      ? rawName
      : `${rawName}.csv`;

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(csvText);
  } catch (error) {
    console.error("Export CSV error:", error);
    res.status(500).json({ error: "Failed to export CSV." });
  }
});

// POST /api/inventory/products — append a new product into the active CSV, re-run ML, and persist
router.post("/products", async (req, res) => {
  try {
    const productId = String(req.body?.product_id || "").trim();
    const productName = String(req.body?.product_name || "").trim();
    const price = Number(req.body?.price);
    const currentStock = Math.floor(Number(req.body?.current_stock));
    const avgDailySales = Number(req.body?.avg_daily_sales ?? 0);
    const historyDays = Math.min(
      60,
      Math.max(3, Math.floor(Number(req.body?.history_days || 14)))
    );

    if (!productId || !productName) {
      return res
        .status(400)
        .json({ error: "Product ID and Product Name are required." });
    }
    if (!Number.isFinite(price) || price < 0) {
      return res
        .status(400)
        .json({ error: "Price must be a valid non-negative number." });
    }
    if (!Number.isFinite(currentStock) || currentStock < 0) {
      return res
        .status(400)
        .json({ error: "Current stock must be a non-negative integer." });
    }
    if (!Number.isFinite(avgDailySales) || avgDailySales < 0) {
      return res
        .status(400)
        .json({ error: "Estimated daily sales must be 0 or greater." });
    }

    const [existingProducts, intel] = await Promise.all([
      ProductForecast.find().lean(),
      StoreIntelligence.findOne({ key: "latest" }).lean(),
    ]);

    if (!existingProducts.length) {
      return res.status(400).json({
        error: "No existing CSV file is loaded. Please upload a CSV file first.",
      });
    }

    if (
      existingProducts.some(
        (p) => p.product_id.toLowerCase() === productId.toLowerCase()
      )
    ) {
      return res.status(400).json({
        error: `Product ${productId} already exists in the active CSV dataset.`,
      });
    }

    const oldBatchId = intel?.batch_id || null;
    const datasetName = intel?.dataset_name || "uploaded.csv";
    const baseCsvText = intel?.raw_csv_text || serializeProductsToCsv(existingProducts);

    // Determine end date from active CSV
    const lastHistDates = existingProducts
      .map(
        (p) =>
          p.historical_series?.[p.historical_series.length - 1]?.date || null
      )
      .filter(Boolean)
      .sort();
    const endDateStr =
      lastHistDates[lastHistDates.length - 1] ||
      new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const endDate = new Date(`${endDateStr}T00:00:00Z`);

    // Build daily rows for the new product and append directly onto the existing CSV text
    const newProductRows = [];
    for (let offset = historyDays - 1; offset >= 0; offset -= 1) {
      const dt = new Date(endDate.getTime() - offset * 86400000);
      const dayOfWeek = dt.getUTCDay();
      const isWeekend = dayOfWeek === 5 || dayOfWeek === 6 || dayOfWeek === 0;
      const multiplier = isWeekend ? 1.15 : 0.94;
      const units = Math.max(0, Math.round(avgDailySales * multiplier));
      newProductRows.push({
        date: dt.toISOString().slice(0, 10),
        product_id: productId,
        product_name: productName,
        units_sold: units,
        price: Number(price.toFixed(2)),
        current_stock: currentStock,
      });
    }

    const updatedCsvText = appendProductRowsToExistingCsv(
      baseCsvText,
      intel?.schema_info?.mapped_columns || {},
      newProductRows
    );
    const mlResult = await forwardCsvBufferToMl(
      Buffer.from(updatedCsvText, "utf-8"),
      datasetName,
      3
    );

    await persistForecastBatch(
      mlResult.products || [],
      mlResult.bundles || [],
      mlResult.schema_info || null,
      datasetName,
      updatedCsvText
    );

    const newBatchId = computeDatasetBatchId(mlResult.products || []);

    await DatasetSession.findOneAndUpdate(
      {
        known_hashes: { $in: [oldBatchId, newBatchId].filter(Boolean) },
      },
      {
        $set: {
          current_batch_id: newBatchId,
          dataset_name: datasetName,
        },
        $addToSet: {
          known_hashes: { $each: [oldBatchId, newBatchId].filter(Boolean) },
        },
        $push: {
          added_products: {
            product_id: productId,
            product_name: productName,
            rows: newProductRows,
          },
        },
      },
      { upsert: true, new: true }
    );

    if (oldBatchId && newBatchId && oldBatchId !== newBatchId) {
      await Promise.all([
        PosTransaction.updateMany(
          { batch_id: oldBatchId },
          { $set: { batch_id: newBatchId, dataset_name: datasetName } }
        ),
        PurchaseOrder.updateMany(
          { batch_id: oldBatchId },
          { $set: { batch_id: newBatchId, dataset_name: datasetName } }
        ),
      ]);
    }

    const payload = await buildDashboardPayload();
    const createdProduct =
      payload.products.find((p) => p.product_id === productId) || null;

    res.status(201).json({
      message: `Added ${productName} (${productId}) to ${datasetName} and updated ML forecasts.`,
      addedProduct: createdProduct,
      ...payload,
    });
  } catch (error) {
    const msg = formatMlError(error);
    console.error("Add product to CSV failed:", msg);
    res.status(502).json({ error: msg });
  }
});

export default router;
