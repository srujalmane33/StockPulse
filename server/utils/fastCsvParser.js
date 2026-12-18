import { recalculateProductMetrics } from "./inventoryMetrics.js";

const COLUMN_ALIASES = {
  store: ["store_id", "store_name", "store", "branch", "outlet", "shop", "location"],
  date: [
    "date",
    "sale_date",
    "sales_date",
    "order_date",
    "invoice_date",
    "transaction_date",
    "txn_date",
    "purchase_date",
    "timestamp",
    "created_at",
    "day",
    "period",
    "dt",
    "week_date",
    "month",
  ],
  product_id: [
    "product_id",
    "sku",
    "sku_id",
    "sku_code",
    "item_id",
    "item_code",
    "product_code",
    "stock_code",
    "barcode",
    "upc",
    "ean",
    "asin",
    "variant_id",
    "id",
  ],
  product_name: [
    "product_name",
    "item_name",
    "sku_name",
    "name",
    "title",
    "description",
    "product_description",
    "item_description",
    "product",
    "item",
    "merchandise",
    "sub_category",
    "category",
  ],
  units_sold: [
    "units_sold",
    "quantity_sold",
    "qty_sold",
    "sales_qty",
    "sales_units",
    "quantity",
    "qty",
    "units",
    "sold",
    "demand",
    "order_qty",
    "volume",
    "count",
    "sales",
  ],
  price: [
    "price",
    "unit_price",
    "selling_price",
    "retail_price",
    "sale_price",
    "item_price",
    "mrp",
    "rate",
    "unit_cost",
    "cost",
  ],
  revenue: [
    "revenue",
    "total_sales",
    "total_amount",
    "sales_amount",
    "gross_sales",
    "amount",
    "total_price",
    "line_total",
  ],
  current_stock: [
    "current_stock",
    "stock_on_hand",
    "on_hand",
    "stock",
    "inventory",
    "inventory_level",
    "available_stock",
    "stock_qty",
    "qty_on_hand",
    "remaining_stock",
    "closing_stock",
    "balance",
    "soh",
    "in_stock",
  ],
};

function normalizeHeader(col) {
  return String(col || "")
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function parseCsvLine(line, delimiter) {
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

function detectDelimiter(headerLine) {
  if (headerLine.includes(";") && !headerLine.includes(",")) return ";";
  if (headerLine.includes("\t")) return "\t";
  if (headerLine.includes("|") && !headerLine.includes(",")) return "|";
  return ",";
}

function matchColumns(headers) {
  const normToIdx = new Map();
  const normHeaders = headers.map((h) => normalizeHeader(h));
  normHeaders.forEach((norm, idx) => {
    if (norm && !normToIdx.has(norm)) normToIdx.set(norm, idx);
  });

  const usedIdx = new Set();
  const colIdx = {};

  for (const [target, aliases] of Object.entries(COLUMN_ALIASES)) {
    for (const alias of aliases) {
      if (normToIdx.has(alias) && !usedIdx.has(normToIdx.get(alias))) {
        const idx = normToIdx.get(alias);
        colIdx[target] = idx;
        usedIdx.add(idx);
        break;
      }
    }
  }

  const heuristics = {
    date: ["date", "time", "day"],
    product_id: ["sku", "product_id", "item_id", "code", "barcode"],
    product_name: ["product", "item", "name", "desc", "title"],
    units_sold: ["qty", "quant", "unit", "sold", "demand", "sale"],
    price: ["price", "mrp", "rate", "cost"],
    current_stock: ["stock", "invent", "on_hand", "soh"],
  };

  for (const [target, keywords] of Object.entries(heuristics)) {
    if (colIdx[target] !== undefined) continue;
    for (let idx = 0; idx < normHeaders.length; idx += 1) {
      if (usedIdx.has(idx)) continue;
      if (keywords.some((kw) => normHeaders[idx].includes(kw))) {
        colIdx[target] = idx;
        usedIdx.add(idx);
        break;
      }
    }
  }

  const mappedColumns = {};
  for (const [target, idx] of Object.entries(colIdx)) {
    if (target !== "store") mappedColumns[headers[idx]] = target;
  }

  return { colIdx, mappedColumns };
}

function cleanNumber(raw) {
  if (raw === null || raw === undefined || raw === "") return NaN;
  if (typeof raw === "number") return raw;
  const cleaned = String(raw).replace(/[$€£₹¥,\s]/g, "");
  const m = cleaned.match(/-?\d*\.?\d+/);
  return m ? Number(m[0]) : NaN;
}

function parseDateIso(raw) {
  const s = String(raw || "").trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    return s.slice(0, 10);
  }
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    return d.toISOString().slice(0, 10);
  }
  return null;
}

function addDaysIso(isoDate, deltaDays) {
  const ms = Date.parse(`${isoDate}T00:00:00Z`) + deltaDays * 86400000;
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Parses and validates CSV text in-memory and builds instant baseline SKU metrics
 * so POST /upload-csv can bulk-write & return immediately while full ML runs asynchronously.
 */
export function parseCsvAndBuildBaseline(csvText, leadTimeDays = 3) {
  const cleanText = String(csvText || "").replace(/^\uFEFF/, "").trim();
  if (!cleanText) {
    return { error: "Uploaded CSV file is empty." };
  }

  const lines = cleanText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return { error: "Uploaded CSV file has no data rows." };
  }

  const headerLine = lines[0];
  const delimiter = detectDelimiter(headerLine);
  const headers = parseCsvLine(headerLine, delimiter);
  const { colIdx, mappedColumns } = matchColumns(headers);

  if (colIdx.date === undefined) {
    return {
      error: `Could not detect a date column in CSV. Detected columns: ${headers.join(
        ", "
      )}.`,
    };
  }
  if (colIdx.product_id === undefined && colIdx.product_name === undefined) {
    return {
      error: `Could not detect a product_id or product_name column. Detected columns: ${headers.join(
        ", "
      )}.`,
    };
  }
  if (
    colIdx.units_sold === undefined &&
    colIdx.price === undefined &&
    colIdx.revenue === undefined
  ) {
    return {
      error: `Could not detect a units_sold / quantity column. Detected columns: ${headers.join(
        ", "
      )}.`,
    };
  }

  const hasStoreCol = colIdx.store !== undefined;
  const storeBuckets = new Map(); // storeLabel -> { rawLines: [], skus: Map }
  let globalMaxDate = "";
  let validRowCount = 0;

  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i];
    const cells = parseCsvLine(line, delimiter);
    const dateStr = parseDateIso(cells[colIdx.date]);
    if (!dateStr) continue;

    let prodName =
      colIdx.product_name !== undefined
        ? String(cells[colIdx.product_name] || "").trim()
        : "";
    let prodId =
      colIdx.product_id !== undefined
        ? String(cells[colIdx.product_id] || "").trim()
        : "";

    if (!prodId && !prodName) continue;
    if (!prodId) prodId = prodName;
    if (!prodName) prodName = prodId;
    if (prodId.toLowerCase() === "nan") continue;

    const units =
      colIdx.units_sold !== undefined
        ? Math.max(0, cleanNumber(cells[colIdx.units_sold]) || 0)
        : 1;

    let price = 0;
    if (colIdx.price !== undefined) {
      price = Math.max(0, cleanNumber(cells[colIdx.price]) || 0);
    } else if (colIdx.revenue !== undefined) {
      const rev = Math.max(0, cleanNumber(cells[colIdx.revenue]) || 0);
      price = Number((rev / Math.max(1, units)).toFixed(2));
    }

    const stock =
      colIdx.current_stock !== undefined
        ? cleanNumber(cells[colIdx.current_stock])
        : NaN;

    const storeLabel = hasStoreCol
      ? String(cells[colIdx.store] || "").trim() || "__DEFAULT__"
      : "__DEFAULT__";

    if (!storeBuckets.has(storeLabel)) {
      storeBuckets.set(storeLabel, {
        storeLabel,
        rawLines: [headerLine],
        skus: new Map(),
      });
    }
    const bucket = storeBuckets.get(storeLabel);
    bucket.rawLines.push(line);

    if (dateStr > globalMaxDate) globalMaxDate = dateStr;

    let sku = bucket.skus.get(prodId);
    if (!sku) {
      sku = {
        product_id: prodId,
        product_name: prodName,
        price,
        current_stock: Number.isFinite(stock) ? Math.max(0, Math.round(stock)) : null,
        dailyMap: new Map(),
        minDate: dateStr,
        maxDate: dateStr,
      };
      bucket.skus.set(prodId, sku);
    }

    if (prodName) sku.product_name = prodName;
    if (price > 0) sku.price = price;
    if (Number.isFinite(stock)) sku.current_stock = Math.max(0, Math.round(stock));
    if (dateStr < sku.minDate) sku.minDate = dateStr;
    if (dateStr > sku.maxDate) sku.maxDate = dateStr;
    sku.dailyMap.set(dateStr, (sku.dailyMap.get(dateStr) || 0) + units);
    validRowCount += 1;
  }

  if (validRowCount === 0 || !globalMaxDate) {
    return {
      error:
        "No valid sales records remained after parsing dates and product identifiers.",
    };
  }

  const sliceResults = [];
  for (const [, bucket] of storeBuckets.entries()) {
    const products = [];
    for (const sku of bucket.skus.values()) {
      const spanDays = Math.max(
        1,
        Math.round(
          (Date.parse(`${globalMaxDate}T00:00:00Z`) -
            Date.parse(`${sku.minDate}T00:00:00Z`)) /
            86400000
        ) + 1
      );

      // Build dense daily historical series (capped to spanDays)
      const hist = [];
      let totalSold = 0;
      let recentSum = 0;
      let recentCount = 0;
      for (let d = 0; d < spanDays; d += 1) {
        const dt = addDaysIso(sku.minDate, d);
        const val = Number((sku.dailyMap.get(dt) || 0).toFixed(2));
        totalSold += val;
        if (d >= spanDays - 14) {
          recentSum += val;
          recentCount += 1;
        }
        hist.push({
          date: dt,
          units_sold: val,
          is_anomaly: false,
          anomaly_type: null,
          expected_units: null,
        });
      }

      const avgHistoricalDaily = Number((totalSold / spanDays).toFixed(2));
      const baselineDaily = Number(
        (recentCount > 0 ? recentSum / recentCount : avgHistoricalDaily).toFixed(2)
      );
      const predicted14d = Number((baselineDaily * 14).toFixed(2));
      const currentStock =
        sku.current_stock !== null
          ? sku.current_stock
          : Math.max(10, Math.round(avgHistoricalDaily * 10));

      const forecastSeries = [];
      for (let step = 1; step <= 14; step += 1) {
        forecastSeries.push({
          date: addDaysIso(globalMaxDate, step),
          predicted_units: baselineDaily,
          lower_bound: Number(Math.max(0, baselineDaily * 0.8).toFixed(2)),
          upper_bound: Number((baselineDaily * 1.2).toFixed(2)),
        });
      }

      const doc = {
        product_id: sku.product_id,
        product_name: sku.product_name,
        price: Number((sku.price || 0).toFixed(2)),
        current_stock: currentStock,
        inventory_value: 0,
        history_days: spanDays,
        avg_historical_daily: avgHistoricalDaily,
        avg_daily_demand: baselineDaily,
        predicted_14d_demand: predicted14d,
        days_until_stockout: 0,
        status: "HEALTHY",
        lead_time_days: Number(leadTimeDays) || 3,
        safety_stock: 0,
        reorder_point: 0,
        needs_reorder: false,
        recommended_order_qty: 0,
        model_used: "baseline_moving_average",
        accuracy_pct: 80,
        mae: 0,
        model_comparison: [],
        demand_cv: 0.25,
        abc_class: "B",
        xyz_class: "Y",
        abc_xyz_label: "BY",
        ai_cluster: "Computing ML Clusters...",
        ai_safety_stock_pct: 20,
        anomalies: [],
        anomaly_count: 0,
        is_overstock: false,
        stock_to_sales_ratio: 0,
        suggested_discount_pct: 0,
        markdown_price: 0,
        excess_units: 0,
        markdown_reason: null,
        markdown_applied: false,
        projected_clearance_units: 0,
        projected_cash_recovery: 0,
        days_saved: 0,
        historical_series: hist,
        forecast_series: forecastSeries,
      };
      recalculateProductMetrics(doc);
      products.push(doc);
    }

    // Quick ABC tier assignment for immediate display
    const totalRev =
      products.reduce(
        (s, p) => s + Math.max(0.01, p.predicted_14d_demand * Math.max(p.price, 1)),
        0
      ) || 1;
    const byRev = [...products].sort(
      (a, b) =>
        b.predicted_14d_demand * Math.max(b.price, 1) -
        a.predicted_14d_demand * Math.max(a.price, 1)
    );
    let cum = 0;
    for (const p of byRev) {
      cum += (p.predicted_14d_demand * Math.max(p.price, 1)) / totalRev;
      p.abc_class = cum <= 0.78 ? "A" : cum <= 0.94 ? "B" : "C";
      p.abc_xyz_label = `${p.abc_class}${p.xyz_class}`;
    }

    products.sort(
      (a, b) =>
        a.days_until_stockout - b.days_until_stockout ||
        b.predicted_14d_demand - a.predicted_14d_demand
    );

    sliceResults.push({
      storeLabel: bucket.storeLabel,
      csvText: `${bucket.rawLines.join("\n")}\n`,
      products,
    });
  }

  return {
    isMultiStore: sliceResults.length > 1,
    slices: sliceResults,
    schemaInfo: { mapped_columns: mappedColumns, warnings: [] },
    validRowCount,
  };
}
