import {
  AlertTriangle,
  Archive,
  DollarSign,
  TrendingUp,
} from "lucide-react";
import { formatCurrency, formatNumber } from "../utils/formatters";

export default function KpiCards({ summary }) {
  const cards = [
    {
      label: "Total Inventory Value",
      value: formatCurrency(summary?.total_inventory_value || 0),
      subtext: `${summary?.total_products || 0} active SKUs${
        (summary?.store_count || 0) > 1
          ? ` across ${summary.populated_store_count || summary.store_count} stores`
          : ""
      } · ${summary?.total_anomalies || 0} AI anomalies`,
      icon: DollarSign,
      iconBg: "bg-indigo-50 text-indigo-600",
      borderAccent: "border-slate-200",
    },
    {
      label: "Critical Stockout Alerts",
      value: formatNumber(summary?.critical_count || 0),
      subtext: `${summary?.warning_count || 0} warning (6-10d) · <= 5 days cover`,
      icon: AlertTriangle,
      iconBg:
        (summary?.critical_count || 0) > 0
          ? "bg-rose-50 text-rose-600"
          : "bg-emerald-50 text-emerald-600",
      borderAccent:
        (summary?.critical_count || 0) > 0
          ? "border-rose-200"
          : "border-slate-200",
      valueColor:
        (summary?.critical_count || 0) > 0 ? "text-rose-600" : "text-slate-900",
    },
    {
      label: "Overstock / Rescue Bundles",
      value: formatNumber(summary?.overstock_count || 0),
      subtext: `${summary?.bundle_count || 0} AI cross-sell rescue bundles ready`,
      icon: Archive,
      iconBg: "bg-violet-50 text-violet-600",
      borderAccent: "border-slate-200",
    },
    {
      label: "Predicted 14-Day Demand",
      value: `${formatNumber(summary?.total_predicted_14d_demand || 0, 0)} units`,
      subtext: `${summary?.avg_forecast_accuracy_pct || 85}% avg ML tournament accuracy`,
      icon: TrendingUp,
      iconBg: "bg-emerald-50 text-emerald-600",
      borderAccent: "border-slate-200",
    },
  ];

  return (
    <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className={`rounded-2xl border ${card.borderAccent} bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md`}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  {card.label}
                </p>
                <p
                  className={`mt-2 text-2xl font-bold tracking-tight ${
                    card.valueColor || "text-slate-900"
                  }`}
                >
                  {card.value}
                </p>
              </div>
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-xl ${card.iconBg}`}
              >
                <Icon className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-2.5 text-xs text-slate-500">{card.subtext}</p>
          </div>
        );
      })}
    </div>
  );
}
