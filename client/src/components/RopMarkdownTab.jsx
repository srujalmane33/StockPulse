import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertCircle,
  Boxes,
  CheckCircle2,
  ClipboardList,
  FilePlus2,
  Layers,
  Loader2,
  Percent,
  ShieldAlert,
  Sparkles,
  Tag,
} from "lucide-react";
import {
  formatCurrency,
  formatNumber,
  getClusterBadgeClasses,
  getStatusBadgeClasses,
} from "../utils/formatters";

export default function RopMarkdownTab({
  products,
  bundles,
  datasetName,
  purchaseOrders,
  onOpenPoModal,
  onApplyMarkdown,
  applyingMarkdownKey,
  showStoreBadge = false,
}) {
  const [leadTimeDays, setLeadTimeDays] = useState(3);
  const [useAiSafety, setUseAiSafety] = useState(true);
  const [manualSafetyPct, setManualSafetyPct] = useState(20);
  const [activatedBundles, setActivatedBundles] = useState({});

  const clusterSummary = useMemo(() => {
    const map = {};
    for (const p of products || []) {
      const key = p.ai_cluster || "Steady Core Staples";
      if (!map[key]) {
        map[key] = { name: key, count: 0, value: 0, avgSafety: 0 };
      }
      map[key].count += 1;
      map[key].value += p.inventory_value || 0;
      map[key].avgSafety += p.ai_safety_stock_pct || 20;
    }
    return Object.values(map).map((c) => ({
      ...c,
      avgSafety: Math.round(c.avgSafety / c.count),
    }));
  }, [products]);

  const ropAnalysis = useMemo(() => {
    return (products || []).map((p) => {
      const effectiveSafetyPct = useAiSafety
        ? p.ai_safety_stock_pct || 20
        : manualSafetyPct;
      const leadDemand = p.avg_daily_demand * leadTimeDays;
      const safetyStock = Number(
        (leadDemand * (effectiveSafetyPct / 100)).toFixed(1)
      );
      const dynamicRop = Number((leadDemand + safetyStock).toFixed(1));
      const triggersReorder = p.current_stock <= dynamicRop;
      const shortfall = Math.max(0, Math.round(dynamicRop - p.current_stock));
      return {
        ...p,
        effectiveSafetyPct,
        dynamicSafetyStock: safetyStock,
        dynamicRop,
        triggersReorder,
        shortfall,
      };
    });
  }, [products, leadTimeDays, useAiSafety, manualSafetyPct]);

  const overstockItems = useMemo(
    () => (products || []).filter((p) => p.is_overstock),
    [products]
  );

  const reorderQueue = useMemo(
    () => ropAnalysis.filter((p) => p.triggersReorder),
    [ropAnalysis]
  );

  const ropChartData = useMemo(() => {
    const source = reorderQueue.length > 0 ? reorderQueue : ropAnalysis;
    return source.slice(0, 8).map((item) => ({
      name:
        item.product_name.length > 18
          ? `${item.product_name.slice(0, 17)}…`
          : item.product_name,
      currentStock: item.current_stock,
      rop: item.dynamicRop,
    }));
  }, [reorderQueue, ropAnalysis]);

  const markdownChartData = useMemo(() => {
    return overstockItems.slice(0, 8).map((item) => ({
      name:
        item.product_name.length > 18
          ? `${item.product_name.slice(0, 17)}…`
          : item.product_name,
      cashRecovery: Math.round(item.projected_cash_recovery || 0),
      excessValue: Math.round((item.excess_units || 0) * (item.price || 0)),
    }));
  }, [overstockItems]);

  return (
    <div className="space-y-6">
      {/* AI K-Means & ABC-XYZ Cluster Segmentation Strip */}
      {clusterSummary.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Layers className="h-5 w-5 text-indigo-600" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  AI K-Means &amp; ABC-XYZ Portfolio Segmentation
                </h2>
                <p className="text-xs text-slate-500">
                  Automatically clusters SKUs by velocity, revenue share &amp;
                  volatility to tune safety stock buffers
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {clusterSummary.map((c) => (
              <div
                key={c.name}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getClusterBadgeClasses(
                    c.name
                  )}`}
                >
                  {c.name}
                </span>
                <div className="mt-3 flex items-baseline justify-between">
                  <span className="text-xl font-bold text-slate-900">
                    {c.count} SKUs
                  </span>
                  <span className="text-xs font-semibold text-indigo-600">
                    ~{c.avgSafety}% safety
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Stock value: {formatCurrency(c.value)}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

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
              </code>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <div>
              <label className="flex items-center justify-between gap-3 text-xs font-medium text-slate-700">
                <span>Lead Time</span>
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
                className="mt-1 w-32 cursor-pointer"
              />
            </div>

            <div className="border-l border-slate-200 pl-4">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={useAiSafety}
                  onChange={(e) => setUseAiSafety(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                Use AI ABC-XYZ Safety Stock
              </label>
              {!useAiSafety ? (
                <div className="mt-1.5">
                  <div className="flex justify-between text-[11px] text-slate-600">
                    <span>Manual Buffer</span>
                    <span className="font-bold text-indigo-700">
                      {manualSafetyPct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={50}
                    step={5}
                    value={manualSafetyPct}
                    onChange={(e) => setManualSafetyPct(Number(e.target.value))}
                    className="w-36 cursor-pointer"
                  />
                </div>
              ) : (
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Tuned per SKU (10%–35% by volatility)
                </p>
              )}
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

        {ropChartData.length > 0 && (
          <div className="my-4 rounded-xl border border-slate-100 bg-slate-50/70 p-4">
            <p className="mb-2 text-xs font-semibold text-slate-700">
              Reorder Urgency: Current Stock vs. Dynamic ROP (Top 8)
            </p>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={ropChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 20, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" tick={{ fontSize: 11, fill: "#64748b" }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={135}
                    tick={{ fontSize: 11, fill: "#475569" }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      border: "none",
                      borderRadius: "10px",
                      color: "#f8fafc",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="currentStock" name="Current Stock" fill="#0ea5e9" radius={[0, 4, 4, 0]} barSize={10} />
                  <Bar dataKey="rop" name="Dynamic ROP" fill="#e11d48" radius={[0, 4, 4, 0]} barSize={10} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Product / ABC-XYZ</th>
                <th className="px-4 py-3">Avg Daily</th>
                <th className="px-4 py-3">Safety Buffer</th>
                <th className="px-4 py-3">Calculated ROP</th>
                <th className="px-4 py-3">Current Stock</th>
                <th className="px-4 py-3">Reorder Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ropAnalysis.map((item) => (
                <tr key={`${item.store_id || "default"}::${item.product_id}`} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-900">
                      <span>{item.product_name}</span>
                      {showStoreBadge && item.store_name && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                          {item.store_name}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-slate-400">
                      <span>{item.product_id}</span>
                      {item.abc_xyz_label && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-slate-700">
                          {item.abc_xyz_label}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-700">
                    {item.avg_daily_demand} /day
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {item.dynamicSafetyStock} units ({item.effectiveSafetyPct}%)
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

      {/* AI Dead-Stock Rescue Bundles */}
      {bundles?.length > 0 && (
        <section className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-white to-indigo-50/40 p-6 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Boxes className="h-5 w-5 text-indigo-600" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  AI Dead-Stock Rescue Bundles (Cross-Sell Optimizer)
                </h2>
                <p className="text-xs text-slate-500">
                  Pairs slow-moving inventory with high-velocity star products
                  using demand vector affinity
                </p>
              </div>
            </div>
            <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-700">
              {bundles.length} AI Bundles Generated
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {bundles.map((b) => {
              const bKey = `${b.store_id || "default"}::${b.bundle_id}`;
              const active = Boolean(activatedBundles[bKey]);
              return (
                <div
                  key={bKey}
                  className="flex flex-col justify-between rounded-xl border border-indigo-200/80 bg-white p-5 shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-indigo-600">
                        {b.bundle_id}
                        {showStoreBadge && b.store_name ? ` · ${b.store_name}` : ""}
                      </span>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
                        {b.affinity_score_pct}% Affinity Match
                      </span>
                    </div>

                    <div className="mt-3 space-y-1.5 text-xs">
                      <div className="rounded-lg bg-violet-50 px-2.5 py-1.5 font-medium text-violet-900">
                        Slow-Mover: <strong>{b.overstock_product_name}</strong>
                      </div>
                      <div className="rounded-lg bg-indigo-50 px-2.5 py-1.5 font-medium text-indigo-900">
                        Star Partner: <strong>{b.partner_product_name}</strong>
                      </div>
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-slate-600">
                      {b.pitch}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                    <div>
                      <span className="text-sm font-bold text-slate-900">
                        {formatCurrency(b.bundle_price)}
                      </span>{" "}
                      <span className="text-xs text-slate-400 line-through">
                        {formatCurrency(b.original_combined_price)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setActivatedBundles((prev) => ({
                          ...prev,
                          [bKey]: true,
                        }))
                      }
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20"
                          : "bg-indigo-600 text-white hover:bg-indigo-500"
                      }`}
                    >
                      {active ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Promo Active
                        </>
                      ) : (
                        "Launch Bundle"
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Margin-Optimal Dynamic Markdown Optimizer Section */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Percent className="h-5 w-5 text-violet-600" />
              <h2 className="text-base font-semibold text-slate-900">
                Margin-Optimal Dynamic Markdown Optimizer
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Elasticity-optimized clearance discounts maximizing 14-day cash
              recovery on slow-moving inventory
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
          <div className="space-y-5">
            {markdownChartData.length > 0 && (
              <div className="rounded-xl border border-violet-100 bg-violet-50/40 p-4">
                <p className="mb-2 text-xs font-semibold text-violet-950">
                  Clearance Impact: Excess Stock Value vs. Projected 14d Cash Recovery ($)
                </p>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={markdownChartData}
                      margin={{ top: 6, right: 20, left: 0, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#64748b" }} />
                      <YAxis tick={{ fontSize: 11, fill: "#64748b" }} tickFormatter={(v) => `$${v}`} />
                      <Tooltip
                        formatter={(v) => formatCurrency(v)}
                        contentStyle={{
                          backgroundColor: "#0f172a",
                          border: "none",
                          borderRadius: "10px",
                          color: "#f8fafc",
                          fontSize: "12px",
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "11px" }} />
                      <Bar dataKey="excessValue" name="Tied-Up Excess Value" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="cashRecovery" name="14d Cash Recovery" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {overstockItems.map((item) => {
              const mdKey = `${item.store_id || "default"}::${item.product_id}`;
              const isApplying = applyingMarkdownKey === mdKey;
              return (
              <div
                key={mdKey}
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
                        {showStoreBadge && item.store_name ? ` · ${item.store_name}` : ""}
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
                      <span className="text-slate-500">14d Cash Recovery</span>
                      <p className="font-bold text-emerald-700">
                        {formatCurrency(item.projected_cash_recovery || 0)}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Projected Cleared</span>
                      <p className="font-bold text-slate-900">
                        {item.projected_clearance_units || item.excess_units} units
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Days Saved</span>
                      <p className="font-bold text-indigo-700">
                        -{item.days_saved || 0} days cover
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Optimal Price</span>
                      <p className="font-bold text-slate-900">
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
                      onClick={() => onApplyMarkdown(item.product_id, item.store_id)}
                      disabled={isApplying}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-violet-500 disabled:opacity-50"
                    >
                      {isApplying ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      {isApplying
                        ? "Applying..."
                        : `Apply ${item.suggested_discount_pct}% Optimal Markdown`}
                    </button>
                  )}
                </div>
              </div>
              );
            })}
            </div>
          </div>
        )}
      </section>

      {/* Purchase Orders History */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-slate-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Recent Purchase Orders
            </h2>
          </div>
          {datasetName && (
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
              Active CSV: <strong className="text-slate-900">{datasetName}</strong>
            </span>
          )}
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
                      <span className="text-slate-400">
                        ({po.product_id}
                        {po.store_name ? ` · ${po.store_name}` : ""})
                      </span>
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
