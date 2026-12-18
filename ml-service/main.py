"""FastAPI ML Microservice for Retail Demand Forecasting & Inventory Intelligence."""

import faulthandler
import os

faulthandler.enable()

# Prevent OpenBLAS/OMP from spawning huge per-CPU thread pools on low-memory containers (e.g. Render 512MB)
for _env_key in (
    "OMP_NUM_THREADS",
    "OPENBLAS_NUM_THREADS",
    "MKL_NUM_THREADS",
    "BLIS_NUM_THREADS",
    "VECLIB_MAXIMUM_THREADS",
    "NUMEXPR_NUM_THREADS",
):
    os.environ.setdefault(_env_key, "1")

from collections import OrderedDict
from datetime import timedelta
import gc
import hashlib
import io
import re
import resource
import uuid
import warnings
from typing import Any

from fastapi import BackgroundTasks, FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
import numpy as np
import pandas as pd

from ai_engine import (
    apply_abc_xyz_and_kmeans,
    detect_demand_anomalies,
    generate_rescue_bundles,
    optimize_dynamic_markdown,
    run_model_tournament,
)
from generate_sample_data import generate_dataset

_PREDICT_CACHE: OrderedDict[str, dict[str, Any]] = OrderedDict()
_MAX_CACHE_ITEMS = 32
_ML_JOBS: dict[str, dict[str, Any]] = {}

app = FastAPI(
    title="Retail Inventory Intelligence ML Service",
    description="Time-series demand forecasting using Holt-Winters Exponential Smoothing",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

COLUMN_ALIASES: dict[str, list[str]] = {
    "date": [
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
    "product_id": [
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
    "product_name": [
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
    "units_sold": [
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
    "price": [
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
    "revenue": [
        "revenue",
        "total_sales",
        "total_amount",
        "sales_amount",
        "gross_sales",
        "amount",
        "total_price",
        "line_total",
    ],
    "current_stock": [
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
}


def _normalize_header(col: Any) -> str:
    raw = str(col).strip()
    snake = re.sub(r"([a-z0-9])([A-Z])", r"\1_\2", raw)
    return re.sub(r"[^a-z0-9]+", "_", snake.lower()).strip("_")


def _decode_csv_text(raw_bytes: bytes) -> str:
    for encoding in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
        try:
            return raw_bytes.decode(encoding)
        except UnicodeDecodeError:
            continue
    return raw_bytes.decode("utf-8", errors="replace")


def _read_flexible_csv(raw_bytes: bytes) -> pd.DataFrame:
    text = _decode_csv_text(raw_bytes)
    df = pd.read_csv(io.StringIO(text))
    if len(df.columns) == 1:
        first_line = text.splitlines()[0] if text.splitlines() else ""
        if any(sep in first_line for sep in (";", "\t", "|")):
            df = pd.read_csv(io.StringIO(text), sep=None, engine="python")
    return df


def _clean_numeric_series(series: pd.Series) -> pd.Series:
    if pd.api.types.is_numeric_dtype(series):
        return pd.to_numeric(series, errors="coerce")
    cleaned = (
        series.astype(str)
        .str.replace(r"[$€£₹¥,\s]", "", regex=True)
        .str.extract(r"(-?\d*\.?\d+)", expand=False)
    )
    return pd.to_numeric(cleaned, errors="coerce")


def _parse_dates_smart(series: pd.Series) -> pd.Series:
    parsed_default = pd.to_datetime(series, format="mixed", errors="coerce")
    parsed_dayfirst = pd.to_datetime(
        series, format="mixed", dayfirst=True, errors="coerce"
    )
    if parsed_dayfirst.notna().sum() > parsed_default.notna().sum():
        return parsed_dayfirst
    return parsed_default


def _match_columns(df: pd.DataFrame) -> tuple[dict[str, str], dict[str, str]]:
    """Map raw DataFrame columns to canonical schema fields using aliases + heuristics."""
    norm_to_orig: dict[str, str] = {}
    for orig in df.columns:
        norm = _normalize_header(orig)
        if norm and norm not in norm_to_orig:
            norm_to_orig[norm] = str(orig)

    used_orig: set[str] = set()
    canonical_to_orig: dict[str, str] = {}

    # Pass 1: exact alias matches
    for target, aliases in COLUMN_ALIASES.items():
        for alias in aliases:
            if alias in norm_to_orig and norm_to_orig[alias] not in used_orig:
                orig_col = norm_to_orig[alias]
                canonical_to_orig[target] = orig_col
                used_orig.add(orig_col)
                break

    # Pass 2: substring heuristic fallback for unmatched targets
    heuristics: dict[str, tuple[str, ...]] = {
        "date": ("date", "time", "day"),
        "product_id": ("sku", "product_id", "item_id", "code", "barcode"),
        "product_name": ("product", "item", "name", "desc", "title"),
        "units_sold": ("qty", "quant", "unit", "sold", "demand", "sale"),
        "price": ("price", "mrp", "rate", "cost"),
        "current_stock": ("stock", "invent", "on_hand", "soh"),
    }
    for target, keywords in heuristics.items():
        if target in canonical_to_orig:
            continue
        for norm, orig_col in norm_to_orig.items():
            if orig_col in used_orig:
                continue
            if any(kw in norm for kw in keywords):
                canonical_to_orig[target] = orig_col
                used_orig.add(orig_col)
                break

    # Pass 3: content-based date detection if no date header matched
    if "date" not in canonical_to_orig:
        for orig_col in df.columns:
            if str(orig_col) in used_orig:
                continue
            if pd.api.types.is_numeric_dtype(df[orig_col]):
                continue
            sample = df[orig_col].dropna().astype(str).str.strip().head(25)
            if sample.empty:
                continue
            # Require date-like separators or alpha month characters (avoid pure numeric strings)
            looks_like_date = sample.str.contains(r"[-/]|[a-zA-Z]{3}", regex=True).mean() >= 0.7
            if not looks_like_date:
                continue
            parsed = _parse_dates_smart(sample)
            if parsed.notna().mean() >= 0.7:
                canonical_to_orig["date"] = str(orig_col)
                used_orig.add(str(orig_col))
                break

    mapping_display = {
        orig: target for target, orig in canonical_to_orig.items()
    }
    return canonical_to_orig, mapping_display


def classify_stockout_status(days_until_stockout: float) -> str:
    if days_until_stockout <= 5.0:
        return "CRITICAL"
    if days_until_stockout <= 10.0:
        return "WARNING"
    return "HEALTHY"


def evaluate_overstock(
    current_stock: float,
    predicted_14d_demand: float,
    days_until_stockout: float,
    price: float,
) -> dict[str, Any]:
    stock_to_14d_ratio = round(current_stock / max(predicted_14d_demand, 0.5), 2)
    is_overstock = (
        days_until_stockout >= 45.0
        or (stock_to_14d_ratio >= 3.0 and current_stock >= 20)
    )

    if not is_overstock:
        return {
            "is_overstock": False,
            "stock_to_sales_ratio": stock_to_14d_ratio,
            "suggested_discount_pct": 0,
            "markdown_price": round(price, 2),
            "excess_units": 0,
            "markdown_reason": None,
        }

    if days_until_stockout >= 90.0 or stock_to_14d_ratio >= 6.0:
        discount_pct = 30
        reason = "Severe slow-mover (90+ days cover)"
    elif days_until_stockout >= 60.0 or stock_to_14d_ratio >= 4.0:
        discount_pct = 20
        reason = "High excess inventory (60+ days cover)"
    else:
        discount_pct = 15
        reason = "Elevated stock-to-sales ratio (>3x 14d demand)"

    target_stock = predicted_14d_demand * 2.0
    excess_units = int(max(0, round(current_stock - target_stock)))
    markdown_price = round(price * (1.0 - discount_pct / 100.0), 2)

    return {
        "is_overstock": True,
        "stock_to_sales_ratio": stock_to_14d_ratio,
        "suggested_discount_pct": discount_pct,
        "markdown_price": markdown_price,
        "excess_units": excess_units,
        "markdown_reason": reason,
    }


@app.api_route("/", methods=["GET", "HEAD"])
def root() -> dict[str, Any]:
    return {
        "service": "Retail Inventory Intelligence ML Service",
        "status": "running",
        "frontend_url": "http://localhost:5173",
        "docs_url": "/docs",
        "endpoints": ["/health", "/sample-csv", "/predict-csv"],
    }


def _get_memory_mb() -> float:
    try:
        with open("/proc/self/status", "r", encoding="utf-8") as fh:
            for line in fh:
                if line.startswith("VmRSS:"):
                    kb = float(line.split()[1])
                    return round(kb / 1024.0, 1)
    except OSError:
        pass
    rss = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    # macOS reports bytes, Linux reports KiB
    divisor = (1024.0 * 1024.0) if os.uname().sysname == "Darwin" else 1024.0
    return round(rss / divisor, 1)


@app.api_route("/health", methods=["GET", "HEAD"])
def health_check() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": "ml-forecasting-engine",
        "memory_mb": _get_memory_mb(),
    }


@app.get("/sample-csv", response_class=PlainTextResponse)
def get_sample_csv(
    seed: int = Query(default=42, ge=1, le=999999),
    demand_scale: float = Query(default=1.0, ge=0.2, le=5.0),
    stock_scale: float = Query(default=1.0, ge=0.2, le=5.0),
    profile: str = Query(default="flagship"),
) -> str:
    df = generate_dataset(
        days=60,
        seed=seed,
        demand_scale=demand_scale,
        stock_scale=stock_scale,
        profile=profile,
    )
    return df.to_csv(index=False)


def _run_predict_pipeline(
    raw_bytes: bytes,
    filename: str,
    lead_time_days: int = 3,
    safety_stock_pct: float = 0.20,
) -> dict[str, Any]:
    cache_key = hashlib.sha256(
        raw_bytes + f"|{lead_time_days}|{safety_stock_pct:.4f}".encode("utf-8")
    ).hexdigest()
    cached = _PREDICT_CACHE.get(cache_key)
    if cached is not None:
        _PREDICT_CACHE.move_to_end(cache_key)
        print(f"[ML] cache_hit key={cache_key[:10]}", flush=True)
        return cached

    print(
        f"[ML] predict_csv start file={filename} bytes={len(raw_bytes)} mem={_get_memory_mb()}MB",
        flush=True,
    )
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded CSV file is empty.")

    try:
        raw_df = _read_flexible_csv(raw_bytes)
    except Exception as exc:
        raise HTTPException(
            status_code=400, detail=f"Failed to parse CSV file: {exc}"
        ) from exc

    print(
        f"[ML] csv parsed rows={len(raw_df)} cols={len(raw_df.columns)} mem={_get_memory_mb()}MB",
        flush=True,
    )

    if raw_df.empty or len(raw_df.columns) == 0:
        raise HTTPException(
            status_code=400, detail="Uploaded CSV file has no rows or columns."
        )

    col_map, mapping_display = _match_columns(raw_df)
    detected_cols = [str(c) for c in raw_df.columns]
    schema_warnings: list[str] = []

    if "date" not in col_map:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Could not detect a date column in CSV. Detected columns: {', '.join(detected_cols)}. "
                "Expected a column like 'date', 'order_date', or 'invoice_date'."
            ),
        )

    if "product_id" not in col_map and "product_name" not in col_map:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Could not detect a product identifier or name column. Detected columns: {', '.join(detected_cols)}. "
                "Expected a column like 'product_id', 'sku', 'product_name', or 'item'."
            ),
        )

    work_df = pd.DataFrame()
    work_df["date"] = _parse_dates_smart(raw_df[col_map["date"]])

    if "product_name" in col_map:
        work_df["product_name"] = (
            raw_df[col_map["product_name"]]
            .replace({np.nan: ""})
            .astype(str)
            .str.strip()
        )
    if "product_id" in col_map:
        work_df["product_id"] = (
            raw_df[col_map["product_id"]]
            .replace({np.nan: ""})
            .astype(str)
            .str.strip()
        )

    if "product_name" not in work_df:
        work_df["product_name"] = work_df["product_id"]
        schema_warnings.append("No product_name column found; used product_id as display name.")

    if "product_id" not in work_df:
        non_empty_names = [n for n in work_df["product_name"].unique() if n]
        name_to_sku = {
            name: f"SKU-{idx + 1:03d}" for idx, name in enumerate(non_empty_names)
        }
        work_df["product_id"] = work_df["product_name"].map(name_to_sku).fillna("")
        schema_warnings.append("Auto-generated product_id SKUs from product_name.")
    else:
        blank_name = work_df["product_name"] == ""
        work_df.loc[blank_name, "product_name"] = work_df.loc[blank_name, "product_id"]

    if "units_sold" in col_map:
        work_df["units_sold"] = (
            _clean_numeric_series(raw_df[col_map["units_sold"]])
            .fillna(0.0)
            .clip(lower=0.0)
        )
    elif "price" in col_map or "revenue" in col_map:
        work_df["units_sold"] = 1.0
        schema_warnings.append(
            "No quantity column found; treated each transaction row as 1 unit sold."
        )
    else:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Could not detect a units/quantity sold column. Detected columns: {', '.join(detected_cols)}. "
                "Expected a column like 'units_sold', 'quantity', 'qty', or 'sales'."
            ),
        )

    if "price" in col_map:
        work_df["price"] = (
            _clean_numeric_series(raw_df[col_map["price"]])
            .fillna(0.0)
            .clip(lower=0.0)
        )
    elif "revenue" in col_map:
        rev_series = (
            _clean_numeric_series(raw_df[col_map["revenue"]])
            .fillna(0.0)
            .clip(lower=0.0)
        )
        work_df["price"] = (rev_series / work_df["units_sold"].clip(lower=1.0)).round(2)
        schema_warnings.append("Derived unit price from revenue / units_sold.")
    else:
        work_df["price"] = 0.0
        schema_warnings.append("No price column found; defaulted unit price to $0.00.")

    stock_was_missing = "current_stock" not in col_map
    if not stock_was_missing:
        work_df["current_stock"] = _clean_numeric_series(
            raw_df[col_map["current_stock"]]
        ).clip(lower=0.0)
    else:
        work_df["current_stock"] = np.nan
        schema_warnings.append(
            "No current_stock column found; estimated ~10 days baseline stock per SKU."
        )

    df = work_df.dropna(subset=["date"]).copy()
    df = df[(df["product_id"] != "") & (df["product_id"].str.lower() != "nan")]

    if df.empty:
        raise HTTPException(
            status_code=400,
            detail="No valid sales records remained after parsing dates and product identifiers.",
        )

    df["date_norm"] = df["date"].dt.normalize()
    global_max_date = df["date_norm"].max()
    unique_skus = int(df["product_id"].nunique())
    print(f"[ML] cleaned rows={len(df)} skus={unique_skus} mem={_get_memory_mb()}MB", flush=True)
    fast_mode = unique_skus > 30
    if fast_mode:
        schema_warnings.append(
            f"Large catalog ({unique_skus} SKUs): enabled fast forecasting mode for low-latency response."
        )

    # Vectorized pre-aggregation across all SKUs
    daily_all = (
        df.groupby(["product_id", "date_norm"], sort=False)["units_sold"]
        .sum()
    )
    df_sorted = df.sort_values("date")
    forecast_dates = [
        (global_max_date + timedelta(days=idx + 1)).strftime("%Y-%m-%d")
        for idx in range(14)
    ]

    products_output: list[dict[str, Any]] = []

    for product_id, group_sorted in df_sorted.groupby("product_id", sort=False):
        non_empty_names = group_sorted["product_name"][group_sorted["product_name"] != ""]
        product_name = (
            str(non_empty_names.iloc[-1])
            if not non_empty_names.empty
            else str(product_id)
        )

        valid_prices = group_sorted["price"][group_sorted["price"] > 0]
        price = round(
            float(valid_prices.iloc[-1])
            if not valid_prices.empty
            else float(group_sorted["price"].iloc[-1]),
            2,
        )

        daily = daily_all.loc[product_id]
        start_date = daily.index.min()
        full_idx = pd.date_range(start=start_date, end=global_max_date, freq="D")
        daily_resampled = daily.reindex(full_idx, fill_value=0.0)
        avg_historical_daily = round(float(daily_resampled.mean()), 2)

        valid_stocks = group_sorted["current_stock"].dropna()
        if not valid_stocks.empty:
            current_stock = int(round(float(valid_stocks.iloc[-1])))
        else:
            current_stock = max(10, int(round(avg_historical_daily * 10)))

        tournament = run_model_tournament(daily_resampled, horizon=14, fast_mode=fast_mode)
        preds = tournament["preds"]
        lower_bounds = tournament["lower_bounds"]
        upper_bounds = tournament["upper_bounds"]
        model_used = tournament["model_used"]

        anomalies = detect_demand_anomalies(daily_resampled)
        anomaly_by_date = {a["date"]: a for a in anomalies}

        hist_std = float(daily_resampled.std()) if len(daily_resampled) > 1 else 0.0
        demand_cv = round(hist_std / max(float(daily_resampled.mean()), 0.1), 2)

        predicted_14d_demand = round(float(sum(preds)), 2)
        avg_daily_demand = round(predicted_14d_demand / 14.0, 2)

        if avg_daily_demand > 0.01:
            days_until_stockout = round(current_stock / avg_daily_demand, 1)
        else:
            days_until_stockout = 999.0 if current_stock > 0 else 0.0

        status = classify_stockout_status(days_until_stockout)

        lead_time_demand = avg_daily_demand * lead_time_days
        safety_stock = round(lead_time_demand * safety_stock_pct, 2)
        reorder_point = round(lead_time_demand + safety_stock, 1)
        needs_reorder = current_stock <= reorder_point or status in ("CRITICAL", "WARNING")
        recommended_order_qty = (
            int(max(0, round((predicted_14d_demand + safety_stock) - current_stock)))
            if needs_reorder
            else 0
        )

        overstock_info = evaluate_overstock(
            current_stock=current_stock,
            predicted_14d_demand=predicted_14d_demand,
            days_until_stockout=days_until_stockout,
            price=price,
        )
        dynamic_md = optimize_dynamic_markdown(
            current_stock=current_stock,
            predicted_14d_demand=predicted_14d_demand,
            days_until_stockout=days_until_stockout,
            price=price,
            is_overstock=overstock_info["is_overstock"],
        )
        overstock_info.update(dynamic_md)

        date_strs = full_idx.strftime("%Y-%m-%d")
        vals_arr = daily_resampled.to_numpy(dtype=float)
        historical_series = []
        for dt_str, val in zip(date_strs, vals_arr):
            anom = anomaly_by_date.get(dt_str)
            historical_series.append(
                {
                    "date": dt_str,
                    "units_sold": round(float(val), 2),
                    "is_anomaly": bool(anom),
                    "anomaly_type": anom["type"] if anom else None,
                    "expected_units": anom["expected_units"] if anom else None,
                }
            )

        forecast_series = [
            {
                "date": forecast_dates[idx],
                "predicted_units": preds[idx],
                "lower_bound": lower_bounds[idx],
                "upper_bound": upper_bounds[idx],
            }
            for idx in range(14)
        ]

        inventory_value = round(current_stock * price, 2)

        products_output.append(
            {
                "product_id": product_id,
                "product_name": product_name,
                "price": price,
                "current_stock": current_stock,
                "inventory_value": inventory_value,
                "history_days": len(daily_resampled),
                "avg_historical_daily": avg_historical_daily,
                "avg_daily_demand": avg_daily_demand,
                "predicted_14d_demand": predicted_14d_demand,
                "days_until_stockout": days_until_stockout,
                "status": status,
                "lead_time_days": lead_time_days,
                "safety_stock": safety_stock,
                "reorder_point": reorder_point,
                "needs_reorder": needs_reorder,
                "recommended_order_qty": recommended_order_qty,
                "model_used": model_used,
                "accuracy_pct": tournament["accuracy_pct"],
                "mae": tournament["mae"],
                "model_comparison": tournament["model_comparison"],
                "demand_cv": demand_cv,
                "anomalies": anomalies,
                "anomaly_count": len(anomalies),
                **overstock_info,
                "historical_series": historical_series,
                "forecast_series": forecast_series,
            }
        )

    print(f"[ML] clustering start mem={_get_memory_mb()}MB", flush=True)
    apply_abc_xyz_and_kmeans(products_output)
    bundles = generate_rescue_bundles(products_output)

    products_output.sort(key=lambda x: (x["days_until_stockout"], -x["predicted_14d_demand"]))

    avg_accuracy = (
        round(sum(p["accuracy_pct"] for p in products_output) / len(products_output), 1)
        if products_output
        else 0.0
    )

    summary = {
        "total_products": len(products_output),
        "total_inventory_value": round(sum(p["inventory_value"] for p in products_output), 2),
        "critical_count": sum(1 for p in products_output if p["status"] == "CRITICAL"),
        "warning_count": sum(1 for p in products_output if p["status"] == "WARNING"),
        "healthy_count": sum(1 for p in products_output if p["status"] == "HEALTHY"),
        "overstock_count": sum(1 for p in products_output if p["is_overstock"]),
        "total_predicted_14d_demand": round(
            sum(p["predicted_14d_demand"] for p in products_output), 2
        ),
        "avg_forecast_accuracy_pct": avg_accuracy,
        "total_anomalies": sum(p["anomaly_count"] for p in products_output),
        "bundle_count": len(bundles),
        "last_historical_date": global_max_date.strftime("%Y-%m-%d"),
    }

    del raw_df, work_df, df, df_sorted, daily_all
    gc.collect()
    print(f"[ML] predict_csv done skus={len(products_output)} mem={_get_memory_mb()}MB", flush=True)

    result = {
        "summary": summary,
        "products": products_output,
        "bundles": bundles,
        "schema_info": {
            "mapped_columns": mapping_display,
            "warnings": schema_warnings,
        },
    }
    _PREDICT_CACHE[cache_key] = result
    if len(_PREDICT_CACHE) > _MAX_CACHE_ITEMS:
        _PREDICT_CACHE.popitem(last=False)
    return result


@app.post("/predict-csv")
async def predict_csv(
    file: UploadFile = File(...),
    lead_time_days: int = Query(default=3, ge=1, le=30),
    safety_stock_pct: float = Query(default=0.20, ge=0.0, le=1.0),
) -> dict[str, Any]:
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a valid .csv file.")

    raw_bytes = await file.read()
    return _run_predict_pipeline(raw_bytes, file.filename, lead_time_days, safety_stock_pct)


def _execute_bg_job(
    job_id: str,
    raw_bytes: bytes,
    filename: str,
    lead_time_days: int,
    safety_stock_pct: float,
) -> None:
    _ML_JOBS[job_id]["status"] = "running"
    try:
        result = _run_predict_pipeline(raw_bytes, filename, lead_time_days, safety_stock_pct)
        _ML_JOBS[job_id] = {"status": "completed", "result": result, "error": None}
    except Exception as exc:
        detail = getattr(exc, "detail", str(exc))
        _ML_JOBS[job_id] = {"status": "failed", "result": None, "error": detail}


@app.post("/predict-csv-async")
async def predict_csv_async(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    lead_time_days: int = Query(default=3, ge=1, le=30),
    safety_stock_pct: float = Query(default=0.20, ge=0.0, le=1.0),
) -> dict[str, Any]:
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a valid .csv file.")

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded CSV file is empty.")

    job_id = uuid.uuid4().hex[:12]
    _ML_JOBS[job_id] = {"status": "queued", "result": None, "error": None}
    if len(_ML_JOBS) > 64:
        oldest_key = next(iter(_ML_JOBS))
        _ML_JOBS.pop(oldest_key, None)

    background_tasks.add_task(
        _execute_bg_job, job_id, raw_bytes, file.filename, lead_time_days, safety_stock_pct
    )
    return {"job_id": job_id, "status": "queued"}


@app.get("/jobs/{job_id}")
def get_ml_job(job_id: str) -> dict[str, Any]:
    job = _ML_JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")
    return {"job_id": job_id, **job}
