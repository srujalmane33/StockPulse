import { useMemo, useState } from "react";
import { motion } from "framer-motion";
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
  PieChart as PieChartIcon,
  ScatterChart as ScatterIcon,
} from "lucide-react";
import { useTheme } from "../context/ThemeContext";
import { formatCurrency } from "../utils/formatters";
import {
  BlurFadeUpBlock,
  EDITORIAL_EASE,
  SpotlightSurface,
} from "./MotionPrimitives";

const STATUS_COLORS_LIGHT = {
  CRITICAL: "#E11D48",
  WARNING: "#64748B",
  HEALTHY: "#0D9488",
  OVERSTOCK: "#1E293B",
};

const STATUS_COLORS_DARK = {
  CRITICAL: "#FB7185",
  WARNING: "#94A3B8",
  HEALTHY: "#2DD4BF",
  OVERSTOCK: "#475569",
};

const TREEMAP_SLATE_SHADES = [
  "#0F172A",
  "#1E293B",
  "#334155",
  "#475569",
  "#0D9488",
];

const TREEMAP_SLATE_SHADES_DARK = [
  "#1E293B",
  "#334155",
  "#475569",
  "#0F766E",
  "#0D9488",
];

function DarkTooltipCard({ title, lines }) {
  return (
    <div className="rounded-xl border border-white/10 bg-[#0F172A]/95 px-3 py-2 text-xs text-slate-100 shadow-xl backdrop-blur-md">
      <p className="font-semibold text-white">{title}</p>
      <div className="mt-1 space-y-0.5 text-[11px] tabular-nums text-slate-300">
        {lines.map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      </div>
    </div>
  );
}

function EditorialTreemapNode(props) {
  const {
    x,
    y,
    width,
    height,
    index = 0,
    name,
    fill,
    inventory_value,
    onPick,
    product_id,
    store_id,
    hoveredNode,
    setHoveredNode,
    borderStroke,
  } = props;

  if (width <= 4 || height <= 4) return null;
  const nodeKey = `${store_id || "s"}::${product_id || name || index}`;
  const isHovered = hoveredNode === nodeKey;
  const isDimmed = hoveredNode && !isHovered;
  const showText = width > 70 && height > 38;
  const showValue = width > 84 && height > 54;

  return (
    <motion.g
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: isDimmed ? 0.42 : 1, scale: isHovered ? 1.01 : 1 }}
      transition={{
        duration: 0.25,
        delay: Math.min(index * 0.015, 0.28),
        ease: EDITORIAL_EASE,
      }}
      style={{
        transformOrigin: `${x + width / 2}px ${y + height / 2}px`,
        cursor: product_id ? "pointer" : "default",
      }}
      onMouseEnter={() => setHoveredNode && setHoveredNode(nodeKey)}
      onMouseLeave={() => setHoveredNode && setHoveredNode(null)}
      onClick={() => onPick && product_id && onPick(product_id, store_id)}
    >
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={6}
        ry={6}
        fill={fill || "#0F172A"}
        fillOpacity={isHovered ? 1 : 0.92}
        stroke={borderStroke || "#FFFFFF"}
        strokeWidth={2}
      />
      {showText && (
        <text
          x={x + 9}
          y={y + 19}
          fill="#FFFFFF"
          fontSize={11}
          fontWeight={600}
        >
          {String(name || "").slice(0, Math.floor(width / 7))}
        </text>
      )}
      {showValue && (
        <text
          x={x + 9}
          y={y + 35}
          fill="#CBD5E1"
          fontSize={10}
          className="tabular-nums"
        >
          {formatCurrency(inventory_value)}
        </text>
      )}
    </motion.g>
  );
}

export default function AnalyticsChartsGrid({
  products,
  stores,
  storeComparison,
  activeStoreId,
  onSelectProduct,
}) {
  const { isDark } = useTheme();
  const [donutMode, setDonutMode] = useState("status");
  const [barMode, setBarMode] = useState(
    (stores?.length || 0) > 1 ? "stores" : "sku_gap"
  );
  const [macroChartStyle, setMacroChartStyle] = useState("treemap");
  const [hoveredTreemapNode, setHoveredTreemapNode] = useState(null);

  const STATUS_COLORS = isDark ? STATUS_COLORS_DARK : STATUS_COLORS_LIGHT;
  const ABC_COLORS = isDark
    ? { A: "#2DD4BF", B: "#64748B", C: "#475569" }
    : { A: "#0F172A", B: "#475569", C: "#94A3B8" };
  const STORE_SERIES_COLORS = isDark
    ? ["#2DD4BF", "#E2E8F0", "#64748B", "#94A3B8", "#38BDF8", "#A78BFA"]
    : ["#0F172A", "#0D9488", "#475569", "#64748B", "#1E293B", "#94A3B8"];

  const gridStroke = isDark ? "#1E293B" : "#E2E8F0";
  const tickColor = isDark ? "#94A3B8" : "#64748B";
  const tealAccent = isDark ? "#2DD4BF" : "#0D9488";
  const navyAccent = isDark ? "#CBD5E1" : "#0F172A";
  const crimsonAccent = isDark ? "#FB7185" : "#E11D48";

  const hasMultiStore =
    (storeComparison || []).filter((s) => s.total_products > 0).length > 1;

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
          color: STORE_SERIES_COLORS[idx % STORE_SERIES_COLORS.length],
        }));
    }

    if (donutMode === "abc") {
      const tiers = {
        A: { count: 0, val: 0 },
        B: { count: 0, val: 0 },
        C: { count: 0, val: 0 },
      };
      for (const p of list) {
        const cls = tiers[p.abc_class] ? p.abc_class : "B";
        tiers[cls].count += 1;
        tiers[cls].val += p.inventory_value || 0;
      }
      return [
        {
          name: "Class A (High Rev)",
          value: Number(tiers.A.val.toFixed(2)),
          count: tiers.A.count,
          color: ABC_COLORS.A,
        },
        {
          name: "Class B (Core)",
          value: Number(tiers.B.val.toFixed(2)),
          count: tiers.B.count,
          color: ABC_COLORS.B,
        },
        {
          name: "Class C (Long Tail)",
          value: Number(tiers.C.val.toFixed(2)),
          count: tiers.C.count,
          color: ABC_COLORS.C,
        },
      ].filter((d) => d.count > 0);
    }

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
      {
        name: "Critical (<=5d)",
        value: buckets.CRITICAL.count,
        capital: buckets.CRITICAL.val,
        color: STATUS_COLORS.CRITICAL,
      },
      {
        name: "Low Stock (6-10d)",
        value: buckets.WARNING.count,
        capital: buckets.WARNING.val,
        color: STATUS_COLORS.WARNING,
      },
      {
        name: "Available",
        value: buckets.HEALTHY.count,
        capital: buckets.HEALTHY.val,
        color: STATUS_COLORS.HEALTHY,
      },
      {
        name: "Overstock",
        value: buckets.OVERSTOCK.count,
        capital: buckets.OVERSTOCK.val,
        color: STATUS_COLORS.OVERSTOCK,
      },
    ].filter((d) => d.value > 0);
  }, [products, donutMode, hasMultiStore, storeComparison, STATUS_COLORS, ABC_COLORS, STORE_SERIES_COLORS]);

  const donutTotalLabel = useMemo(() => {
    if (donutMode === "status") {
      return { main: `${products?.length || 0}`, sub: "Total SKUs" };
    }
    const totalVal = (products || []).reduce(
      (s, p) => s + (p.inventory_value || 0),
      0
    );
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

  // 3. Turns / Health by Category (Horizontal Lollipop / Dot Progress Chart)
  const categoryTurns = useMemo(() => {
    const map = new Map();
    for (const p of products || []) {
      const cat = p.ai_cluster || "Steady Core Staples";
      if (!map.has(cat)) {
        map.set(cat, {
          name: cat,
          count: 0,
          healthyCount: 0,
          criticalCount: 0,
          total14d: 0,
          totalStock: 0,
        });
      }
      const entry = map.get(cat);
      entry.count += 1;
      if (p.status !== "CRITICAL") entry.healthyCount += 1;
      if (p.status === "CRITICAL") entry.criticalCount += 1;
      entry.total14d += p.predicted_14d_demand || 0;
      entry.totalStock += p.current_stock || 0;
    }

    return Array.from(map.values()).map((c) => {
      const healthPct = Math.round(
        (c.healthyCount / Math.max(1, c.count)) * 100
      );
      const annualizedTurns = Number(
        (((c.total14d * 26) / Math.max(1, c.totalStock)) || 0).toFixed(1)
      );
      return {
        ...c,
        healthPct,
        annualizedTurns,
        color:
          c.criticalCount > 0 && healthPct < 60
            ? crimsonAccent
            : healthPct >= 85
            ? tealAccent
            : navyAccent,
      };
    });
  }, [products, crimsonAccent, tealAccent, navyAccent]);

  // 4. Inventory Status / Cover Spread Heatmap Matrix
  const heatmapMatrix = useMemo(() => {
    const cols = [
      { id: "crit", label: "0–5d Critical" },
      { id: "warn", label: "6–10d Low" },
      { id: "opt", label: "11–44d Optimal" },
      { id: "over", label: "45d+ Excess" },
    ];
    const rowBuckets = new Map();
    const useStoreRows = hasMultiStore && activeStoreId === "ALL";

    for (const p of products || []) {
      const rowKey = useStoreRows
        ? p.store_name || p.store_id
        : `Class ${p.abc_class || "B"}`;
      if (!rowBuckets.has(rowKey)) {
        rowBuckets.set(rowKey, {
          rowLabel: rowKey,
          crit: 0,
          warn: 0,
          opt: 0,
          over: 0,
          total: 0,
        });
      }
      const r = rowBuckets.get(rowKey);
      r.total += 1;
      if (p.status === "CRITICAL") r.crit += 1;
      else if (p.is_overstock) r.over += 1;
      else if (p.status === "WARNING") r.warn += 1;
      else r.opt += 1;
    }

    const rows = Array.from(rowBuckets.values());
    const maxCell = Math.max(
      1,
      ...rows.flatMap((r) => [r.crit, r.warn, r.opt, r.over])
    );
    return { cols, rows, maxCell };
  }, [products, hasMultiStore, activeStoreId]);

  // 5. Radar Chart Data
  const { radarData, radarSeries } = useMemo(() => {
    const activeStores = (storeComparison || []).filter(
      (s) => s.total_products > 0
    );
    if (activeStores.length > 1) {
      const maxVal = Math.max(
        ...activeStores.map((s) => s.total_inventory_value || 1),
        1
      );
      const maxDem = Math.max(
        ...activeStores.map((s) => s.total_predicted_14d_demand || 1),
        1
      );
      const axes = [
        { metric: "Stock Health" },
        { metric: "ML Accuracy" },
        { metric: "Velocity" },
        { metric: "Capital Scale" },
        { metric: "Low Excess" },
      ];
      const series = activeStores.slice(0, 4).map((st, idx) => {
        const key = `s_${idx}`;
        const healthyPct = Math.round(
          ((st.total_products - st.critical_count) /
            Math.max(1, st.total_products)) *
            100
        );
        const lowOverstockPct = Math.round(
          ((st.total_products - st.overstock_count) /
            Math.max(1, st.total_products)) *
            100
        );
        axes[0][key] = healthyPct;
        axes[1][key] = Math.round(st.avg_forecast_accuracy_pct || 80);
        axes[2][key] = Math.round(
          ((st.total_predicted_14d_demand || 0) / maxDem) * 100
        );
        axes[3][key] = Math.round(
          ((st.total_inventory_value || 0) / maxVal) * 100
        );
        axes[4][key] = lowOverstockPct;
        return {
          key,
          name: st.name,
          color: STORE_SERIES_COLORS[idx % STORE_SERIES_COLORS.length],
        };
      });
      return { radarData: axes, radarSeries: series };
    }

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
        (items.filter((i) => i.status !== "CRITICAL").length /
          Math.max(1, items.length)) *
          100
      );
      const avgAcc = Math.round(
        items.reduce((s, i) => s + (i.accuracy_pct || 85), 0) /
          Math.max(1, items.length)
      );
      const demSum = items.reduce(
        (s, i) => s + (i.predicted_14d_demand || 0),
        0
      );
      const valSum = items.reduce((s, i) => s + (i.inventory_value || 0), 0);
      const avgTurn = Math.round(
        (items.filter((i) => !i.is_overstock).length /
          Math.max(1, items.length)) *
          100
      );
      axes[0][key] = healthyPct;
      axes[1][key] = avgAcc;
      axes[2][key] = Math.round((demSum / maxDem) * 100);
      axes[3][key] = Math.round((valSum / maxVal) * 100);
      axes[4][key] = avgTurn;
      return {
        key,
        name: cname,
        color: STORE_SERIES_COLORS[idx % STORE_SERIES_COLORS.length],
      };
    });
    return { radarData: axes, radarSeries: series };
  }, [storeComparison, products, STORE_SERIES_COLORS]);

  // 6. Store Movement & SKU Gap Bar Data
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
      }));
  }, [storeComparison]);

  const skuGapBarData = useMemo(() => {
    return [...(products || [])]
      .sort(
        (a, b) =>
          (b.predicted_14d_demand || 0) - (a.predicted_14d_demand || 0)
      )
      .slice(0, 8)
      .map((p) => ({
        name:
          p.product_name.length > 15
            ? `${p.product_name.slice(0, 14)}…`
            : p.product_name,
        fullName: p.product_name,
        storeName: p.store_name,
        stock: p.current_stock,
        rop: Math.round(p.reorder_point || 0),
        demand14d: Math.round(p.predicted_14d_demand || 0),
      }));
  }, [products]);

  // 7. Stacked Area Chart
  const { stackedAreaData, areaSeries } = useMemo(() => {
    const list = products || [];
    if (!list.length) return { stackedAreaData: [], areaSeries: [] };

    const activeStores = (storeComparison || []).filter(
      (s) => s.total_products > 0
    );
    const groupByStore = activeStores.length > 1 && activeStoreId === "ALL";

    const seriesMeta = groupByStore
      ? activeStores.map((st, idx) => ({
          key: st.store_id,
          name: st.name,
          color: STORE_SERIES_COLORS[idx % STORE_SERIES_COLORS.length],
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
          dateMap.set(pt.date, {
            date: pt.date.slice(5),
            fullDate: pt.date,
            kind: "Historical",
          });
        }
        const row = dateMap.get(pt.date);
        row[groupKey] = Number(
          ((row[groupKey] || 0) + (pt.units_sold || 0)).toFixed(1)
        );
      }
      for (const pt of p.forecast_series || []) {
        if (!dateMap.has(pt.date)) {
          dateMap.set(pt.date, {
            date: pt.date.slice(5),
            fullDate: pt.date,
            kind: "14d Forecast",
          });
        }
        const row = dateMap.get(pt.date);
        row[groupKey] = Number(
          ((row[groupKey] || 0) + (pt.predicted_units || 0)).toFixed(1)
        );
      }
    }

    const sorted = Array.from(dateMap.values()).sort((a, b) =>
      a.fullDate.localeCompare(b.fullDate)
    );
    return { stackedAreaData: sorted, areaSeries: seriesMeta };
  }, [products, storeComparison, activeStoreId, ABC_COLORS, STORE_SERIES_COLORS]);

  // 8. Stock Value Distribution Treemap (Slate Navy -> Teal shades)
  const treemapData = useMemo(() => {
    const shades = isDark ? TREEMAP_SLATE_SHADES_DARK : TREEMAP_SLATE_SHADES;
    return [...(products || [])]
      .filter((p) => (p.inventory_value || 0) > 0)
      .sort((a, b) => (b.inventory_value || 0) - (a.inventory_value || 0))
      .slice(0, 28)
      .map((p, idx) => {
        const statusKey = p.is_overstock ? "OVERSTOCK" : p.status || "HEALTHY";
        const tileColor =
          statusKey === "CRITICAL"
            ? "#E11D48"
            : shades[idx % shades.length];
        return {
          name:
            hasMultiStore && activeStoreId === "ALL"
              ? `${p.product_name} (${p.store_name})`
              : p.product_name,
          size: Math.round(p.inventory_value || 1),
          inventory_value: p.inventory_value,
          status: statusKey,
          fill: tileColor,
          product_id: p.product_id,
          store_id: p.store_id,
        };
      });
  }, [products, hasMultiStore, activeStoreId, isDark]);

  if (!products?.length) return null;

  const effectiveBarMode =
    barMode === "stores" && !hasMultiStore ? "sku_gap" : barMode;

  return (
    <BlurFadeUpBlock className="mb-8 space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#64748B] dark:text-slate-400">
            Portfolio Analytics
          </p>
          <h2 className="mt-0.5 text-base font-bold text-[#0F172A] dark:text-white">
            Stock Distribution, Movement &amp; Coverage Matrix
          </h2>
        </div>
      </div>

      {/* Row 1: Store / Site Movement (Bar) + Turns / Health Lollipop + Cover Matrix Heatmap */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* 1. Store / Site Movement Bar Chart */}
        <SpotlightSurface className="p-5">
          <div className="mb-4 flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-white">
                {effectiveBarMode === "stores"
                  ? "Store / Site Movement"
                  : "SKU Stock vs. 14d Demand"}
              </h3>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                {effectiveBarMode === "stores"
                  ? "Inventory status distribution across sites"
                  : "On-hand units vs. AI reorder threshold"}
              </p>
            </div>
            {hasMultiStore && (
              <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-[11px] dark:border-[#1E293B] dark:bg-[#090D16]">
                <button
                  type="button"
                  onClick={() => setBarMode("stores")}
                  className={`rounded-md px-2 py-0.5 font-medium transition ${
                    effectiveBarMode === "stores"
                      ? "bg-white text-[#0F172A] shadow-2xs dark:bg-slate-800 dark:text-white"
                      : "text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  Stores
                </button>
                <button
                  type="button"
                  onClick={() => setBarMode("sku_gap")}
                  className={`rounded-md px-2 py-0.5 font-medium transition ${
                    effectiveBarMode === "sku_gap"
                      ? "bg-white text-[#0F172A] shadow-2xs dark:bg-slate-800 dark:text-white"
                      : "text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  SKUs
                </button>
              </div>
            )}
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {effectiveBarMode === "stores" ? (
                <BarChart
                  data={storeBarData}
                  margin={{ top: 8, right: 8, left: -18, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={gridStroke}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: tickColor }}
                    axisLine={{ stroke: gridStroke }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 10, fill: tickColor }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "rgba(15, 23, 42, 0.94)",
                      border: "none",
                      borderRadius: "10px",
                      color: "#f8fafc",
                      fontSize: "11px",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar
                    dataKey="healthy"
                    name="Available"
                    fill={tealAccent}
                    radius={[3, 3, 0, 0]}
                    animationDuration={650}
                  />
                  <Bar
                    dataKey="warning"
                    name="Low Stock"
                    fill="#64748B"
                    radius={[3, 3, 0, 0]}
                    animationDuration={750}
                  />
                  <Bar
                    dataKey="critical"
                    name="Critical"
                    fill={crimsonAccent}
                    radius={[3, 3, 0, 0]}
                    animationDuration={850}
                  />
                </BarChart>
              ) : (
                <BarChart
                  data={skuGapBarData}
                  margin={{ top: 8, right: 8, left: -18, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={gridStroke}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 9, fill: tickColor }}
                    interval={0}
                    angle={-18}
                    textAnchor="end"
                    height={44}
                    axisLine={{ stroke: gridStroke }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 10, fill: tickColor }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "rgba(15, 23, 42, 0.94)",
                      border: "none",
                      borderRadius: "10px",
                      color: "#f8fafc",
                      fontSize: "11px",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar
                    dataKey="stock"
                    name="Stock"
                    fill={navyAccent}
                    radius={[3, 3, 0, 0]}
                    animationDuration={650}
                  />
                  <Bar
                    dataKey="demand14d"
                    name="14d Forecast"
                    fill={tealAccent}
                    radius={[3, 3, 0, 0]}
                    animationDuration={750}
                  />
                  <Bar
                    dataKey="rop"
                    name="ROP"
                    fill="#64748B"
                    radius={[3, 3, 0, 0]}
                    animationDuration={850}
                  />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </SpotlightSurface>

        {/* 2. Turns / Health by Category (Horizontal Lollipop / Dot Progress Chart) */}
        <SpotlightSurface className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-white">
                Turns &amp; Health by Category
              </h3>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                Cluster stock availability &amp; annualized turns
              </p>
            </div>
            <BarChart2 className="h-4 w-4 text-[#94A3B8] dark:text-slate-500" />
          </div>

          <div className="space-y-4 pt-1">
            {categoryTurns.map((cat, idx) => (
              <div key={cat.name} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="truncate font-medium text-[#0F172A] dark:text-slate-200">
                    {cat.name}
                  </span>
                  <div className="ml-2 flex shrink-0 items-center gap-2 tabular-nums text-[11px]">
                    <span className="text-[#64748B] dark:text-slate-400">
                      {cat.annualizedTurns}x turns
                    </span>
                    <span className="font-bold text-[#0F172A] dark:text-white">
                      {cat.healthPct}%
                    </span>
                  </div>
                </div>

                {/* Lollipop progress track */}
                <div className="relative flex h-3 items-center">
                  <div className="h-1 w-full rounded-full bg-slate-100 dark:bg-slate-800" />
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${cat.healthPct}%` }}
                    transition={{
                      duration: 0.65,
                      delay: idx * 0.07,
                      ease: EDITORIAL_EASE,
                    }}
                    className="absolute left-0 h-1 rounded-full"
                    style={{ backgroundColor: cat.color }}
                  />
                  <motion.div
                    initial={{ left: "0%", scale: 0 }}
                    animate={{
                      left: `calc(${Math.min(97, cat.healthPct)}% - 5px)`,
                      scale: 1,
                    }}
                    transition={{
                      duration: 0.65,
                      delay: idx * 0.07,
                      ease: EDITORIAL_EASE,
                    }}
                    className="absolute h-2.5 w-2.5 rounded-full border-2 border-white shadow-xs dark:border-[#0F172A]"
                    style={{ backgroundColor: cat.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </SpotlightSurface>

        {/* 3. Inventory Status / Cover Spread Heatmap Matrix */}
        <SpotlightSurface className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-white">
                Cover Spread Heatmap
              </h3>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                SKU concentration from critical to excess cover
              </p>
            </div>
            <Grid className="h-4 w-4 text-[#94A3B8] dark:text-slate-500" />
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[260px] space-y-2">
              <div className="grid grid-cols-5 gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                <div className="truncate py-1">Segment</div>
                {heatmapMatrix.cols.map((col) => (
                  <div key={col.id} className="py-1 text-center">
                    {col.label.split(" ")[0]}
                  </div>
                ))}
              </div>

              {heatmapMatrix.rows.map((row, rIdx) => (
                <div
                  key={row.rowLabel}
                  className="grid grid-cols-5 items-center gap-1.5"
                >
                  <div
                    title={row.rowLabel}
                    className="truncate pr-1 text-[11px] font-medium text-[#0F172A] dark:text-slate-200"
                  >
                    {row.rowLabel}
                  </div>
                  {heatmapMatrix.cols.map((col, cIdx) => {
                    const count = row[col.id] || 0;
                    const ratio = count / heatmapMatrix.maxCell;
                    let bg = isDark ? "#111827" : "#F1F5F9";
                    let text = isDark ? "#64748B" : "#64748B";
                    if (count > 0) {
                      if (col.id === "crit") {
                        bg =
                          ratio > 0.5
                            ? "#E11D48"
                            : isDark
                            ? "rgba(225, 29, 72, 0.22)"
                            : "#FFE4E6";
                        text =
                          ratio > 0.5
                            ? "#FFFFFF"
                            : isDark
                            ? "#FDA4AF"
                            : "#E11D48";
                      } else if (col.id === "opt") {
                        bg =
                          ratio > 0.5
                            ? "#0D9488"
                            : isDark
                            ? "rgba(13, 148, 136, 0.24)"
                            : "#CCFBF1";
                        text =
                          ratio > 0.5
                            ? "#FFFFFF"
                            : isDark
                            ? "#5EEAD4"
                            : "#0F766E";
                      } else {
                        bg = isDark
                          ? ratio > 0.65
                            ? "#334155"
                            : ratio > 0.3
                            ? "#1E293B"
                            : "#172033"
                          : ratio > 0.65
                          ? "#0F172A"
                          : ratio > 0.3
                          ? "#475569"
                          : "#CBD5E1";
                        text = isDark
                          ? "#F8FAFC"
                          : ratio > 0.3
                          ? "#FFFFFF"
                          : "#0F172A";
                      }
                    }

                    return (
                      <motion.div
                        key={col.id}
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        whileHover={{ scale: 1.06 }}
                        transition={{
                          duration: 0.22,
                          delay: (rIdx * 4 + cIdx) * 0.025,
                          ease: EDITORIAL_EASE,
                        }}
                        title={`${row.rowLabel} · ${col.label}: ${count} SKUs`}
                        className="flex h-10 items-center justify-center rounded-lg text-xs font-bold tabular-nums transition-shadow hover:shadow-sm"
                        style={{ backgroundColor: bg, color: text }}
                      >
                        {count}
                      </motion.div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </SpotlightSurface>
      </div>

      {/* Row 2: Full-Width Stock Value Distribution Treemap / Stacked Demand / Risk Scatter */}
      <SpotlightSurface className="p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-white">
              {macroChartStyle === "treemap" ? (
                <Grid className="h-4 w-4 text-[#0D9488] dark:text-teal-400" />
              ) : macroChartStyle === "area" ? (
                <Activity className="h-4 w-4 text-[#0D9488] dark:text-teal-400" />
              ) : (
                <ScatterIcon className="h-4 w-4 text-[#0D9488] dark:text-teal-400" />
              )}
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-white">
                {macroChartStyle === "treemap"
                  ? "Stock Value Distribution (Treemap)"
                  : macroChartStyle === "area"
                  ? "Cumulative Demand Trajectory (21d History + 14d Forecast)"
                  : "Risk Quadrant Bubble Matrix"}
              </h3>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                {macroChartStyle === "treemap"
                  ? "Tile area = inventory capital ($) · Slate navy to teal shades (crimson = critical) · Click tile to inspect"
                  : macroChartStyle === "area"
                  ? hasMultiStore && activeStoreId === "ALL"
                    ? "Total daily unit demand stacked across all store locations"
                    : "Total daily unit demand stacked by ABC revenue tiers"
                  : "Days of cover (X) vs. 14d projected revenue (Y) · Click a bubble to inspect"}
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs dark:border-[#1E293B] dark:bg-[#090D16]">
            {[
              { id: "treemap", label: "Value Treemap" },
              { id: "area", label: "Demand Wave" },
              { id: "scatter", label: "Risk Quadrant" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMacroChartStyle(tab.id)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                  macroChartStyle === tab.id
                    ? "bg-white text-[#0F172A] shadow-2xs dark:bg-slate-800 dark:text-white"
                    : "text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-[240px] w-full sm:h-72">
          {macroChartStyle === "treemap" && (
            <ResponsiveContainer width="100%" height="100%">
              <Treemap
                data={treemapData}
                dataKey="size"
                aspectRatio={4 / 3}
                stroke={isDark ? "#0F172A" : "#FFFFFF"}
                isAnimationActive={false}
                content={
                  <EditorialTreemapNode
                    hoveredNode={hoveredTreemapNode}
                    setHoveredNode={setHoveredTreemapNode}
                    borderStroke={isDark ? "#0F172A" : "#FFFFFF"}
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

          {macroChartStyle === "area" && (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={stackedAreaData}
                margin={{ top: 10, right: 8, left: -16, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={gridStroke}
                  vertical={false}
                />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 10, fill: tickColor }}
                  minTickGap={22}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: tickColor }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "rgba(15, 23, 42, 0.94)",
                    backdropFilter: "blur(8px)",
                    border: "none",
                    borderRadius: "10px",
                    color: "#f8fafc",
                    fontSize: "12px",
                    fontVariantNumeric: "tabular-nums",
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
                    fillOpacity={0.28}
                    strokeWidth={2}
                    animationDuration={800}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          )}

          {macroChartStyle === "scatter" && (
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 8, left: -14, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis
                  type="number"
                  dataKey="x"
                  name="Days Cover"
                  domain={[0, 65]}
                  tick={{ fontSize: 10, fill: tickColor }}
                  unit="d"
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                />
                <YAxis
                  type="number"
                  dataKey="y"
                  name="14d Revenue"
                  tick={{ fontSize: 10, fill: tickColor }}
                  tickFormatter={(v) => `$${v}`}
                  axisLine={false}
                  tickLine={false}
                />
                <ZAxis
                  type="number"
                  dataKey="z"
                  range={[60, 400]}
                  name="Stock Value"
                />
                <ReferenceLine
                  x={5}
                  stroke={crimsonAccent}
                  strokeDasharray="4 4"
                  label={{
                    value: "5d Critical",
                    position: "insideTopRight",
                    fill: crimsonAccent,
                    fontSize: 10,
                  }}
                />
                <ReferenceLine
                  x={45}
                  stroke={tickColor}
                  strokeDasharray="4 4"
                  label={{
                    value: "45d Overstock",
                    position: "insideTopLeft",
                    fill: tickColor,
                    fontSize: 10,
                  }}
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
                          `Days Cover: ${
                            d.rawDays >= 999 ? "999+" : `${d.rawDays}d`
                          }`,
                          `14d Revenue Est: ${formatCurrency(d.y)}`,
                          `Inventory Value: ${formatCurrency(d.z)} (${
                            d.current_stock
                          } units)`,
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
                      fillOpacity={0.84}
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
          )}
        </div>
      </SpotlightSurface>

      {/* Row 3: Portfolio Distribution Donut + Multi-Axis Performance Radar */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SpotlightSurface className="p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-white">
                <PieChartIcon className="h-4 w-4 text-[#0D9488] dark:text-teal-400" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#0F172A] dark:text-white">
                  Portfolio Capital Mix
                </h3>
                <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                  Breakdown by status, ABC value, or store share
                </p>
              </div>
            </div>
            <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-[11px] dark:border-[#1E293B] dark:bg-[#090D16]">
              <button
                type="button"
                onClick={() => setDonutMode("status")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  donutMode === "status"
                    ? "bg-white text-[#0F172A] shadow-2xs dark:bg-slate-800 dark:text-white"
                    : "text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                Status
              </button>
              <button
                type="button"
                onClick={() => setDonutMode("abc")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  donutMode === "abc"
                    ? "bg-white text-[#0F172A] shadow-2xs dark:bg-slate-800 dark:text-white"
                    : "text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white"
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
                      ? "bg-white text-[#0F172A] shadow-2xs dark:bg-slate-800 dark:text-white"
                      : "text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white"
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
                    outerRadius={84}
                    paddingAngle={3}
                    animationDuration={750}
                  >
                    {donutData.map((entry, idx) => (
                      <Cell
                        key={idx}
                        fill={entry.color}
                        stroke={isDark ? "#0F172A" : "#FFFFFF"}
                        strokeWidth={2}
                      />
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
                <span className="text-sm font-bold tabular-nums text-[#0F172A] dark:text-white">
                  {donutTotalLabel.main}
                </span>
                <span className="text-[10px] font-medium uppercase tracking-wider text-[#94A3B8] dark:text-slate-400">
                  {donutTotalLabel.sub}
                </span>
              </div>
            </div>

            <div className="space-y-2 sm:col-span-2">
              {donutData.map((item) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs dark:border-[#1E293B] dark:bg-[#090D16]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate font-medium text-[#475569] dark:text-slate-300">
                      {item.name}
                    </span>
                  </div>
                  <span className="ml-2 shrink-0 font-bold tabular-nums text-[#0F172A] dark:text-white">
                    {donutMode === "status"
                      ? `${item.value} SKUs`
                      : formatCurrency(item.value)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </SpotlightSurface>

        <SpotlightSurface className="p-5">
          <div className="mb-3 flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-white">
              <Compass className="h-4 w-4 text-[#0D9488] dark:text-teal-400" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-white">
                {hasMultiStore
                  ? "Multi-Store Performance Radar"
                  : "AI Cluster Profile Radar"}
              </h3>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                Normalized 0–100 benchmark across 5 operational KPIs
              </p>
            </div>
          </div>

          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} cx="50%" cy="50%" outerRadius="68%">
                <PolarGrid stroke={gridStroke} />
                <PolarAngleAxis
                  dataKey="metric"
                  tick={{ fontSize: 10, fill: tickColor, fontWeight: 500 }}
                />
                <PolarRadiusAxis
                  angle={30}
                  domain={[0, 100]}
                  tick={{ fontSize: 9, fill: "#94A3B8" }}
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
                {radarSeries.map((s) => (
                  <Radar
                    key={s.key}
                    name={s.name}
                    dataKey={s.key}
                    stroke={s.color}
                    fill={s.color}
                    fillOpacity={0.14}
                    strokeWidth={2}
                    animationDuration={750}
                  />
                ))}
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </SpotlightSurface>
      </div>
    </BlurFadeUpBlock>
  );
}
