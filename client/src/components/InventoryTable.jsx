import { useMemo, useState } from "react";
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
} from "../utils/formatters";

const FILTERS = ["ALL", "CRITICAL", "WARNING", "HEALTHY", "OVERSTOCK"];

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

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();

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
  }, [products, search, statusFilter, sortBy, sortDir]);

  const toggleSort = (field) => {
    if (sortBy === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortDir(field === "days_until_stockout" ? "asc" : "desc");
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 p-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Inventory Action Table
          </h2>
          <p className="text-xs text-slate-500">
            Includes AI cluster segments, backtest accuracy, anomaly counts, and
            smart PO generation
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SKU, name, cluster..."
              className="w-56 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setStatusFilter(f)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                  statusFilter === f
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-5 py-3.5">Product / AI Segment</th>
              <th
                className="cursor-pointer px-4 py-3.5 hover:text-slate-800"
                onClick={() => toggleSort("current_stock")}
              >
                <span className="inline-flex items-center gap-1">
                  Stock <ArrowUpDown className="h-3 w-3" />
                </span>
              </th>
              <th
                className="cursor-pointer px-4 py-3.5 hover:text-slate-800"
                onClick={() => toggleSort("predicted_14d_demand")}
              >
                <span className="inline-flex items-center gap-1">
                  14d ML Forecast <ArrowUpDown className="h-3 w-3" />
                </span>
              </th>
              <th className="px-4 py-3.5">AI ROP</th>
              <th
                className="cursor-pointer px-4 py-3.5 hover:text-slate-800"
                onClick={() => toggleSort("days_until_stockout")}
              >
                <span className="inline-flex items-center gap-1">
                  Days Left <ArrowUpDown className="h-3 w-3" />
                </span>
              </th>
              <th className="px-4 py-3.5">Risk &amp; Anomalies</th>
              <th className="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {filteredProducts.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-5 py-10 text-center text-sm text-slate-500"
                >
                  No products match the current filter.
                </td>
              </tr>
            ) : (
              filteredProducts.map((product) => {
                const rowKey = `${product.store_id || "default"}::${product.product_id}`;
                const isSelected =
                  rowKey === selectedProductKey ||
                  product.product_id === selectedProductKey;
                return (
                  <tr
                    key={rowKey}
                    onClick={() => onSelectProduct(rowKey)}
                    className={`cursor-pointer transition ${
                      isSelected ? "bg-indigo-50/50" : "hover:bg-slate-50"
                    }`}
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-900">
                        <span>{product.product_name}</span>
                        {showStoreBadge && product.store_name && (
                          <span
                            className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700"
                          >
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: product.store_color || "#4f46e5" }}
                            />
                            {product.store_name}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span className="font-mono">{product.product_id}</span>
                        <span>·</span>
                        <span>{formatCurrency(product.price)}</span>
                        {product.abc_xyz_label && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${getClusterBadgeClasses(
                              product.ai_cluster
                            )}`}
                          >
                            {product.abc_xyz_label} · {product.ai_cluster}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-slate-900">
                        {formatNumber(product.current_stock)} units
                      </div>
                      <div className="text-xs text-slate-500">
                        {formatCurrency(product.inventory_value)}
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-slate-900">
                        {formatNumber(product.predicted_14d_demand, 1)}{" "}
                        <span className="text-xs font-normal text-slate-500">
                          ({product.avg_daily_demand}/d)
                        </span>
                      </div>
                      <div className="text-[11px] text-indigo-600">
                        {formatModelName(product.model_used)} ·{" "}
                        {product.accuracy_pct || 85}% acc
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="font-medium text-slate-800">
                        {product.reorder_point} units
                      </div>
                      {product.needs_reorder ? (
                        <span className="text-[11px] font-medium text-rose-600">
                          Order +{product.recommended_order_qty} ({product.ai_safety_stock_pct || 20}% buf)
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          Above ROP ({product.ai_safety_stock_pct || 20}% buf)
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 font-semibold text-slate-900">
                      {product.days_until_stockout >= 999
                        ? "999+ d"
                        : `${product.days_until_stockout} d`}
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${getStatusBadgeClasses(
                            product.status
                          )}`}
                        >
                          {product.status}
                        </span>
                        {product.anomaly_count > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-600/20">
                            <Zap className="h-3 w-3" />
                            {product.anomaly_count} spike/drop
                          </span>
                        )}
                        {product.is_overstock && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700 ring-1 ring-violet-600/20">
                            <Tag className="h-3 w-3" />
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
                        <button
                          type="button"
                          onClick={() => onSelectProduct(rowKey)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <LineChart className="h-3.5 w-3.5 text-indigo-600" />
                          Chart
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenPoModal(product)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                            product.status === "CRITICAL" ||
                            product.needs_reorder
                              ? "bg-indigo-600 text-white hover:bg-indigo-500"
                              : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          <FilePlus2 className="h-3.5 w-3.5" />
                          Generate PO
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
