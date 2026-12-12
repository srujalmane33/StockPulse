import { useMemo, useState } from "react";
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
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Tag,
  Users,
  Zap,
} from "lucide-react";
import {
  formatCurrency,
  formatModelName,
  formatNumber,
  getClusterBadgeClasses,
  getStatusBadgeClasses,
} from "../utils/formatters";

export default function ForecastAndSimulator({
  products,
  selectedProductKey,
  onSelectProduct,
}) {
  const [trafficBoostPct, setTrafficBoostPct] = useState(0);
  const [promoDiscountPct, setPromoDiscountPct] = useState(0);
  const [historyWindow, setHistoryWindow] = useState(30);
  const [chartStyle, setChartStyle] = useState("area");
  const [showConfidence, setShowConfidence] = useState(true);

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

  return (
    <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
      {/* Left 2/3: Interactive Demand Forecast Chart + ML Tournament */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                14-Day Demand Forecast Curve
              </h2>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${getStatusBadgeClasses(
                  selectedProduct.status
                )}`}
              >
                {selectedProduct.status}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
                <ShieldCheck className="h-3 w-3" />
                {selectedProduct.accuracy_pct || 85}% Accuracy
              </span>
              {selectedProduct.ai_cluster && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getClusterBadgeClasses(
                    selectedProduct.ai_cluster
                  )}`}
                >
                  <Layers className="h-3 w-3" />
                  {selectedProduct.abc_xyz_label} · {selectedProduct.ai_cluster}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              Winner:{" "}
              <strong className="text-indigo-700">
                {formatModelName(selectedProduct.model_used)}
              </strong>{" "}
              · Stock:{" "}
              <strong className="text-slate-800">
                {selectedProduct.current_stock} units
              </strong>{" "}
              · AI Safety Buffer:{" "}
              <strong className="text-slate-800">
                {selectedProduct.ai_safety_stock_pct || 20}%
              </strong>{" "}
              (ROP: <strong>{selectedProduct.reorder_point}</strong>)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={`${selectedProduct.store_id || "default"}::${selectedProduct.product_id}`}
              onChange={(e) => onSelectProduct(e.target.value)}
              className="max-w-[235px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
            >
              {products.map((p) => {
                const key = `${p.store_id || "default"}::${p.product_id}`;
                return (
                  <option key={key} value={key}>
                    {p.store_name ? `[${p.store_name}] ` : ""}
                    {p.product_id} — {p.product_name} ({p.status})
                  </option>
                );
              })}
            </select>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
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
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-700"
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
                  ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                  : "border-slate-200 bg-slate-50 text-slate-500"
              }`}
            >
              CI Band
            </button>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              {[30, 60].map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setHistoryWindow(days)}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    historyWindow === days
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {days}d
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="h-72 w-full sm:h-80">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chartData}
              margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
            >
              <defs>
                <linearGradient id="histGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#64748b" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#64748b" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 11, fill: "#64748b" }}
                tickMargin={8}
                minTickGap={18}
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
                labelFormatter={(label, payload) => {
                  const row = payload?.[0]?.payload;
                  if (!row) return label;
                  return row.isAnomaly
                    ? `${row.fullDate} · AI ${row.anomalyType} Anomaly (Expected ~${row.expectedUnits})`
                    : row.fullDate;
                }}
              />
              <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />

              {splitDate && (
                <ReferenceLine
                  x={splitDate}
                  stroke="#94a3b8"
                  strokeDasharray="4 4"
                  label={{
                    value: "Forecast Start",
                    position: "insideTopRight",
                    fill: "#64748b",
                    fontSize: 10,
                  }}
                />
              )}

              {chartStyle === "area" ? (
                <Area
                  type="monotone"
                  dataKey="historical"
                  name="Historical Sales"
                  stroke="#475569"
                  strokeWidth={2}
                  fill="url(#histGrad)"
                  connectNulls={false}
                />
              ) : (
                <Bar
                  dataKey="historical"
                  name="Historical Sales"
                  fill="#64748b"
                  fillOpacity={0.75}
                  radius={[3, 3, 0, 0]}
                />
              )}

              {showConfidence && (
                <Area
                  type="monotone"
                  dataKey="confidenceRange"
                  name="AI Confidence Band"
                  stroke="none"
                  fill="#6366f1"
                  fillOpacity={0.14}
                  connectNulls={false}
                />
              )}

              {chartStyle === "bar" && (
                <Bar
                  dataKey="baselineForecast"
                  name="Predicted Daily Bar"
                  fill="#818cf8"
                  fillOpacity={0.65}
                  radius={[3, 3, 0, 0]}
                />
              )}

              <Line
                type="monotone"
                dataKey="baselineForecast"
                name="ML Forecast (14d)"
                stroke="#4f46e5"
                strokeWidth={2.5}
                strokeDasharray="6 4"
                dot={{ r: 2.5, fill: "#4f46e5" }}
                connectNulls={false}
              />

              {isSimulating && (
                <Line
                  type="monotone"
                  dataKey="simulatedForecast"
                  name="What-If Simulated"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: "#10b981" }}
                  connectNulls={false}
                />
              )}

              {visibleAnomalies.map((pt) => (
                <ReferenceDot
                  key={pt.fullDate}
                  x={pt.date}
                  y={pt.historical}
                  r={5}
                  fill={pt.anomalyType === "SPIKE" ? "#e11d48" : "#d97706"}
                  stroke="#ffffff"
                  strokeWidth={2}
                />
              ))}
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* ML Tournament Scoreboard & Anomaly Pills */}
        <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-3.5">
          {selectedProduct.model_comparison?.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <Award className="h-3.5 w-3.5 text-indigo-600" />
                  ML Backtest Tournament:
                </span>
                {selectedProduct.model_comparison.map((m) => (
                  <span
                    key={m.model}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                      m.is_winner
                        ? "bg-indigo-50 font-semibold text-indigo-700 ring-1 ring-indigo-600/25"
                        : "bg-slate-50 text-slate-600 ring-1 ring-slate-200"
                    }`}
                  >
                    {m.is_winner && <Sparkles className="h-3 w-3 text-indigo-600" />}
                    {formatModelName(m.model)} · {m.accuracy_pct}% (MAE {m.mae})
                  </span>
                ))}
              </div>

              <div className="h-24 w-full rounded-xl bg-slate-50/70 px-2 py-1.5">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={selectedProduct.model_comparison.map((m) => ({
                      name: formatModelName(m.model),
                      accuracy: m.accuracy_pct,
                      mae: m.mae,
                      isWinner: m.is_winner,
                    }))}
                    layout="vertical"
                    margin={{ top: 2, right: 24, left: 16, bottom: 2 }}
                  >
                    <XAxis type="number" domain={[0, 100]} hide />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={135}
                      tick={{ fontSize: 10, fill: "#475569" }}
                    />
                    <Tooltip
                      formatter={(value) => [`${value}%`, "Backtest Accuracy"]}
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        border: "none",
                        borderRadius: "8px",
                        color: "#f8fafc",
                        fontSize: "11px",
                      }}
                    />
                    <Bar dataKey="accuracy" radius={[0, 4, 4, 0]} barSize={11}>
                      {selectedProduct.model_comparison.map((m, idx) => (
                        <Cell
                          key={idx}
                          fill={m.is_winner ? "#4f46e5" : "#cbd5e1"}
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
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-rose-600">
                <Zap className="h-3.5 w-3.5" />
                IsolationForest Anomalies:
              </span>
              {selectedProduct.anomalies.map((anom) => (
                <span
                  key={anom.date}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                    anom.type === "SPIKE"
                      ? "bg-rose-50 text-rose-700 ring-1 ring-rose-600/20"
                      : "bg-amber-50 text-amber-700 ring-1 ring-amber-600/20"
                  }`}
                >
                  {anom.date.slice(5)}: {anom.units_sold} sold (
                  {anom.deviation_pct > 0 ? `+${anom.deviation_pct}%` : `${anom.deviation_pct}%`})
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right 1/3: What-If Demand & Promo Simulator */}
      <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Sliders className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  &ldquo;What-If&rdquo; Promo Simulator
                </h3>
                <p className="text-[11px] text-slate-500">
                  Test traffic surges &amp; discounts live
                </p>
              </div>
            </div>
            {isSimulating && (
              <button
                type="button"
                onClick={() => {
                  setTrafficBoostPct(0);
                  setPromoDiscountPct(0);
                }}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>

          <div className="mt-5 space-y-5">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-medium text-slate-700">
                  <Users className="h-3.5 w-3.5 text-indigo-500" />
                  Expected Traffic Boost
                </span>
                <span className="rounded bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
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
              <div className="mt-1 flex justify-between text-[10px] text-slate-400">
                <span>-20% Slow</span>
                <span>0% Base</span>
                <span>+100% Holiday</span>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-medium text-slate-700">
                  <Tag className="h-3.5 w-3.5 text-emerald-600" />
                  Promotional Discount
                </span>
                <span className="rounded bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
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
              <div className="mt-1 flex justify-between text-[10px] text-slate-400">
                <span>0% Full Price</span>
                <span>25% Promo</span>
                <span>50% Clearance</span>
              </div>
            </div>
          </div>
        </div>

        {simulationMetrics && (
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Simulated 14-Day Impact
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${getStatusBadgeClasses(
                  simulationMetrics.simStatus
                )}`}
              >
                {simulationMetrics.simStatus}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-slate-500">14d Demand</p>
                <p className="mt-0.5 font-bold text-slate-900">
                  {formatNumber(simulationMetrics.sim14d, 1)} units
                </p>
                <p className="text-[10px] text-slate-400">
                  Base: {formatNumber(selectedProduct.predicted_14d_demand, 1)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Days Until Stockout</p>
                <p className="mt-0.5 font-bold text-slate-900">
                  {simulationMetrics.simDaysLeft >= 999
                    ? "999+"
                    : `${simulationMetrics.simDaysLeft} days`}
                </p>
                <p className="text-[10px] text-slate-400">
                  Base:{" "}
                  {selectedProduct.days_until_stockout >= 999
                    ? "999+"
                    : `${selectedProduct.days_until_stockout}d`}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Promo Unit Price</p>
                <p className="mt-0.5 font-bold text-slate-900">
                  {formatCurrency(simulationMetrics.effectivePrice)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Est. 14d Revenue</p>
                <p className="mt-0.5 font-bold text-emerald-700">
                  {formatCurrency(simulationMetrics.projectedRevenue)}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
