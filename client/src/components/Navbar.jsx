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
  isRefreshing = false,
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
        <div className="flex flex-col gap-3 pt-4 pb-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-4 sm:pt-5 sm:pb-4">
          {/* Top Row: Editorial Eyebrow + Bold Title + Mobile Theme Toggle */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#64748B] dark:text-slate-400 sm:text-[11px]">
                — Inventory Intelligence
              </p>
              <div className="mt-1 flex items-baseline gap-3">
                <h1 className="text-xl font-bold tracking-tight text-[#0F172A] dark:text-white sm:text-2xl">
                UpStock AI
                </h1>
                <span className="hidden text-xs font-medium text-[#64748B] dark:text-slate-400 sm:inline">
                  Demand Forecasting &amp; Multi-Store Control
                </span>
              </div>
            </div>

            {/* Mobile-only SKU pill + Theme Toggle on top row */}
            <div className="flex shrink-0 items-center gap-2 sm:hidden">
              <span className="rounded-lg border border-[#E2E8F0] bg-white/80 px-2 py-1 text-[11px] font-medium tabular-nums text-[#475569] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-slate-300">
                {isRefreshing ? (
                  <span className="inline-block h-3 w-12 rounded align-middle animate-shimmer" />
                ) : (
                  <>
                    <strong className="text-[#0F172A] dark:text-white">
                      {formatNumber(totalProducts)}
                    </strong>{" "}
                    SKUs
                  </>
                )}
              </span>
              <TactileButton
                onClick={toggleTheme}
                aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
                title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#475569] transition hover:border-slate-300 hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-slate-300 dark:hover:border-slate-700 dark:hover:text-white"
              >
                <AnimatePresence mode="wait" initial={false}>
                  {isDark ? (
                    <motion.span
                      key="sun-mobile"
                      initial={{ rotate: -60, opacity: 0, scale: 0.75 }}
                      animate={{ rotate: 0, opacity: 1, scale: 1 }}
                      exit={{ rotate: 60, opacity: 0, scale: 0.75 }}
                      transition={{ duration: 0.18, ease: EDITORIAL_EASE }}
                      className="inline-flex items-center"
                    >
                      <Sun className="h-4 w-4 text-amber-400" />
                    </motion.span>
                  ) : (
                    <motion.span
                      key="moon-mobile"
                      initial={{ rotate: 60, opacity: 0, scale: 0.75 }}
                      animate={{ rotate: 0, opacity: 1, scale: 1 }}
                      exit={{ rotate: -60, opacity: 0, scale: 0.75 }}
                      transition={{ duration: 0.18, ease: EDITORIAL_EASE }}
                      className="inline-flex items-center"
                    >
                      <Moon className="h-4 w-4 text-[#475569]" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </TactileButton>
            </div>
          </div>

          {/* Right (Desktop) / Compact 2x2 Grid (Mobile): Actions */}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2">
            <div className="mr-1 hidden items-center gap-2 border-r border-[#E2E8F0] pr-3 text-xs text-[#64748B] dark:border-[#1E293B] dark:text-slate-400 md:flex">
              {isRefreshing ? (
                <>
                  <span className="h-3.5 w-14 rounded animate-shimmer" />
                  <span className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="h-3.5 w-14 rounded animate-shimmer" />
                </>
              ) : (
                <>
                  <span className="tabular-nums font-semibold text-[#0F172A] dark:text-white">
                    {formatNumber(totalProducts)}
                  </span>
                  <span>SKUs</span>
                  <span className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="tabular-nums font-semibold text-[#0F172A] dark:text-white">
                    {storeCount}
                  </span>
                  <span>{storeCount === 1 ? "Store" : "Stores"}</span>
                </>
              )}
            </div>

            <TactileButton
              onClick={toggleTheme}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
              className="hidden min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#475569] transition hover:border-slate-300 hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-slate-300 dark:hover:border-slate-700 dark:hover:text-white sm:inline-flex"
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
                    <span>Light</span>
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
                    <span>Dark</span>
                  </motion.span>
                )}
              </AnimatePresence>
            </TactileButton>

            <TactileButton
              onClick={onOpenCopilot}
              className="group inline-flex min-h-[38px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] transition hover:border-slate-300 hover:bg-slate-50 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-slate-100 dark:hover:border-slate-700 dark:hover:bg-slate-800 sm:min-h-[36px]"
            >
              <Bot className="h-3.5 w-3.5 shrink-0 text-[#0D9488] transition-transform duration-200 group-hover:scale-110 dark:text-teal-400" />
              <span>AI Copilot</span>
            </TactileButton>

            <motion.a
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              transition={{ duration: 0.15, ease: EDITORIAL_EASE }}
              href={getSampleCsvDownloadUrl()}
              download="sample_retail_sales_60d.csv"
              className="group inline-flex min-h-[38px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#475569] transition hover:border-slate-300 hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-slate-300 dark:hover:border-slate-700 dark:hover:text-white sm:min-h-[36px]"
            >
              <Download className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-hover:scale-110" />
              <span>Sample CSV</span>
            </motion.a>

            <TactileButton
              onClick={onLoadSample}
              disabled={loadingSample}
              className="group inline-flex min-h-[38px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-xs font-semibold text-[#0D9488] transition hover:bg-teal-50 disabled:opacity-50 dark:border-teal-500/30 dark:bg-teal-500/15 dark:text-teal-300 dark:hover:bg-teal-500/25 sm:min-h-[36px]"
            >
              {loadingSample ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-hover:scale-110" />
              )}
              <span>{loadingSample ? "Running ML..." : "Load Demo Dataset"}</span>
            </TactileButton>

            <TactileButton
              onClick={onOpenUpload}
              className="group inline-flex min-h-[38px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F172A] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1E293B] dark:bg-teal-500 dark:text-[#090D16] dark:hover:bg-teal-400 sm:min-h-[36px]"
            >
              <Upload className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-hover:scale-110" />
              <span>Upload CSV</span>
            </TactileButton>
          </div>
        </div>

        {/* Minimalist Underline Navigation with smooth touch scroll & layoutId indicator */}
        <nav className="no-scrollbar -mx-4 -mb-px flex gap-5 overflow-x-auto whitespace-nowrap px-4 sm:mx-0 sm:gap-6 sm:px-0">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`group relative inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap py-2.5 text-xs font-semibold transition-colors sm:py-3 ${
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
                {tab.id === "dashboard" &&
                  (isRefreshing ? (
                    <span className="h-4 w-7 rounded-full animate-shimmer" />
                  ) : (
                    criticalCount > 0 && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold tabular-nums text-[#E11D48] ring-1 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-400 dark:ring-rose-500/30">
                        <LowStockPulseDot />
                        {criticalCount}
                      </span>
                    )
                  ))}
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
