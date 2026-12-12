import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  RadialBar,
  RadialBarChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  Treemap,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import {
  Activity,
  BarChart2,
  Compass,
  Grid,
  Layers,
  PieChart as PieChartIcon,
  ScatterChart as ScatterIcon,
} from "lucide-react";
import { formatCurrency, formatNumber } from "../utils/formatters";

const STATUS_COLORS = {
  CRITICAL: "#e11d48",
  WARNING: "#f59e0b",
  HEALTHY: "#10b981",
  OVERSTOCK: "#7c3aed",
};

const ABC_COLORS = {
  A: "#4f46e5",
  B: "#0ea5e9",
  C: "#94a3b8",
};

const FALLBACK_COLORS = [
  "#4f46e5",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#8b5cf6",
];

function DarkTooltipCard({ title, lines }) {
  return (
    <div className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 shadow-xl">
      <p className="font-semibold text-white">{title}</p>
      <div className="mt-1 space-y-0.5 text-[11px] text-slate-300">
        {lines.map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      </div>
    </div>
  );
}

function CustomTreemapNode(props) {
  const { x, y, width, height, name, fill, status, inventory_value, onPick, product_id, store_id } =
    props;
  if (width <= 4 || height <= 4) return null;
  const showText = width > 68 && height > 38;
  const showValue = width > 82 && height > 54;

  return (
    <g
      onClick={() => onPick && product_id && onPick(product_id, store_id)}
      style={{ cursor: product_id ? "pointer" : "default" }}
    >
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={6}
        ry={6}
        fill={fill || STATUS_COLORS[status] || "#4f46e5"}
        fillOpacity={0.86}
        stroke="#ffffff"
        strokeWidth={2}
      />
      {showText && (
        <text
          x={x + 8}
          y={y + 18}
          fill="#ffffff"
          fontSize={11}
          fontWeight={600}
        >
          {String(name || "").slice(0, Math.floor(width / 7))}
        </text>
      )}
      {showValue && (
        <text
          x={x + 8}
          y={y + 34}
          fill="#f8fafc"
          fontSize={10}
          fillOpacity={0.9}
        >
          {formatCurrency(inventory_value)}
        </text>
      )}
    </g>
  );
}

export default function AnalyticsChartsGrid({
  products,
  stores,
  storeComparison,
  activeStoreId,
  onSelectProduct,
}) {
  const [donutMode, setDonutMode] = useState("status");
  const [barMode, setBarMode] = useState(
    (stores?.length || 0) > 1 ? "stores" : "sku_gap"
  );
  const [macroChartStyle, setMacroChartStyle] = useState("area");

  const hasMultiStore = (storeComparison || []).filter((s) => s.total_products > 0).length > 1;

  // 1. Donut / Pie data
  const donutData = useMemo(() => {
    const list = products || [];
    if (!list.length) return [];

    if (donutMode === "stores" && hasMultiStore) {
      return storeComparison
        .filter((s) => s.total_products > 0)
        .map((s, idx) => ({
          name: s.name,
          value: Number(s.total_inventory_value || 0),
          count: s.total_products,
          color: s.color || FALLBACK_COLORS[idx % FALLBACK_COLORS.length],
        }));
    }

    if (donutMode === "abc") {
      const tiers = { A: { count: 0, val: 0 }, B: { count: 0, val: 0 }, C: { count: 0, val: 0 } };
      for (const p of list) {
        const cls = tiers[p.abc_class] ? p.abc_class : "B";
        tiers[cls].count += 1;
        tiers[cls].val += p.inventory_value || 0;
      }
      return [
        { name: "Class A (High Rev)", value: Number(tiers.A.val.toFixed(2)), count: tiers.A.count, color: ABC_COLORS.A },
        { name: "Class B (Core)", value: Number(tiers.B.val.toFixed(2)), count: tiers.B.count, color: ABC_COLORS.B },
        { name: "Class C (Long Tail)", value: Number(tiers.C.val.toFixed(2)), count: tiers.C.count, color: ABC_COLORS.C },
      ].filter((d) => d.count > 0);
    }

    // Risk status breakdown
    const buckets = {
      CRITICAL: { count: 0, val: 0 },
      WARNING: { count: 0, val: 0 },
      OVERSTOCK: { count: 0, val: 0 },
      HEALTHY: { count: 0, val: 0 },
    };
    for (const p of list) {
      const key = p.is_overstock ? "OVERSTOCK" : p.status || "HEALTHY";
      buckets[key].count += 1;
      buckets[key].val += p.inventory_value || 0;
    }
    return [
      { name: "Critical (<=5d)", value: buckets.CRITICAL.count, capital: buckets.CRITICAL.val, color: STATUS_COLORS.CRITICAL },
      { name: "Warning (6-10d)", value: buckets.WARNING.count, capital: buckets.WARNING.val, color: STATUS_COLORS.WARNING },
      { name: "Healthy", value: buckets.HEALTHY.count, capital: buckets.HEALTHY.val, color: STATUS_COLORS.HEALTHY },
      { name: "Overstock", value: buckets.OVERSTOCK.count, capital: buckets.OVERSTOCK.val, color: STATUS_COLORS.OVERSTOCK },
    ].filter((d) => d.value > 0);
  }, [products, donutMode, hasMultiStore, storeComparison]);

  const donutTotalLabel = useMemo(() => {
    if (donutMode === "status") {
      return { main: `${products?.length || 0}`, sub: "Total SKUs" };
    }
    const totalVal = (products || []).reduce((s, p) => s + (p.inventory_value || 0), 0);
    return { main: formatCurrency(totalVal), sub: "Total Capital" };
  }, [donutMode, products]);

  // 2. Scatter / Bubble Quadrant Data
  const scatterGroups = useMemo(() => {
    const groups = { CRITICAL: [], WARNING: [], HEALTHY: [], OVERSTOCK: [] };
    for (const p of products || []) {
      const key = p.is_overstock ? "OVERSTOCK" : p.status || "HEALTHY";
      groups[key].push({
        x: Math.min(65, Number(p.days_until_stockout || 0)),
        rawDays: Number(p.days_until_stockout || 0),
        y: Number(((p.predicted_14d_demand || 0) * (p.price || 0)).toFixed(2)),
        z: Math.max(80, Number(p.inventory_value || 0)),
        product_id: p.product_id,
        product_name: p.product_name,
        store_id: p.store_id,
        store_name: p.store_name,
        current_stock: p.current_stock,
        status: key,
      });
    }
    return groups;
  }, [products]);

  // 3. Radar Chart Data (Store Benchmark when multi-store, else AI Cluster Profile)
  const { radarData, radarSeries } = useMemo(() => {
    const activeStores = (storeComparison || []).filter((s) => s.total_products > 0);
    if (activeStores.length > 1) {
      const maxVal = Math.max(...activeStores.map((s) => s.total_inventory_value || 1), 1);
      const maxDem = Math.max(...activeStores.map((s) => s.total_predicted_14d_demand || 1), 1);
      const axes = [
        { metric: "Stock Health" },
        { metric: "ML Accuracy" },
        { metric: "Demand Velocity" },
        { metric: "Capital Scale" },
        { metric: "Low Overstock" },
      ];
      const series = activeStores.slice(0, 4).map((st, idx) => {
        const key = `s_${idx}`;
        const healthyPct = Math.round(
          ((st.total_products - st.critical_count) / Math.max(1, st.total_products)) * 100
        );
        const lowOverstockPct = Math.round(
          ((st.total_products - st.overstock_count) / Math.max(1, st.total_products)) * 100
        );
        axes[0][key] = healthyPct;
        axes[1][key] = Math.round(st.avg_forecast_accuracy_pct || 80);
        axes[2][key] = Math.round(((st.total_predicted_14d_demand || 0) / maxDem) * 100);
        axes[3][key] = Math.round(((st.total_inventory_value || 0) / maxVal) * 100);
        axes[4][key] = lowOverstockPct;
        return {
          key,
          name: st.name,
          color: st.color || FALLBACK_COLORS[idx % FALLBACK_COLORS.length],
        };
      });
      return { radarData: axes, radarSeries: series };
    }

    // Single store: compare AI K-Means Clusters
    const clusterMap = new Map();
    for (const p of products || []) {
      const cname = p.ai_cluster || "Steady Core Staples";
      if (!clusterMap.has(cname)) clusterMap.set(cname, []);
      clusterMap.get(cname).push(p);
    }
    const clusters = Array.from(clusterMap.entries()).slice(0, 4);
    const maxDem = Math.max(
      ...clusters.map(([, items]) =>
        items.reduce((s, i) => s + (i.predicted_14d_demand || 0), 0)
      ),
      1
    );
    const maxVal = Math.max(
      ...clusters.map(([, items]) =>
        items.reduce((s, i) => s + (i.inventory_value || 0), 0)
      ),
      1
    );
    const axes = [
      { metric: "Stock Health" },
      { metric: "ML Accuracy" },
      { metric: "14d Demand" },
      { metric: "Capital Share" },
      { metric: "Turnover" },
    ];
    const series = clusters.map(([cname, items], idx) => {
      const key = `c_${idx}`;
      const healthyPct = Math.round(
        (items.filter((i) => i.status !== "CRITICAL").length / Math.max(1, items.length)) * 100
      );
      const avgAcc = Math.round(
        items.reduce((s, i) => s + (i.accuracy_pct || 85), 0) / Math.max(1, items.length)
      );
      const demSum = items.reduce((s, i) => s + (i.predicted_14d_demand || 0), 0);
      const valSum = items.reduce((s, i) => s + (i.inventory_value || 0), 0);
      const avgTurn = Math.round(
        (items.filter((i) => !i.is_overstock).length / Math.max(1, items.length)) * 100
      );
      axes[0][key] = healthyPct;
      axes[1][key] = avgAcc;
      axes[2][key] = Math.round((demSum / maxDem) * 100);
      axes[3][key] = Math.round((valSum / maxVal) * 100);
      axes[4][key] = avgTurn;
      return {
        key,
        name: cname,
        color: FALLBACK_COLORS[idx % FALLBACK_COLORS.length],
      };
    });
    return { radarData: axes, radarSeries: series };
  }, [storeComparison, products]);

  // 4. Bar Chart Data (Multi-store Comparison OR Top SKUs Stock vs ROP vs Demand)
  const storeBarData = useMemo(() => {
    return (storeComparison || [])
      .filter((s) => s.total_products > 0)
      .map((s) => ({
        name: s.name,
        critical: s.critical_count,
        warning: s.warning_count,
        healthy: s.healthy_count,
        inventoryValue: Math.round(s.total_inventory_value || 0),
        demand14d: Math.round(s.total_predicted_14d_demand || 0),
        color: s.color,
      }));
  }, [storeComparison]);

  const skuGapBarData = useMemo(() => {
    return [...(products || [])]
      .sort((a, b) => (b.predicted_14d_demand || 0) - (a.predicted_14d_demand || 0))
      .slice(0, 8)
      .map((p) => ({
        name: p.product_name.length > 16 ? `${p.product_name.slice(0, 15)}…` : p.product_name,
        fullName: p.product_name,
        storeName: p.store_name,
        stock: p.current_stock,
        rop: Math.round(p.reorder_point || 0),
        demand14d: Math.round(p.predicted_14d_demand || 0),
      }));
  }, [products]);

  // 5A. Stacked Area Chart: Aggregate daily demand across stores or ABC tiers
  const { stackedAreaData, areaSeries } = useMemo(() => {
    const list = products || [];
    if (!list.length) return { stackedAreaData: [], areaSeries: [] };

    const activeStores = (storeComparison || []).filter((s) => s.total_products > 0);
    const groupByStore = activeStores.length > 1 && activeStoreId === "ALL";

    const seriesMeta = groupByStore
      ? activeStores.map((st, idx) => ({
          key: st.store_id,
          name: st.name,
          color: st.color || FALLBACK_COLORS[idx % FALLBACK_COLORS.length],
        }))
      : [
          { key: "A", name: "Class A SKUs", color: ABC_COLORS.A },
          { key: "B", name: "Class B SKUs", color: ABC_COLORS.B },
          { key: "C", name: "Class C SKUs", color: ABC_COLORS.C },
        ];

    const dateMap = new Map();
    for (const p of list) {
      const groupKey = groupByStore ? p.store_id : p.abc_class || "B";
      const hist = (p.historical_series || []).slice(-21);
      for (const pt of hist) {
        if (!dateMap.has(pt.date)) {
          dateMap.set(pt.date, { date: pt.date.slice(5), fullDate: pt.date, kind: "Historical" });
        }
        const row = dateMap.get(pt.date);
        row[groupKey] = Number(((row[groupKey] || 0) + (pt.units_sold || 0)).toFixed(1));
      }
      for (const pt of p.forecast_series || []) {
        if (!dateMap.has(pt.date)) {
          dateMap.set(pt.date, { date: pt.date.slice(5), fullDate: pt.date, kind: "14d Forecast" });
        }
        const row = dateMap.get(pt.date);
        row[groupKey] = Number(((row[groupKey] || 0) + (pt.predicted_units || 0)).toFixed(1));
      }
    }

    const sorted = Array.from(dateMap.values()).sort((a, b) =>
      a.fullDate.localeCompare(b.fullDate)
    );
    return { stackedAreaData: sorted, areaSeries: seriesMeta };
  }, [products, storeComparison, activeStoreId]);

  // 5B. Treemap Data
  const treemapData = useMemo(() => {
    return (products || [])
      .filter((p) => (p.inventory_value || 0) > 0)
      .slice(0, 30)
      .map((p) => {
        const statusKey = p.is_overstock ? "OVERSTOCK" : p.status || "HEALTHY";
        return {
          name: hasMultiStore && activeStoreId === "ALL"
            ? `${p.product_name} (${p.store_name})`
            : p.product_name,
          size: Math.round(p.inventory_value || 1),
          inventory_value: p.inventory_value,
          status: statusKey,
          fill: STATUS_COLORS[statusKey] || "#4f46e5",
          product_id: p.product_id,
          store_id: p.store_id,
        };
      });
  }, [products, hasMultiStore, activeStoreId]);

  // 5C. Radial Gauge Data
  const radialGaugeData = useMemo(() => {
    const list = products || [];
    if (!list.length) return [];
    const healthyShare = Math.round(
      (list.filter((p) => p.status === "HEALTHY" && !p.is_overstock).length / list.length) * 100
    );
    const avgAcc = Math.round(
      list.reduce((s, p) => s + (p.accuracy_pct || 85), 0) / list.length
    );
    const inStockRate = Math.round(
      (list.filter((p) => p.current_stock > p.reorder_point).length / list.length) * 100
    );
    const nonOverstockRate = Math.round(
      (list.filter((p) => !p.is_overstock).length / list.length) * 100
    );
    return [
      { name: "Turnover Efficiency", value: nonOverstockRate, fill: "#8b5cf6" },
      { name: "Above ROP Coverage", value: inStockRate, fill: "#0ea5e9" },
      { name: "Optimal Stock Health", value: healthyShare, fill: "#10b981" },
      { name: "ML Forecast Accuracy", value: avgAcc, fill: "#4f46e5" },
    ];
  }, [products]);

  if (!products?.length) return null;

  const effectiveBarMode =
    barMode === "stores" && !hasMultiStore ? "sku_gap" : barMode;

  return (
    <section className="mb-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Visual Intelligence &amp; Multi-Chart Analytics
          </h2>
          <p className="text-xs text-slate-500">
            Donut allocation, risk quadrant scatter, multi-axis radar, grouped bar, stacked demand wave &amp; capital treemap
          </p>
        </div>
      </div>

      {/* Row 1: Donut Chart + Scatter Bubble Matrix */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Donut Chart */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <PieChartIcon className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Portfolio Distribution Donut
                </h3>
                <p className="text-[11px] text-slate-500">
                  Breakdown by risk tier, ABC value, or store capital
                </p>
              </div>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setDonutMode("status")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  donutMode === "status"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                Risk
              </button>
              <button
                type="button"
                onClick={() => setDonutMode("abc")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  donutMode === "abc"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                ABC Capital
              </button>
              {hasMultiStore && (
                <button
                  type="button"
                  onClick={() => setDonutMode("stores")}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    donutMode === "stores"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  Stores
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-5">
            <div className="relative h-56 sm:col-span-3">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={donutData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={86}
                    paddingAngle={3}
                  >
                    {donutData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} stroke="#ffffff" strokeWidth={2} />
                    ))}
                  </Pie>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload;
                      return (
                        <DarkTooltipCard
                          title={d.name}
                          lines={
                            donutMode === "status"
                              ? [
                                  `SKUs: ${d.value}`,
                                  `Capital: ${formatCurrency(d.capital)}`,
                                ]
                              : [
                                  `Inventory Value: ${formatCurrency(d.value)}`,
                                  `SKUs: ${d.count}`,
                                ]
                          }
                        />
                      );
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-sm font-bold text-slate-900">
                  {donutTotalLabel.main}
                </span>
                <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  {donutTotalLabel.sub}
                </span>
              </div>
            </div>

            <div className="space-y-2 sm:col-span-2">
              {donutData.map((item) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate font-medium text-slate-700">
                      {item.name}
                    </span>
                  </div>
                  <span className="ml-2 shrink-0 font-bold text-slate-900">
                    {donutMode === "status"
                      ? `${item.value} SKUs`
                      : formatCurrency(item.value)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Scatter / Bubble Quadrant Matrix */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                <ScatterIcon className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Risk Quadrant Bubble Matrix
                </h3>
                <p className="text-[11px] text-slate-500">
                  Days of cover (X) vs. 14d projected revenue (Y) · Click a bubble to inspect
                </p>
              </div>
            </div>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 16, left: -8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  type="number"
                  dataKey="x"
                  name="Days Cover"
                  domain={[0, 65]}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  unit="d"
                />
                <YAxis
                  type="number"
                  dataKey="y"
                  name="14d Revenue"
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  tickFormatter={(v) => `$${v}`}
                />
                <ZAxis type="number" dataKey="z" range={[60, 420]} name="Stock Value" />
                <ReferenceLine
                  x={5}
                  stroke="#e11d48"
                  strokeDasharray="4 4"
                  label={{ value: "5d Critical", position: "insideTopRight", fill: "#e11d48", fontSize: 10 }}
                />
                <ReferenceLine
                  x={45}
                  stroke="#7c3aed"
                  strokeDasharray="4 4"
                  label={{ value: "45d Overstock", position: "insideTopLeft", fill: "#7c3aed", fontSize: 10 }}
                />
                <Tooltip
                  cursor={{ strokeDasharray: "3 3" }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0].payload;
                    return (
                      <DarkTooltipCard
                        title={`${d.product_name} (${d.product_id})`}
                        lines={[
                          d.store_name ? `Store: ${d.store_name}` : null,
                          `Days Cover: ${d.rawDays >= 999 ? "999+" : `${d.rawDays}d`}`,
                          `14d Revenue Est: ${formatCurrency(d.y)}`,
                          `Inventory Value: ${formatCurrency(d.z)} (${d.current_stock} units)`,
                        ].filter(Boolean)}
                      />
                    );
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                {Object.entries(scatterGroups).map(([statusKey, pts]) =>
                  pts.length > 0 ? (
                    <Scatter
                      key={statusKey}
                      name={statusKey}
                      data={pts}
                      fill={STATUS_COLORS[statusKey]}
                      fillOpacity={0.8}
                      onClick={(node) => {
                        if (node?.product_id) {
                          onSelectProduct(node.product_id, node.store_id);
                        }
                      }}
                      style={{ cursor: "pointer" }}
                    />
                  ) : null
                )}
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2: Radar Benchmark + Grouped/Stacked Bar Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Radar Chart */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
              <Compass className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {hasMultiStore
                  ? "Multi-Store Performance Radar"
                  : "AI Cluster Profile Radar"}
              </h3>
              <p className="text-[11px] text-slate-500">
                Normalized 0–100 benchmark across 5 operational KPIs
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} cx="50%" cy="50%" outerRadius="72%">
                <PolarGrid stroke="#e2e8f0" />
                <PolarAngleAxis
                  dataKey="metric"
                  tick={{ fontSize: 11, fill: "#475569", fontWeight: 500 }}
                />
                <PolarRadiusAxis
                  angle={30}
                  domain={[0, 100]}
                  tick={{ fontSize: 9, fill: "#94a3b8" }}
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
                {radarSeries.map((s) => (
                  <Radar
                    key={s.key}
                    name={s.name}
                    dataKey={s.key}
                    stroke={s.color}
                    fill={s.color}
                    fillOpacity={0.18}
                    strokeWidth={2}
                  />
                ))}
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Grouped / Stacked Bar Chart */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <BarChart2 className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {effectiveBarMode === "stores"
                    ? "Store-by-Store Health & Demand"
                    : "Top SKUs: Stock vs. ROP vs. 14d Demand"}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {effectiveBarMode === "stores"
                    ? "Stacked risk profile across store locations"
                    : "Compare on-hand units against AI reorder point"}
                </p>
              </div>
            </div>

            {hasMultiStore && (
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setBarMode("stores")}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    effectiveBarMode === "stores"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  By Store
                </button>
                <button
                  type="button"
                  onClick={() => setBarMode("sku_gap")}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    effectiveBarMode === "sku_gap"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  Top SKUs
                </button>
              </div>
            )}
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {effectiveBarMode === "stores" ? (
                <BarChart
                  data={storeBarData}
                  margin={{ top: 10, right: 16, left: -12, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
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
                  <Bar dataKey="critical" name="Critical SKUs" stackId="a" fill="#e11d48" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="warning" name="Warning SKUs" stackId="a" fill="#f59e0b" />
                  <Bar dataKey="healthy" name="Healthy SKUs" stackId="a" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              ) : (
                <BarChart
                  data={skuGapBarData}
                  margin={{ top: 10, right: 16, left: -12, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: "#64748b" }}
                    interval={0}
                    angle={-15}
                    textAnchor="end"
                    height={46}
                  />
                  <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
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
                  <Bar dataKey="stock" name="Current Stock" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="demand14d" name="14d ML Demand" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="rop" name="AI ROP" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 3: Full-Width Showcase (Stacked Area Demand Wave | Capital Treemap | Radial Gauges) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
              {macroChartStyle === "area" ? (
                <Activity className="h-4 w-4" />
              ) : macroChartStyle === "treemap" ? (
                <Grid className="h-4 w-4" />
              ) : (
                <Layers className="h-4 w-4" />
              )}
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {macroChartStyle === "area"
                  ? "Stacked Daily Demand Trajectory (21d History + 14d Forecast)"
                  : macroChartStyle === "treemap"
                  ? "Inventory Capital Heatmap (Treemap)"
                  : "Operational Health Radial Gauges"}
              </h3>
              <p className="text-[11px] text-slate-500">
                {macroChartStyle === "area"
                  ? hasMultiStore && activeStoreId === "ALL"
                    ? "Total daily unit demand stacked across all store locations"
                    : "Total daily unit demand stacked by ABC revenue tiers"
                  : macroChartStyle === "treemap"
                  ? "Tile area = inventory capital ($) · Color = risk status · Click any tile to inspect SKU"
                  : "Radial KPI completion rings across accuracy, stock health, ROP coverage & turnover"}
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
            {[
              { id: "area", label: "Stacked Area" },
              { id: "treemap", label: "Capital Treemap" },
              { id: "radial", label: "Radial Gauges" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMacroChartStyle(tab.id)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                  macroChartStyle === tab.id
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-72 w-full">
          {macroChartStyle === "area" && (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={stackedAreaData}
                margin={{ top: 10, right: 16, left: -8, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748b" }} minTickGap={16} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    border: "none",
                    borderRadius: "10px",
                    color: "#f8fafc",
                    fontSize: "12px",
                  }}
                  labelFormatter={(label, payload) => {
                    const row = payload?.[0]?.payload;
                    return row ? `${row.fullDate} (${row.kind})` : label;
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                {areaSeries.map((s) => (
                  <Area
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    name={s.name}
                    stackId="1"
                    stroke={s.color}
                    fill={s.color}
                    fillOpacity={0.35}
                    strokeWidth={2}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          )}

          {macroChartStyle === "treemap" && (
            <ResponsiveContainer width="100%" height="100%">
              <Treemap
                data={treemapData}
                dataKey="size"
                aspectRatio={4 / 3}
                stroke="#ffffff"
                content={
                  <CustomTreemapNode
                    onPick={(pid, sid) => onSelectProduct(pid, sid)}
                  />
                }
              >
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0].payload;
                    return (
                      <DarkTooltipCard
                        title={d.name}
                        lines={[
                          `Inventory Value: ${formatCurrency(d.inventory_value)}`,
                          `Status: ${d.status}`,
                          `SKU: ${d.product_id}`,
                        ]}
                      />
                    );
                  }}
                />
              </Treemap>
            </ResponsiveContainer>
          )}

          {macroChartStyle === "radial" && (
            <div className="grid h-full grid-cols-1 items-center gap-4 md:grid-cols-5">
              <div className="h-64 md:col-span-3">
                <ResponsiveContainer width="100%" height="100%">
                  <RadialBarChart
                    cx="50%"
                    cy="52%"
                    innerRadius="22%"
                    outerRadius="95%"
                    barSize={16}
                    data={radialGaugeData}
                    startAngle={180}
                    endAngle={-180}
                  >
                    <RadialBar
                      background={{ fill: "#f1f5f9" }}
                      dataKey="value"
                      cornerRadius={8}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0].payload;
                        return (
                          <DarkTooltipCard
                            title={d.name}
                            lines={[`Score: ${d.value}%`]}
                          />
                        );
                      }}
                    />
                  </RadialBarChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2.5 md:col-span-2">
                {radialGaugeData.map((g) => (
                  <div
                    key={g.name}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: g.fill }}
                      />
                      <span className="font-medium text-slate-700">{g.name}</span>
                    </div>
                    <span className="text-sm font-bold text-slate-900">
                      {formatNumber(g.value)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
