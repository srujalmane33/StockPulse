import express from "express";
import mongoose from "mongoose";
import multer from "multer";
import axios from "axios";
import FormData from "form-data";
import zlib from "node:zlib";
import fs from "fs/promises";
import path from "path";
import { createHash, randomUUID } from "crypto";
import { fileURLToPath } from "url";

import { Store } from "../models/Store.js";
import { ProductForecast } from "../models/ProductForecast.js";
import { PosTransaction } from "../models/PosTransaction.js";
import { PurchaseOrder } from "../models/PurchaseOrder.js";
import { StoreIntelligence } from "../models/StoreIntelligence.js";
import { DatasetSession } from "../models/DatasetSession.js";
import { ForecastCache } from "../models/ForecastCache.js";
import { parseCsvAndBuildBaseline } from "../utils/fastCsvParser.js";
import {
  computeSummary,
  recalculateProductMetrics,
} from "../utils/inventoryMetrics.js";
import {
  askInventoryCopilot,
  buildMorningBriefing,
  generateAiExecutiveBriefing,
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

let migrationDone = false;
const memoryForecastCache = new Map();
const MAX_MEM_CACHE = 40;
const forecastJobs = new Map();
const MAX_JOBS = 60;

function computeDatasetCacheKey(bufferOrText, scope = "default", leadTimeDays = 3) {
  return createHash("sha256")
    .update(bufferOrText)
    .update(`|${scope}|${Number(leadTimeDays) || 3}`)
    .digest("hex");
}

function setMemoryCache(key, entry) {
  if (memoryForecastCache.has(key)) memoryForecastCache.delete(key);
  memoryForecastCache.set(key, entry);
  if (memoryForecastCache.size > MAX_MEM_CACHE) {
    const oldest = memoryForecastCache.keys().next().value;
    memoryForecastCache.delete(oldest);
  }
}

async function getCachedDataset(cacheKey) {
  if (!cacheKey) return null;
  if (memoryForecastCache.has(cacheKey)) {
    const hit = memoryForecastCache.get(cacheKey);
    memoryForecastCache.delete(cacheKey);
    memoryForecastCache.set(cacheKey, hit);
    return hit;
  }
  const dbHit = await ForecastCache.findOne({ cache_key: cacheKey }).lean();
  if (dbHit) {
    setMemoryCache(cacheKey, dbHit);
    return dbHit;
  }
  return null;
}

async function saveCachedDataset(cacheKey, data) {
  if (!cacheKey || !data) return;
  setMemoryCache(cacheKey, data);
  try {
    await ForecastCache.findOneAndUpdate(
      { cache_key: cacheKey },
      { $set: { cache_key: cacheKey, ...data, createdAt: new Date() } },
      { upsert: true }
    );
  } catch (err) {
    console.warn("ForecastCache write skipped:", err.message);
  }
}

function setJobState(jobId, state) {
  forecastJobs.set(jobId, {
    ...state,
    updatedAt: Date.now(),
  });
  if (forecastJobs.size > MAX_JOBS) {
    const oldest = forecastJobs.keys().next().value;
    forecastJobs.delete(oldest);
  }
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

  if (!migrationDone) {
    migrationDone = true;
    const primaryStoreId = stores[0].store_id;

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

async function bulkPersistSlices(slices = []) {
  if (!slices.length) return;
  const seenKeys = new Set();
  const productOps = [];
  const keepIdsByStore = new Map();
  const intelOps = [];

  for (const slice of slices) {
    const batchId = computeDatasetBatchId(slice.products || []);
    const tagged = [];
    const keepIds = keepIdsByStore.get(slice.storeId) || new Set();
    for (const p of slice.products || []) {
      const { _id, __v, ...rest } = p;
      const docKey = `${slice.storeId}::${rest.product_id}`;
      if (seenKeys.has(docKey)) continue;
      seenKeys.add(docKey);
      const doc = {
        ...rest,
        store_id: slice.storeId,
      };
      tagged.push(doc);
      keepIds.add(rest.product_id);
      productOps.push({
        updateOne: {
          filter: { store_id: slice.storeId, product_id: rest.product_id },
          update: { $set: doc },
          upsert: true,
        },
      });
    }
    keepIdsByStore.set(slice.storeId, keepIds);
    intelOps.push({
      updateOne: {
        filter: { key: slice.storeId },
        update: {
          $set: {
            key: slice.storeId,
            store_id: slice.storeId,
            batch_id: batchId,
            dataset_name: slice.datasetName || "uploaded.csv",
            raw_csv_text: slice.rawCsvText || serializeProductsToCsv(tagged),
            bundles: slice.bundles || [],
            schema_info: slice.schemaInfo || { mapped_columns: {}, warnings: [] },
          },
        },
        upsert: true,
      },
    });
  }

  // Delete only stale SKUs no longer present for each store (safe under concurrent saves)
  const staleDeletes = [];
  for (const [storeId, keepIds] of keepIdsByStore.entries()) {
    const ids = Array.from(keepIds);
    if (ids.length === 0) {
      staleDeletes.push(ProductForecast.deleteMany({ store_id: storeId }));
    } else {
      staleDeletes.push(
        ProductForecast.deleteMany({
          store_id: storeId,
          product_id: { $nin: ids },
        })
      );
    }
  }
  await Promise.all(staleDeletes);

  const runProductBulk = () =>
    ProductForecast.bulkWrite(productOps, { ordered: false });

  const writes = [];
  if (productOps.length > 0) {
    writes.push(
      runProductBulk().catch(async (err) => {
        if (err?.code === 11000) {
          // Retry once if a concurrent upsert raced on { store_id, product_id }
          return runProductBulk();
        }
        throw err;
      })
    );
  }
  if (intelOps.length > 0) {
    writes.push(StoreIntelligence.bulkWrite(intelOps, { ordered: false }));
  }
  await Promise.all(writes);
}

async function runMlForStoreSlice({
  storeId,
  csvBuffer,
  filename,
  leadTimeDays = 3,
}) {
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

  return {
    storeId,
    products: mlResult.products || [],
    bundles: mlResult.bundles || [],
    schemaInfo: mlResult.schema_info || null,
    datasetName: filename,
    rawCsvText: workingText,
    restoredAddedCount,
  };
}

async function runBackgroundMlJob(
  jobId,
  { slicesInput, cacheKey, scope, leadTimeDays, filename, returnStoreId }
) {
  setJobState(jobId, {
    status: "processing",
    stage: "Running ML tournament & IsolationForest anomaly detection...",
    mlReady: false,
    briefingReady: false,
  });

  try {
    const mlSlices = await Promise.all(
      slicesInput.map((s) =>
        runMlForStoreSlice({
          storeId: s.storeId,
          csvBuffer: Buffer.from(s.csvText, "utf-8"),
          filename: s.datasetName || filename,
          leadTimeDays,
        })
      )
    );

    setJobState(jobId, {
      status: "processing",
      stage: "Saving ML forecasts & generating AI briefing...",
      mlReady: true,
      briefingReady: false,
    });

    await bulkPersistSlices(mlSlices);
    const payload = await buildDashboardPayload(returnStoreId, {
      includeAiBriefing: false,
    });
    const briefing = await generateAiExecutiveBriefing({
      products: payload.products,
      bundles: payload.bundles,
      summary: payload.summary,
      storeComparison: payload.storeComparison,
    });
    payload.briefing = briefing;
    payload.mlReady = true;
    payload.briefingReady = true;

    await saveCachedDataset(cacheKey, {
      scope,
      lead_time_days: Number(leadTimeDays) || 3,
      dataset_name: filename,
      slices: mlSlices.map((s) => ({
        storeId: s.storeId,
        products: s.products,
        bundles: s.bundles,
        schemaInfo: s.schemaInfo,
        datasetName: s.datasetName,
        rawCsvText: s.rawCsvText,
      })),
      briefing,
    });

    const restoredTotal = mlSlices.reduce(
      (sum, s) => sum + (s.restoredAddedCount || 0),
      0
    );

    setJobState(jobId, {
      status: "completed",
      stage: "ML forecasting & AI briefing complete",
      mlReady: true,
      briefingReady: true,
      cacheKey,
      restoredAddedCount: restoredTotal,
      payload,
    });
  } catch (error) {
    const isMongoErr =
      error?.code === 11000 ||
      String(error?.name || "").includes("Mongo");
    const msg = isMongoErr
      ? error?.code === 11000
        ? "Database duplicate key conflict while saving forecasts. Please retry the upload."
        : `Database error while saving forecasts: ${error?.message || "unknown error"}`
      : formatMlError(error);
    console.error(`Background ML job ${jobId} failed:`, msg);
    setJobState(jobId, {
      status: "failed",
      stage: "ML refinement failed (showing baseline metrics)",
      error: msg,
      mlReady: false,
      briefingReady: false,
    });
  }
}

async function persistForecastBatch(
  storeId,
  products,
  bundles = [],
  schemaInfo = null,
  datasetName = "uploaded.csv",
  rawCsvText = ""
) {
  await bulkPersistSlices([
    {
      storeId,
      products,
      bundles,
      schemaInfo,
      datasetName,
      rawCsvText,
    },
  ]);
  return ProductForecast.find({ store_id: storeId })
    .sort({
      days_until_stockout: 1,
      predicted_14d_demand: -1,
    })
    .lean();
}

async function buildDashboardPayload(
  requestedStoreId = null,
  { includeAiBriefing = true } = {}
) {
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
  const activeBatchPairs = isAllMode
    ? stores
        .map((st) => {
          const bId = intelByStore.get(st.store_id)?.batch_id;
          return bId ? { store_id: st.store_id, batch_id: bId } : null;
        })
        .filter(Boolean)
    : activeBatchId
    ? [{ store_id: activeStoreId, batch_id: activeBatchId }]
    : [];

  const [recentTransactions, purchaseOrders] = await Promise.all([
    activeBatchPairs.length > 0
      ? PosTransaction.find(
          activeBatchPairs.length === 1
            ? activeBatchPairs[0]
            : { $or: activeBatchPairs }
        )
          .sort({ createdAt: -1 })
          .limit(isAllMode ? 25 : 20)
          .lean()
      : Promise.resolve([]),
    activeBatchPairs.length > 0
      ? PurchaseOrder.find(
          activeBatchPairs.length === 1
            ? activeBatchPairs[0]
            : { $or: activeBatchPairs }
        )
          .sort({ createdAt: -1 })
          .limit(isAllMode ? 25 : 20)
          .lean()
      : Promise.resolve([]),
  ]);

  const summary = {
    ...computeSummary(scopedProducts, scopedBundles),
    store_count: stores.length,
    populated_store_count: storeComparison.filter((s) => s.total_products > 0)
      .length,
  };
  const briefing = includeAiBriefing
    ? buildMorningBriefing(scopedProducts, scopedBundles, summary)
    : null;

  return {
    stores,
    activeStoreId,
    activeStore: isAllMode ? null : storeById.get(activeStoreId) || null,
    storeComparison,
    summary,
    products: scopedProducts,
    bundles: scopedBundles,
    briefing,
    mlReady: scopedProducts.some((p) => p.model_used !== "baseline_moving_average"),
    briefingReady: Boolean(briefing),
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

async function applyCachedSlicesAndBuildPayload({
  cached,
  requestedStoreId,
  stores,
  filename,
}) {
  const isMulti =
    cached.scope === "MULTI" ||
    (Array.isArray(cached.slices) && cached.slices.length > 1);
  const singleTargetStoreId =
    requestedStoreId && requestedStoreId !== "ALL"
      ? await resolveStoreId(requestedStoreId, stores)
      : stores[0].store_id;

  let slicesToPersist = cached.slices || [];
  if (isMulti) {
    const existingIds = new Set(stores.map((s) => s.store_id));
    const missingStoreOps = [];
    let nextIdx = stores.length;
    for (const s of slicesToPersist) {
      if (s.storeId && !existingIds.has(s.storeId)) {
        existingIds.add(s.storeId);
        missingStoreOps.push({
          updateOne: {
            filter: { store_id: s.storeId },
            update: {
              $setOnInsert: {
                store_id: s.storeId,
                name: s.storeName || s.storeId,
                location: s.storeName || s.storeId,
                store_type: "Mall Outlet",
                manager_name: "Store Manager",
                color: STORE_PALETTE[nextIdx % STORE_PALETTE.length],
              },
            },
            upsert: true,
          },
        });
        nextIdx += 1;
      }
    }
    if (missingStoreOps.length > 0) {
      await Store.bulkWrite(missingStoreOps, { ordered: false });
    }
  } else {
    slicesToPersist = slicesToPersist.map((s) => ({
      ...s,
      storeId: singleTargetStoreId,
      datasetName: filename || s.datasetName || cached.dataset_name || "uploaded.csv",
    }));
  }

  await bulkPersistSlices(slicesToPersist);
  const returnStoreId = isMulti
    ? "ALL"
    : requestedStoreId === "ALL"
    ? "ALL"
    : singleTargetStoreId;
  const payload = await buildDashboardPayload(returnStoreId, {
    includeAiBriefing: false,
  });
  if (cached.briefing) payload.briefing = cached.briefing;
  payload.mlReady = true;
  payload.briefingReady = Boolean(payload.briefing);
  return payload;
}

// POST /api/inventory/activate-cache — restore a cached CSV dataset in MongoDB using only its cacheKey
router.post("/activate-cache", async (req, res) => {
  try {
    const { cacheKey, store_id, filename } = req.body || {};
    if (!cacheKey) {
      return res.json({ cacheHit: false });
    }
    const cached = await getCachedDataset(cacheKey);
    if (!cached?.slices?.length) {
      return res.json({ cacheHit: false });
    }
    const stores = await ensureDefaultStoresAndMigrate();
    const payload = await applyCachedSlicesAndBuildPayload({
      cached,
      requestedStoreId: store_id || null,
      stores,
      filename: filename || cached.dataset_name,
    });
    return res.json({
      message: `Loaded cached ML forecast (${payload.products.length} SKUs) instantaneously.`,
      cacheHit: true,
      cacheKey,
      jobStatus: "completed",
      mlReady: true,
      briefingReady: Boolean(payload.briefing),
      ...payload,
    });
  } catch (error) {
    console.warn("Cache activation fallback:", error.message);
    return res.json({ cacheHit: false });
  }
});

// POST /api/inventory/upload-csv — fast CSV parse + single bulk DB write + async ML & AI briefing job
router.post("/upload-csv", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No CSV file uploaded." });
    }

    const stores = await ensureDefaultStoresAndMigrate();
    const requestedStoreId = req.query.store_id || req.body?.store_id || null;
    const leadTimeDays = Number(req.query.lead_time_days || 3) || 3;
    const rawOriginalName = req.file.originalname || "uploaded.csv";
    const filename = rawOriginalName.replace(/\.gz$/i, "") || "uploaded.csv";
    const isGzipped =
      req.file.buffer.length >= 2 &&
      req.file.buffer[0] === 0x1f &&
      req.file.buffer[1] === 0x8b;
    const csvBuffer = isGzipped
      ? zlib.gunzipSync(req.file.buffer)
      : req.file.buffer;
    const fileCacheKey = computeDatasetCacheKey(
      csvBuffer,
      "FILE",
      leadTimeDays
    );

    // 0. Check dataset cache BEFORE parsing CSV for instant re-upload response
    const preParsedHit = await getCachedDataset(fileCacheKey);
    if (preParsedHit?.slices?.length) {
      const payload = await applyCachedSlicesAndBuildPayload({
        cached: preParsedHit,
        requestedStoreId,
        stores,
        filename,
      });
      return res.json({
        message: `Loaded cached ML forecast (${payload.products.length} SKUs) instantaneously.`,
        cacheHit: true,
        cacheKey: fileCacheKey,
        jobStatus: "completed",
        mlReady: true,
        briefingReady: Boolean(payload.briefing),
        ...payload,
      });
    }

    const rawText = csvBuffer.toString("utf-8");

    // 1. Fast in-memory CSV parse & schema validation
    const parsed = parseCsvAndBuildBaseline(rawText, leadTimeDays);
    if (parsed.error) {
      return res.status(400).json({ error: parsed.error });
    }

    const isMultiStoreCsv = parsed.isMultiStore;
    const singleTargetStoreId =
      requestedStoreId && requestedStoreId !== "ALL"
        ? await resolveStoreId(requestedStoreId, stores)
        : stores[0].store_id;
    const cacheScope = isMultiStoreCsv ? "MULTI" : "SINGLE";
    const legacyScopeKey = computeDatasetCacheKey(
      csvBuffer,
      isMultiStoreCsv ? "MULTI" : singleTargetStoreId,
      leadTimeDays
    );

    const legacyHit = await getCachedDataset(legacyScopeKey);
    if (legacyHit?.slices?.length) {
      await saveCachedDataset(fileCacheKey, {
        ...legacyHit,
        scope: cacheScope,
      });
      const payload = await applyCachedSlicesAndBuildPayload({
        cached: { ...legacyHit, scope: cacheScope },
        requestedStoreId,
        stores,
        filename,
      });
      return res.json({
        message: `Loaded cached ML forecast (${payload.products.length} SKUs) instantaneously.`,
        cacheHit: true,
        cacheKey: fileCacheKey,
        jobStatus: "completed",
        mlReady: true,
        briefingReady: Boolean(payload.briefing),
        ...payload,
      });
    }

    // 2. Ensure any newly detected stores from multi-store CSV exist in bulk
    let updatedStores = stores;
    const resolvedSlices = [];
    if (isMultiStoreCsv) {
      const storeBySlugOrName = new Map();
      for (const s of stores) {
        storeBySlugOrName.set(s.store_id, s);
        storeBySlugOrName.set(String(s.name).toLowerCase(), s);
      }

      const newStoreOps = [];
      let nextIdx = stores.length;
      for (const slice of parsed.slices) {
        const candidateId = slugifyStoreId(slice.storeLabel);
        let match =
          storeBySlugOrName.get(candidateId) ||
          storeBySlugOrName.get(slice.storeLabel.toLowerCase());
        if (!match) {
          match = {
            store_id: candidateId,
            name: slice.storeLabel,
            location: slice.storeLabel,
            store_type: "Mall Outlet",
            manager_name: "Store Manager",
            color: STORE_PALETTE[nextIdx % STORE_PALETTE.length],
          };
          nextIdx += 1;
          storeBySlugOrName.set(candidateId, match);
          newStoreOps.push({
            updateOne: {
              filter: { store_id: candidateId },
              update: { $setOnInsert: match },
              upsert: true,
            },
          });
        }
        resolvedSlices.push({
          storeId: match.store_id,
          storeName: match.name,
          datasetName: `${match.store_id}_${filename}`,
          csvText: slice.csvText,
          products: slice.products,
          bundles: [],
          schemaInfo: parsed.schemaInfo,
        });
      }

      if (newStoreOps.length > 0) {
        await Store.bulkWrite(newStoreOps, { ordered: false });
        updatedStores = await Store.find().sort({ createdAt: 1 }).lean();
      }
    } else {
      const slice = parsed.slices[0];
      resolvedSlices.push({
        storeId: singleTargetStoreId,
        storeName:
          stores.find((s) => s.store_id === singleTargetStoreId)?.name ||
          singleTargetStoreId,
        datasetName: filename,
        csvText: rawText,
        products: slice.products,
        bundles: [],
        schemaInfo: parsed.schemaInfo,
      });
    }

    const returnStoreId = isMultiStoreCsv
      ? "ALL"
      : requestedStoreId === "ALL"
      ? "ALL"
      : singleTargetStoreId;

    // 3. Single bulk DB write of baseline SKU records (non-blocking ML + AI briefing)
    await bulkPersistSlices(resolvedSlices);

    const jobId = randomUUID();
    setJobState(jobId, {
      status: "queued",
      stage: "Queued ML tournament & AI briefing...",
      mlReady: false,
      briefingReady: false,
      cacheKey: fileCacheKey,
    });

    setImmediate(() => {
      runBackgroundMlJob(jobId, {
        slicesInput: resolvedSlices.map((s) => ({
          storeId: s.storeId,
          datasetName: s.datasetName,
          csvText: s.csvText,
        })),
        cacheKey: fileCacheKey,
        scope: cacheScope,
        leadTimeDays,
        filename,
        returnStoreId,
      });
    });

    // 5. Return immediate summary metrics & baseline products (<1-2s)
    const storeById = new Map(updatedStores.map((s) => [s.store_id, s]));
    const immediateProducts = resolvedSlices.flatMap((s) => {
      const st = storeById.get(s.storeId);
      return s.products.map((p) => ({
        ...p,
        store_id: s.storeId,
        store_name: st?.name || s.storeId,
        store_location: st?.location || "",
        store_color: st?.color || "#4f46e5",
      }));
    });
    const immediateSummary = {
      ...computeSummary(immediateProducts, []),
      store_count: updatedStores.length,
      populated_store_count: new Set(
        resolvedSlices.map((s) => s.storeId)
      ).size,
    };

    const payload =
      returnStoreId === "ALL" && updatedStores.length > resolvedSlices.length
        ? await buildDashboardPayload("ALL", { includeAiBriefing: false })
        : {
            stores: updatedStores,
            activeStoreId: returnStoreId,
            activeStore:
              returnStoreId === "ALL"
                ? null
                : storeById.get(returnStoreId) || null,
            storeComparison: updatedStores.map((st) => {
              const stProds = immediateProducts.filter(
                (p) => p.store_id === st.store_id
              );
              return {
                store_id: st.store_id,
                name: st.name,
                location: st.location,
                store_type: st.store_type,
                manager_name: st.manager_name,
                color: st.color,
                dataset_name:
                  resolvedSlices.find((s) => s.storeId === st.store_id)
                    ?.datasetName || null,
                avg_stock_cover_days:
                  stProds.length > 0
                    ? Number(
                        (
                          stProds.reduce(
                            (acc, p) =>
                              acc + Math.min(90, p.days_until_stockout || 0),
                            0
                          ) / stProds.length
                        ).toFixed(1)
                      )
                    : 0,
                ...computeSummary(stProds, []),
              };
            }),
            summary: immediateSummary,
            products: immediateProducts,
            bundles: [],
            briefing: null,
            datasetName:
              returnStoreId === "ALL"
                ? `${updatedStores.length} Stores Network`
                : filename,
            schemaInfo: parsed.schemaInfo,
            recentTransactions: [],
            purchaseOrders: [],
          };

    return res.json({
      message: `Uploaded ${immediateProducts.length} SKUs. Refining ML forecasts & AI briefing in background...`,
      cacheHit: false,
      cacheKey: fileCacheKey,
      jobId,
      jobStatus: "processing",
      mlReady: false,
      briefingReady: false,
      ...payload,
    });
  } catch (error) {
    const msg = error?.message || "CSV upload failed.";
    console.error("CSV upload failed:", msg);
    res.status(500).json({ error: msg });
  }
});

// GET /api/inventory/jobs/:jobId — poll background ML + AI briefing job status
router.get("/jobs/:jobId", async (req, res) => {
  const job = forecastJobs.get(req.params.jobId);
  if (!job) {
    return res.status(404).json({ error: "Forecast job not found." });
  }
  if (job.status === "completed") {
    return res.json({
      jobId: req.params.jobId,
      status: "completed",
      stage: job.stage,
      mlReady: true,
      briefingReady: true,
      restoredAddedCount: job.restoredAddedCount || 0,
      ...(job.payload || {}),
    });
  }
  return res.json({
    jobId: req.params.jobId,
    status: job.status,
    stage: job.stage,
    mlReady: Boolean(job.mlReady),
    briefingReady: Boolean(job.briefingReady),
    error: job.error || null,
  });
});

// POST /api/inventory/forecast/run — trigger background ML forecast refresh on active store(s)
router.post("/forecast/run", async (req, res) => {
  try {
    const stores = await ensureDefaultStoresAndMigrate();
    const requestedStoreId = req.body?.store_id || req.query?.store_id || null;
    const activeStoreId = await resolveStoreId(requestedStoreId, stores);
    const leadTimeDays = Number(req.body?.lead_time_days || 3) || 3;

    const targetStoreIds =
      activeStoreId === "ALL"
        ? stores.map((s) => s.store_id)
        : [activeStoreId];
    const intels = await StoreIntelligence.find({
      key: { $in: targetStoreIds },
    }).lean();

    const slicesInput = intels
      .filter((i) => i.raw_csv_text)
      .map((i) => ({
        storeId: i.store_id || i.key,
        datasetName: i.dataset_name || `${i.key}.csv`,
        csvText: i.raw_csv_text,
      }));

    if (slicesInput.length === 0) {
      return res.status(400).json({ error: "No active CSV dataset to forecast." });
    }

    const jobId = randomUUID();
    const cacheKey = computeDatasetCacheKey(
      slicesInput.map((s) => s.csvText).join("\n"),
      activeStoreId,
      leadTimeDays
    );
    setJobState(jobId, {
      status: "queued",
      stage: "Running ML forecast tournament...",
      mlReady: false,
      briefingReady: false,
    });

    setImmediate(() => {
      runBackgroundMlJob(jobId, {
        slicesInput,
        cacheKey,
        scope: activeStoreId,
        leadTimeDays,
        filename: slicesInput[0].datasetName,
        returnStoreId: activeStoreId,
      });
    });

    res.json({
      jobId,
      jobStatus: "processing",
      mlReady: false,
      briefingReady: false,
    });
  } catch (error) {
    console.error("Forecast trigger error:", error);
    res.status(500).json({ error: "Failed to start ML forecast job." });
  }
});

// GET /api/inventory/ai/briefing — asynchronous AI executive briefing endpoint
router.get("/ai/briefing", async (req, res) => {
  try {
    const requestedStoreId = req.query.store_id || null;
    const payload = await buildDashboardPayload(requestedStoreId, {
      includeAiBriefing: false,
    });
    if (!payload.products.length) {
      return res.json({ briefing: null, briefingReady: false });
    }
    const briefing = await generateAiExecutiveBriefing({
      products: payload.products,
      bundles: payload.bundles,
      summary: payload.summary,
      storeComparison: payload.storeComparison,
    });
    res.json({ briefing, briefingReady: true });
  } catch (error) {
    console.error("AI briefing error:", error);
    res.status(500).json({ error: "Failed to generate AI briefing." });
  }
});

// POST /api/inventory/load-sample — load sample dataset (cached + parallelized)
router.post("/load-sample", async (req, res) => {
  try {
    const stores = await ensureDefaultStoresAndMigrate();
    const requestedStoreId = req.query.store_id || req.body?.store_id || null;
    const isNetwork =
      req.body?.network === true ||
      req.query?.network === "true" ||
      requestedStoreId === "ALL";

    if (isNetwork) {
      const storeOps = DEMO_STORES.map((demo) => ({
        updateOne: {
          filter: { store_id: demo.store_id },
          update: {
            $setOnInsert: {
              store_id: demo.store_id,
              name: demo.name,
              location: demo.location,
              store_type: demo.store_type,
              manager_name: demo.manager_name,
              color: demo.color,
            },
          },
          upsert: true,
        },
      }));
      await Store.bulkWrite(storeOps, { ordered: false });

      const todayKey = new Date().toISOString().slice(0, 10);
      const demoCacheKey = computeDatasetCacheKey(
        `demo-network-${todayKey}`,
        "DEMO_ALL",
        3
      );
      const cachedDemo = await getCachedDataset(demoCacheKey);
      if (cachedDemo?.slices?.length) {
        await bulkPersistSlices(cachedDemo.slices);
        const payload = await buildDashboardPayload("ALL");
        if (cachedDemo.briefing) payload.briefing = cachedDemo.briefing;
        return res.json({
          message: `Loaded 3-Store Demo Network from cache (${payload.products.length} SKUs).`,
          cacheHit: true,
          mlReady: true,
          briefingReady: true,
          ...payload,
        });
      }

      const mlSlices = await Promise.all(
        DEMO_STORES.map(async (demo) => {
          const csvBuf = await fetchSampleCsvBuffer({
            seed: demo.seed,
            demandScale: demo.demand_scale,
            stockScale: demo.stock_scale,
            profile: demo.profile,
          });
          return runMlForStoreSlice({
            storeId: demo.store_id,
            csvBuffer: csvBuf,
            filename: `${demo.store_id}_retail_60d.csv`,
            leadTimeDays: 3,
          });
        })
      );

      await bulkPersistSlices(mlSlices);
      const payload = await buildDashboardPayload("ALL");
      await saveCachedDataset(demoCacheKey, {
        scope: "DEMO_ALL",
        lead_time_days: 3,
        dataset_name: "3-Store Demo Network",
        slices: mlSlices,
        briefing: payload.briefing,
      });

      return res.json({
        message: `Loaded 3-Store Demo Network (${payload.products.length} SKU forecasts across ${DEMO_STORES.length} stores).`,
        cacheHit: false,
        mlReady: true,
        briefingReady: true,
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

    const singleCacheKey = computeDatasetCacheKey(
      csvBuffer,
      targetStoreId,
      3
    );
    const cachedSingle = await getCachedDataset(singleCacheKey);
    if (cachedSingle?.slices?.length) {
      await bulkPersistSlices(cachedSingle.slices);
      const payload = await buildDashboardPayload(targetStoreId);
      if (cachedSingle.briefing) payload.briefing = cachedSingle.briefing;
      const storeName =
        stores.find((s) => s.store_id === targetStoreId)?.name || targetStoreId;
      return res.json({
        message: `Loaded cached sample dataset for ${storeName} (${payload.products.length} SKUs).`,
        cacheHit: true,
        mlReady: true,
        briefingReady: true,
        ...payload,
      });
    }

    const slice = await runMlForStoreSlice({
      storeId: targetStoreId,
      csvBuffer,
      filename: `${targetStoreId}_retail_60d.csv`,
      leadTimeDays: 3,
    });
    await bulkPersistSlices([slice]);
    const payload = await buildDashboardPayload(targetStoreId);
    await saveCachedDataset(singleCacheKey, {
      scope: targetStoreId,
      lead_time_days: 3,
      dataset_name: `${targetStoreId}_retail_60d.csv`,
      slices: [slice],
      briefing: payload.briefing,
    });

    const suffix =
      slice.restoredAddedCount > 0
        ? ` (restored ${slice.restoredAddedCount} previously added product(s))`
        : "";
    const storeName =
      stores.find((s) => s.store_id === targetStoreId)?.name || targetStoreId;

    res.json({
      message: `Loaded sample dataset for ${storeName} (${payload.products.length} products forecasted).${suffix}`,
      cacheHit: false,
      mlReady: true,
      briefingReady: true,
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

// PATCH /api/inventory/purchase-orders/:poIdentifier/receive — mark ORDERED PO as RECEIVED & update stock
router.patch("/purchase-orders/:poIdentifier/receive", async (req, res) => {
  try {
    const stores = await ensureDefaultStoresAndMigrate();
    const { poIdentifier } = req.params;
    const returnStoreId = req.body?.return_store_id || req.query?.return_store_id;

    const query = mongoose.isValidObjectId(poIdentifier)
      ? { $or: [{ _id: poIdentifier }, { po_number: poIdentifier }] }
      : { po_number: poIdentifier };

    const po = await PurchaseOrder.findOne(query);
    if (!po) {
      return res.status(404).json({ error: "Purchase Order not found." });
    }
    if (po.status === "RECEIVED") {
      return res
        .status(400)
        .json({ error: `Purchase Order ${po.po_number} is already RECEIVED.` });
    }

    po.status = "RECEIVED";
    await po.save();

    const product = await ProductForecast.findOne({
      store_id: po.store_id,
      product_id: po.product_id,
    });
    if (product) {
      product.current_stock += po.order_qty;
      recalculateProductMetrics(product);
      await product.save();
    }

    const storeName =
      stores.find((s) => s.store_id === po.store_id)?.name ||
      po.store_name ||
      po.store_id;
    const payload = await buildDashboardPayload(returnStoreId || po.store_id);

    res.json({
      message: `Purchase Order ${po.po_number} marked RECEIVED for ${storeName} (+${po.order_qty} units).`,
      purchaseOrder: po,
      ...payload,
    });
  } catch (error) {
    console.error("Receive purchase order error:", error);
    res.status(500).json({ error: "Failed to receive purchase order." });
  }
});

// GET /api/inventory/expenses — Sales & Purchase Orders ledger scoped strictly to the active uploaded CSV(s)
router.get("/expenses", async (req, res) => {
  try {
    const stores = await ensureDefaultStoresAndMigrate();
    const storeById = new Map(stores.map((s) => [s.store_id, s]));
    const requestedStore = req.query.store_id;
    const isAllScope = !requestedStore || requestedStore === "ALL";
    const productFilter = isAllScope ? {} : { store_id: requestedStore };

    const intelDocs = await StoreIntelligence.find(
      isAllScope
        ? { key: { $in: stores.map((s) => s.store_id) } }
        : { key: requestedStore }
    )
      .select("store_id batch_id dataset_name")
      .lean();

    const activeBatchPairs = intelDocs
      .filter((doc) => Boolean(doc.batch_id))
      .map((doc) => ({
        store_id: doc.store_id,
        batch_id: doc.batch_id,
      }));

    const orderFilter =
      activeBatchPairs.length === 0
        ? null
        : activeBatchPairs.length === 1
        ? activeBatchPairs[0]
        : { $or: activeBatchPairs };

    const activeDatasetName = isAllScope
      ? intelDocs.length > 0
        ? `${intelDocs.length} Stores Network`
        : null
      : intelDocs[0]?.dataset_name || null;

    const [salesTransactions, purchaseOrders, products] = await Promise.all([
      orderFilter
        ? PosTransaction.find(orderFilter).sort({ createdAt: -1 }).lean()
        : Promise.resolve([]),
      orderFilter
        ? PurchaseOrder.find(orderFilter).sort({ createdAt: -1 }).lean()
        : Promise.resolve([]),
      ProductForecast.find(productFilter)
        .select("store_id product_id product_name price historical_series")
        .lean(),
    ]);

    let totalSalesRevenue = 0;
    let totalSalesUnits = 0;
    for (const tx of salesTransactions) {
      totalSalesRevenue += Number(tx.total_amount || 0);
      totalSalesUnits += Number(tx.quantity || 0);
    }

    let totalPoSpend = 0;
    let receivedPoSpend = 0;
    let orderedPoSpend = 0;
    let totalPoUnits = 0;
    let receivedPoCount = 0;
    let orderedPoCount = 0;

    const supplierMap = new Map();
    for (const po of purchaseOrders) {
      const cost = Number(po.estimated_cost || 0);
      const qty = Number(po.order_qty || 0);
      totalPoSpend += cost;
      totalPoUnits += qty;
      if (po.status === "RECEIVED") {
        receivedPoSpend += cost;
        receivedPoCount += 1;
      } else {
        orderedPoSpend += cost;
        orderedPoCount += 1;
      }

      const supName = (po.supplier_name || "Primary Wholesale Supplier").trim();
      if (!supplierMap.has(supName)) {
        supplierMap.set(supName, {
          supplier_name: supName,
          po_spend: 0,
          ordered_spend: 0,
          received_spend: 0,
          po_units: 0,
          po_count: 0,
        });
      }
      const sup = supplierMap.get(supName);
      sup.po_spend += cost;
      sup.po_units += qty;
      sup.po_count += 1;
      if (po.status === "RECEIVED") {
        sup.received_spend += cost;
      } else {
        sup.ordered_spend += cost;
      }
    }

    let historicalCsvRevenue = 0;
    let historicalCsvUnits = 0;
    for (const prod of products) {
      const price = Number(prod.price || 0);
      for (const pt of prod.historical_series || []) {
        const units = Number(pt.units_sold || 0);
        historicalCsvUnits += units;
        historicalCsvRevenue += units * price;
      }
    }

    const timelineMap = new Map();
    const getDayKey = (val) => {
      if (!val) return new Date().toISOString().slice(0, 10);
      return new Date(val).toISOString().slice(0, 10);
    };
    const ensureDay = (dateKey) => {
      if (!timelineMap.has(dateKey)) {
        timelineMap.set(dateKey, {
          date: dateKey,
          sales_revenue: 0,
          po_spend: 0,
          sales_units: 0,
          po_units: 0,
          sales_count: 0,
          po_count: 0,
        });
      }
      return timelineMap.get(dateKey);
    };

    const storeMap = new Map();
    for (const s of stores) {
      if (!requestedStore || requestedStore === "ALL" || requestedStore === s.store_id) {
        storeMap.set(s.store_id, {
          store_id: s.store_id,
          store_name: s.name,
          sales_revenue: 0,
          sales_units: 0,
          sales_count: 0,
          po_spend: 0,
          po_units: 0,
          po_count: 0,
        });
      }
    }
    const ensureStore = (sid, sname) => {
      const key = sid || "store-downtown";
      if (!storeMap.has(key)) {
        storeMap.set(key, {
          store_id: key,
          store_name: sname || storeById.get(key)?.name || key,
          sales_revenue: 0,
          sales_units: 0,
          sales_count: 0,
          po_spend: 0,
          po_units: 0,
          po_count: 0,
        });
      }
      return storeMap.get(key);
    };

    const productMap = new Map();
    const ensureProd = (pid, pname, sid, sname) => {
      const key = `${sid || "default"}::${pid}`;
      if (!productMap.has(key)) {
        productMap.set(key, {
          key,
          product_id: pid,
          product_name: pname,
          store_id: sid,
          store_name: sname || storeById.get(sid)?.name || sid,
          sales_revenue: 0,
          sales_units: 0,
          po_spend: 0,
          po_units: 0,
        });
      }
      return productMap.get(key);
    };

    for (const tx of salesTransactions) {
      const amt = Number(tx.total_amount || 0);
      const qty = Number(tx.quantity || 0);
      const d = ensureDay(getDayKey(tx.createdAt));
      d.sales_revenue += amt;
      d.sales_units += qty;
      d.sales_count += 1;

      const st = ensureStore(tx.store_id, tx.store_name);
      st.sales_revenue += amt;
      st.sales_units += qty;
      st.sales_count += 1;

      const pr = ensureProd(tx.product_id, tx.product_name, tx.store_id, tx.store_name);
      pr.sales_revenue += amt;
      pr.sales_units += qty;
    }

    for (const po of purchaseOrders) {
      const cost = Number(po.estimated_cost || 0);
      const qty = Number(po.order_qty || 0);
      const d = ensureDay(getDayKey(po.createdAt));
      d.po_spend += cost;
      d.po_units += qty;
      d.po_count += 1;

      const st = ensureStore(po.store_id, po.store_name);
      st.po_spend += cost;
      st.po_units += qty;
      st.po_count += 1;

      const pr = ensureProd(po.product_id, po.product_name, po.store_id, po.store_name);
      pr.po_spend += cost;
      pr.po_units += qty;
    }

    const timeline = Array.from(timelineMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((d) => ({
        ...d,
        sales_revenue: Number(d.sales_revenue.toFixed(2)),
        po_spend: Number(d.po_spend.toFixed(2)),
        net_cash_flow: Number((d.sales_revenue - d.po_spend).toFixed(2)),
      }));

    const byStore = Array.from(storeMap.values()).map((st) => ({
      ...st,
      sales_revenue: Number(st.sales_revenue.toFixed(2)),
      po_spend: Number(st.po_spend.toFixed(2)),
      net_cash_flow: Number((st.sales_revenue - st.po_spend).toFixed(2)),
    }));

    const bySupplier = Array.from(supplierMap.values())
      .map((sup) => ({
        ...sup,
        po_spend: Number(sup.po_spend.toFixed(2)),
        ordered_spend: Number(sup.ordered_spend.toFixed(2)),
        received_spend: Number(sup.received_spend.toFixed(2)),
      }))
      .sort((a, b) => b.po_spend - a.po_spend);

    const byProduct = Array.from(productMap.values())
      .map((pr) => ({
        ...pr,
        sales_revenue: Number(pr.sales_revenue.toFixed(2)),
        po_spend: Number(pr.po_spend.toFixed(2)),
        net_contribution: Number((pr.sales_revenue - pr.po_spend).toFixed(2)),
      }))
      .sort(
        (a, b) =>
          b.sales_revenue + b.po_spend - (a.sales_revenue + a.po_spend)
      );

    const roundedSales = Number(totalSalesRevenue.toFixed(2));
    const roundedPo = Number(totalPoSpend.toFixed(2));

    res.json({
      activeStoreId: requestedStore || "ALL",
      activeDatasetName,
      activeBatchIds: activeBatchPairs.map((p) => p.batch_id),
      summary: {
        total_sales_revenue: roundedSales,
        total_sales_units: totalSalesUnits,
        sales_count: salesTransactions.length,
        avg_sale_value:
          salesTransactions.length > 0
            ? Number((roundedSales / salesTransactions.length).toFixed(2))
            : 0,
        total_po_spend: roundedPo,
        received_po_spend: Number(receivedPoSpend.toFixed(2)),
        ordered_po_spend: Number(orderedPoSpend.toFixed(2)),
        total_po_units: totalPoUnits,
        po_count: purchaseOrders.length,
        received_po_count: receivedPoCount,
        ordered_po_count: orderedPoCount,
        net_cash_flow: Number((roundedSales - roundedPo).toFixed(2)),
        po_to_sales_ratio_pct:
          roundedSales > 0
            ? Number(((roundedPo / roundedSales) * 100).toFixed(1))
            : 0,
        historical_csv_revenue: Number(historicalCsvRevenue.toFixed(2)),
        historical_csv_units: historicalCsvUnits,
        historical_csv_cogs: Number((historicalCsvRevenue * 0.65).toFixed(2)),
      },
      timeline,
      byStore,
      bySupplier,
      byProduct,
      salesTransactions,
      purchaseOrders,
    });
  } catch (error) {
    console.error("Expenses fetch error:", error);
    res.status(500).json({ error: "Failed to load expenses and orders." });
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
