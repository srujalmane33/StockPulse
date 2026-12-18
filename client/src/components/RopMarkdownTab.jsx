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
import { useTheme } from "../context/ThemeContext";
import {
  formatCurrency,
  formatNumber,
  getClusterBadgeClasses,
  getStatusBadgeClasses,
} from "../utils/formatters";
import {
  BlurFadeUpBlock,
  SpotlightSurface,
  TactileButton,
} from "./MotionPrimitives";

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
  const { isDark } = useTheme();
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

  const gridStroke = isDark ? "#1E293B" : "#E2E8F0";
  const tickColor = isDark ? "#94A3B8" : "#64748B";
  const navyBar = isDark ? "#CBD5E1" : "#0F172A";
  const tealBar = isDark ? "#2DD4BF" : "#0D9488";
  const crimsonBar = isDark ? "#FB7185" : "#E11D48";

  return (
    <BlurFadeUpBlock className="space-y-6">
      {/* AI K-Means & ABC-XYZ Cluster Segmentation Strip */}
      {clusterSummary.length > 0 && (
        <SpotlightSurface hoverLift={false} className="p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#0D9488] dark:text-teal-400" />
              <div>
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
                  AI K-Means &amp; ABC-XYZ Portfolio Segmentation
                </h2>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Automatically clusters SKUs by velocity, revenue share &amp;
                  volatility to tune safety stock buffers
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {clusterSummary.map((c) => (
              <div
                key={c.name}
                className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#1E293B] dark:bg-[#090D16]"
              >
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getClusterBadgeClasses(
                    c.name
                  )}`}
                >
                  {c.name}
                </span>
                <div className="mt-3 flex items-baseline justify-between tabular-nums">
                  <span className="text-xl font-bold text-[#0F172A] dark:text-white">
                    {c.count} SKUs
                  </span>
                  <span className="text-xs font-semibold text-[#0D9488] dark:text-teal-400">
                    ~{c.avgSafety}% safety
                  </span>
                </div>
                <p className="mt-1 text-xs tabular-nums text-[#64748B] dark:text-slate-400">
                  Stock value: {formatCurrency(c.value)}
                </p>
              </div>
            ))}
          </div>
        </SpotlightSurface>
      )}

      {/* Smart Reorder Point Calculator Section */}
      <SpotlightSurface hoverLift={false} className="p-4 sm:p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-5 dark:border-[#1E293B] lg:flex-row lg:items-start">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-[#0D9488] dark:text-teal-400" />
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
                Smart Reorder Point (ROP) Calculator
              </h2>
            </div>
            <p className="mt-1.5 text-xs text-[#64748B] dark:text-slate-400">
              Formula:{" "}
              <code className="inline-block max-w-full break-words rounded bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] text-[#0F172A] ring-1 ring-[#E2E8F0] dark:bg-[#090D16] dark:text-slate-200 dark:ring-[#1E293B] sm:text-xs">
                ROP = (Avg Daily Demand × Lead Time) + Safety Stock
              </code>
            </p>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#1E293B] dark:bg-[#090D16] sm:flex-row sm:flex-wrap sm:items-center sm:gap-5 sm:px-4 sm:py-3">
            <div className="w-full sm:w-auto">
              <label className="flex items-center justify-between gap-3 text-xs font-medium text-[#475569] dark:text-slate-300">
                <span>Lead Time</span>
                <span className="font-bold tabular-nums text-[#0F172A] dark:text-white">
                  {leadTimeDays} days
                </span>
              </label>
              <input
                type="range"
                min={1}
                max={14}
                value={leadTimeDays}
                onChange={(e) => setLeadTimeDays(Number(e.target.value))}
                className="mt-1.5 w-full cursor-pointer sm:mt-1 sm:w-32"
              />
            </div>

            <div className="border-t border-[#E2E8F0] pt-3 dark:border-[#1E293B] sm:border-t-0 sm:border-l sm:pl-4 sm:pt-0">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#0F172A] dark:text-white">
                <input
                  type="checkbox"
                  checked={useAiSafety}
                  onChange={(e) => setUseAiSafety(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#0D9488]"
                />
                Use AI ABC-XYZ Safety Stock
              </label>
              {!useAiSafety ? (
                <div className="mt-1.5">
                  <div className="flex justify-between text-[11px] text-[#64748B] dark:text-slate-400">
                    <span>Manual Buffer</span>
                    <span className="font-bold tabular-nums text-[#0D9488] dark:text-teal-400">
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
                    className="w-full cursor-pointer sm:w-36"
                  />
                </div>
              ) : (
                <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                  Tuned per SKU (10%–35% by volatility)
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="mt-4 mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B] dark:text-slate-400">
          <span>
            <strong className="tabular-nums text-[#0F172A] dark:text-white">{reorderQueue.length}</strong> of {ropAnalysis.length} SKUs
            are at or below their dynamic Reorder Point
          </span>
          <span className="text-[#94A3B8] dark:text-slate-500">
            Ordered by urgency
          </span>
        </div>

        {ropChartData.length > 0 && (
          <div className="my-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#1E293B] dark:bg-[#090D16] sm:p-4">
            <p className="mb-2 text-xs font-semibold text-[#0F172A] dark:text-white">
              Reorder Urgency: Current Stock vs. Dynamic ROP (Top 8)
            </p>
            <div className="h-[240px] w-full sm:h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={ropChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 12, left: 4, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis type="number" tick={{ fontSize: 10, fill: tickColor }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={102}
                    tick={{ fontSize: 10, fill: tickColor }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "rgba(15, 23, 42, 0.94)",
                      border: "none",
                      borderRadius: "10px",
                      color: "#f8fafc",
                      fontSize: "12px",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="currentStock" name="Current Stock" fill={navyBar} radius={[0, 4, 4, 0]} barSize={10} />
                  <Bar dataKey="rop" name="Dynamic ROP" fill={crimsonBar} radius={[0, 4, 4, 0]} barSize={10} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Mobile ROP Cards (< md) */}
        <div className="block space-y-3 md:hidden">
          {ropAnalysis.map((item) => (
            <div
              key={`mob-rop-${item.store_id || "default"}::${item.product_id}`}
              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs dark:border-[#1E293B] dark:bg-[#090D16]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[#0F172A] dark:text-white">
                    {item.product_name}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-[#64748B] dark:text-slate-400">
                    <span>{item.product_id}</span>
                    {showStoreBadge && item.store_name && (
                      <span className="font-sans">· {item.store_name}</span>
                    )}
                    {item.abc_xyz_label && (
                      <span className="rounded bg-white px-1.5 py-0.5 font-sans text-[10px] font-semibold text-[#475569] ring-1 ring-[#E2E8F0] dark:bg-[#0F172A] dark:text-slate-300 dark:ring-[#1E293B]">
                        {item.abc_xyz_label}
                      </span>
                    )}
                  </p>
                </div>
                {item.triggersReorder ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[#E11D48] ring-1 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-400 dark:ring-rose-500/30">
                    Below ROP (-{item.shortfall})
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-[#0D9488] ring-1 ring-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:ring-teal-500/30">
                    Sufficient
                  </span>
                )}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2.5 border-t border-[#E2E8F0] pt-2.5 tabular-nums dark:border-[#1E293B]">
                <div>
                  <span className="text-[10px] uppercase text-[#64748B] dark:text-slate-400">
                    Demand/Day
                  </span>
                  <p className="font-semibold text-[#0F172A] dark:text-white">
                    {item.avg_daily_demand} /day
                  </p>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[#64748B] dark:text-slate-400">
                    Safety Buffer
                  </span>
                  <p className="font-semibold text-[#0F172A] dark:text-white">
                    {item.dynamicSafetyStock} u ({item.effectiveSafetyPct}%)
                  </p>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[#64748B] dark:text-slate-400">
                    Calculated ROP
                  </span>
                  <p className="font-bold text-[#0D9488] dark:text-teal-400">
                    {item.dynamicRop} units
                  </p>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[#64748B] dark:text-slate-400">
                    Current Stock
                  </span>
                  <p className="font-semibold text-[#0F172A] dark:text-white">
                    {item.current_stock} units
                  </p>
                </div>
              </div>

              <TactileButton
                onClick={() => onOpenPoModal(item)}
                className={`mt-3 inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  item.triggersReorder
                    ? "bg-[#0F172A] text-white hover:bg-[#1E293B] dark:bg-teal-500 dark:text-[#090D16] dark:hover:bg-teal-400"
                    : "border border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-100 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                Generate PO
              </TactileButton>
            </div>
          ))}
        </div>

        {/* Desktop ROP Table (>= md) */}
        <div className="hidden overflow-x-auto md:block">
          <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs dark:divide-[#1E293B]">
            <thead className="bg-[#F8FAFC] font-semibold uppercase tracking-wider text-[#64748B] dark:bg-[#090D16] dark:text-slate-400">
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
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
              {ropAnalysis.map((item) => (
                <tr key={`${item.store_id || "default"}::${item.product_id}`} className="hover:bg-[#F8FAFC] dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[#0F172A] dark:text-white">
                      <span>{item.product_name}</span>
                      {showStoreBadge && item.store_name && (
                        <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-medium text-[#475569] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-slate-300">
                          {item.store_name}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-[#94A3B8] dark:text-slate-500">
                      <span>{item.product_id}</span>
                      {item.abc_xyz_label && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-[#475569] dark:bg-slate-800 dark:text-slate-300">
                          {item.abc_xyz_label}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-medium tabular-nums text-[#475569] dark:text-slate-300">
                    {item.avg_daily_demand} /day
                  </td>
                  <td className="px-4 py-3 tabular-nums text-[#64748B] dark:text-slate-400">
                    {item.dynamicSafetyStock} units ({item.effectiveSafetyPct}%)
                  </td>
                  <td className="px-4 py-3 font-bold tabular-nums text-[#0D9488] dark:text-teal-400">
                    {item.dynamicRop} units
                  </td>
                  <td className="px-4 py-3 font-semibold tabular-nums text-[#0F172A] dark:text-white">
                    {item.current_stock} units
                  </td>
                  <td className="px-4 py-3">
                    {item.triggersReorder ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 font-semibold tabular-nums text-[#E11D48] ring-1 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-400 dark:ring-rose-500/30">
                        <AlertCircle className="h-3 w-3" />
                        Below ROP (-{item.shortfall})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 font-semibold text-[#0D9488] ring-1 ring-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:ring-teal-500/30">
                        <CheckCircle2 className="h-3 w-3" />
                        Sufficient
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <TactileButton
                      onClick={() => onOpenPoModal(item)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold transition ${
                        item.triggersReorder
                          ? "bg-[#0F172A] text-white hover:bg-[#1E293B] dark:bg-teal-500 dark:text-[#090D16] dark:hover:bg-teal-400"
                          : "border border-[#E2E8F0] text-[#475569] hover:bg-slate-100 dark:border-[#1E293B] dark:text-slate-300 dark:hover:bg-slate-800"
                      }`}
                    >
                      <FilePlus2 className="h-3.5 w-3.5" />
                      Generate PO
                    </TactileButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SpotlightSurface>

      {/* AI Dead-Stock Rescue Bundles */}
      {bundles?.length > 0 && (
        <SpotlightSurface hoverLift={false} className="p-4 sm:p-6">
          <div className="mb-5 flex flex-col items-start gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2 sm:items-center">
              <Boxes className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488] dark:text-teal-400 sm:mt-0" />
              <div>
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
                  AI Dead-Stock Rescue Bundles (Cross-Sell Optimizer)
                </h2>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Pairs slow-moving inventory with high-velocity star products
                  using demand vector affinity
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-xs font-semibold tabular-nums text-[#0F172A] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-white">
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
                  className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#1E293B] dark:bg-[#090D16] sm:p-5"
                >
                  <div>
                    <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                      <span className="font-mono text-xs font-bold text-[#0F172A] dark:text-white">
                        {b.bundle_id}
                        {showStoreBadge && b.store_name ? ` · ${b.store_name}` : ""}
                      </span>
                      <span className="shrink-0 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#0D9488] dark:border-teal-500/30 dark:bg-teal-500/15 dark:text-teal-300">
                        {b.affinity_score_pct}% Affinity
                      </span>
                    </div>

                    <div className="mt-3 space-y-1.5 text-xs">
                      <div className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 font-medium text-[#475569] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-slate-300">
                        Slow-Mover: <strong className="text-[#0F172A] dark:text-white">{b.overstock_product_name}</strong>
                      </div>
                      <div className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 font-medium text-[#475569] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-slate-300">
                        Star Partner: <strong className="text-[#0D9488] dark:text-teal-400">{b.partner_product_name}</strong>
                      </div>
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-[#64748B] dark:text-slate-400">
                      {b.pitch}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#E2E8F0] pt-3 dark:border-[#1E293B]">
                    <div className="tabular-nums">
                      <span className="text-sm font-bold text-[#0F172A] dark:text-white">
                        {formatCurrency(b.bundle_price)}
                      </span>{" "}
                      <span className="text-xs text-[#94A3B8] line-through dark:text-slate-500">
                        {formatCurrency(b.original_combined_price)}
                      </span>
                    </div>
                    <TactileButton
                      onClick={() =>
                        setActivatedBundles((prev) => ({
                          ...prev,
                          [bKey]: true,
                        }))
                      }
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? "border border-teal-200 bg-teal-50 text-[#0D9488] dark:border-teal-500/30 dark:bg-teal-500/15 dark:text-teal-300"
                          : "bg-[#0F172A] text-white hover:bg-[#1E293B] dark:bg-teal-500 dark:text-[#090D16] dark:hover:bg-teal-400"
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
                    </TactileButton>
                  </div>
                </div>
              );
            })}
          </div>
        </SpotlightSurface>
      )}

      {/* Margin-Optimal Dynamic Markdown Optimizer Section */}
      <SpotlightSurface hoverLift={false} className="p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Percent className="h-4 w-4 text-[#0D9488] dark:text-teal-400" />
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
                Margin-Optimal Dynamic Markdown Optimizer
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
              Elasticity-optimized clearance discounts maximizing 14-day cash
              recovery on slow-moving inventory
            </p>
          </div>
          <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-xs font-semibold tabular-nums text-[#0F172A] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-white">
            {overstockItems.length} Markdown Candidates
          </span>
        </div>

        {overstockItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-8 text-center text-sm text-[#64748B] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-slate-400">
            No slow-moving or overstock SKUs detected right now. Inventory
            turnover looks healthy!
          </div>
        ) : (
          <div className="space-y-5">
            {markdownChartData.length > 0 && (
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#1E293B] dark:bg-[#090D16]">
                <p className="mb-2 text-xs font-semibold text-[#0F172A] dark:text-white">
                  Clearance Impact: Excess Stock Value vs. Projected 14d Cash Recovery ($)
                </p>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={markdownChartData}
                      margin={{ top: 6, right: 20, left: 0, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                      <XAxis dataKey="name" tick={{ fontSize: 10, fill: tickColor }} />
                      <YAxis tick={{ fontSize: 11, fill: tickColor }} tickFormatter={(v) => `$${v}`} />
                      <Tooltip
                        formatter={(v) => formatCurrency(v)}
                        contentStyle={{
                          backgroundColor: "rgba(15, 23, 42, 0.94)",
                          border: "none",
                          borderRadius: "10px",
                          color: "#f8fafc",
                          fontSize: "12px",
                          fontVariantNumeric: "tabular-nums",
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "11px" }} />
                      <Bar dataKey="excessValue" name="Tied-Up Excess Value" fill="#64748B" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="cashRecovery" name="14d Cash Recovery" fill={tealBar} radius={[4, 4, 0, 0]} />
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
                className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 dark:border-[#1E293B] dark:bg-[#090D16]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[#0F172A] dark:text-white">
                        {item.product_name}
                      </h3>
                      <p className="font-mono text-xs text-[#64748B] dark:text-slate-400">
                        {item.product_id}
                        {showStoreBadge && item.store_name ? ` · ${item.store_name}` : ""}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#0F172A] px-2.5 py-0.5 text-xs font-bold tabular-nums text-white dark:bg-teal-500 dark:text-[#090D16]">
                      <Tag className="h-3 w-3" />
                      {item.suggested_discount_pct}% OFF
                    </span>
                  </div>

                  <p className="mt-2 text-xs font-medium text-[#0D9488] dark:text-teal-400">
                    {item.markdown_reason}
                  </p>

                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-[#E2E8F0] bg-white p-3 text-xs tabular-nums dark:border-[#1E293B] dark:bg-[#0F172A]">
                    <div>
                      <span className="text-[#64748B] dark:text-slate-400">14d Cash Recovery</span>
                      <p className="font-bold text-[#0D9488] dark:text-teal-400">
                        {formatCurrency(item.projected_cash_recovery || 0)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#64748B] dark:text-slate-400">Projected Cleared</span>
                      <p className="font-bold text-[#0F172A] dark:text-white">
                        {item.projected_clearance_units || item.excess_units} units
                      </p>
                    </div>
                    <div>
                      <span className="text-[#64748B] dark:text-slate-400">Days Saved</span>
                      <p className="font-bold text-[#0F172A] dark:text-white">
                        -{item.days_saved || 0} days cover
                      </p>
                    </div>
                    <div>
                      <span className="text-[#64748B] dark:text-slate-400">Optimal Price</span>
                      <p className="font-bold text-[#0F172A] dark:text-white">
                        {formatCurrency(item.markdown_price)}{" "}
                        <span className="font-normal text-[#94A3B8] line-through dark:text-slate-500">
                          {formatCurrency(item.price)}
                        </span>
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-2">
                  {item.markdown_applied ? (
                    <div className="flex items-center justify-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 py-2 text-xs font-semibold text-[#0D9488] dark:border-teal-500/30 dark:bg-teal-500/15 dark:text-teal-300">
                      <CheckCircle2 className="h-4 w-4" />
                      Markdown Applied
                    </div>
                  ) : (
                    <TactileButton
                      onClick={() => onApplyMarkdown(item.product_id, item.store_id)}
                      disabled={isApplying}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#1E293B] disabled:opacity-50 dark:bg-teal-500 dark:text-[#090D16] dark:hover:bg-teal-400"
                    >
                      {isApplying ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5 text-[#0D9488] dark:text-[#090D16]" />
                      )}
                      {isApplying
                        ? "Applying..."
                        : `Apply ${item.suggested_discount_pct}% Optimal Markdown`}
                    </TactileButton>
                  )}
                </div>
              </div>
              );
            })}
            </div>
          </div>
        )}
      </SpotlightSurface>

      {/* Purchase Orders History */}
      <SpotlightSurface hoverLift={false} className="p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-[#0D9488] dark:text-teal-400" />
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
              Recent Purchase Orders
            </h2>
          </div>
          {datasetName && (
            <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-xs font-medium text-[#64748B] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-slate-400">
              Active CSV: <strong className="text-[#0F172A] dark:text-white">{datasetName}</strong>
            </span>
          )}
        </div>

        {!purchaseOrders?.length ? (
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            No Purchase Orders created yet. Click &ldquo;Generate PO&rdquo; on
            any low-stock SKU to create one.
          </p>
        ) : (
          <>
            {/* Mobile PO Cards (< md) */}
            <div className="block space-y-2.5 md:hidden">
              {purchaseOrders.map((po) => (
                <div
                  key={`mob-po-${po._id || po.po_number}`}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs dark:border-[#1E293B] dark:bg-[#090D16]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-[#0F172A] dark:text-white">
                        {po.po_number}
                      </p>
                      <p className="mt-0.5 truncate font-semibold text-[#0F172A] dark:text-slate-200">
                        {po.product_name}
                      </p>
                      <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                        {po.product_id}
                        {po.store_name ? ` · ${po.store_name}` : ""}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        po.status === "RECEIVED"
                          ? getStatusBadgeClasses("HEALTHY")
                          : "bg-slate-100 text-[#0F172A] ring-1 ring-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700"
                      }`}
                    >
                      {po.status}
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-[#E2E8F0] pt-2 tabular-nums dark:border-[#1E293B]">
                    <div>
                      <span className="text-[10px] uppercase text-[#64748B] dark:text-slate-400">
                        Qty
                      </span>
                      <p className="font-semibold text-[#0F172A] dark:text-white">
                        {formatNumber(po.order_qty)} u
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-[#64748B] dark:text-slate-400">
                        Est. Cost
                      </span>
                      <p className="font-semibold text-[#0F172A] dark:text-white">
                        {formatCurrency(po.estimated_cost)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-[#64748B] dark:text-slate-400">
                        Supplier
                      </span>
                      <p className="truncate font-medium text-[#64748B] dark:text-slate-300">
                        {po.supplier_name}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop PO Table (>= md) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs dark:divide-[#1E293B]">
                <thead className="bg-[#F8FAFC] font-semibold uppercase text-[#64748B] dark:bg-[#090D16] dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">PO #</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Qty Ordered</th>
                    <th className="px-4 py-3">Est. Cost</th>
                    <th className="px-4 py-3">Supplier</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                  {purchaseOrders.map((po) => (
                    <tr key={po._id || po.po_number}>
                      <td className="px-4 py-3 whitespace-nowrap font-mono font-semibold text-[#0F172A] dark:text-white">
                        {po.po_number}
                      </td>
                      <td className="px-4 py-3 text-[#0F172A] dark:text-slate-200">
                        {po.product_name}{" "}
                        <span className="text-[#94A3B8] dark:text-slate-500">
                          ({po.product_id}
                          {po.store_name ? ` · ${po.store_name}` : ""})
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-semibold tabular-nums text-[#0F172A] dark:text-white">
                        {formatNumber(po.order_qty)} units
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums text-[#0F172A] dark:text-slate-200">
                        {formatCurrency(po.estimated_cost)}
                      </td>
                      <td className="px-4 py-3 text-[#64748B] dark:text-slate-400">
                        {po.supplier_name}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-semibold ${
                            po.status === "RECEIVED"
                              ? getStatusBadgeClasses("HEALTHY")
                              : "bg-slate-100 text-[#0F172A] ring-1 ring-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700"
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
          </>
        )}
      </SpotlightSurface>
    </BlurFadeUpBlock>
  );
}
