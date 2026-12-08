import { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  FilePlus2,
  Percent,
  ShieldAlert,
  Sparkles,
  Tag,
} from "lucide-react";
import {
  formatCurrency,
  formatNumber,
  getStatusBadgeClasses,
} from "../utils/formatters";

export default function RopMarkdownTab({
  products,
  purchaseOrders,
  onOpenPoModal,
  onApplyMarkdown,
  applyingMarkdownId,
}) {
  const [leadTimeDays, setLeadTimeDays] = useState(3);
  const [safetyPct, setSafetyPct] = useState(20);

  const ropAnalysis = useMemo(() => {
    return (products || []).map((p) => {
      const leadDemand = p.avg_daily_demand * leadTimeDays;
      const safetyStock = Number((leadDemand * (safetyPct / 100)).toFixed(1));
      const dynamicRop = Number((leadDemand + safetyStock).toFixed(1));
      const triggersReorder = p.current_stock <= dynamicRop;
      const shortfall = Math.max(0, Math.round(dynamicRop - p.current_stock));
      return {
        ...p,
        dynamicSafetyStock: safetyStock,
        dynamicRop,
        triggersReorder,
        shortfall,
      };
    });
  }, [products, leadTimeDays, safetyPct]);

  const overstockItems = useMemo(
    () => (products || []).filter((p) => p.is_overstock),
    [products]
  );

  const reorderQueue = useMemo(
    () => ropAnalysis.filter((p) => p.triggersReorder),
    [ropAnalysis]
  );

  return (
    <div className="space-y-6">
      {/* Smart Reorder Point Calculator Section */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
          <div>
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-semibold text-slate-900">
                Smart Reorder Point (ROP) Calculator
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Formula:{" "}
              <code className="rounded bg-slate-100 px-2 py-0.5 font-mono text-slate-700">
                ROP = (Avg Daily Demand × Lead Time) + Safety Stock
              </code>{" "}
              (Default: 3-day lead time, 20% safety buffer)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <div>
              <label className="flex items-center justify-between gap-3 text-xs font-medium text-slate-700">
                <span>Supplier Lead Time</span>
                <span className="font-bold text-indigo-700">
                  {leadTimeDays} days
                </span>
              </label>
              <input
                type="range"
                min={1}
                max={14}
                value={leadTimeDays}
                onChange={(e) => setLeadTimeDays(Number(e.target.value))}
                className="mt-1 w-36 cursor-pointer"
              />
            </div>

            <div>
              <label className="flex items-center justify-between gap-3 text-xs font-medium text-slate-700">
                <span>Safety Stock Buffer</span>
                <span className="font-bold text-indigo-700">{safetyPct}%</span>
              </label>
              <input
                type="range"
                min={5}
                max={50}
                step={5}
                value={safetyPct}
                onChange={(e) => setSafetyPct(Number(e.target.value))}
                className="mt-1 w-36 cursor-pointer"
              />
            </div>
          </div>
        </div>

        <div className="mt-4 mb-3 flex items-center justify-between text-xs text-slate-600">
          <span>
            <strong>{reorderQueue.length}</strong> of {ropAnalysis.length} SKUs
            are at or below their dynamic Reorder Point
          </span>
          <span className="text-slate-400">
            Showing all SKUs ordered by urgency
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Avg Daily Demand</th>
                <th className="px-4 py-3">Lead-Time Demand</th>
                <th className="px-4 py-3">Safety Stock</th>
                <th className="px-4 py-3">Calculated ROP</th>
                <th className="px-4 py-3">Current Stock</th>
                <th className="px-4 py-3">Reorder Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ropAnalysis.map((item) => (
                <tr key={item.product_id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">
                      {item.product_name}
                    </div>
                    <div className="font-mono text-[11px] text-slate-400">
                      {item.product_id}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-700">
                    {item.avg_daily_demand} /day
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {(item.avg_daily_demand * leadTimeDays).toFixed(1)} units
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {item.dynamicSafetyStock} units
                  </td>
                  <td className="px-4 py-3 font-bold text-indigo-700">
                    {item.dynamicRop} units
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    {item.current_stock} units
                  </td>
                  <td className="px-4 py-3">
                    {item.triggersReorder ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 font-semibold text-rose-700 ring-1 ring-rose-600/20">
                        <AlertCircle className="h-3 w-3" />
                        Below ROP (-{item.shortfall})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
                        <CheckCircle2 className="h-3 w-3" />
                        Sufficient
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onOpenPoModal(item)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold transition ${
                        item.triggersReorder
                          ? "bg-indigo-600 text-white hover:bg-indigo-500"
                          : "border border-slate-200 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      <FilePlus2 className="h-3.5 w-3.5" />
                      Generate PO
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Dead-Stock & Markdown Optimizer Section */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Percent className="h-5 w-5 text-violet-600" />
              <h2 className="text-base font-semibold text-slate-900">
                Dead-Stock &amp; Markdown Optimizer
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Automatically flags slow-moving inventory with high stock-to-sales
              ratios and recommends 15%–30% clearance discounts
            </p>
          </div>
          <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700 ring-1 ring-violet-600/20">
            {overstockItems.length} Markdown Candidates
          </span>
        </div>

        {overstockItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
            No slow-moving or overstock SKUs detected right now. Inventory
            turnover looks healthy!
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {overstockItems.map((item) => (
              <div
                key={item.product_id}
                className="flex flex-col justify-between rounded-xl border border-violet-200 bg-gradient-to-br from-white to-violet-50/40 p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {item.product_name}
                      </h3>
                      <p className="font-mono text-xs text-slate-500">
                        {item.product_id}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-violet-600 px-2.5 py-0.5 text-xs font-bold text-white">
                      <Tag className="h-3 w-3" />
                      {item.suggested_discount_pct}% OFF
                    </span>
                  </div>

                  <p className="mt-2 text-xs font-medium text-violet-700">
                    {item.markdown_reason}
                  </p>

                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-white/90 p-3 text-xs ring-1 ring-slate-200/70">
                    <div>
                      <span className="text-slate-500">Current Stock</span>
                      <p className="font-bold text-slate-900">
                        {item.current_stock} units
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Stock / 14d Ratio</span>
                      <p className="font-bold text-slate-900">
                        {item.stock_to_sales_ratio}x
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Excess Units</span>
                      <p className="font-bold text-amber-700">
                        {item.excess_units} units
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">New Promo Price</span>
                      <p className="font-bold text-emerald-700">
                        {formatCurrency(item.markdown_price)}{" "}
                        <span className="font-normal text-slate-400 line-through">
                          {formatCurrency(item.price)}
                        </span>
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-2">
                  {item.markdown_applied ? (
                    <div className="flex items-center justify-center gap-1.5 rounded-lg bg-emerald-50 py-2 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
                      <CheckCircle2 className="h-4 w-4" />
                      Markdown Applied
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onApplyMarkdown(item.product_id)}
                      disabled={applyingMarkdownId === item.product_id}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-violet-500 disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {applyingMarkdownId === item.product_id
                        ? "Applying..."
                        : `Apply ${item.suggested_discount_pct}% Clearance Markdown`}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Purchase Orders History */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <ClipboardList className="h-5 w-5 text-slate-700" />
          <h2 className="text-base font-semibold text-slate-900">
            Recent Purchase Orders
          </h2>
        </div>

        {!purchaseOrders?.length ? (
          <p className="text-xs text-slate-500">
            No Purchase Orders created yet. Click &ldquo;Generate PO&rdquo; on
            any low-stock SKU to create one.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">PO #</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Qty Ordered</th>
                  <th className="px-4 py-3">Est. Cost</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchaseOrders.map((po) => (
                  <tr key={po._id || po.po_number}>
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                      {po.po_number}
                    </td>
                    <td className="px-4 py-3">
                      {po.product_name}{" "}
                      <span className="text-slate-400">({po.product_id})</span>
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      {formatNumber(po.order_qty)} units
                    </td>
                    <td className="px-4 py-3">
                      {formatCurrency(po.estimated_cost)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {po.supplier_name}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold ${
                          po.status === "RECEIVED"
                            ? getStatusBadgeClasses("HEALTHY")
                            : "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-600/20"
                        }`}
                      >
                        {po.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
