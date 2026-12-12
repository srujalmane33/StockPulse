import express from "express";
import multer from "multer";
import axios from "axios";
import FormData from "form-data";
import fs from "fs/promises";
import path from "path";
import { createHash } from "crypto";
import { fileURLToPath } from "url";

import { Store } from "../models/Store.js";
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

const STORE_PALETTE = [
  "#4f46e5",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#8b5cf6",
  "#14b8a6",
  "#f97316",
];

const DEMO_STORES = [
  {
    store_id: "store-downtown",
    name: "Downtown Flagship",
    location: "New York, NY",
    store_type: "Flagship",
    manager_name: "Alex Rivera",
    color: "#4f46e5",
    seed: 42,
    demand_scale: 1.0,
    stock_scale: 1.0,
    profile: "flagship",
  },
  {
    store_id: "store-westside",
    name: "Westside Market",
    location: "Los Angeles, CA",
    store_type: "Mall Outlet",
    manager_name: "Maya Chen",
    color: "#0ea5e9",
    seed: 108,
    demand_scale: 0.84,
    stock_scale: 1.24,
    profile: "westside",
  },
  {
    store_id: "store-airport",
    name: "Airport Express",
    location: "Chicago, IL",
    store_type: "Urban Express",
    manager_name: "Jordan Patel",
    color: "#10b981",
    seed: 214,
    demand_scale: 1.18,
    stock_scale: 0.78,
    profile: "airport",
  },
];

function slugifyStoreId(name) {
  const base = String(name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 28);
  return base ? `store-${base}` : `store-${Date.now().toString().slice(-6)}`;
}

async function ensureDefaultStoresAndMigrate() {
  let stores = await Store.find().sort({ createdAt: 1 }).lean();
  if (stores.length === 0) {
    await Store.create({
      store_id: DEMO_STORES[0].store_id,
      name: DEMO_STORES[0].name,
      location: DEMO_STORES[0].location,
      store_type: DEMO_STORES[0].store_type,
      manager_name: DEMO_STORES[0].manager_name,
      color: DEMO_STORES[0].color,
    });
    stores = await Store.find().sort({ createdAt: 1 }).lean();
  }

  const primaryStoreId = stores[0].store_id;

  // Migrate any legacy documents missing store_id
  await Promise.all([
    ProductForecast.updateMany(
      { $or: [{ store_id: { $exists: false } }, { store_id: "" }, { store_id: null }] },
      { $set: { store_id: primaryStoreId } }
    ),
    PosTransaction.updateMany(
      { $or: [{ store_id: { $exists: false } }, { store_id: "" }, { store_id: null }] },
      { $set: { store_id: primaryStoreId, store_name: stores[0].name } }
    ),
    PurchaseOrder.updateMany(
      { $or: [{ store_id: { $exists: false } }, { store_id: "" }, { store_id: null }] },
      { $set: { store_id: primaryStoreId, store_name: stores[0].name } }
    ),
    DatasetSession.updateMany(
      { $or: [{ store_id: { $exists: false } }, { store_id: "" }, { store_id: null }] },
      { $set: { store_id: primaryStoreId } }
    ),
  ]);

  const legacyIntel = await StoreIntelligence.findOne({ key: "latest" }).lean();
  if (legacyIntel) {
    const existingPrimaryIntel = await StoreIntelligence.findOne({
      key: primaryStoreId,
    }).lean();
    if (!existingPrimaryIntel) {
      await StoreIntelligence.findOneAndUpdate(
        { key: "latest" },
        { $set: { key: primaryStoreId, store_id: primaryStoreId } }
      );
    } else {
      await StoreIntelligence.deleteOne({ key: "latest" });
    }
  }

  return stores;
}

async function resolveStoreId(requestedStoreId, stores) {
  if (requestedStoreId === "ALL") return "ALL";
  if (requestedStoreId && stores.some((s) => s.store_id === requestedStoreId)) {
    return requestedStoreId;
  }
  return stores[0]?.store_id || "store-downtown";
}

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

function serializeProductsToCsv(products = [], includeStoreColumn = false) {
  const rows = [];
  for (const prod of products) {
    const hist = Array.isArray(prod.historical_series)
      ? prod.historical_series
      : [];
    for (const pt of hist) {
      rows.push({
        store_id: prod.store_id || "",
        store_name: prod.store_name || "",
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
      a.store_id.localeCompare(b.store_id) ||
      a.date.localeCompare(b.date) ||
      a.product_id.localeCompare(b.product_id)
  );
  const header = includeStoreColumn
    ? "store_id,store_name,date,product_id,product_name,units_sold,price,current_stock"
    : "date,product_id,product_name,units_sold,price,current_stock";
  const lines = rows.map((r) =>
    includeStoreColumn
      ? `${csvCell(r.store_id)},${csvCell(r.store_name)},${csvCell(r.date)},${csvCell(
          r.product_id
        )},${csvCell(r.product_name)},${r.units_sold},${r.price},${r.current_stock}`
      : `${csvCell(r.date)},${csvCell(r.product_id)},${csvCell(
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

function splitCsvByStoreColumn(csvText) {
  const cleanText = String(csvText || "").replace(/^\uFEFF/, "").trim();
  if (!cleanText) return null;
  const lines = cleanText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return null;

  const headerLine = lines[0];
  const delimiter = headerLine.includes(";")
    ? ";"
    : headerLine.includes("\t")
    ? "\t"
    : headerLine.includes("|")
    ? "|"
    : ",";
  const headers = parseCsvLine(headerLine, delimiter);
  const normHeaders = headers.map((h) =>
    h.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_")
  );
  const storeColIdx = normHeaders.findIndex((h) =>
    ["store_id", "store_name", "store", "branch", "outlet", "shop", "location"].includes(h)
  );
  if (storeColIdx === -1) return null;

  const groups = new Map();
  for (let i = 1; i < lines.length; i += 1) {
    const cells = parseCsvLine(lines[i], delimiter);
    const storeVal = (cells[storeColIdx] || "").trim();
    if (!storeVal) continue;
    if (!groups.has(storeVal)) groups.set(storeVal, []);
    groups.get(storeVal).push(lines[i]);
  }
  if (groups.size <= 1) return null;

  const slices = [];
  for (const [storeLabel, rowLines] of groups.entries()) {
    slices.push({
      storeLabel,
      csvText: [headerLine, ...rowLines].join("\n") + "\n",
    });
  }
  return slices;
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
  storeId,
  products,
  bundles = [],
  schemaInfo = null,
  datasetName = "uploaded.csv",
  rawCsvText = ""
) {
  const batchId = computeDatasetBatchId(products);
  const taggedProducts = products.map((p) => ({
    ...p,
    store_id: storeId,
  }));

  await ProductForecast.deleteMany({ store_id: storeId });
  if (taggedProducts.length > 0) {
    await ProductForecast.insertMany(taggedProducts);
  }
  await StoreIntelligence.findOneAndUpdate(
    { key: storeId },
    {
      key: storeId,
      store_id: storeId,
      batch_id: batchId,
      dataset_name: datasetName,
      raw_csv_text: rawCsvText || serializeProductsToCsv(taggedProducts),
      bundles: bundles || [],
      schema_info: schemaInfo || { mapped_columns: {}, warnings: [] },
    },
    { upsert: true, new: true }
  );
  return ProductForecast.find({ store_id: storeId })
    .sort({
      days_until_stockout: 1,
      predicted_14d_demand: -1,
    })
    .lean();
}

async function buildDashboardPayload(requestedStoreId = null) {
  const stores = await ensureDefaultStoresAndMigrate();
  const activeStoreId = await resolveStoreId(requestedStoreId, stores);
  const storeById = new Map(stores.map((s) => [s.store_id, s]));

  const [allProductsRaw, allIntels] = await Promise.all([
    ProductForecast.find()
      .sort({ days_until_stockout: 1, predicted_14d_demand: -1 })
      .lean(),
    StoreIntelligence.find().lean(),
  ]);

  const intelByStore = new Map(
    allIntels.map((intel) => [intel.store_id || intel.key, intel])
  );

  // Enrich every product with store metadata
  const allProducts = allProductsRaw.map((p) => {
    const st = storeById.get(p.store_id);
    return {
      ...p,
      store_name: st?.name || p.store_id,
      store_location: st?.location || "",
      store_color: st?.color || "#4f46e5",
    };
  });

  // Compute per-store comparison metrics for multi-store graphs
  const storeComparison = stores.map((st) => {
    const stProducts = allProducts.filter((p) => p.store_id === st.store_id);
    const stIntel = intelByStore.get(st.store_id);
    const stBundles = stIntel?.bundles || [];
    const stSummary = computeSummary(stProducts, stBundles);
    const avgCover =
      stProducts.length > 0
        ? Number(
            (
              stProducts.reduce(
                (acc, p) => acc + Math.min(90, p.days_until_stockout || 0),
                0
              ) / stProducts.length
            ).toFixed(1)
          )
        : 0;

    return {
      store_id: st.store_id,
      name: st.name,
      location: st.location,
      store_type: st.store_type,
      manager_name: st.manager_name,
      color: st.color,
      dataset_name: stIntel?.dataset_name || null,
      avg_stock_cover_days: avgCover,
      ...stSummary,
    };
  });

  const isAllMode = activeStoreId === "ALL";
  const scopedProducts = isAllMode
    ? allProducts
    : allProducts.filter((p) => p.store_id === activeStoreId);

  const scopedBundles = isAllMode
    ? stores.flatMap((st) => {
        const intel = intelByStore.get(st.store_id);
        return (intel?.bundles || []).map((b) => ({
          ...b,
          store_id: st.store_id,
          store_name: st.name,
        }));
      })
    : (intelByStore.get(activeStoreId)?.bundles || []).map((b) => ({
        ...b,
        store_id: activeStoreId,
        store_name: storeById.get(activeStoreId)?.name || activeStoreId,
      }));

  const activeIntel = isAllMode ? null : intelByStore.get(activeStoreId);
  const activeBatchId = activeIntel?.batch_id;

  const [recentTransactions, purchaseOrders] = await Promise.all([
    isAllMode
      ? PosTransaction.find().sort({ createdAt: -1 }).limit(25).lean()
      : activeBatchId
      ? PosTransaction.find({ store_id: activeStoreId, batch_id: activeBatchId })
          .sort({ createdAt: -1 })
          .limit(20)
          .lean()
      : Promise.resolve([]),
    isAllMode
      ? PurchaseOrder.find().sort({ createdAt: -1 }).limit(25).lean()
      : activeBatchId
      ? PurchaseOrder.find({ store_id: activeStoreId, batch_id: activeBatchId })
          .sort({ createdAt: -1 })
          .limit(20)
          .lean()
      : Promise.resolve([]),
  ]);

  const summary = {
    ...computeSummary(scopedProducts, scopedBundles),
    store_count: stores.length,
    populated_store_count: storeComparison.filter((s) => s.total_products > 0)
      .length,
  };
  const briefing = buildMorningBriefing(scopedProducts, scopedBundles, summary);

  return {
    stores,
    activeStoreId,
    activeStore: isAllMode ? null : storeById.get(activeStoreId) || null,
    storeComparison,
    summary,
    products: scopedProducts,
    bundles: scopedBundles,
    briefing,
    datasetName: isAllMode
      ? `${stores.length} Stores Network`
      : activeIntel?.dataset_name || null,
    schemaInfo: activeIntel?.schema_info || null,
    recentTransactions,
    purchaseOrders,
  };
}

async function processIncomingCsvForStore(
  storeId,
  csvBuffer,
  filename,
  leadTimeDays = 3
) {
  const rawFileHash = createHash("sha256").update(csvBuffer).digest("hex");
  let workingText = csvBuffer.toString("utf-8");

  let mlResult = await forwardCsvBufferToMl(csvBuffer, filename, leadTimeDays);
  const uploadedBatchId = computeDatasetBatchId(mlResult.products || []);

  const session = await DatasetSession.findOne({
    store_id: storeId,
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
      store_id: storeId,
      known_hashes: { $in: [rawFileHash, uploadedBatchId, finalBatchId] },
    },
    {
      $set: {
        store_id: storeId,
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
    storeId,
    mlResult.products || [],
    mlResult.bundles || [],
    mlResult.schema_info || null,
    filename,
    workingText
  );

  return { mlResult, restoredAddedCount };
}

async function fetchSampleCsvBuffer({
  seed = 42,
  demandScale = 1.0,
  stockScale = 1.0,
  profile = "flagship",
} = {}) {
  try {
    const mlCsv = await axios.get(`${ML_SERVICE_URL}/sample-csv`, {
      params: {
        seed,
        demand_scale: demandScale,
        stock_scale: stockScale,
        profile,
      },
      timeout: 15000,
    });
    return Buffer.from(mlCsv.data, "utf-8");
  } catch {
    const localPath = path.resolve(
      __dirname,
      "../../ml-service/data/sample_retail_sales_60d.csv"
    );
    return fs.readFile(localPath);
  }
}

// GET /api/inventory — load dashboard state (all stores or specific store)
router.get("/", async (req, res) => {
  try {
    const requestedStoreId = req.query.store_id || null;
    const payload = await buildDashboardPayload(requestedStoreId);
    res.json(payload);
  } catch (error) {
    console.error("Failed to fetch inventory:", error);
    res.status(500).json({ error: "Failed to load inventory data." });
  }
});

// GET /api/inventory/stores — list all stores
router.get("/stores", async (_req, res) => {
  try {
    const stores = await ensureDefaultStoresAndMigrate();
    res.json({ stores });
  } catch (error) {
    console.error("Failed to list stores:", error);
    res.status(500).json({ error: "Failed to list stores." });
  }
});

// POST /api/inventory/stores — create a new store (optionally seeded with sample data)
router.post("/stores", async (req, res) => {
  try {
    const stores = await ensureDefaultStoresAndMigrate();
    const name = String(req.body?.name || "").trim();
    const location = String(req.body?.location || "Main Street").trim();
    const storeType = String(req.body?.store_type || "Flagship").trim();
    const managerName = String(req.body?.manager_name || "Store Manager").trim();
    const seedSample = Boolean(req.body?.seed_sample);

    if (!name) {
      return res.status(400).json({ error: "Store name is required." });
    }

    let candidateId = slugifyStoreId(name);
    if (stores.some((s) => s.store_id === candidateId)) {
      candidateId = `${candidateId}-${Date.now().toString().slice(-4)}`;
    }

    const color = STORE_PALETTE[stores.length % STORE_PALETTE.length];

    const created = await Store.create({
      store_id: candidateId,
      name,
      location,
      store_type: storeType,
      manager_name: managerName,
      color,
    });

    if (seedSample) {
      const seed = 100 + stores.length * 47;
      const demandScale = Number((0.8 + ((stores.length % 4) * 0.15)).toFixed(2));
      const stockScale = Number((1.2 - ((stores.length % 3) * 0.18)).toFixed(2));
      const csvBuffer = await fetchSampleCsvBuffer({
        seed,
        demandScale,
        stockScale,
        profile: stores.length % 2 === 0 ? "westside" : "airport",
      });
      await processIncomingCsvForStore(
        created.store_id,
        csvBuffer,
        `${created.store_id}_sales_60d.csv`,
        3
      );
    }

    const payload = await buildDashboardPayload(created.store_id);
    res.status(201).json({
      message: seedSample
        ? `Created store "${created.name}" and forecasted 15 sample SKUs.`
        : `Created empty store "${created.name}". Upload a CSV to run ML forecasting.`,
      createdStore: created,
      ...payload,
    });
  } catch (error) {
    console.error("Create store error:", error);
    res.status(500).json({ error: formatMlError(error) });
  }
});

// DELETE /api/inventory/stores/:storeId — delete a store and its data
router.delete("/stores/:storeId", async (req, res) => {
  try {
    const stores = await ensureDefaultStoresAndMigrate();
    if (stores.length <= 1) {
      return res
        .status(400)
        .json({ error: "Cannot delete the last remaining store." });
    }

    const targetId = req.params.storeId;
    const exists = stores.find((s) => s.store_id === targetId);
    if (!exists) {
      return res.status(404).json({ error: "Store not found." });
    }

    await Promise.all([
      Store.deleteOne({ store_id: targetId }),
      ProductForecast.deleteMany({ store_id: targetId }),
      StoreIntelligence.deleteMany({ store_id: targetId }),
      PosTransaction.deleteMany({ store_id: targetId }),
      PurchaseOrder.deleteMany({ store_id: targetId }),
      DatasetSession.deleteMany({ store_id: targetId }),
    ]);

    const payload = await buildDashboardPayload("ALL");
    res.json({
      message: `Removed store "${exists.name}".`,
      ...payload,
    });
  } catch (error) {
    console.error("Delete store error:", error);
    res.status(500).json({ error: "Failed to remove store." });
  }
});

// GET /api/inventory/sample-csv — serve realistic 60-day 15-product CSV template
router.get("/sample-csv", async (_req, res) => {
  try {
    const buf = await fetchSampleCsvBuffer();
    res.setHeader("Content-Type", "text/csv");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="sample_retail_sales_60d.csv"'
    );
    res.send(buf.toString("utf-8"));
  } catch (error) {
    console.error("Sample CSV error:", error);
    res.status(500).json({ error: "Could not generate sample CSV." });
  }
});

// POST /api/inventory/upload-csv — forward in-memory CSV to Python ML, persist per store (auto-splits multi-store CSVs)
router.post("/upload-csv", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No CSV file uploaded." });
    }

    const stores = await ensureDefaultStoresAndMigrate();
    const requestedStoreId = req.query.store_id || req.body?.store_id || null;
    const leadTimeDays = req.query.lead_time_days || 3;
    const filename = req.file.originalname || "uploaded.csv";
    const rawText = req.file.buffer.toString("utf-8");

    // Check if the uploaded CSV has a store/branch column with multiple stores
    const multiSlices = splitCsvByStoreColumn(rawText);
    if (multiSlices && multiSlices.length > 1) {
      let totalProducts = 0;
      for (const slice of multiSlices) {
        const candidateId = slugifyStoreId(slice.storeLabel);
        let existingStore = await Store.findOne({
          $or: [{ store_id: candidateId }, { name: slice.storeLabel }],
        }).lean();

        if (!existingStore) {
          const currentCount = await Store.countDocuments();
          existingStore = await Store.create({
            store_id: candidateId,
            name: slice.storeLabel,
            location: slice.storeLabel,
            store_type: "Mall Outlet",
            color: STORE_PALETTE[currentCount % STORE_PALETTE.length],
          });
        }

        const { mlResult } = await processIncomingCsvForStore(
          existingStore.store_id,
          Buffer.from(slice.csvText, "utf-8"),
          `${existingStore.store_id}_${filename}`,
          leadTimeDays
        );
        totalProducts += (mlResult.products || []).length;
      }

      const payload = await buildDashboardPayload("ALL");
      return res.json({
        message: `Auto-detected ${multiSlices.length} stores in CSV and forecasted ${totalProducts} SKU records.`,
        ...payload,
      });
    }

    // Single-store upload
    const targetStoreId =
      requestedStoreId && requestedStoreId !== "ALL"
        ? await resolveStoreId(requestedStoreId, stores)
        : stores[0].store_id;

    const { mlResult, restoredAddedCount } = await processIncomingCsvForStore(
      targetStoreId,
      req.file.buffer,
      filename,
      leadTimeDays
    );
    const payload = await buildDashboardPayload(
      requestedStoreId === "ALL" ? "ALL" : targetStoreId
    );

    const warnings = mlResult.schema_info?.warnings || [];
    const notes = [];
    if (restoredAddedCount > 0) {
      notes.push(`restored ${restoredAddedCount} previously added product(s)`);
    }
    if (warnings.length > 0) {
      notes.push(warnings[0]);
    }
    const suffix = notes.length > 0 ? ` (${notes.join("; ")})` : "";
    const targetStoreName =
      stores.find((s) => s.store_id === targetStoreId)?.name || targetStoreId;

    res.json({
      message: `Forecasted ${(mlResult.products || []).length} products for ${targetStoreName}.${suffix}`,
      ...payload,
    });
  } catch (error) {
    const msg = formatMlError(error);
    console.error("CSV upload/forecast failed:", msg);
    res
      .status(
        error?.response?.status && error.response.status < 500
          ? error.response.status
          : 502
      )
      .json({
        error: msg,
      });
  }
});

// POST /api/inventory/load-sample — load sample dataset for active store OR 3-store network
router.post("/load-sample", async (req, res) => {
  try {
    const stores = await ensureDefaultStoresAndMigrate();
    const requestedStoreId = req.query.store_id || req.body?.store_id || null;
    const isNetwork =
      req.body?.network === true ||
      req.query?.network === "true" ||
      requestedStoreId === "ALL";

    if (isNetwork) {
      // Ensure the 3 demo stores exist and populate each with its own realistic dataset
      for (const demo of DEMO_STORES) {
        await Store.findOneAndUpdate(
          { store_id: demo.store_id },
          {
            $setOnInsert: {
              store_id: demo.store_id,
              name: demo.name,
              location: demo.location,
              store_type: demo.store_type,
              manager_name: demo.manager_name,
              color: demo.color,
            },
          },
          { upsert: true, new: true }
        );

        const csvBuf = await fetchSampleCsvBuffer({
          seed: demo.seed,
          demandScale: demo.demand_scale,
          stockScale: demo.stock_scale,
          profile: demo.profile,
        });
        await processIncomingCsvForStore(
          demo.store_id,
          csvBuf,
          `${demo.store_id}_retail_60d.csv`,
          3
        );
      }

      const payload = await buildDashboardPayload("ALL");
      return res.json({
        message: `Loaded 3-Store Demo Network (${payload.products.length} SKU forecasts across ${DEMO_STORES.length} stores).`,
        ...payload,
      });
    }

    const targetStoreId = await resolveStoreId(requestedStoreId, stores);
    const storeIdx = Math.max(
      0,
      stores.findIndex((s) => s.store_id === targetStoreId)
    );
    const demoPreset = DEMO_STORES[storeIdx] || {
      seed: 42 + storeIdx * 53,
      demandScale: 1.0,
      stockScale: 1.0,
      profile: "flagship",
    };

    const csvBuffer = await fetchSampleCsvBuffer({
      seed: demoPreset.seed,
      demandScale: demoPreset.demand_scale || demoPreset.demandScale || 1.0,
      stockScale: demoPreset.stock_scale || demoPreset.stockScale || 1.0,
      profile: demoPreset.profile || "flagship",
    });

    const { restoredAddedCount } = await processIncomingCsvForStore(
      targetStoreId,
      csvBuffer,
      `${targetStoreId}_retail_60d.csv`,
      3
    );
    const payload = await buildDashboardPayload(targetStoreId);

    const suffix =
      restoredAddedCount > 0
        ? ` (restored ${restoredAddedCount} previously added product(s))`
        : "";
    const storeName =
      stores.find((s) => s.store_id === targetStoreId)?.name || targetStoreId;

    res.json({
      message: `Loaded sample dataset for ${storeName} (${payload.products.length} products forecasted).${suffix}`,
      ...payload,
    });
  } catch (error) {
    const msg = formatMlError(error);
    console.error("Load sample failed:", msg);
    res.status(502).json({ error: msg });
  }
});

// POST /api/inventory/pos-checkout — deduct stock in MongoDB & emit real-time stockout alerts
router.post("/pos-checkout", async (req, res) => {
  try {
    const stores = await ensureDefaultStoresAndMigrate();
    const storeById = new Map(stores.map((s) => [s.store_id, s]));
    const fallbackStoreId =
      req.body?.store_id && req.body.store_id !== "ALL"
        ? req.body.store_id
        : stores[0].store_id;
    const returnStoreId = req.body?.return_store_id || req.body?.store_id || fallbackStoreId;

    const rawItems = Array.isArray(req.body.items)
      ? req.body.items
      : [
          {
            product_id: req.body.product_id,
            quantity: req.body.quantity,
            store_id: req.body.store_id,
          },
        ];

    const validItems = rawItems.filter(
      (i) => i.product_id && Number(i.quantity) > 0
    );

    if (validItems.length === 0) {
      return res
        .status(400)
        .json({ error: "Provide at least one product and positive quantity." });
    }

    const transactions = [];
    const alerts = [];

    for (const item of validItems) {
      const qty = Math.floor(Number(item.quantity));
      const itemStoreId =
        item.store_id && item.store_id !== "ALL"
          ? item.store_id
          : fallbackStoreId;

      const [product, intel] = await Promise.all([
        ProductForecast.findOne({
          store_id: itemStoreId,
          product_id: item.product_id,
        }),
        StoreIntelligence.findOne({ key: itemStoreId }).lean(),
      ]);

      if (!product) {
        return res
          .status(404)
          .json({ error: `Product ${item.product_id} not found in store.` });
      }
      if (product.current_stock < qty) {
        return res.status(400).json({
          error: `Insufficient stock for ${product.product_name} (available: ${product.current_stock}, requested: ${qty}).`,
        });
      }

      const storeName = storeById.get(itemStoreId)?.name || itemStoreId;
      const stockBefore = product.current_stock;
      const statusBefore = product.status;
      product.current_stock = stockBefore - qty;
      recalculateProductMetrics(product);
      await product.save();

      const tx = await PosTransaction.create({
        store_id: itemStoreId,
        store_name: storeName,
        batch_id: intel?.batch_id || "default-batch",
        dataset_name: intel?.dataset_name || "",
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
          store_id: itemStoreId,
          store_name: storeName,
          product_id: product.product_id,
          product_name: product.product_name,
          status: product.status,
          current_stock: product.current_stock,
          days_until_stockout: product.days_until_stockout,
          message:
            product.current_stock === 0
              ? `OUT OF STOCK [${storeName}]: ${product.product_name} reached 0 units!`
              : `${product.status} ALERT [${storeName}]: ${product.product_name} down to ${product.current_stock} units (${product.days_until_stockout} days cover left).`,
        });
      }
    }

    const payload = await buildDashboardPayload(returnStoreId);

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
    const stores = await ensureDefaultStoresAndMigrate();
    const {
      product_id,
      store_id,
      return_store_id,
      order_qty,
      supplier_name,
      notes,
      receive_now,
    } = req.body;

    const targetStoreId =
      store_id && store_id !== "ALL" ? store_id : stores[0].store_id;
    const qty = Math.floor(Number(order_qty));
    if (!product_id || !qty || qty <= 0) {
      return res
        .status(400)
        .json({ error: "Valid product_id and positive order_qty required." });
    }

    const [product, intel] = await Promise.all([
      ProductForecast.findOne({ store_id: targetStoreId, product_id }),
      StoreIntelligence.findOne({ key: targetStoreId }).lean(),
    ]);

    if (!product) {
      return res.status(404).json({ error: "Product not found." });
    }

    const storeName =
      stores.find((s) => s.store_id === targetStoreId)?.name || targetStoreId;
    const poNumber = `PO-${Date.now().toString().slice(-6)}`;
    const unitCost = Number((product.price * 0.65).toFixed(2));

    const po = await PurchaseOrder.create({
      store_id: targetStoreId,
      store_name: storeName,
      batch_id: intel?.batch_id || "default-batch",
      dataset_name: intel?.dataset_name || "",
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

    const payload = await buildDashboardPayload(return_store_id || targetStoreId);

    res.status(201).json({
      message: receive_now
        ? `Purchase Order ${poNumber} received for ${storeName} (+${qty} units).`
        : `Purchase Order ${poNumber} generated for ${storeName}.`,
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
    const stores = await ensureDefaultStoresAndMigrate();
    const targetStoreId =
      req.body?.store_id && req.body.store_id !== "ALL"
        ? req.body.store_id
        : req.query?.store_id && req.query.store_id !== "ALL"
        ? req.query.store_id
        : stores[0].store_id;
    const returnStoreId =
      req.body?.return_store_id || req.query?.return_store_id || targetStoreId;

    const product = await ProductForecast.findOne({
      store_id: targetStoreId,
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
    const lift = 1 + (product.suggested_discount_pct / 100) * 1.4;
    product.avg_daily_demand = Number((product.avg_daily_demand * lift).toFixed(2));
    product.predicted_14d_demand = Number(
      (product.avg_daily_demand * 14).toFixed(2)
    );
    recalculateProductMetrics(product);
    await product.save();

    const payload = await buildDashboardPayload(returnStoreId);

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
    const storeId = req.body?.store_id || null;
    if (!question) {
      return res.status(400).json({ error: "Please enter a question." });
    }

    const payload = await buildDashboardPayload(storeId);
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
      storeComparison: payload.storeComparison,
      activeStoreName: payload.activeStore?.name || "All Stores Network",
    });

    res.json(reply);
  } catch (error) {
    console.error("AI Copilot error:", error);
    res.status(500).json({ error: "AI Copilot could not process your request." });
  }
});

// GET /api/inventory/export-csv — download active store or multi-store network CSV
router.get("/export-csv", async (req, res) => {
  try {
    const stores = await ensureDefaultStoresAndMigrate();
    const requestedStoreId = req.query.store_id || null;
    const activeStoreId = await resolveStoreId(requestedStoreId, stores);

    if (activeStoreId === "ALL") {
      const storeById = new Map(stores.map((s) => [s.store_id, s]));
      const allProducts = await ProductForecast.find().lean();
      if (!allProducts.length) {
        return res.status(404).json({ error: "No active CSV dataset to export." });
      }
      const enriched = allProducts.map((p) => ({
        ...p,
        store_name: storeById.get(p.store_id)?.name || p.store_id,
      }));
      const csvText = serializeProductsToCsv(enriched, true);
      res.setHeader("Content-Type", "text/csv");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="all_stores_inventory.csv"'
      );
      return res.send(csvText);
    }

    const [products, intel] = await Promise.all([
      ProductForecast.find({ store_id: activeStoreId }).lean(),
      StoreIntelligence.findOne({ key: activeStoreId }).lean(),
    ]);

    if (!products.length) {
      return res.status(404).json({ error: "No active CSV dataset to export." });
    }

    const csvText = intel?.raw_csv_text || serializeProductsToCsv(products);
    const rawName = (intel?.dataset_name || `${activeStoreId}_inventory.csv`).replace(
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

// POST /api/inventory/products — append a new product into the target store's CSV, re-run ML, and persist
router.post("/products", async (req, res) => {
  try {
    const stores = await ensureDefaultStoresAndMigrate();
    const targetStoreId =
      req.body?.store_id && req.body.store_id !== "ALL"
        ? await resolveStoreId(req.body.store_id, stores)
        : stores[0].store_id;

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
      ProductForecast.find({ store_id: targetStoreId }).lean(),
      StoreIntelligence.findOne({ key: targetStoreId }).lean(),
    ]);

    if (!existingProducts.length) {
      return res.status(400).json({
        error:
          "No existing CSV file is loaded for this store. Please upload a CSV file first.",
      });
    }

    if (
      existingProducts.some(
        (p) => p.product_id.toLowerCase() === productId.toLowerCase()
      )
    ) {
      return res.status(400).json({
        error: `Product ${productId} already exists in this store's CSV dataset.`,
      });
    }

    const oldBatchId = intel?.batch_id || null;
    const datasetName = intel?.dataset_name || `${targetStoreId}.csv`;
    const baseCsvText =
      intel?.raw_csv_text || serializeProductsToCsv(existingProducts);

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
      targetStoreId,
      mlResult.products || [],
      mlResult.bundles || [],
      mlResult.schema_info || null,
      datasetName,
      updatedCsvText
    );

    const newBatchId = computeDatasetBatchId(mlResult.products || []);

    await DatasetSession.findOneAndUpdate(
      {
        store_id: targetStoreId,
        known_hashes: { $in: [oldBatchId, newBatchId].filter(Boolean) },
      },
      {
        $set: {
          store_id: targetStoreId,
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
          { store_id: targetStoreId, batch_id: oldBatchId },
          { $set: { batch_id: newBatchId, dataset_name: datasetName } }
        ),
        PurchaseOrder.updateMany(
          { store_id: targetStoreId, batch_id: oldBatchId },
          { $set: { batch_id: newBatchId, dataset_name: datasetName } }
        ),
      ]);
    }

    const payload = await buildDashboardPayload(targetStoreId);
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
