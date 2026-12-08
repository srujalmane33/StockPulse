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
      return "Holt-Winters Seasonal (7d)";
    case "exponential_smoothing_trend":
      return "Exponential Smoothing (Trend)";
    case "moving_average":
      return "Moving Average Fallback";
    default:
      return modelUsed || "Time-Series ML";
  }
}
