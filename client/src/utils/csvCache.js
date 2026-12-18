const DB_NAME = "stockpulse_csv_cache_v1";
const STORE_NAME = "datasets";
const MAX_MEM_ENTRIES = 25;
const MAX_DB_ENTRIES = 20;
const TTL_MS = 7 * 24 * 60 * 60 * 1000;

const memoryCache = new Map();

function setMemoryEntry(key, value) {
  if (memoryCache.has(key)) memoryCache.delete(key);
  memoryCache.set(key, value);
  if (memoryCache.size > MAX_MEM_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    memoryCache.delete(oldestKey);
  }
}

function openCacheDb() {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "cacheKey" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function bytesToHex(buffer) {
  const bytes = new Uint8Array(buffer);
  let hex = "";
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

export async function computeFileCacheKey(file, leadTimeDays = 3) {
  const buf = await file.arrayBuffer();
  const suffix = new TextEncoder().encode(`|FILE|${Number(leadTimeDays) || 3}`);
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const fileBytes = new Uint8Array(buf);
    const combined = new Uint8Array(fileBytes.length + suffix.length);
    combined.set(fileBytes, 0);
    combined.set(suffix, fileBytes.length);
    const digest = await crypto.subtle.digest("SHA-256", combined);
    return bytesToHex(digest);
  }
  return `fallback-${file.name}-${file.size}-${file.lastModified}-${Number(leadTimeDays) || 3}`;
}

export async function getCachedCsvResult(cacheKey) {
  if (!cacheKey) return null;
  const memHit = memoryCache.get(cacheKey);
  if (memHit) {
    if (Date.now() - (memHit.savedAt || 0) < TTL_MS) {
      setMemoryEntry(cacheKey, memHit);
      return memHit;
    }
    memoryCache.delete(cacheKey);
  }

  const db = await openCacheDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(cacheKey);
      req.onsuccess = () => {
        const record = req.result;
        db.close();
        if (!record || Date.now() - (record.savedAt || 0) >= TTL_MS) {
          resolve(null);
          return;
        }
        setMemoryEntry(cacheKey, record);
        resolve(record);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function setCachedCsvResult(cacheKey, entry) {
  if (!cacheKey || !entry?.payload) return;
  const record = {
    cacheKey,
    datasetName: entry.datasetName || entry.payload?.datasetName || "uploaded.csv",
    mlReady: Boolean(entry.mlReady ?? entry.payload?.mlReady),
    payload: entry.payload,
    savedAt: Date.now(),
  };
  setMemoryEntry(cacheKey, record);

  const db = await openCacheDb();
  if (!db) return;

  try {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.put(record);
    const countReq = store.getAll();
    countReq.onsuccess = () => {
      const all = countReq.result || [];
      if (all.length > MAX_DB_ENTRIES) {
        all
          .sort((a, b) => (a.savedAt || 0) - (b.savedAt || 0))
          .slice(0, all.length - MAX_DB_ENTRIES)
          .forEach((old) => store.delete(old.cacheKey));
      }
    };
    tx.oncomplete = () => db.close();
    tx.onerror = () => db.close();
  } catch {
    db.close();
  }
}
