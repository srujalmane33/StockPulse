export function formatCurrency(value) {
  const num = Number(value || 0);
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatNumber(value, decimals = 0) {
  const num = Number(value || 0);
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}

export function getStatusBadgeClasses(status) {
  switch (status) {
    case "CRITICAL":
      return "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20";
    case "WARNING":
      return "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20";
    case "HEALTHY":
    default:
      return "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20";
  }
}

export function formatModelName(modelUsed) {
  switch (modelUsed) {
    case "holt_winters_seasonal":
      return "Holt-Winters Seasonal";
    case "random_forest_ml":
      return "Random Forest ML";
    case "exponential_smoothing_trend":
      return "Exp. Smoothing (Trend)";
    case "moving_average":
      return "Moving Average";
    default:
      return modelUsed || "Time-Series ML";
  }
}

export function getClusterBadgeClasses(cluster) {
  if (!cluster) return "bg-slate-100 text-slate-700";
  if (cluster.includes("Stars")) {
    return "bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-600/20";
  }
  if (cluster.includes("Volatile")) {
    return "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20";
  }
  if (cluster.includes("Slow") || cluster.includes("Excess")) {
    return "bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-600/20";
  }
  return "bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/20";
}
