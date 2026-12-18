import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Award,
  Layers,
  Maximize2,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Tag,
  Users,
  X,
  Zap,
} from "lucide-react";
import { useTheme } from "../context/ThemeContext";
import {
  formatCurrency,
  formatModelName,
  formatNumber,
  getClusterBadgeClasses,
  getStatusBadgeClasses,
  getStatusDisplayLabel,
} from "../utils/formatters";
import {
  AnimatedCountUp,
  BlurFadeUpBlock,
  EDITORIAL_EASE,
  LowStockPulseDot,
  SpotlightSurface,
  TactileButton,
} from "./MotionPrimitives";

function SimulatorControls({
  trafficBoostPct,
  setTrafficBoostPct,
  promoDiscountPct,
  setPromoDiscountPct,
  isSimulating,
  selectedProduct,
  simulationMetrics,
  onReset,
}) {
  return (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-white">
              <Sliders className="h-4 w-4 text-[#0D9488] dark:text-teal-400" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-white">
                &ldquo;What-If&rdquo; Promo Simulator
              </h3>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                Test traffic surges &amp; markdowns live
              </p>
            </div>
          </div>
          {isSimulating && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#64748B] transition hover:bg-slate-100 hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>

        <div className="mt-5 space-y-5">
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-medium text-[#475569] dark:text-slate-300">
                <Users className="h-3.5 w-3.5 text-[#0F172A] dark:text-slate-200" />
                Expected Traffic Boost
              </span>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold tabular-nums text-[#0F172A] dark:bg-slate-800 dark:text-white">
                {trafficBoostPct > 0 ? `+${trafficBoostPct}%` : `${trafficBoostPct}%`}
              </span>
            </div>
            <input
              type="range"
              min={-20}
              max={100}
              step={5}
              value={trafficBoostPct}
              onChange={(e) => setTrafficBoostPct(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
            <div className="mt-1 flex justify-between text-[10px] tabular-nums text-[#94A3B8] dark:text-slate-500">
              <span>-20% Slow</span>
              <span>0% Base</span>
              <span>+100% Holiday</span>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-medium text-[#475569] dark:text-slate-300">
                <Tag className="h-3.5 w-3.5 text-[#0D9488] dark:text-teal-400" />
                Promotional Discount
              </span>
              <span className="rounded-md bg-teal-50 px-2 py-0.5 font-semibold tabular-nums text-[#0D9488] dark:bg-teal-500/15 dark:text-teal-300">
                {promoDiscountPct}% OFF
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={50}
              step={5}
              value={promoDiscountPct}
              onChange={(e) => setPromoDiscountPct(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
            <div className="mt-1 flex justify-between text-[10px] tabular-nums text-[#94A3B8] dark:text-slate-500">
              <span>0% Full Price</span>
              <span>25% Promo</span>
              <span>50% Clearance</span>
            </div>
          </div>
        </div>
      </div>

      {simulationMetrics && (
        <div className="mt-5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#1E293B] dark:bg-[#090D16]">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#64748B] dark:text-slate-400">
              Simulated 14-Day Impact
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors duration-200 ${getStatusBadgeClasses(
                simulationMetrics.simStatus
              )}`}
            >
              {simulationMetrics.simStatus}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
            <div>
              <p className="text-[#64748B] dark:text-slate-400">14d Demand</p>
              <p className="mt-0.5 font-bold text-[#0F172A] dark:text-white">
                {formatNumber(simulationMetrics.sim14d, 1)} units
              </p>
              <p className="text-[10px] text-[#94A3B8] dark:text-slate-500">
                Base: {formatNumber(selectedProduct.predicted_14d_demand, 1)}
              </p>
            </div>
            <div>
              <p className="text-[#64748B] dark:text-slate-400">Days Until Stockout</p>
              <p
                className={`mt-0.5 font-bold ${
                  simulationMetrics.simDaysLeft <= 5
                    ? "text-[#E11D48] dark:text-rose-400"
                    : "text-[#0F172A] dark:text-white"
                }`}
              >
                {simulationMetrics.simDaysLeft >= 999
                  ? "999+"
                  : `${simulationMetrics.simDaysLeft} days`}
              </p>
              <p className="text-[10px] text-[#94A3B8] dark:text-slate-500">
                Base:{" "}
                {selectedProduct.days_until_stockout >= 999
                  ? "999+"
                  : `${selectedProduct.days_until_stockout}d`}
              </p>
            </div>
            <div>
              <p className="text-[#64748B] dark:text-slate-400">Promo Unit Price</p>
              <p className="mt-0.5 font-bold text-[#0F172A] dark:text-white">
                {formatCurrency(simulationMetrics.effectivePrice)}
              </p>
            </div>
            <div>
              <p className="text-[#64748B] dark:text-slate-400">Est. 14d Revenue</p>
              <p className="mt-0.5 font-bold text-[#0D9488] dark:text-teal-400">
                <AnimatedCountUp
                  value={simulationMetrics.projectedRevenue}
                  format="currency"
                  decimals={2}
                  duration={320}
                />
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ForecastAndSimulator({
  products,
  selectedProductKey,
  onSelectProduct,
}) {
  const { isDark } = useTheme();
  const [trafficBoostPct, setTrafficBoostPct] = useState(0);
  const [promoDiscountPct, setPromoDiscountPct] = useState(0);
  const [historyWindow, setHistoryWindow] = useState(30);
  const [chartStyle, setChartStyle] = useState("area");
  const [showConfidence, setShowConfidence] = useState(true);
  const [simulatorModalOpen, setSimulatorModalOpen] = useState(false);

  const selectedProduct = useMemo(() => {
    if (!products?.length) return null;
    return (
      products.find(
        (p) =>
          `${p.store_id || "default"}::${p.product_id}` === selectedProductKey ||
          p.product_id === selectedProductKey
      ) || products[0]
    );
  }, [products, selectedProductKey]);

  const isSimulating = trafficBoostPct !== 0 || promoDiscountPct !== 0;

  const demandMultiplier = useMemo(() => {
    const trafficFactor = 1 + trafficBoostPct / 100;
    const promoLiftFactor = 1 + (promoDiscountPct / 100) * 1.4;
    return Math.max(0.1, trafficFactor * promoLiftFactor);
  }, [trafficBoostPct, promoDiscountPct]);

  const chartData = useMemo(() => {
    if (!selectedProduct) return [];

    const hist = selectedProduct.historical_series || [];
    const slicedHist =
      historyWindow === 60 ? hist : hist.slice(-Math.min(hist.length, 30));

    const histRows = slicedHist.map((point, idx) => {
      const isLastHist = idx === slicedHist.length - 1;
      return {
        date: point.date.slice(5),
        fullDate: point.date,
        historical: point.units_sold,
        isAnomaly: Boolean(point.is_anomaly),
        anomalyType: point.anomaly_type,
        expectedUnits: point.expected_units,
        baselineForecast: isLastHist ? point.units_sold : null,
        confidenceRange: isLastHist ? [point.units_sold, point.units_sold] : null,
        simulatedForecast:
          isSimulating && isLastHist ? point.units_sold : null,
      };
    });

    const forecastRows = (selectedProduct.forecast_series || []).map((pt) => {
      const simVal = Number((pt.predicted_units * demandMultiplier).toFixed(2));
      return {
        date: pt.date.slice(5),
        fullDate: pt.date,
        historical: null,
        baselineForecast: pt.predicted_units,
        confidenceRange: [pt.lower_bound, pt.upper_bound],
        simulatedForecast: isSimulating ? simVal : null,
        lowerBound: pt.lower_bound,
        upperBound: pt.upper_bound,
      };
    });

    return [...histRows, ...forecastRows];
  }, [selectedProduct, historyWindow, demandMultiplier, isSimulating]);

  const visibleAnomalies = useMemo(
    () => chartData.filter((d) => d.isAnomaly && d.historical !== null),
    [chartData]
  );

  const simulationMetrics = useMemo(() => {
    if (!selectedProduct) return null;
    const base14d = selectedProduct.predicted_14d_demand || 0;
    const sim14d = Number((base14d * demandMultiplier).toFixed(1));
    const simDaily = Number((sim14d / 14).toFixed(2));
    const simDaysLeft =
      simDaily > 0.01
        ? Number((selectedProduct.current_stock / simDaily).toFixed(1))
        : 999;

    const simStatus =
      simDaysLeft <= 5 ? "CRITICAL" : simDaysLeft <= 10 ? "WARNING" : "HEALTHY";

    const effectivePrice = Number(
      (selectedProduct.price * (1 - promoDiscountPct / 100)).toFixed(2)
    );
    const sellableUnits = Math.min(sim14d, selectedProduct.current_stock);
    const projectedRevenue = Number((sellableUnits * effectivePrice).toFixed(2));

    return {
      sim14d,
      simDaily,
      simDaysLeft,
      simStatus,
      effectivePrice,
      projectedRevenue,
    };
  }, [selectedProduct, demandMultiplier, promoDiscountPct]);

  if (!selectedProduct) return null;

  const splitDate =
    selectedProduct.historical_series?.[
      selectedProduct.historical_series.length - 1
    ]?.date?.slice(5);

  const activeKey = `${selectedProduct.store_id || "default"}::${selectedProduct.product_id}`;
  const gridStroke = isDark ? "#1E293B" : "#E2E8F0";
  const tickColor = isDark ? "#94A3B8" : "#64748B";
  const histColor = isDark ? "#CBD5E1" : "#0F172A";
  const forecastColor = isDark ? "#2DD4BF" : "#0D9488";
  const simColor = isDark ? "#F8FAFC" : "#1E293B";

  return (
    <BlurFadeUpBlock className="mb-7">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left 2/3: Interactive Demand Forecast Curve */}
        <SpotlightSurface className="p-5 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-[#0F172A] dark:text-white">
                  14-Day Demand Forecast Curve
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getStatusBadgeClasses(
                    selectedProduct.is_overstock
                      ? "OVERSTOCK"
                      : selectedProduct.status
                  )}`}
                >
                  {selectedProduct.status === "CRITICAL" && <LowStockPulseDot />}
                  {getStatusDisplayLabel(selectedProduct)}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#0F172A] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-slate-100">
                  <ShieldCheck className="h-3 w-3 text-[#0D9488] dark:text-teal-400" />
                  {selectedProduct.accuracy_pct || 85}% Accuracy
                </span>
                {selectedProduct.ai_cluster && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${getClusterBadgeClasses(
                      selectedProduct.ai_cluster
                    )}`}
                  >
                    <Layers className="h-3 w-3" />
                    {selectedProduct.abc_xyz_label} · {selectedProduct.ai_cluster}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-xs tabular-nums text-[#64748B] dark:text-slate-400">
                Model:{" "}
                <strong className="text-[#0F172A] dark:text-white">
                  {formatModelName(selectedProduct.model_used)}
                </strong>{" "}
                · Stock:{" "}
                <strong className="text-[#0F172A] dark:text-white">
                  {selectedProduct.current_stock} units
                </strong>{" "}
                · AI Buffer:{" "}
                <strong className="text-[#0F172A] dark:text-white">
                  {selectedProduct.ai_safety_stock_pct || 20}%
                </strong>{" "}
                (ROP: <strong>{selectedProduct.reorder_point}</strong>)
              </p>
            </div>

            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <select
                value={activeKey}
                onChange={(e) => onSelectProduct(e.target.value)}
                className="min-h-[36px] w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F172A] focus:border-[#0F172A] focus:outline-none dark:border-[#1E293B] dark:bg-[#090D16] dark:text-slate-100 dark:focus:border-teal-400 sm:max-w-[230px]"
              >
                {products.map((p) => {
                  const key = `${p.store_id || "default"}::${p.product_id}`;
                  return (
                    <option key={key} value={key}>
                      {p.store_name ? `[${p.store_name}] ` : ""}
                      {p.product_id} — {p.product_name}
                    </option>
                  );
                })}
              </select>

              <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs dark:border-[#1E293B] dark:bg-[#090D16]">
                {[
                  { id: "area", label: "Area" },
                  { id: "bar", label: "Bars" },
                ].map((style) => (
                  <button
                    key={style.id}
                    type="button"
                    onClick={() => setChartStyle(style.id)}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      chartStyle === style.id
                        ? "bg-white text-[#0F172A] shadow-2xs dark:bg-slate-800 dark:text-white"
                        : "text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white"
                    }`}
                  >
                    {style.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowConfidence((v) => !v)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                  showConfidence
                    ? "border-teal-200 bg-teal-50/70 text-[#0D9488] dark:border-teal-500/30 dark:bg-teal-500/15 dark:text-teal-300"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-slate-400"
                }`}
              >
                CI Band
              </button>

              <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs dark:border-[#1E293B] dark:bg-[#090D16]">
                {[30, 60].map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setHistoryWindow(days)}
                    className={`rounded-md px-2.5 py-1 font-medium tabular-nums transition ${
                      historyWindow === days
                        ? "bg-white text-[#0F172A] shadow-2xs dark:bg-slate-800 dark:text-white"
                        : "text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white"
                    }`}
                  >
                    {days}d
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="h-[240px] w-full sm:h-80">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                key={`${activeKey}-${chartStyle}-${historyWindow}-${isDark}`}
                data={chartData}
                margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="histGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={histColor} stopOpacity={isDark ? 0.2 : 0.14} />
                    <stop offset="95%" stopColor={histColor} stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={gridStroke}
                  vertical={false}
                />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 10, fill: tickColor }}
                  tickMargin={8}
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
                    border: "1px solid rgba(255,255,255,0.1)",
                    borderRadius: "10px",
                    color: "#f8fafc",
                    fontSize: "12px",
                    fontVariantNumeric: "tabular-nums",
                  }}
                  labelFormatter={(label, payload) => {
                    const row = payload?.[0]?.payload;
                    if (!row) return label;
                    return row.isAnomaly
                      ? `${row.fullDate} · ${row.anomalyType} Anomaly (Expected ~${row.expectedUnits})`
                      : row.fullDate;
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px", paddingTop: "8px" }} />

                {splitDate && (
                  <ReferenceLine
                    x={splitDate}
                    stroke="#94A3B8"
                    strokeDasharray="4 4"
                    label={{
                      value: "Forecast Start",
                      position: "insideTopRight",
                      fill: tickColor,
                      fontSize: 10,
                    }}
                  />
                )}

                {chartStyle === "area" ? (
                  <Area
                    type="monotone"
                    dataKey="historical"
                    name="Historical Sales"
                    stroke={histColor}
                    strokeWidth={2}
                    fill="url(#histGrad)"
                    connectNulls={false}
                    animationDuration={800}
                    animationEasing="ease-out"
                  />
                ) : (
                  <Bar
                    dataKey="historical"
                    name="Historical Sales"
                    fill={isDark ? "#64748B" : "#475569"}
                    fillOpacity={0.8}
                    radius={[3, 3, 0, 0]}
                    animationDuration={650}
                  />
                )}

                {showConfidence && (
                  <Area
                    type="monotone"
                    dataKey="confidenceRange"
                    name="AI Confidence Band"
                    stroke="none"
                    fill={forecastColor}
                    fillOpacity={0.14}
                    connectNulls={false}
                    animationDuration={750}
                  />
                )}

                {chartStyle === "bar" && (
                  <Bar
                    dataKey="baselineForecast"
                    name="Predicted Daily Bar"
                    fill={forecastColor}
                    fillOpacity={0.65}
                    radius={[3, 3, 0, 0]}
                    animationDuration={700}
                  />
                )}

                <Line
                  type="monotone"
                  dataKey="baselineForecast"
                  name="ML Forecast (14d)"
                  stroke={forecastColor}
                  strokeWidth={2.5}
                  strokeDasharray="5 4"
                  dot={{ r: 2.5, fill: forecastColor, strokeWidth: 0 }}
                  connectNulls={false}
                  animationDuration={900}
                  animationEasing="ease-out"
                />

                {isSimulating && (
                  <Line
                    type="monotone"
                    dataKey="simulatedForecast"
                    name="What-If Simulated"
                    stroke={simColor}
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: simColor }}
                    connectNulls={false}
                    animationDuration={450}
                  />
                )}

                {visibleAnomalies.map((pt) => (
                  <ReferenceDot
                    key={pt.fullDate}
                    x={pt.date}
                    y={pt.historical}
                    r={5}
                    fill={pt.anomalyType === "SPIKE" ? "#E11D48" : "#64748B"}
                    stroke={isDark ? "#0F172A" : "#ffffff"}
                    strokeWidth={2}
                  />
                ))}
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {/* ML Tournament Scoreboard & Anomaly Pills */}
          <div className="mt-4 flex flex-col gap-3 border-t border-[#E2E8F0] pt-3.5 dark:border-[#1E293B]">
            {selectedProduct.model_comparison?.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                    <Award className="h-3.5 w-3.5 text-[#0D9488] dark:text-teal-400" />
                    ML Backtest Tournament:
                  </span>
                  {selectedProduct.model_comparison.map((m) => (
                    <span
                      key={m.model}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium tabular-nums ${
                        m.is_winner
                          ? "bg-teal-50/80 font-semibold text-[#0D9488] ring-1 ring-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:ring-teal-500/30"
                          : "bg-[#F8FAFC] text-[#475569] ring-1 ring-[#E2E8F0] dark:bg-[#090D16] dark:text-slate-400 dark:ring-[#1E293B]"
                      }`}
                    >
                      {m.is_winner && (
                        <Sparkles className="h-3 w-3 text-[#0D9488] dark:text-teal-400" />
                      )}
                      {formatModelName(m.model)} · {m.accuracy_pct}% (MAE {m.mae})
                    </span>
                  ))}
                </div>

                <div className="h-24 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1.5 dark:border-[#1E293B] dark:bg-[#090D16]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={selectedProduct.model_comparison.map((m) => ({
                        name: formatModelName(m.model),
                        accuracy: m.accuracy_pct,
                        mae: m.mae,
                        isWinner: m.is_winner,
                      }))}
                      layout="vertical"
                      margin={{ top: 2, right: 14, left: 4, bottom: 2 }}
                    >
                      <XAxis type="number" domain={[0, 100]} hide />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={106}
                        tick={{ fontSize: 10, fill: tickColor }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        formatter={(value) => [`${value}%`, "Backtest Accuracy"]}
                        contentStyle={{
                          backgroundColor: "rgba(15, 23, 42, 0.94)",
                          border: "none",
                          borderRadius: "8px",
                          color: "#f8fafc",
                          fontSize: "11px",
                          fontVariantNumeric: "tabular-nums",
                        }}
                      />
                      <Bar
                        dataKey="accuracy"
                        radius={[0, 4, 4, 0]}
                        barSize={10}
                        animationDuration={650}
                      >
                        {selectedProduct.model_comparison.map((m, idx) => (
                          <Cell
                            key={idx}
                            fill={
                              m.is_winner
                                ? forecastColor
                                : isDark
                                ? "#334155"
                                : "#CBD5E1"
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {selectedProduct.anomalies?.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#E11D48] dark:text-rose-400">
                  <Zap className="h-3.5 w-3.5" />
                  Anomalies:
                </span>
                {selectedProduct.anomalies.map((anom) => (
                  <span
                    key={anom.date}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium tabular-nums ${
                      anom.type === "SPIKE"
                        ? "bg-rose-50 text-[#E11D48] ring-1 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-400 dark:ring-rose-500/30"
                        : "bg-slate-100 text-[#475569] ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700"
                    }`}
                  >
                    {anom.date.slice(5)}: {anom.units_sold} sold (
                    {anom.deviation_pct > 0
                      ? `+${anom.deviation_pct}%`
                      : `${anom.deviation_pct}%`}
                    )
                  </span>
                ))}
              </div>
            )}
          </div>
        </SpotlightSurface>

        {/* Right 1/3: What-If Demand & Promo Simulator */}
        <SpotlightSurface className="relative flex flex-col justify-between p-5">
          <div className="mb-1 flex justify-end">
            <TactileButton
              onClick={() => setSimulatorModalOpen(true)}
              title="Open Expanded Simulator Modal"
              className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-[10px] font-semibold text-[#475569] transition hover:border-slate-300 hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-white"
            >
              <Maximize2 className="h-3 w-3" />
              Expand
            </TactileButton>
          </div>
          <SimulatorControls
            trafficBoostPct={trafficBoostPct}
            setTrafficBoostPct={setTrafficBoostPct}
            promoDiscountPct={promoDiscountPct}
            setPromoDiscountPct={setPromoDiscountPct}
            isSimulating={isSimulating}
            selectedProduct={selectedProduct}
            simulationMetrics={simulationMetrics}
            onReset={() => {
              setTrafficBoostPct(0);
              setPromoDiscountPct(0);
            }}
          />
        </SpotlightSurface>
      </div>

      {/* Expandable What-If Promo Simulator Modal */}
      <AnimatePresence>
        {simulatorModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-[#0F172A]/40 p-0 backdrop-blur-sm dark:bg-black/60 sm:items-center sm:p-4"
            onClick={() => setSimulatorModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 16 }}
              transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[88vh] w-full overflow-y-auto rounded-t-2xl border border-[#E2E8F0] bg-white p-5 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A] sm:max-w-lg sm:rounded-2xl sm:p-6"
            >
              <div className="mb-4 flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-[#1E293B]">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#64748B] dark:text-slate-400">
                    Scenario Modeling
                  </p>
                  <p className="text-sm font-bold text-[#0F172A] dark:text-white">
                    {selectedProduct.product_name} ({selectedProduct.product_id})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSimulatorModalOpen(false)}
                  className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <SimulatorControls
                trafficBoostPct={trafficBoostPct}
                setTrafficBoostPct={setTrafficBoostPct}
                promoDiscountPct={promoDiscountPct}
                setPromoDiscountPct={setPromoDiscountPct}
                isSimulating={isSimulating}
                selectedProduct={selectedProduct}
                simulationMetrics={simulationMetrics}
                onReset={() => {
                  setTrafficBoostPct(0);
                  setPromoDiscountPct(0);
                }}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </BlurFadeUpBlock>
  );
}
