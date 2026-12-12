import axios from "axios";

function resolveApiBaseUrl() {
  const raw = (import.meta.env.VITE_API_URL || "").trim().replace(/\/+$/, "");
  if (!raw) return "/api";
  return raw.endsWith("/api") ? raw : `${raw}/api`;
}

export const API_BASE_URL = resolveApiBaseUrl();

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 110000,
});

export async function fetchInventory(storeId = null) {
  const params = storeId ? { store_id: storeId } : {};
  const { data } = await api.get("/inventory", { params });
  return data;
}

export async function createStore(payload) {
  const { data } = await api.post("/inventory/stores", payload);
  return data;
}

export async function deleteStore(storeId) {
  const { data } = await api.delete(
    `/inventory/stores/${encodeURIComponent(storeId)}`
  );
  return data;
}

export async function uploadSalesCsv(file, leadTimeDays = 3, storeId = null) {
  const formData = new FormData();
  formData.append("file", file);
  const query = new URLSearchParams({
    lead_time_days: String(leadTimeDays),
  });
  if (storeId) query.set("store_id", storeId);

  const { data } = await api.post(
    `/inventory/upload-csv?${query.toString()}`,
    formData,
    {
      headers: { "Content-Type": "multipart/form-data" },
    }
  );
  return data;
}

export async function loadSampleDataset(storeId = null, network = false) {
  const { data } = await api.post("/inventory/load-sample", {
    store_id: storeId,
    network,
  });
  return data;
}

export function getSampleCsvDownloadUrl() {
  return `${API_BASE_URL}/inventory/sample-csv`;
}

export async function submitPosCheckout(
  items,
  storeId = null,
  returnStoreId = null
) {
  const { data } = await api.post("/inventory/pos-checkout", {
    items,
    store_id: storeId,
    return_store_id: returnStoreId,
  });
  return data;
}

export async function createPurchaseOrder(payload) {
  const { data } = await api.post("/inventory/purchase-orders", payload);
  return data;
}

export async function applyMarkdown(
  productId,
  storeId = null,
  returnStoreId = null
) {
  const { data } = await api.patch(
    `/inventory/products/${encodeURIComponent(productId)}/apply-markdown`,
    {
      store_id: storeId,
      return_store_id: returnStoreId,
    }
  );
  return data;
}

export async function askAiCopilot(question, storeId = null) {
  const { data } = await api.post("/inventory/ai-copilot", {
    question,
    store_id: storeId,
  });
  return data;
}

export async function addProductToCsv(payload) {
  const { data } = await api.post("/inventory/products", payload);
  return data;
}

export function getExportCsvUrl(storeId = null) {
  const q = storeId ? `?store_id=${encodeURIComponent(storeId)}` : "";
  return `${API_BASE_URL}/inventory/export-csv${q}`;
}
