import {
  Building2,
  Globe,
  Loader2,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { formatCurrency } from "../utils/formatters";

export default function StoreSwitcherBar({
  stores,
  storeComparison,
  activeStoreId,
  onSelectStore,
  onOpenAddStore,
  onLoadNetworkDemo,
  onDeleteStore,
  loadingNetwork,
}) {
  const compMap = new Map(
    (storeComparison || []).map((s) => [s.store_id, s])
  );

  return (
    <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <Building2 className="h-3.5 w-3.5 text-indigo-600" />
            Stores:
          </span>

          {/* All Stores Network pill */}
          {stores.length > 1 && (
            <button
              type="button"
              onClick={() => onSelectStore("ALL")}
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                activeStoreId === "ALL"
                  ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100"
              }`}
            >
              <Globe className="h-3.5 w-3.5 text-indigo-400" />
              <span>All Stores ({stores.length})</span>
            </button>
          )}

          {/* Individual Store Pills */}
          {stores.map((store) => {
            const isActive = activeStoreId === store.store_id;
            const stats = compMap.get(store.store_id);
            const skuCount = stats?.total_products || 0;
            const criticalCount = stats?.critical_count || 0;

            return (
              <div
                key={store.store_id}
                className={`group inline-flex items-center rounded-xl border transition ${
                  isActive
                    ? "border-indigo-600 bg-indigo-50/90 text-indigo-950 shadow-sm ring-1 ring-indigo-600/20"
                    : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-slate-50"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectStore(store.store_id)}
                  className="inline-flex items-center gap-2 px-3 py-1.5 text-left text-xs"
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: store.color || "#4f46e5" }}
                  />
                  <div>
                    <div className="flex items-center gap-1.5 font-semibold">
                      <span>{store.name}</span>
                      {criticalCount > 0 && (
                        <span className="rounded-full bg-rose-500 px-1.5 py-0.2 text-[10px] font-bold text-white">
                          {criticalCount}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 text-[10px] text-slate-500">
                      <MapPin className="h-2.5 w-2.5" />
                      <span>{store.location}</span>
                      {skuCount > 0 && (
                        <>
                          <span>·</span>
                          <span>{skuCount} SKUs</span>
                          <span>·</span>
                          <span>{formatCurrency(stats.total_inventory_value)}</span>
                        </>
                      )}
                    </div>
                  </div>
                </button>

                {stores.length > 1 && (
                  <button
                    type="button"
                    title={`Remove ${store.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteStore(store);
                    }}
                    className="mr-1.5 rounded-lg p-1 text-slate-400 opacity-60 transition hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Store Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onLoadNetworkDemo}
            disabled={loadingNetwork}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
          >
            {loadingNetwork ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            {stores.length < 3 ? "Load 3-Store Demo" : "Refresh Demo Network"}
          </button>

          <button
            type="button"
            onClick={onOpenAddStore}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-600"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Store
          </button>
        </div>
      </div>
    </section>
  );
}
