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

async function compressCsvForUpload(file) {
  if (
    !file ||
    file.size < 16384 ||
    typeof CompressionStream === "undefined"
  ) {
    return { uploadBlob: file, uploadFilename: file.name };
  }
  try {
    const compressedStream = file
      .stream()
      .pipeThrough(new CompressionStream("gzip"));
    const gzBlob = await new Response(compressedStream).blob();
    if (gzBlob.size > 0 && gzBlob.size < file.size) {
      return { uploadBlob: gzBlob, uploadFilename: `${file.name}.gz` };
    }
  } catch {
    // Fallback to raw file upload if gzip stream is unavailable
  }
  return { uploadBlob: file, uploadFilename: file.name };
}

export async function uploadSalesCsv(file, leadTimeDays = 3, storeId = null) {
  const { uploadBlob, uploadFilename } = await compressCsvForUpload(file);
  const formData = new FormData();
  formData.append("file", uploadBlob, uploadFilename);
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

export async function activateCachedDataset({
  cacheKey,
  storeId = null,
  filename = null,
  leadTimeDays = 3,
}) {
  const { data } = await api.post("/inventory/activate-cache", {
    cacheKey,
    store_id: storeId,
    filename,
    lead_time_days: leadTimeDays,
  });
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

export async function receivePurchaseOrder(poIdentifier, returnStoreId = null) {
  const { data } = await api.patch(
    `/inventory/purchase-orders/${encodeURIComponent(poIdentifier)}/receive`,
    {
      return_store_id: returnStoreId,
    }
  );
  return data;
}

export async function fetchExpensesLedger(storeId = null) {
  const params = storeId ? { store_id: storeId } : {};
  const { data } = await api.get("/inventory/expenses", { params });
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

export async function fetchForecastJob(jobId) {
  const { data } = await api.get(
    `/inventory/jobs/${encodeURIComponent(jobId)}`
  );
  return data;
}

export async function triggerForecastRun(storeId = null, leadTimeDays = 3) {
  const { data } = await api.post("/inventory/forecast/run", {
    store_id: storeId,
    lead_time_days: leadTimeDays,
  });
  return data;
}

export async function fetchAiBriefing(storeId = null) {
  const params = storeId ? { store_id: storeId } : {};
  const { data } = await api.get("/inventory/ai/briefing", { params });
  return data;
}
