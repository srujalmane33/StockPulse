import mongoose from "mongoose";

const storeSchema = new mongoose.Schema(
  {
    store_id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    location: { type: String, default: "Main Street", trim: true },
    store_type: {
      type: String,
      enum: ["Flagship", "Urban Express", "Mall Outlet", "Warehouse", "Pop-Up"],
      default: "Flagship",
    },
    manager_name: { type: String, default: "Store Manager", trim: true },
    color: { type: String, default: "#4f46e5" },
  },
  { timestamps: true }
);

export const Store = mongoose.model("Store", storeSchema);
