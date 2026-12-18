import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  Bot,
  Download,
  Loader2,
  Moon,
  PackagePlus,
  Receipt,
  ShoppingCart,
  Sliders,
  Sparkles,
  Sun,
  Upload,
} from "lucide-react";
import { getSampleCsvDownloadUrl } from "../api/inventoryApi";
import { useTheme } from "../context/ThemeContext";
import { formatNumber } from "../utils/formatters";
import {
  EDITORIAL_EASE,
  FadeDownBlock,
  LowStockPulseDot,
  TactileButton,
} from "./MotionPrimitives";

const TABS = [
  { id: "dashboard", label: "Executive Dashboard", icon: BarChart3 },
  { id: "optimizer", label: "AI Segments, ROP & Markdowns", icon: Sliders },
  { id: "pos", label: "POS Billing Simulator", icon: ShoppingCart },
  { id: "expenses", label: "Expenses & Orders", icon: Receipt },
  { id: "add-product", label: "Add Product & CSV", icon: PackagePlus },
];

export default function Navbar({
  activeTab,
  setActiveTab,
  criticalCount = 0,
  totalProducts = 0,
  storeCount = 1,
  onOpenUpload,
  onLoadSample,
  onOpenCopilot,
  loadingSample,
}) {
  const { isDark, toggleTheme } = useTheme();

  return (
    <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-blueprint-grid transition-colors duration-200 dark:border-[#1E293B]">
      {/* Subtle top-to-bottom low-opacity surface fade */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/75 via-white/85 to-white dark:from-[#0B1120]/70 dark:via-[#0B1120]/85 dark:to-[#0B1120]"
      />

      <FadeDownBlock className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 pt-5 pb-4">
          {/* Editorial Eyebrow + Bold Title */}
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#64748B] dark:text-slate-400">
              — Inventory Intelligence
            </p>
            <div className="mt-1 flex items-baseline gap-3">
              <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] dark:text-white">
                StockPulse AI
              </h1>
              <span className="hidden text-xs font-medium text-[#64748B] dark:text-slate-400 sm:inline">
                Demand Forecasting &amp; Multi-Store Control
              </span>
            </div>
          </div>

          {/* Right: Record Count + Compact Actions + Dark/Light Mode Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="mr-1 hidden items-center gap-2 border-r border-[#E2E8F0] pr-3 text-xs text-[#64748B] dark:border-[#1E293B] dark:text-slate-400 md:flex">
              <span className="tabular-nums font-semibold text-[#0F172A] dark:text-white">
                {formatNumber(totalProducts)}
              </span>
              <span>SKUs</span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className="tabular-nums font-semibold text-[#0F172A] dark:text-white">
                {storeCount}
              </span>
              <span>{storeCount === 1 ? "Store" : "Stores"}</span>
            </div>

            <TactileButton
              onClick={toggleTheme}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#475569] transition hover:border-slate-300 hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-slate-300 dark:hover:border-slate-700 dark:hover:text-white"
            >
              <AnimatePresence mode="wait" initial={false}>
                {isDark ? (
                  <motion.span
                    key="sun"
                    initial={{ rotate: -60, opacity: 0, scale: 0.75 }}
                    animate={{ rotate: 0, opacity: 1, scale: 1 }}
                    exit={{ rotate: 60, opacity: 0, scale: 0.75 }}
                    transition={{ duration: 0.18, ease: EDITORIAL_EASE }}
                    className="inline-flex items-center gap-1.5"
                  >
                    <Sun className="h-3.5 w-3.5 text-amber-400" />
                    <span className="hidden sm:inline">Light</span>
                  </motion.span>
                ) : (
                  <motion.span
                    key="moon"
                    initial={{ rotate: 60, opacity: 0, scale: 0.75 }}
                    animate={{ rotate: 0, opacity: 1, scale: 1 }}
                    exit={{ rotate: -60, opacity: 0, scale: 0.75 }}
                    transition={{ duration: 0.18, ease: EDITORIAL_EASE }}
                    className="inline-flex items-center gap-1.5"
                  >
                    <Moon className="h-3.5 w-3.5 text-[#475569]" />
                    <span className="hidden sm:inline">Dark</span>
                  </motion.span>
                )}
              </AnimatePresence>
            </TactileButton>

            <TactileButton
              onClick={onOpenCopilot}
              className="group inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] transition hover:border-slate-300 hover:bg-slate-50 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-slate-100 dark:hover:border-slate-700 dark:hover:bg-slate-800"
            >
              <Bot className="h-3.5 w-3.5 text-[#0D9488] transition-transform duration-200 group-hover:scale-110 dark:text-teal-400" />
              AI Copilot
            </TactileButton>

            <motion.a
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              transition={{ duration: 0.15, ease: EDITORIAL_EASE }}
              href={getSampleCsvDownloadUrl()}
              download="sample_retail_sales_60d.csv"
              className="group inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#475569] transition hover:border-slate-300 hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-slate-300 dark:hover:border-slate-700 dark:hover:text-white"
            >
              <Download className="h-3.5 w-3.5 transition-transform duration-200 group-hover:scale-110" />
              Sample CSV
            </motion.a>

            <TactileButton
              onClick={onLoadSample}
              disabled={loadingSample}
              className="group inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-xs font-semibold text-[#0D9488] transition hover:bg-teal-50 disabled:opacity-50 dark:border-teal-500/30 dark:bg-teal-500/15 dark:text-teal-300 dark:hover:bg-teal-500/25"
            >
              {loadingSample ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 transition-transform duration-200 group-hover:scale-110" />
              )}
              {loadingSample ? "Running ML..." : "Load Demo Dataset"}
            </TactileButton>

            <TactileButton
              onClick={onOpenUpload}
              className="group inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1E293B] dark:bg-teal-500 dark:text-[#090D16] dark:hover:bg-teal-400"
            >
              <Upload className="h-3.5 w-3.5 transition-transform duration-200 group-hover:scale-110" />
              Upload CSV
            </TactileButton>
          </div>
        </div>

        {/* Minimalist Underline Navigation with layoutId Sliding Indicator */}
        <nav className="-mb-px flex space-x-6 overflow-x-auto">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`group relative inline-flex items-center gap-2 whitespace-nowrap py-3 text-xs font-semibold transition-colors ${
                  isActive
                    ? "text-[#0F172A] dark:text-white"
                    : "text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 transition-transform duration-200 group-hover:scale-110 ${
                    isActive
                      ? "text-[#0D9488] dark:text-teal-400"
                      : "text-[#94A3B8] dark:text-slate-500"
                  }`}
                />
                <span>{tab.label}</span>
                {tab.id === "dashboard" && criticalCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold tabular-nums text-[#E11D48] ring-1 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-400 dark:ring-rose-500/30">
                    <LowStockPulseDot />
                    {criticalCount}
                  </span>
                )}
                {isActive && (
                  <motion.span
                    layoutId="activeTabIndicator"
                    transition={{
                      type: "spring",
                      stiffness: 420,
                      damping: 34,
                    }}
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-[#0F172A] dark:bg-teal-400"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </FadeDownBlock>
    </header>
  );
}
