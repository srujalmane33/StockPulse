import {
  Building2,
  ChevronDown,
  Globe,
  Loader2,
  MapPin,
  Plus,
  Sparkles,
  Tag,
  Trash2,
} from "lucide-react";
import { FadeDownBlock, TactileButton } from "./MotionPrimitives";

export default function StoreSwitcherBar({
  stores = [],
  activeStoreId,
  onSelectStore,
  categoryFilter = "ALL",
  onChangeCategory,
  categoryOptions = [],
  regionFilter = "ALL",
  onChangeRegion,
  regionOptions = [],
  onOpenAddStore,
  onLoadNetworkDemo,
  onDeleteStore,
  loadingNetwork,
}) {
  const activeStore = stores.find((s) => s.store_id === activeStoreId);

  const selectClass =
    "cursor-pointer appearance-none rounded-full border border-[#E2E8F0] bg-white py-1.5 pl-8 pr-8 text-xs font-medium text-[#0F172A] transition hover:border-slate-300 focus:border-[#0F172A] focus:outline-none dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-slate-100 dark:hover:border-slate-700 dark:focus:border-teal-400";

  return (
    <FadeDownBlock className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4 dark:border-[#1E293B]">
      {/* Left: Pill-Shaped Filter Dropdowns */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative inline-flex items-center">
          {activeStoreId === "ALL" ? (
            <Globe className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#0D9488] dark:text-teal-400" />
          ) : (
            <Building2 className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#475569] dark:text-slate-400" />
          )}
          <select
            aria-label="Filter by Store"
            value={activeStoreId || "ALL"}
            onChange={(e) => onSelectStore(e.target.value)}
            className={selectClass}
          >
            {stores.length > 1 && (
              <option value="ALL">All Stores ({stores.length})</option>
            )}
            {stores.map((store) => (
              <option key={store.store_id} value={store.store_id}>
                {store.name}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
        </div>

        <div className="relative inline-flex items-center">
          <Tag className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#475569] dark:text-slate-400" />
          <select
            aria-label="Filter by Category or Cluster"
            value={categoryFilter}
            onChange={(e) => onChangeCategory(e.target.value)}
            className={selectClass}
          >
            <option value="ALL">All Categories</option>
            {categoryOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
        </div>

        <div className="relative inline-flex items-center">
          <MapPin className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#475569] dark:text-slate-400" />
          <select
            aria-label="Filter by Warehouse or Region"
            value={regionFilter}
            onChange={(e) => onChangeRegion(e.target.value)}
            className={selectClass}
          >
            <option value="ALL">All Regions</option>
            {regionOptions.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
        </div>

        {stores.length > 1 && activeStore && (
          <TactileButton
            onClick={() => onDeleteStore(activeStore)}
            title={`Remove ${activeStore.name}`}
            className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#64748B] transition hover:border-rose-200 hover:bg-rose-50 hover:text-[#E11D48] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-slate-400 dark:hover:border-rose-500/40 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
          >
            <Trash2 className="h-3 w-3" />
            <span className="hidden sm:inline">Remove</span>
          </TactileButton>
        )}
      </div>

      {/* Right: Store Network Actions */}
      <div className="flex flex-wrap items-center gap-2">
        <TactileButton
          onClick={onLoadNetworkDemo}
          disabled={loadingNetwork}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#0F172A] transition hover:border-teal-300 hover:bg-teal-50/50 disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-slate-100 dark:hover:border-teal-500/40 dark:hover:bg-teal-500/10"
        >
          {loadingNetwork ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0D9488] dark:text-teal-400" />
          ) : (
            <Sparkles className="h-3.5 w-3.5 text-[#0D9488] dark:text-teal-400" />
          )}
          {stores.length < 3 ? "Load 3-Store Demo" : "Refresh 3-Store Demo"}
        </TactileButton>

        <TactileButton
          onClick={onOpenAddStore}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#0F172A] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1E293B] dark:bg-teal-500 dark:text-[#090D16] dark:hover:bg-teal-400"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Store
        </TactileButton>
      </div>
    </FadeDownBlock>
  );
}
