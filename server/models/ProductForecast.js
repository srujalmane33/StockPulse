import mongoose from "mongoose";

const historicalPointSchema = new mongoose.Schema(
  {
    date: { type: String, required: true },
    units_sold: { type: Number, required: true },
    is_anomaly: { type: Boolean, default: false },
    anomaly_type: { type: String, default: null },
    expected_units: { type: Number, default: null },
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

const modelScoreSchema = new mongoose.Schema(
  {
    model: { type: String, required: true },
    mae: { type: Number, default: 0 },
    accuracy_pct: { type: Number, default: 0 },
    is_winner: { type: Boolean, default: false },
  },
  { _id: false }
);

const anomalySchema = new mongoose.Schema(
  {
    date: { type: String, required: true },
    units_sold: { type: Number, required: true },
    expected_units: { type: Number, required: true },
    deviation_pct: { type: Number, required: true },
    type: { type: String, enum: ["SPIKE", "DROP"], required: true },
  },
  { _id: false }
);

const productForecastSchema = new mongoose.Schema(
  {
    store_id: {
      type: String,
      required: true,
      default: "store-downtown",
      index: true,
    },
    product_id: { type: String, required: true, index: true },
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
    accuracy_pct: { type: Number, default: 85 },
    mae: { type: Number, default: 0 },
    model_comparison: { type: [modelScoreSchema], default: [] },
    demand_cv: { type: Number, default: 0 },
    abc_class: { type: String, default: "B" },
    xyz_class: { type: String, default: "Y" },
    abc_xyz_label: { type: String, default: "BY" },
    ai_cluster: { type: String, default: "Steady Core Staples" },
    ai_safety_stock_pct: { type: Number, default: 20 },
    anomalies: { type: [anomalySchema], default: [] },
    anomaly_count: { type: Number, default: 0 },
    is_overstock: { type: Boolean, default: false },
    stock_to_sales_ratio: { type: Number, default: 0 },
    suggested_discount_pct: { type: Number, default: 0 },
    markdown_price: { type: Number, default: 0 },
    excess_units: { type: Number, default: 0 },
    markdown_reason: { type: String, default: null },
    markdown_applied: { type: Boolean, default: false },
    projected_clearance_units: { type: Number, default: 0 },
    projected_cash_recovery: { type: Number, default: 0 },
    days_saved: { type: Number, default: 0 },
    historical_series: { type: [historicalPointSchema], default: [] },
    forecast_series: { type: [forecastPointSchema], default: [] },
  },
  { timestamps: true }
);

productForecastSchema.index({ store_id: 1, product_id: 1 }, { unique: true });

export const ProductForecast = mongoose.model(
  "ProductForecast",
  productForecastSchema
);
