import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
  timeout: 60000,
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
  const base = import.meta.env.VITE_API_URL || "/api";
  return `${base}/inventory/sample-csv`;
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
