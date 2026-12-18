import {
  AnimatedCountUp,
  BlurFadeUpBlock,
  LowStockPulseDot,
} from "./MotionPrimitives";

export default function KpiCards({ summary }) {
  const criticalCount = Number(summary?.critical_count || 0);

  const metrics = [
    {
      label: "Total Inventory Value",
      value: summary?.total_inventory_value || 0,
      format: "currency",
      decimals: 2,
      subtext: `${summary?.total_products || 0} active SKUs${
        (summary?.store_count || 0) > 1
          ? ` across ${summary.populated_store_count || summary.store_count} stores`
          : ""
      } · ${summary?.total_anomalies || 0} anomalies`,
      valueClass: "text-[#0F172A] dark:text-white",
    },
    {
      label: "Critical Stockout Alerts",
      value: criticalCount,
      format: "number",
      decimals: 0,
      isCritical: criticalCount > 0,
      subtext: `${summary?.warning_count || 0} low stock (6–10d) · <= 5d cover`,
      valueClass:
        criticalCount > 0
          ? "text-[#E11D48] dark:text-rose-400"
          : "text-[#0F172A] dark:text-white",
    },
    {
      label: "Overstock / Rescue Bundles",
      value: summary?.overstock_count || 0,
      format: "number",
      decimals: 0,
      subtext: `${summary?.bundle_count || 0} cross-sell rescue bundles ready`,
      valueClass: "text-[#0F172A] dark:text-white",
    },
    {
      label: "Predicted 14-Day Demand",
      value: summary?.total_predicted_14d_demand || 0,
      format: "number",
      decimals: 0,
      suffix: " units",
      subtext: `${summary?.avg_forecast_accuracy_pct || 85}% avg ML backtest accuracy`,
      valueClass: "text-[#0D9488] dark:text-teal-400",
    },
  ];

  return (
    <BlurFadeUpBlock className="mb-7 rounded-xl border border-[#E2E8F0] bg-white/60 px-4 py-4 dark:border-[#1E293B] dark:bg-[#0F172A]/60 sm:mb-8 sm:rounded-none sm:border-x-0 sm:px-0 sm:py-5">
      <div className="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-[#E2E8F0] dark:lg:divide-[#1E293B]">
        {metrics.map((m, idx) => (
          <div
            key={m.label}
            className={`min-w-0 ${idx === 0 ? "lg:pr-6" : "lg:px-6"} ${
              idx === metrics.length - 1 ? "lg:pl-6 lg:pr-0" : ""
            }`}
          >
            <div className="flex items-center gap-1.5 sm:gap-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#64748B] dark:text-slate-400 sm:text-[11px] sm:tracking-[0.14em]">
                {m.label}
              </p>
              {m.isCritical && <LowStockPulseDot />}
            </div>

            <p
              className={`mt-1.5 truncate text-xl font-bold tracking-tight tabular-nums sm:mt-2 sm:text-2xl lg:text-3xl ${m.valueClass}`}
            >
              <AnimatedCountUp
                value={m.value}
                format={m.format}
                decimals={m.decimals}
                suffix={m.suffix || ""}
              />
            </p>

            <p className="mt-1 text-[11px] leading-snug tabular-nums text-[#64748B] dark:text-slate-400 sm:mt-1.5 sm:text-xs">
              {m.subtext}
            </p>
          </div>
        ))}
      </div>
    </BlurFadeUpBlock>
  );
}
