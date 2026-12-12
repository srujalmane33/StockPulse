import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  LineChart,
  Loader2,
  PackagePlus,
  PlusCircle,
  Sparkles,
} from "lucide-react";
import { getExportCsvUrl } from "../api/inventoryApi";
import { formatCurrency, getStatusBadgeClasses } from "../utils/formatters";

function suggestNextSku(products = []) {
  let maxNum = 100;
  for (const p of products) {
    const match = String(p.product_id || "").match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `SKU-${maxNum + 1}`;
}

export default function AddProductTab({
  products,
  stores = [],
  activeStoreId,
  datasetName,
  onAddProduct,
  addingProduct,
  onViewProductChart,
}) {
  const [targetStoreId, setTargetStoreId] = useState(
    activeStoreId && activeStoreId !== "ALL"
      ? activeStoreId
      : stores[0]?.store_id || "store-downtown"
  );

  useEffect(() => {
    if (activeStoreId && activeStoreId !== "ALL") {
      setTargetStoreId(activeStoreId);
    } else if (stores.length > 0 && !stores.some((s) => s.store_id === targetStoreId)) {
      setTargetStoreId(stores[0].store_id);
    }
  }, [activeStoreId, stores, targetStoreId]);

  const storeProducts = useMemo(() => {
    if (!products?.length) return [];
    return products.filter((p) => !p.store_id || p.store_id === targetStoreId);
  }, [products, targetStoreId]);

  const [productId, setProductId] = useState(() => suggestNextSku(storeProducts));
  const [productName, setProductName] = useState("");
  const [price, setPrice] = useState("12.99");
  const [currentStock, setCurrentStock] = useState("60");
  const [avgDailySales, setAvgDailySales] = useState("8");
  const [historyDays, setHistoryDays] = useState(14);
  const [recentlyAddedIds, setRecentlyAddedIds] = useState([]);

  useEffect(() => {
    setProductId((prev) => {
      const exists = (storeProducts || []).some(
        (p) => p.product_id.toLowerCase() === prev.toLowerCase()
      );
      return exists || !prev ? suggestNextSku(storeProducts) : prev;
    });
  }, [storeProducts]);

  const previewMetrics = useMemo(() => {
    const daily = Math.max(0, Number(avgDailySales) || 0);
    const stock = Math.max(0, Number(currentStock) || 0);
    const unitPrice = Math.max(0, Number(price) || 0);
    const est14d = Number((daily * 14).toFixed(1));
    const daysLeft =
      daily > 0.01 ? Number((stock / daily).toFixed(1)) : stock > 0 ? 999 : 0;
    const status =
      daysLeft <= 5 ? "CRITICAL" : daysLeft <= 10 ? "WARNING" : "HEALTHY";
    const rop = Number((daily * 3 * 1.2).toFixed(1));
    return {
      est14d,
      daysLeft,
      status,
      rop,
      stockValue: Number((stock * unitPrice).toFixed(2)),
    };
  }, [avgDailySales, currentStock, price]);

  const totalCsvRows = useMemo(
    () =>
      (storeProducts || []).reduce(
        (sum, p) => sum + (p.historical_series?.length || 0),
        0
      ),
    [storeProducts]
  );

  const sortedCatalog = useMemo(() => {
    const list = [...(storeProducts || [])];
    return list.sort((a, b) => {
      const aNew = recentlyAddedIds.includes(a.product_id) ? 1 : 0;
      const bNew = recentlyAddedIds.includes(b.product_id) ? 1 : 0;
      return bNew - aNew;
    });
  }, [storeProducts, recentlyAddedIds]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const addedId = productId.trim();
    const ok = await onAddProduct({
      store_id: targetStoreId,
      product_id: addedId,
      product_name: productName.trim(),
      price: Number(price),
      current_stock: Number(currentStock),
      avg_daily_sales: Number(avgDailySales),
      history_days: Number(historyDays),
    });
    if (ok) {
      setRecentlyAddedIds((prev) => [addedId, ...prev]);
      setProductName("");
    }
  };

  const activeFileLabel = datasetName || `${targetStoreId}.csv`;

  if (!storeProducts?.length) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm">
        <FileSpreadsheet className="mx-auto h-10 w-10 text-slate-400" />
        <h3 className="mt-3 text-base font-semibold text-slate-900">
          No Existing CSV Loaded for This Store
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          Please upload an existing CSV file (or click{" "}
          <strong>Load Demo Dataset</strong>) above before adding a new product.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
      {/* Left 3/5: Add New Product to CSV Form */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-3">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <PackagePlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Add New Product to Uploaded CSV
              </h2>
              <p className="text-xs text-slate-500">
                Appends daily sales rows to{" "}
                <strong className="text-slate-800">{activeFileLabel}</strong>{" "}
                and immediately runs ML forecasting
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700">
            <Sparkles className="h-3 w-3" />
            Auto-Forecasted
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {stores.length > 1 && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Target Store
              </label>
              <select
                value={targetStoreId}
                onChange={(e) => setTargetStoreId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                {stores.map((s) => (
                  <option key={s.store_id} value={s.store_id}>
                    {s.name} ({s.location})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Product ID (SKU)
              </label>
              <input
                type="text"
                required
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                placeholder="e.g. SKU-116"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Product Name
              </label>
              <input
                type="text"
                required
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="e.g. Organic Matcha Latte 250ml"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Unit Price ($)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Current Stock (Units)
              </label>
              <input
                type="number"
                min="0"
                required
                value={currentStock}
                onChange={(e) => setCurrentStock(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Avg Daily Sales (Units/day)
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                required
                value={avgDailySales}
                onChange={(e) => setAvgDailySales(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Historical Sales Rows to Generate in CSV
            </label>
            <div className="flex flex-wrap gap-2">
              {[7, 14, 30].map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setHistoryDays(days)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    historyDays === days
                      ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {days} Days History ({days} CSV rows)
                </button>
              ))}
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              14+ days enables seasonal Holt-Winters &amp; Random Forest ML
              tournament backtesting.
            </p>
          </div>

          {/* Live Preview Card */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Pre-Submission Forecast Estimate
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getStatusBadgeClasses(
                  previewMetrics.status
                )}`}
              >
                {previewMetrics.status}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div>
                <span className="text-slate-500">Est. 14d Demand</span>
                <p className="font-bold text-slate-900">
                  {previewMetrics.est14d} units
                </p>
              </div>
              <div>
                <span className="text-slate-500">Days Left</span>
                <p className="font-bold text-slate-900">
                  {previewMetrics.daysLeft >= 999
                    ? "999+"
                    : `${previewMetrics.daysLeft} days`}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Est. ROP</span>
                <p className="font-bold text-slate-900">
                  {previewMetrics.rop} units
                </p>
              </div>
              <div>
                <span className="text-slate-500">Stock Value</span>
                <p className="font-bold text-emerald-700">
                  {formatCurrency(previewMetrics.stockValue)}
                </p>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={addingProduct}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-50"
          >
            {addingProduct ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <PlusCircle className="h-4 w-4" />
            )}
            {addingProduct
              ? "Appending to CSV & Running ML Forecast..."
              : "Add Product to CSV & Run Forecast"}
          </button>
        </form>
      </section>

      {/* Right 2/5: Active CSV File Status, Export & Catalog */}
      <section className="flex flex-col gap-5 lg:col-span-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Active CSV File
                </h3>
                <p className="font-mono text-xs text-slate-500">
                  {activeFileLabel}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs">
            <div>
              <span className="text-slate-500">Total Products</span>
              <p className="text-base font-bold text-slate-900">
                {storeProducts?.length || 0} SKUs
              </p>
            </div>
            <div>
              <span className="text-slate-500">Total CSV Rows</span>
              <p className="text-base font-bold text-slate-900">
                {totalCsvRows} rows
              </p>
            </div>
          </div>

          <a
            href={getExportCsvUrl(activeStoreId === "ALL" ? "ALL" : targetStoreId)}
            download={activeFileLabel}
            className={`mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
              storeProducts?.length
                ? "bg-slate-900 text-white hover:bg-slate-800"
                : "pointer-events-none bg-slate-100 text-slate-400"
            }`}
          >
            <Download className="h-4 w-4" />
            Download Updated CSV ({activeFileLabel})
          </a>
          <p className="mt-2 text-[11px] text-slate-500">
            Includes all newly added products, updated POS stock, and applied
            markdown prices.
          </p>
        </div>

        <div className="flex-1 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">
            Products in Active CSV ({sortedCatalog.length})
          </h3>
          {sortedCatalog.length === 0 ? (
            <p className="text-xs text-slate-500">
              No products yet. Fill out the form on the left to start a new CSV
              dataset.
            </p>
          ) : (
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {sortedCatalog.map((item) => {
                const isNew = recentlyAddedIds.includes(item.product_id);
                return (
                  <div
                    key={item.product_id}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-xs ${
                      isNew
                        ? "border-emerald-200 bg-emerald-50/50"
                        : "border-slate-100 bg-slate-50/60"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-semibold text-slate-900">
                          {item.product_name}
                        </span>
                        {isNew && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            ADDED
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        <span className="font-mono">{item.product_id}</span> ·{" "}
                        {item.current_stock} stock ·{" "}
                        {formatCurrency(item.price)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onViewProductChart(
                          `${item.store_id || targetStoreId}::${item.product_id}`
                        )
                      }
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <LineChart className="h-3 w-3 text-indigo-600" />
                      View
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
