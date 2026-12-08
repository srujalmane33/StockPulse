"""FastAPI ML Microservice for Retail Demand Forecasting & Inventory Intelligence."""

from datetime import timedelta
import io
import warnings
from typing import Any

from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
import numpy as np
import pandas as pd
from statsmodels.tsa.holtwinters import ExponentialSmoothing

from generate_sample_data import generate_dataset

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

REQUIRED_COLUMNS = {
    "date",
    "product_id",
    "product_name",
    "units_sold",
    "price",
    "current_stock",
}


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
        text = raw_bytes.decode("utf-8-sig")
        df = pd.read_csv(io.StringIO(text))
    except Exception as exc:
        raise HTTPException(
            status_code=400, detail=f"Failed to parse CSV file: {exc}"
        ) from exc

    df.columns = [str(col).strip().lower() for col in df.columns]
    missing_cols = REQUIRED_COLUMNS - set(df.columns)
    if missing_cols:
        raise HTTPException(
            status_code=400,
            detail=f"CSV missing required columns: {', '.join(sorted(missing_cols))}",
        )

    # Clean dataset
    df["date"] = pd.to_datetime(df["date"], errors="coerce")
    df["product_id"] = df["product_id"].astype(str).str.strip()
    df["product_name"] = df["product_name"].astype(str).str.strip()
    df = df.dropna(subset=["date", "product_id"])
    df = df[df["product_id"] != ""]

    if df.empty:
        raise HTTPException(
            status_code=400, detail="No valid sales records found in CSV after cleaning."
        )

    df["units_sold"] = pd.to_numeric(df["units_sold"], errors="coerce").fillna(0.0).clip(lower=0.0)
    df["price"] = pd.to_numeric(df["price"], errors="coerce").fillna(0.0).clip(lower=0.0)
    df["current_stock"] = pd.to_numeric(df["current_stock"], errors="coerce").fillna(0.0).clip(lower=0.0)

    global_max_date = df["date"].max().normalize()
    products_output: list[dict[str, Any]] = []

    for product_id, group in df.groupby("product_id"):
        group_sorted = group.sort_values("date")
        latest_row = group_sorted.iloc[-1]
        product_name = str(latest_row["product_name"])
        price = round(float(latest_row["price"]), 2)
        current_stock = int(round(float(latest_row["current_stock"])))

        # Aggregate daily sales and fill missing dates up to dataset max date
        daily = group_sorted.groupby(group_sorted["date"].dt.normalize())["units_sold"].sum()
        start_date = daily.index.min()
        full_idx = pd.date_range(start=start_date, end=global_max_date, freq="D")
        daily_resampled = daily.reindex(full_idx, fill_value=0.0)

        preds, lower_bounds, upper_bounds, model_used = forecast_product_demand(
            daily_resampled, horizon=14
        )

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

        historical_series = [
            {
                "date": dt.strftime("%Y-%m-%d"),
                "units_sold": round(float(val), 2),
            }
            for dt, val in daily_resampled.items()
        ]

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
        avg_historical_daily = round(float(daily_resampled.mean()), 2)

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
                **overstock_info,
                "historical_series": historical_series,
                "forecast_series": forecast_series,
            }
        )

    # Sort by urgency (lowest days_until_stockout first)
    products_output.sort(key=lambda x: (x["days_until_stockout"], -x["predicted_14d_demand"]))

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
        "last_historical_date": global_max_date.strftime("%Y-%m-%d"),
    }

    return {
        "summary": summary,
        "products": products_output,
    }
