import {
  Activity,
  BarChart3,
  Bot,
  Download,
  Loader2,
  PackagePlus,
  ShoppingCart,
  Sliders,
  Sparkles,
  Upload,
} from "lucide-react";
import { getSampleCsvDownloadUrl } from "../api/inventoryApi";

const TABS = [
  { id: "dashboard", label: "Executive Dashboard", icon: BarChart3 },
  { id: "optimizer", label: "AI Segments, ROP & Markdowns", icon: Sliders },
  { id: "pos", label: "POS Billing Simulator", icon: ShoppingCart },
  { id: "add-product", label: "Add Product & CSV", icon: PackagePlus },
];

export default function Navbar({
  activeTab,
  setActiveTab,
  criticalCount,
  onOpenUpload,
  onLoadSample,
  onOpenCopilot,
  loadingSample,
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900 text-white shadow-sm">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 shadow-lg shadow-indigo-500/30">
              <Activity className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-white">
                  StockPulse AI
                </h1>
                <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[11px] font-medium text-indigo-300 ring-1 ring-indigo-400/30">
                  ML + AI Engine
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Retail Inventory Intelligence &amp; Demand Forecasting
              </p>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenCopilot}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/40 bg-indigo-500/20 px-3 py-1.5 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/30 hover:text-white"
            >
              <Bot className="h-3.5 w-3.5" />
              AI Copilot
            </button>

            <a
              href={getSampleCsvDownloadUrl()}
              download="sample_retail_sales_60d.csv"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700 hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              Sample CSV
            </a>

            <button
              type="button"
              onClick={onLoadSample}
              disabled={loadingSample}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-50"
            >
              {loadingSample ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {loadingSample ? "Running ML..." : "Load Demo Dataset"}
            </button>

            <button
              type="button"
              onClick={onOpenUpload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-500"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload CSV
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="-mb-px flex space-x-2 overflow-x-auto pb-0">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? "border-indigo-400 text-white"
                    : "border-transparent text-slate-400 hover:border-slate-600 hover:text-slate-200"
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
                {tab.id === "dashboard" && criticalCount > 0 && (
                  <span className="ml-1 rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-semibold text-white">
                    {criticalCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
