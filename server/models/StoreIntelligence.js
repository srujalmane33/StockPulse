import mongoose from "mongoose";

const bundleSchema = new mongoose.Schema(
  {
    bundle_id: String,
    overstock_product_id: String,
    overstock_product_name: String,
    partner_product_id: String,
    partner_product_name: String,
    bundle_discount_pct: Number,
    original_combined_price: Number,
    bundle_price: Number,
    excess_units_target: Number,
    est_days_to_clear: Number,
    affinity_score_pct: Number,
    pitch: String,
  },
  { _id: false }
);

const storeIntelligenceSchema = new mongoose.Schema(
  {
    key: { type: String, default: "store-downtown", unique: true },
    store_id: { type: String, default: "store-downtown", index: true },
    batch_id: { type: String, default: "" },
    dataset_name: { type: String, default: "" },
    raw_csv_text: { type: String, default: "" },
    bundles: { type: [bundleSchema], default: [] },
    schema_info: {
      mapped_columns: { type: mongoose.Schema.Types.Mixed, default: {} },
      warnings: { type: [String], default: [] },
    },
  },
  { timestamps: true }
);

export const StoreIntelligence = mongoose.model(
  "StoreIntelligence",
  storeIntelligenceSchema
);
