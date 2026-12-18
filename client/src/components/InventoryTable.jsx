import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpDown,
  FilePlus2,
  LineChart,
  Search,
  Tag,
  Zap,
} from "lucide-react";
import {
  formatCurrency,
  formatModelName,
  formatNumber,
  getClusterBadgeClasses,
  getStatusBadgeClasses,
  getStatusDisplayLabel,
} from "../utils/formatters";
import {
  BlurFadeUpBlock,
  EDITORIAL_EASE,
  LowStockPulseDot,
  SpotlightSurface,
  StockProgressBar,
  TactileButton,
} from "./MotionPrimitives";

const FILTERS = [
  { id: "ALL", label: "All" },
  { id: "CRITICAL", label: "Critical" },
  { id: "WARNING", label: "Low Stock" },
  { id: "HEALTHY", label: "Available" },
  { id: "OVERSTOCK", label: "Overstock" },
];

export default function InventoryTable({
  products,
  selectedProductKey,
  onSelectProduct,
  onOpenPoModal,
  showStoreBadge = false,
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("days_until_stockout");
  const [sortDir, setSortDir] = useState("asc");

  const query = search.trim().toLowerCase();

  const filteredProducts = useMemo(() => {
    return (products || [])
      .filter((p) => {
        if (statusFilter === "OVERSTOCK") {
          if (!p.is_overstock) return false;
        } else if (statusFilter !== "ALL" && p.status !== statusFilter) {
          return false;
        }
        if (!query) return true;
        return (
          p.product_name.toLowerCase().includes(query) ||
          p.product_id.toLowerCase().includes(query) ||
          (p.store_name || "").toLowerCase().includes(query) ||
          (p.ai_cluster || "").toLowerCase().includes(query)
        );
      })
      .sort((a, b) => {
        const valA = Number(a[sortBy] ?? 0);
        const valB = Number(b[sortBy] ?? 0);
        return sortDir === "asc" ? valA - valB : valB - valA;
      });
  }, [products, query, statusFilter, sortBy, sortDir]);

  const toggleSort = (field) => {
    if (sortBy === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortDir(field === "days_until_stockout" ? "asc" : "desc");
    }
  };

  return (
    <BlurFadeUpBlock>
      <SpotlightSurface hoverLift={false} className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[#E2E8F0] px-4 py-4 dark:border-[#1E293B] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4 sm:px-5">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#64748B] dark:text-slate-400">
              SKU Ledger
            </p>
            <h2 className="mt-0.5 text-sm font-bold text-[#0F172A] dark:text-white">
              Inventory Action Table
            </h2>
          </div>

          <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            <div className="relative w-full sm:w-auto">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU, name, cluster..."
                className="min-h-[38px] w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pl-8 pr-3 text-xs text-[#0F172A] transition focus:border-[#0F172A] focus:bg-white focus:outline-none dark:border-[#1E293B] dark:bg-[#090D16] dark:text-white dark:focus:border-teal-400 dark:focus:bg-[#090D16] sm:min-h-0 sm:w-56"
              />
            </div>

            <div className="no-scrollbar flex items-center gap-1 overflow-x-auto whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 dark:border-[#1E293B] dark:bg-[#090D16]">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`min-h-[32px] shrink-0 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition sm:min-h-0 ${
                    statusFilter === f.id
                      ? "bg-white text-[#0F172A] shadow-2xs dark:bg-slate-800 dark:text-white"
                      : "text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Mobile Card View (< md) */}
        <div className="block divide-y divide-[#E2E8F0] dark:divide-[#1E293B] md:hidden">
          {filteredProducts.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[#64748B] dark:text-slate-400">
              No products match the current filter.
            </div>
          ) : (
            filteredProducts.map((product) => {
              const rowKey = `${product.store_id || "default"}::${product.product_id}`;
              const isSelected =
                rowKey === selectedProductKey ||
                product.product_id === selectedProductKey;
              const capacityRef = Math.max(
                product.current_stock || 1,
                (product.predicted_14d_demand || 1) * 1.6,
                (product.reorder_point || 1) * 2.2
              );
              const stockPct = Math.round(
                ((product.current_stock || 0) / capacityRef) * 100
              );
              const barColor =
                product.status === "CRITICAL"
                  ? "#E11D48"
                  : product.is_overstock
                  ? "#475569"
                  : product.status === "WARNING"
                  ? "#64748B"
                  : "#0D9488";
              const badgeStatus = product.is_overstock
                ? "OVERSTOCK"
                : product.status;

              return (
                <div
                  key={`mobile-${rowKey}`}
                  onClick={() => onSelectProduct(rowKey)}
                  className={`space-y-3 p-4 transition-colors ${
                    isSelected
                      ? "bg-teal-50/40 dark:bg-teal-500/10"
                      : "bg-white dark:bg-[#0F172A]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#0F172A] dark:text-white">
                        {product.product_name}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums text-[#64748B] dark:text-slate-400">
                        <span className="font-mono">{product.product_id}</span>
                        {showStoreBadge && product.store_name && (
                          <>
                            <span>·</span>
                            <span>{product.store_name}</span>
                          </>
                        )}
                        <span>·</span>
                        <span>{formatCurrency(product.price)}</span>
                      </p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getStatusBadgeClasses(
                        badgeStatus
                      )}`}
                    >
                      {product.status === "CRITICAL" && <LowStockPulseDot />}
                      {getStatusDisplayLabel(product)}
                    </span>
                  </div>

                  <div>
                    <StockProgressBar
                      pct={stockPct}
                      barColor={barColor}
                      heightClass="h-1.5"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs tabular-nums dark:border-[#1E293B] dark:bg-[#090D16]">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                        Stock Level
                      </span>
                      <p className="mt-0.5 font-semibold text-[#0F172A] dark:text-white">
                        {formatNumber(product.current_stock)} u ·{" "}
                        <span className="font-normal text-[#64748B] dark:text-slate-400">
                          {formatCurrency(product.inventory_value)}
                        </span>
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                        14d Demand
                      </span>
                      <p className="mt-0.5 font-semibold text-[#0F172A] dark:text-white">
                        {formatNumber(product.predicted_14d_demand, 1)} u{" "}
                        <span className="text-[11px] font-normal text-[#0D9488] dark:text-teal-400">
                          ({product.avg_daily_demand}/d)
                        </span>
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                        Cover Days
                      </span>
                      <p className="mt-0.5 font-semibold text-[#0F172A] dark:text-white">
                        {product.days_until_stockout >= 999
                          ? "999+ days"
                          : `${product.days_until_stockout} days`}
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                        AI ROP
                      </span>
                      <p className="mt-0.5 font-semibold text-[#0F172A] dark:text-white">
                        {product.reorder_point} u{" "}
                        {product.needs_reorder && (
                          <span className="text-[11px] text-[#E11D48] dark:text-rose-400">
                            (+{product.recommended_order_qty})
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div
                    className="grid grid-cols-2 gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <TactileButton
                      onClick={() => onSelectProduct(rowKey)}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#475569] transition hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-slate-300 dark:hover:text-white"
                    >
                      <LineChart className="h-3.5 w-3.5 text-[#0D9488] dark:text-teal-400" />
                      View Chart
                    </TactileButton>
                    <TactileButton
                      onClick={() => onOpenPoModal(product)}
                      className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        product.status === "CRITICAL" || product.needs_reorder
                          ? "bg-[#0F172A] text-white hover:bg-[#1E293B] dark:bg-teal-500 dark:text-[#090D16] dark:hover:bg-teal-400"
                          : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-slate-300 dark:hover:text-white"
                      }`}
                    >
                      <FilePlus2 className="h-3.5 w-3.5" />
                      Order PO
                    </TactileButton>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table View (>= md) */}
        <div className="hidden overflow-x-auto md:block">
          <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs dark:divide-[#1E293B]">
            <thead className="bg-[#F8FAFC] text-[10px] font-semibold uppercase tracking-[0.12em] text-[#64748B] dark:bg-[#090D16] dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">Product / Segment</th>
                <th
                  className="cursor-pointer px-4 py-3 hover:text-[#0F172A] dark:hover:text-white"
                  onClick={() => toggleSort("current_stock")}
                >
                  <span className="inline-flex items-center gap-1">
                    Stock Level <ArrowUpDown className="h-3 w-3" />
                  </span>
                </th>
                <th
                  className="cursor-pointer px-4 py-3 hover:text-[#0F172A] dark:hover:text-white"
                  onClick={() => toggleSort("predicted_14d_demand")}
                >
                  <span className="inline-flex items-center gap-1">
                    14d ML Forecast <ArrowUpDown className="h-3 w-3" />
                  </span>
                </th>
                <th className="px-4 py-3">AI ROP</th>
                <th
                  className="cursor-pointer px-4 py-3 hover:text-[#0F172A] dark:hover:text-white"
                  onClick={() => toggleSort("days_until_stockout")}
                >
                  <span className="inline-flex items-center gap-1">
                    Cover <ArrowUpDown className="h-3 w-3" />
                  </span>
                </th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-[#E2E8F0] bg-white dark:divide-[#1E293B] dark:bg-[#0F172A]">
              <AnimatePresence initial={false}>
                {filteredProducts.length === 0 ? (
                  <motion.tr
                    key="empty-row"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                  >
                    <td
                      colSpan={7}
                      className="px-5 py-10 text-center text-xs text-[#64748B] dark:text-slate-400"
                    >
                      No products match the current filter.
                    </td>
                  </motion.tr>
                ) : (
                  filteredProducts.map((product, idx) => {
                    const rowKey = `${product.store_id || "default"}::${
                      product.product_id
                    }`;
                    const isSelected =
                      rowKey === selectedProductKey ||
                      product.product_id === selectedProductKey;
                    const isSearchMatch = Boolean(query);

                    const capacityRef = Math.max(
                      product.current_stock || 1,
                      (product.predicted_14d_demand || 1) * 1.6,
                      (product.reorder_point || 1) * 2.2
                    );
                    const stockPct = Math.round(
                      ((product.current_stock || 0) / capacityRef) * 100
                    );
                    const barColor =
                      product.status === "CRITICAL"
                        ? "#E11D48"
                        : product.is_overstock
                        ? "#475569"
                        : product.status === "WARNING"
                        ? "#64748B"
                        : "#0D9488";

                    const badgeStatus = product.is_overstock
                      ? "OVERSTOCK"
                      : product.status;

                    return (
                      <motion.tr
                        key={rowKey}
                        layout="position"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: -12 }}
                        transition={{
                          duration: 0.22,
                          delay: Math.min(idx * 0.018, 0.22),
                          ease: EDITORIAL_EASE,
                        }}
                        onClick={() => onSelectProduct(rowKey)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-teal-50/40 dark:bg-teal-500/10"
                            : isSearchMatch
                            ? "bg-slate-50/70 hover:bg-slate-100/70 dark:bg-slate-800/40 dark:hover:bg-slate-800/70"
                            : "hover:bg-[#F8FAFC] dark:hover:bg-slate-800/40"
                        }`}
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[#0F172A] dark:text-white">
                            <span>{product.product_name}</span>
                            {showStoreBadge && product.store_name && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-medium text-[#475569] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-slate-300">
                                {product.store_name}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums text-[#64748B] dark:text-slate-400">
                            <span className="font-mono">{product.product_id}</span>
                            <span>·</span>
                            <span>{formatCurrency(product.price)}</span>
                            {product.abc_xyz_label && (
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${getClusterBadgeClasses(
                                  product.ai_cluster
                                )}`}
                              >
                                {product.abc_xyz_label} · {product.ai_cluster}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="min-w-[140px] px-4 py-3.5 tabular-nums">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-semibold text-[#0F172A] dark:text-white">
                              {formatNumber(product.current_stock)} u
                            </span>
                            <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                              {formatCurrency(product.inventory_value)}
                            </span>
                          </div>
                          <div className="mt-1.5">
                            <StockProgressBar
                              pct={stockPct}
                              barColor={barColor}
                              heightClass="h-1.5"
                            />
                          </div>
                        </td>

                        <td className="px-4 py-3.5 tabular-nums">
                          <div className="font-semibold text-[#0F172A] dark:text-white">
                            {formatNumber(product.predicted_14d_demand, 1)}{" "}
                            <span className="text-[11px] font-normal text-[#64748B] dark:text-slate-400">
                              ({product.avg_daily_demand}/d)
                            </span>
                          </div>
                          <div className="text-[11px] text-[#0D9488] dark:text-teal-400">
                            {formatModelName(product.model_used)} ·{" "}
                            {product.accuracy_pct || 85}%
                          </div>
                        </td>

                        <td className="px-4 py-3.5 tabular-nums">
                          <div className="font-medium text-[#0F172A] dark:text-white">
                            {product.reorder_point} u
                          </div>
                          {product.needs_reorder ? (
                            <span className="text-[11px] font-semibold text-[#E11D48] dark:text-rose-400">
                              Order +{product.recommended_order_qty}
                            </span>
                          ) : (
                            <span className="text-[11px] text-[#94A3B8] dark:text-slate-500">
                              Above ROP ({product.ai_safety_stock_pct || 20}%)
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 font-semibold tabular-nums text-[#0F172A] dark:text-white">
                          {product.days_until_stockout >= 999
                            ? "999+ d"
                            : `${product.days_until_stockout} d`}
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <motion.span
                              layout
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${getStatusBadgeClasses(
                                badgeStatus
                              )}`}
                            >
                              {product.status === "CRITICAL" && (
                                <LowStockPulseDot />
                              )}
                              {getStatusDisplayLabel(product)}
                            </motion.span>
                            {product.anomaly_count > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[#475569] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-slate-300">
                                <Zap className="h-2.5 w-2.5 text-[#E11D48] dark:text-rose-400" />
                                {product.anomaly_count}
                              </span>
                            )}
                            {product.is_overstock && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[#0F172A] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-slate-200">
                                <Tag className="h-2.5 w-2.5 text-[#0D9488] dark:text-teal-400" />
                                -{product.suggested_discount_pct}%
                              </span>
                            )}
                          </div>
                        </td>

                        <td
                          className="px-5 py-3.5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-2">
                            <TactileButton
                              onClick={() => onSelectProduct(rowKey)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#475569] transition hover:border-slate-300 hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-slate-300 dark:hover:border-slate-700 dark:hover:text-white"
                            >
                              <LineChart className="h-3.5 w-3.5 text-[#0D9488] dark:text-teal-400" />
                              Chart
                            </TactileButton>
                            <TactileButton
                              onClick={() => onOpenPoModal(product)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                                product.status === "CRITICAL" ||
                                product.needs_reorder
                                  ? "bg-[#0F172A] text-white hover:bg-[#1E293B] dark:bg-teal-500 dark:text-[#090D16] dark:hover:bg-teal-400"
                                  : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-slate-300 hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-slate-300 dark:hover:border-slate-700 dark:hover:text-white"
                              }`}
                            >
                              <FilePlus2 className="h-3.5 w-3.5" />
                              Order
                            </TactileButton>
                          </div>
                        </td>
                      </motion.tr>
                    );
                  })
                )}
              </AnimatePresence>
            </tbody>
          </table>
        </div>
      </SpotlightSurface>
    </BlurFadeUpBlock>
  );
}
