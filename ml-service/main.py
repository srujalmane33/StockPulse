"""FastAPI ML Microservice for Retail Demand Forecasting & Inventory Intelligence."""

from datetime import timedelta
import io
import re
import warnings
from typing import Any

from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
import numpy as np
import pandas as pd
from statsmodels.tsa.holtwinters import ExponentialSmoothing

from generate_sample_data import generate_dataset
from ai_engine import (
    apply_abc_xyz_and_kmeans,
    detect_demand_anomalies,
    generate_rescue_bundles,
    optimize_dynamic_markdown,
    run_model_tournament,
)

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


def forecast_product_demand(
    daily_series: pd.Series, horizon: int = 14
) -> tuple[list[float], list[float], list[float], str]:
    """Forecast next `horizon` days using Holt-Winters with moving-average fallback."""
    values = daily_series.astype(float).values
    n = len(values)
    model_used = "moving_average"
    forecast_vals: np.ndarray | None = None
    residual_std = float(np.std(values)) if n > 1 else 1.0

    with warnings.catch_warnings():
        warnings.simplefilter("ignore")

        if n >= 14 and float(np.std(values)) > 1e-6:
            try:
                model = ExponentialSmoothing(
                    values,
                    trend="add",
                    damped_trend=True,
                    seasonal="add",
                    seasonal_periods=7,
                    initialization_method="estimated",
                )
                fit = model.fit(optimized=True)
                candidate = fit.forecast(horizon)
                if np.all(np.isfinite(candidate)):
                    forecast_vals = candidate
                    residuals = values - fit.fittedvalues
                    residual_std = float(np.std(residuals))
                    model_used = "holt_winters_seasonal"
            except Exception:
                forecast_vals = None

        if forecast_vals is None and n >= 7 and float(np.std(values)) > 1e-6:
            try:
                model = ExponentialSmoothing(
                    values,
                    trend="add",
                    damped_trend=True,
                    seasonal=None,
                    initialization_method="estimated",
                )
                fit = model.fit(optimized=True)
                candidate = fit.forecast(horizon)
                if np.all(np.isfinite(candidate)):
                    forecast_vals = candidate
                    residuals = values - fit.fittedvalues
                    residual_std = float(np.std(residuals))
                    model_used = "exponential_smoothing_trend"
            except Exception:
                forecast_vals = None

    if forecast_vals is None:
        window = min(n, 7)
        ma_value = float(np.mean(values[-window:])) if window > 0 else 0.0
        forecast_vals = np.full(horizon, ma_value, dtype=float)
        model_used = "moving_average"

    clamped = np.clip(forecast_vals, 0.0, None)
    # Prevent extreme outliers if noisy small series produces runaway values
    hist_max = max(float(np.max(values)) * 2.5, 5.0) if n > 0 else 5.0
    clamped = np.clip(clamped, 0.0, hist_max)

    lower_bounds = []
    upper_bounds = []
    preds = []
    safe_std = max(residual_std, 0.5)

    for step_idx, val in enumerate(clamped, start=1):
        margin = safe_std * (1.0 + 0.06 * step_idx)
        p = round(float(val), 2)
        lo = round(max(0.0, p - margin), 2)
        hi = round(p + margin, 2)
        preds.append(p)
        lower_bounds.append(lo)
        upper_bounds.append(hi)

    return preds, lower_bounds, upper_bounds, model_used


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


@app.get("/")
def root() -> dict[str, Any]:
    return {
        "service": "Retail Inventory Intelligence ML Service",
        "status": "running",
        "frontend_url": "http://localhost:5173",
        "docs_url": "/docs",
        "endpoints": ["/health", "/sample-csv", "/predict-csv"],
    }


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "ml-forecasting-engine"}


@app.get("/sample-csv", response_class=PlainTextResponse)
def get_sample_csv() -> str:
    df = generate_dataset(days=60, seed=42)
    return df.to_csv(index=False)


@app.post("/predict-csv")
async def predict_csv(
    file: UploadFile = File(...),
    lead_time_days: int = Query(default=3, ge=1, le=30),
    safety_stock_pct: float = Query(default=0.20, ge=0.0, le=1.0),
) -> dict[str, Any]:
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a valid .csv file.")

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded CSV file is empty.")

    try:
        raw_df = _read_flexible_csv(raw_bytes)
    except Exception as exc:
        raise HTTPException(
            status_code=400, detail=f"Failed to parse CSV file: {exc}"
        ) from exc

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
        # Generate deterministic SKU codes from unique product_name values
        non_empty_names = [n for n in work_df["product_name"].unique() if n]
        name_to_sku = {
            name: f"SKU-{idx + 1:03d}" for idx, name in enumerate(non_empty_names)
        }
        work_df["product_id"] = work_df["product_name"].map(name_to_sku).fillna("")
        schema_warnings.append("Auto-generated product_id SKUs from product_name.")
    else:
        # Fill blank product_name from product_id if needed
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

    # Clean invalid rows
    df = work_df.dropna(subset=["date"]).copy()
    df = df[(df["product_id"] != "") & (df["product_id"].str.lower() != "nan")]

    if df.empty:
        raise HTTPException(
            status_code=400,
            detail="No valid sales records remained after parsing dates and product identifiers.",
        )

    global_max_date = df["date"].max().normalize()
    unique_skus = df["product_id"].nunique()
    fast_mode = unique_skus > 60
    if fast_mode:
        schema_warnings.append(
            f"Large catalog ({unique_skus} SKUs): enabled fast forecasting mode for low-latency response."
        )
    products_output: list[dict[str, Any]] = []

    for product_id, group in df.groupby("product_id"):
        group_sorted = group.sort_values("date")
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

        # Aggregate daily sales and fill missing dates up to dataset max date
        daily = group_sorted.groupby(group_sorted["date"].dt.normalize())["units_sold"].sum()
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

        historical_series = []
        for dt, val in daily_resampled.items():
            dt_str = dt.strftime("%Y-%m-%d")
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
                "date": (global_max_date + timedelta(days=idx + 1)).strftime("%Y-%m-%d"),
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

    # Enrich all SKUs with ABC-XYZ tiers, K-Means AI clusters & AI-tuned safety stock
    apply_abc_xyz_and_kmeans(products_output)
    bundles = generate_rescue_bundles(products_output)

    # Sort by urgency (lowest days_until_stockout first)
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

    return {
        "summary": summary,
        "products": products_output,
        "bundles": bundles,
        "schema_info": {
            "mapped_columns": mapping_display,
            "warnings": schema_warnings,
        },
    }
