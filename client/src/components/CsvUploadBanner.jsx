import { useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import { getSampleCsvDownloadUrl } from "../api/inventoryApi";

export default function CsvUploadBanner({
  hasData,
  showUploadPanel,
  onClose,
  onUploadFile,
  onLoadSample,
  uploading,
  stores = [],
  activeStoreId,
}) {
  const inputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadStoreId, setUploadStoreId] = useState(
    activeStoreId && activeStoreId !== "ALL"
      ? activeStoreId
      : stores[0]?.store_id || "store-downtown"
  );

  if (hasData && !showUploadPanel) return null;

  const resolvedTargetStore =
    activeStoreId && activeStoreId !== "ALL"
      ? activeStoreId
      : stores.some((s) => s.store_id === uploadStoreId)
      ? uploadStoreId
      : stores[0]?.store_id || "store-downtown";

  const handleFiles = (files) => {
    const file = files?.[0];
    if (!file) return;
    setSelectedFile(file);
    onUploadFile(file, resolvedTargetStore);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files?.length) {
      handleFiles(e.dataTransfer.files);
    }
  };

  return (
    <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Upload Historical Retail Sales CSV
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Standard columns:{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">
              date, product_id, product_name, units_sold, price, current_stock
            </code>{" "}
            <span className="text-xs text-slate-400">
              (auto-maps POS aliases &amp; auto-splits multi-store CSVs if a{" "}
              <code>store</code> column is included)
            </span>
          </p>
          {stores.length > 0 && activeStoreId === "ALL" && (
            <div className="mt-2.5 flex items-center gap-2 text-xs">
              <span className="font-semibold text-slate-700">Target Store:</span>
              <select
                value={resolvedTargetStore}
                onChange={(e) => setUploadStoreId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                {stores.map((s) => (
                  <option key={s.store_id} value={s.store_id}>
                    {s.name} ({s.location})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        {hasData && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close upload panel"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div
        onDragEnter={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setDragActive(false);
        }}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition ${
          dragActive
            ? "border-indigo-500 bg-indigo-50/70"
            : "border-slate-300 bg-slate-50/60 hover:border-indigo-400 hover:bg-slate-50"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />

        {uploading ? (
          <>
            <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
            <p className="mt-3 text-sm font-semibold text-slate-800">
              Running Holt-Winters ML Forecasting...
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Resampling daily demand, computing 14-day forecasts &amp; stockout
              risks
            </p>
          </>
        ) : (
          <>
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 text-indigo-600">
              <UploadCloud className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-800">
              Drag &amp; drop your retail sales{" "}
              <span className="text-indigo-600">.csv</span> file here, or click
              to browse
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {selectedFile
                ? `Selected: ${selectedFile.name}`
                : "Processed securely in-memory via Express → FastAPI ML → MongoDB"}
            </p>
          </>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <FileSpreadsheet className="h-4 w-4 text-slate-400" />
          <span>
            Need test data? Download our 60-day, 15-SKU sample dataset or run
            it in one click.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={getSampleCsvDownloadUrl()}
            download="sample_retail_sales_60d.csv"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Download Sample CSV
          </a>
          <button
            type="button"
            onClick={onLoadSample}
            disabled={uploading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            Run 3-Store Demo Network
          </button>
        </div>
      </div>

      {!hasData && (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            "14-Day Holt-Winters ML Demand Forecast",
            "Smart Reorder Point & Stockout Alerts",
            "What-If Promo Simulator & Live POS Mode",
          ].map((feat) => (
            <div
              key={feat}
              className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
              {feat}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
