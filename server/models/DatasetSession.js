import mongoose from "mongoose";

const addedRowSchema = new mongoose.Schema(
  {
    date: { type: String, required: true },
    product_id: { type: String, required: true },
    product_name: { type: String, required: true },
    units_sold: { type: Number, required: true },
    price: { type: Number, required: true },
    current_stock: { type: Number, required: true },
  },
  { _id: false }
);

const addedProductRecordSchema = new mongoose.Schema(
  {
    product_id: { type: String, required: true },
    product_name: { type: String, required: true },
    rows: { type: [addedRowSchema], default: [] },
  },
  { _id: false }
);

const datasetSessionSchema = new mongoose.Schema(
  {
    store_id: { type: String, default: "store-downtown", index: true },
    current_batch_id: { type: String, required: true, index: true },
    known_hashes: { type: [String], default: [], index: true },
    dataset_name: { type: String, default: "" },
    added_products: { type: [addedProductRecordSchema], default: [] },
  },
  { timestamps: true }
);

export const DatasetSession = mongoose.model(
  "DatasetSession",
  datasetSessionSchema
);
