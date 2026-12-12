import mongoose from "mongoose";

const purchaseOrderSchema = new mongoose.Schema(
  {
    store_id: { type: String, default: "store-downtown", index: true },
    store_name: { type: String, default: "" },
    batch_id: { type: String, required: true, index: true },
    dataset_name: { type: String, default: "" },
    po_number: { type: String, required: true, unique: true },
    product_id: { type: String, required: true },
    product_name: { type: String, required: true },
    order_qty: { type: Number, required: true, min: 1 },
    unit_price: { type: Number, required: true, min: 0 },
    estimated_cost: { type: Number, required: true, min: 0 },
    supplier_name: { type: String, default: "Primary Wholesale Supplier" },
    notes: { type: String, default: "" },
    status: {
      type: String,
      enum: ["ORDERED", "RECEIVED"],
      default: "ORDERED",
    },
  },
  { timestamps: true }
);

export const PurchaseOrder = mongoose.model(
  "PurchaseOrder",
  purchaseOrderSchema
);
