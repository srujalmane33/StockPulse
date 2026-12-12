import mongoose from "mongoose";

const posTransactionSchema = new mongoose.Schema(
  {
    store_id: { type: String, default: "store-downtown", index: true },
    store_name: { type: String, default: "" },
    batch_id: { type: String, required: true, index: true },
    dataset_name: { type: String, default: "" },
    product_id: { type: String, required: true, index: true },
    product_name: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unit_price: { type: Number, required: true, min: 0 },
    total_amount: { type: Number, required: true, min: 0 },
    stock_before: { type: Number, required: true },
    stock_after: { type: Number, required: true },
    status_after: {
      type: String,
      enum: ["CRITICAL", "WARNING", "HEALTHY"],
      required: true,
    },
  },
  { timestamps: true }
);

export const PosTransaction = mongoose.model(
  "PosTransaction",
  posTransactionSchema
);
