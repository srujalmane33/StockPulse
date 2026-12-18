import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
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
import { EDITORIAL_EASE, TactileButton } from "./MotionPrimitives";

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
    <AnimatePresence>
      <motion.section
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.25, ease: EDITORIAL_EASE }}
        className="mb-6 rounded-xl border border-[#E2E8F0] bg-white p-6 dark:border-[#1E293B] dark:bg-[#0F172A]"
      >
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Upload Historical Retail Sales CSV
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Standard columns:{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              date, product_id, product_name, units_sold, price, current_stock
            </code>{" "}
            <span className="text-xs text-slate-400 dark:text-slate-500">
              (auto-maps POS aliases &amp; auto-splits multi-store CSVs if a{" "}
              <code>store</code> column is included)
            </span>
          </p>
          {stores.length > 0 && activeStoreId === "ALL" && (
            <div className="mt-2.5 flex items-center gap-2 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Target Store:</span>
              <select
                value={resolvedTargetStore}
                onChange={(e) => setUploadStoreId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-[#1E293B] dark:bg-[#090D16] dark:text-white"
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
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-white"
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
            ? "border-[#0D9488] bg-teal-50/40 dark:border-teal-400 dark:bg-teal-500/10"
            : "border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#0F172A] hover:bg-slate-50 dark:border-[#1E293B] dark:bg-[#090D16] dark:hover:border-teal-400/50 dark:hover:bg-slate-900"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
        />

        {uploading ? (
          <>
            <Loader2 className="h-9 w-9 animate-spin text-[#0D9488] dark:text-teal-400" />
            <p className="mt-3 text-sm font-semibold text-[#0F172A] dark:text-white">
              Ingesting CSV &amp; Initializing Forecasts...
            </p>
            <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
              Parsing schema, validating records, and preparing dashboard metrics
            </p>
          </>
        ) : (
          <>
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-white">
              <UploadCloud className="h-5 w-5 text-[#0D9488] dark:text-teal-400" />
            </div>
            <p className="mt-3 text-sm font-semibold text-[#0F172A] dark:text-white">
              Drag &amp; drop your retail sales{" "}
              <span className="text-[#0D9488] dark:text-teal-400">.csv</span> file here, or click to browse
            </p>
            <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
              {selectedFile
                ? `Selected: ${selectedFile.name}`
                : "Processed securely in-memory via Express → FastAPI ML → MongoDB"}
            </p>
          </>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
        <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-slate-400">
          <FileSpreadsheet className="h-4 w-4 text-[#94A3B8]" />
          <span>
            Need test data? Download our 60-day, 15-SKU sample dataset or run
            it in one click.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={getSampleCsvDownloadUrl()}
            download="sample_retail_sales_60d.csv"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#475569] hover:border-slate-300 hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-slate-300 dark:hover:border-slate-700 dark:hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
            Download Sample CSV
          </a>
          <TactileButton
            onClick={onLoadSample}
            disabled={uploading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50 dark:bg-teal-500 dark:text-[#090D16] dark:hover:bg-teal-400"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#0D9488] dark:text-[#090D16]" />
            Run 3-Store Demo Network
          </TactileButton>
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
              className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#475569] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-slate-300"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0D9488] dark:text-teal-400" />
              {feat}
            </div>
          ))}
        </div>
      )}
      </motion.section>
    </AnimatePresence>
  );
}
