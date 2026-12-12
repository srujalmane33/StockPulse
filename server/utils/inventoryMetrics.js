export function classifyStatus(daysUntilStockout) {
  if (daysUntilStockout <= 5) return "CRITICAL";
  if (daysUntilStockout <= 10) return "WARNING";
  return "HEALTHY";
}

export function recalculateProductMetrics(product) {
  const currentStock = Math.max(0, Number(product.current_stock || 0));
  const price = Math.max(0, Number(product.price || 0));
  const avgDailyDemand = Math.max(0, Number(product.avg_daily_demand || 0));
  const predicted14d = Math.max(0, Number(product.predicted_14d_demand || 0));
  const leadTimeDays = Number(product.lead_time_days || 3);
  const safetyPct = Number(product.ai_safety_stock_pct || 20) / 100;

  const leadTimeDemand = avgDailyDemand * leadTimeDays;
  const safetyStock = Number((leadTimeDemand * safetyPct).toFixed(2));
  const reorderPoint = Number((leadTimeDemand + safetyStock).toFixed(1));

  const daysUntilStockout =
    avgDailyDemand > 0.01
      ? Number((currentStock / avgDailyDemand).toFixed(1))
      : currentStock > 0
      ? 999
      : 0;

  const status = classifyStatus(daysUntilStockout);
  const needsReorder = currentStock <= reorderPoint || status !== "HEALTHY";
  const recommendedOrderQty = needsReorder
    ? Math.max(0, Math.round(predicted14d + safetyStock - currentStock))
    : 0;

  const stockToSalesRatio = Number(
    (currentStock / Math.max(predicted14d, 0.5)).toFixed(2)
  );
  const isOverstock =
    daysUntilStockout >= 45 ||
    (stockToSalesRatio >= 3.0 && currentStock >= 20);

  let suggestedDiscountPct = Number(product.suggested_discount_pct || 0);
  let markdownReason = null;
  if (isOverstock) {
    if (daysUntilStockout >= 90 || stockToSalesRatio >= 6.0) {
      suggestedDiscountPct = suggestedDiscountPct || 20;
      markdownReason = "Severe slow-mover (90+ days cover)";
    } else if (daysUntilStockout >= 60 || stockToSalesRatio >= 4.0) {
      suggestedDiscountPct = suggestedDiscountPct || 15;
      markdownReason = "High excess inventory (60+ days cover)";
    } else {
      suggestedDiscountPct = suggestedDiscountPct || 15;
      markdownReason = "Elevated stock-to-sales ratio (>3x 14d demand)";
    }
  } else {
    suggestedDiscountPct = 0;
  }

  const excessUnits = isOverstock
    ? Math.max(0, Math.round(currentStock - predicted14d * 2.0))
    : 0;

  const markdownPrice = Number(
    (price * (1 - suggestedDiscountPct / 100)).toFixed(2)
  );

  product.current_stock = currentStock;
  product.inventory_value = Number((currentStock * price).toFixed(2));
  product.days_until_stockout = daysUntilStockout;
  product.status = status;
  product.safety_stock = safetyStock;
  product.reorder_point = reorderPoint;
  product.needs_reorder = needsReorder;
  product.recommended_order_qty = recommendedOrderQty;
  product.stock_to_sales_ratio = stockToSalesRatio;
  product.is_overstock = isOverstock;
  product.suggested_discount_pct = suggestedDiscountPct;
  product.markdown_price = markdownPrice;
  product.excess_units = excessUnits;
  product.markdown_reason = markdownReason;

  return product;
}

export function computeSummary(products, bundles = []) {
  const list = Array.isArray(products) ? products : [];
  const lastHistDate =
    list[0]?.historical_series?.[list[0].historical_series.length - 1]?.date ||
    null;

  const avgAccuracy =
    list.length > 0
      ? Number(
          (
            list.reduce((acc, p) => acc + (p.accuracy_pct || 80), 0) /
            list.length
          ).toFixed(1)
        )
      : 0;

  return {
    total_products: list.length,
    total_inventory_value: Number(
      list.reduce((acc, p) => acc + (p.inventory_value || 0), 0).toFixed(2)
    ),
    critical_count: list.filter((p) => p.status === "CRITICAL").length,
    warning_count: list.filter((p) => p.status === "WARNING").length,
    healthy_count: list.filter((p) => p.status === "HEALTHY").length,
    overstock_count: list.filter((p) => p.is_overstock).length,
    total_predicted_14d_demand: Number(
      list.reduce((acc, p) => acc + (p.predicted_14d_demand || 0), 0).toFixed(2)
    ),
    total_predicted_14d_revenue: Number(
      list
        .reduce(
          (acc, p) => acc + (p.predicted_14d_demand || 0) * (p.price || 0),
          0
        )
        .toFixed(2)
    ),
    avg_forecast_accuracy_pct: avgAccuracy,
    total_anomalies: list.reduce((acc, p) => acc + (p.anomaly_count || 0), 0),
    bundle_count: Array.isArray(bundles) ? bundles.length : 0,
    last_historical_date: lastHistDate,
  };
}
