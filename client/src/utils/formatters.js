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
      return "bg-rose-50/90 text-[#E11D48] ring-1 ring-inset ring-rose-200 dark:bg-rose-500/15 dark:text-rose-400 dark:ring-rose-500/30";
    case "WARNING":
      return "bg-slate-100 text-[#475569] ring-1 ring-inset ring-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700";
    case "OVERSTOCK":
      return "bg-slate-100 text-[#1E293B] ring-1 ring-inset ring-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700";
    case "HEALTHY":
    default:
      return "bg-teal-50/90 text-[#0D9488] ring-1 ring-inset ring-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:ring-teal-500/30";
  }
}

export function getStatusDisplayLabel(product) {
  if (!product) return "Available";
  if (product.status === "CRITICAL") return "Critical";
  if (product.is_overstock) return "Overstock";
  if (product.status === "WARNING") return "Low Stock";
  return "Available";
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
    case "baseline_moving_average":
      return "Moving Average";
    default:
      return modelUsed || "Time-Series ML";
  }
}

export function getClusterBadgeClasses(cluster) {
  if (!cluster)
    return "bg-slate-100 text-[#475569] ring-1 ring-inset ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700";
  if (cluster.includes("Stars")) {
    return "bg-teal-50 text-[#0D9488] ring-1 ring-inset ring-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:ring-teal-500/30";
  }
  if (cluster.includes("Volatile")) {
    return "bg-slate-100 text-[#1E293B] ring-1 ring-inset ring-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700";
  }
  if (cluster.includes("Slow") || cluster.includes("Excess")) {
    return "bg-slate-100 text-[#475569] ring-1 ring-inset ring-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700";
  }
  return "bg-slate-50 text-[#475569] ring-1 ring-inset ring-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:ring-slate-700";
}
