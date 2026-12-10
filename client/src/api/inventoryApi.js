import axios from "axios";

function resolveApiBaseUrl() {
  const raw = (import.meta.env.VITE_API_URL || "").trim().replace(/\/+$/, "");
  if (!raw) return "/api";
  return raw.endsWith("/api") ? raw : `${raw}/api`;
}

export const API_BASE_URL = resolveApiBaseUrl();

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 90000,
});

export async function fetchInventory() {
  const { data } = await api.get("/inventory");
  return data;
}

export async function uploadSalesCsv(file, leadTimeDays = 3) {
  const formData = new FormData();
  formData.append("file", file);
  const { data } = await api.post(
    `/inventory/upload-csv?lead_time_days=${leadTimeDays}`,
    formData,
    {
      headers: { "Content-Type": "multipart/form-data" },
    }
  );
  return data;
}

export async function loadSampleDataset() {
  const { data } = await api.post("/inventory/load-sample");
  return data;
}

export function getSampleCsvDownloadUrl() {
  return `${API_BASE_URL}/inventory/sample-csv`;
}

export async function submitPosCheckout(items) {
  const { data } = await api.post("/inventory/pos-checkout", { items });
  return data;
}

export async function createPurchaseOrder(payload) {
  const { data } = await api.post("/inventory/purchase-orders", payload);
  return data;
}

export async function applyMarkdown(productId) {
  const { data } = await api.patch(
    `/inventory/products/${encodeURIComponent(productId)}/apply-markdown`
  );
  return data;
}

export async function askAiCopilot(question) {
  const { data } = await api.post("/inventory/ai-copilot", { question });
  return data;
}

export async function addProductToCsv(payload) {
  const { data } = await api.post("/inventory/products", payload);
  return data;
}

export function getExportCsvUrl() {
  return `${API_BASE_URL}/inventory/export-csv`;
}
