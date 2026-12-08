import mongoose from "mongoose";

const historicalPointSchema = new mongoose.Schema(
  {
    date: { type: String, required: true },
    units_sold: { type: Number, required: true },
  },
  { _id: false }
);

const forecastPointSchema = new mongoose.Schema(
  {
    date: { type: String, required: true },
    predicted_units: { type: Number, required: true },
    lower_bound: { type: Number, default: 0 },
    upper_bound: { type: Number, default: 0 },
  },
  { _id: false }
);

const productForecastSchema = new mongoose.Schema(
  {
    product_id: { type: String, required: true, unique: true, index: true },
    product_name: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    current_stock: { type: Number, required: true, min: 0 },
    inventory_value: { type: Number, required: true, min: 0 },
    history_days: { type: Number, default: 0 },
    avg_historical_daily: { type: Number, default: 0 },
    avg_daily_demand: { type: Number, required: true, min: 0 },
    predicted_14d_demand: { type: Number, required: true, min: 0 },
    days_until_stockout: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["CRITICAL", "WARNING", "HEALTHY"],
      required: true,
    },
    lead_time_days: { type: Number, default: 3 },
    safety_stock: { type: Number, default: 0 },
    reorder_point: { type: Number, default: 0 },
    needs_reorder: { type: Boolean, default: false },
    recommended_order_qty: { type: Number, default: 0 },
    model_used: { type: String, default: "holt_winters_seasonal" },
    is_overstock: { type: Boolean, default: false },
    stock_to_sales_ratio: { type: Number, default: 0 },
    suggested_discount_pct: { type: Number, default: 0 },
    markdown_price: { type: Number, default: 0 },
    excess_units: { type: Number, default: 0 },
    markdown_reason: { type: String, default: null },
    markdown_applied: { type: Boolean, default: false },
    historical_series: { type: [historicalPointSchema], default: [] },
    forecast_series: { type: [forecastPointSchema], default: [] },
  },
  { timestamps: true }
);

export const ProductForecast = mongoose.model(
  "ProductForecast",
  productForecastSchema
);
