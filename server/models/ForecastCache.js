import mongoose from "mongoose";

const forecastCacheSchema = new mongoose.Schema(
  {
    cache_key: { type: String, required: true, unique: true, index: true },
    scope: { type: String, default: "single" },
    lead_time_days: { type: Number, default: 3 },
    dataset_name: { type: String, default: "" },
    slices: { type: [mongoose.Schema.Types.Mixed], default: [] },
    briefing: { type: mongoose.Schema.Types.Mixed, default: null },
    createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 7 },
  },
  { timestamps: false }
);

export const ForecastCache = mongoose.model(
  "ForecastCache",
  forecastCacheSchema
);
