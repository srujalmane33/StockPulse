import axios from "axios";

function fmtMoney(n) {
  return `$${Number(n || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function buildMorningBriefing(products = [], bundles = [], summary = {}) {
  if (!products.length) return null;

  const critical = products.filter((p) => p.status === "CRITICAL");
  const warning = products.filter((p) => p.status === "WARNING");
  const overstock = products.filter((p) => p.is_overstock);
  const topCritical = critical[0];
  const restockCost = products
    .filter((p) => p.needs_reorder && p.recommended_order_qty > 0)
    .reduce((sum, p) => sum + p.recommended_order_qty * p.price * 0.65, 0);
  const cashRecovery = overstock.reduce(
    (sum, p) => sum + (p.projected_cash_recovery || 0),
    0
  );

  const spikeSkus = products
    .filter((p) => (p.anomalies || []).some((a) => a.type === "SPIKE"))
    .slice(0, 2);

  return {
    headline:
      critical.length > 0
        ? `${critical.length} SKU${critical.length > 1 ? "s" : ""} at critical stockout risk — immediate PO recommended (${fmtMoney(restockCost)} est. wholesale)`
        : `All SKUs above 5-day critical stockout threshold (${warning.length} warning watch items)`,
    highlights: [
      topCritical
        ? `Most Urgent: ${topCritical.product_name} (${topCritical.product_id}) has ${topCritical.days_until_stockout} days left (${topCritical.current_stock} units vs ${topCritical.avg_daily_demand}/day demand).`
        : "No immediate critical stockouts detected.",
      `ML Tournament Accuracy: ${summary.avg_forecast_accuracy_pct || 85}% avg confidence across ${products.length} SKUs (${summary.total_anomalies || 0} historical anomalies flagged by IsolationForest).`,
      overstock.length > 0
        ? `Clearance Opportunity: ${overstock.length} slow-moving SKUs can recover ~${fmtMoney(cashRecovery)} in 14d via optimal markdowns or ${bundles.length} rescue bundles.`
        : "Inventory turnover is balanced with zero dead-stock alerts.",
      spikeSkus.length > 0
        ? `Recent Demand Surges: ${spikeSkus.map((s) => s.product_name).join(", ")} showed anomalous spikes.`
        : null,
    ].filter(Boolean),
    estimated_restock_cost: Number(restockCost.toFixed(2)),
    projected_cash_recovery: Number(cashRecovery.toFixed(2)),
  };
}

export async function generateAiExecutiveBriefing({
  products = [],
  bundles = [],
  summary = {},
  storeComparison = [],
}) {
  const base = buildMorningBriefing(products, bundles, summary);
  if (!base) return null;

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return base;

  try {
    const compact = {
      summary,
      stores: storeComparison.slice(0, 6).map((s) => ({
        name: s.name,
        critical: s.critical_count,
        value: s.total_inventory_value,
      })),
      top_risks: products.slice(0, 5).map((p) => ({
        id: p.product_id,
        name: p.product_name,
        days_left: p.days_until_stockout,
        stock: p.current_stock,
        order_qty: p.recommended_order_qty,
      })),
    };
    const resp = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        contents: [
          {
            parts: [
              {
                text: `Write one concise 1-sentence executive summary for a retail inventory manager from this JSON:\n${JSON.stringify(
                  compact
                )}`,
              },
            ],
          },
        ],
      },
      { timeout: 5000 }
    );
    const aiNote = resp?.data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (aiNote) {
      base.highlights = [aiNote, ...base.highlights.slice(0, 3)];
    }
  } catch {
    // Instant fallback to deterministic executive briefing
  }
  return base;
}

function generateLocalCopilotAnswer(question, products, bundles, summary, storeComparison = []) {
  const q = String(question || "").toLowerCase();

  // Check if user asks about a specific SKU or product name
  const matchedSku = products.find(
    (p) =>
      q.includes(p.product_id.toLowerCase()) ||
      q.includes(p.product_name.toLowerCase()) ||
      p.product_name
        .toLowerCase()
        .split(" ")
        .some((w) => w.length > 4 && q.includes(w))
  );

  const critical = products.filter((p) => p.status === "CRITICAL");
  const warning = products.filter((p) => p.status === "WARNING");
  const reorderList = products.filter(
    (p) => p.needs_reorder && p.recommended_order_qty > 0
  );
  const totalWholesale = reorderList.reduce(
    (s, p) => s + p.recommended_order_qty * p.price * 0.65,
    0
  );

  // 0. Store comparison query
  if (
    storeComparison.length > 1 &&
    (q.includes("store") || q.includes("branch") || q.includes("compare") || q.includes("location"))
  ) {
    const storeLines = storeComparison
      .map(
        (s) =>
          `- **${s.name}** (${s.location}): ${s.total_products} SKUs · ${fmtMoney(s.total_inventory_value)} stock value · **${s.critical_count} Critical** · ${Math.round(s.total_predicted_14d_demand)} units 14d forecast (${s.avg_forecast_accuracy_pct}% acc)`
      )
      .join("\n");
    return {
      answer: `**Multi-Store Network Comparison (${storeComparison.length} Stores)**\n\n${storeLines}`,
      suggestedFollowups: [
        "Top stockout risks & restock cost",
        "Draft supplier PO email for critical SKUs",
      ],
    };
  }

  // 1. Draft supplier PO email
  if (q.includes("email") || q.includes("draft") || q.includes("supplier")) {
    const targetList = critical.length > 0 ? critical : reorderList.slice(0, 5);
    if (!targetList.length) {
      return {
        answer:
          "All SKUs are currently above their AI Reorder Points — no urgent supplier Purchase Order email is needed right now.",
        suggestedFollowups: [
          "Show dead-stock rescue bundles",
          "Summarize ABC-XYZ segments",
        ],
      };
    }
    const lines = targetList
      .map(
        (p) =>
          `- ${p.product_id} | ${p.product_name}: Order ${p.recommended_order_qty} units (Current: ${p.current_stock}, ROP: ${p.reorder_point}, Est. Cost: ${fmtMoney(p.recommended_order_qty * p.price * 0.65)})`
      )
      .join("\n");
    const emailTotal = targetList.reduce(
      (s, p) => s + p.recommended_order_qty * p.price * 0.65,
      0
    );

    return {
      answer: `**Draft Supplier Replenishment Email**\n\n**Subject:** Urgent Purchase Order Request — ${targetList.length} Priority Retail SKUs\n\nHi Wholesale Dispatch Team,\n\nPlease process the following replenishment order for immediate dispatch (3-day lead time window):\n\n${lines}\n\n**Estimated Wholesale Total:** ${fmtMoney(emailTotal)}\n\nPlease confirm dispatch ETA and tracking reference.\n\nBest regards,\nStore Inventory Manager (StockPulse AI)`,
      suggestedFollowups: [
        "Which SKUs are in critical risk?",
        "Show demand anomalies & spikes",
      ],
    };
  }

  // 2. Specific SKU deep-dive
  if (matchedSku && !q.includes("all") && !q.includes("top")) {
    const anomText =
      matchedSku.anomalies?.length > 0
        ? matchedSku.anomalies
            .map(
              (a) =>
                `${a.date} (${a.type}: ${a.units_sold} sold vs ${a.expected_units} expected, ${a.deviation_pct > 0 ? "+" : ""}${a.deviation_pct}%)`
            )
            .join("; ")
        : "No abnormal spikes/drops detected.";

    return {
      answer: `**SKU Intelligence: ${matchedSku.product_name} (${matchedSku.product_id})**\n\n- **Status:** ${matchedSku.status} (${matchedSku.days_until_stockout >= 999 ? "999+" : matchedSku.days_until_stockout} days cover left, ${matchedSku.current_stock} units on hand)\n- **Winning ML Model:** ${matchedSku.model_used} (${matchedSku.accuracy_pct}% backtest accuracy, MAE ${matchedSku.mae})\n- **14-Day Forecast:** ${matchedSku.predicted_14d_demand} units (${matchedSku.avg_daily_demand}/day)\n- **AI Segment:** ${matchedSku.abc_xyz_label} · *${matchedSku.ai_cluster}* (${matchedSku.ai_safety_stock_pct}% AI safety buffer → ROP ${matchedSku.reorder_point} units)\n- **Anomalies:** ${anomText}\n- **Recommendation:** ${
        matchedSku.needs_reorder
          ? `Generate PO for **+${matchedSku.recommended_order_qty} units** (~${fmtMoney(matchedSku.recommended_order_qty * matchedSku.price * 0.65)} wholesale).`
          : matchedSku.is_overstock
          ? `Apply **${matchedSku.suggested_discount_pct}% clearance markdown** (${fmtMoney(matchedSku.markdown_price)}) to recover ~${fmtMoney(matchedSku.projected_cash_recovery)}.`
          : "Stock levels are healthy; monitor daily velocity."
      }`,
      suggestedFollowups: [
        `Draft supplier email`,
        "Show top stockout risks",
      ],
    };
  }

  // 3. Anomalies & viral spikes
  if (q.includes("anomal") || q.includes("spike") || q.includes("viral") || q.includes("surge")) {
    const withAnom = products
      .filter((p) => p.anomaly_count > 0)
      .sort((a, b) => b.anomaly_count - a.anomaly_count)
      .slice(0, 5);

    if (!withAnom.length) {
      return {
        answer:
          "IsolationForest scanned all daily product histories and found no extreme demand anomalies.",
        suggestedFollowups: ["Morning executive briefing", "Top stockout risks"],
      };
    }

    const details = withAnom
      .map((p) => {
        const latest = p.anomalies[p.anomalies.length - 1];
        return `- **${p.product_name} (${p.product_id})** — ${p.anomaly_count} flagged day(s). Latest: **${latest.type}** on ${latest.date} (${latest.units_sold} vs ${latest.expected_units} expected, **${latest.deviation_pct > 0 ? "+" : ""}${latest.deviation_pct}%**)`;
      })
      .join("\n");

    return {
      answer: `**AI Demand Anomaly Report (IsolationForest)**\n\nDetected **${summary.total_anomalies || 0} anomalous days** across the catalog. Top affected SKUs:\n\n${details}`,
      suggestedFollowups: [
        "Draft supplier email for critical items",
        "Summarize ABC-XYZ segments",
      ],
    };
  }

  // 4. Overstock & rescue bundles
  if (q.includes("bundle") || q.includes("overstock") || q.includes("dead") || q.includes("markdown") || q.includes("clear")) {
    if (!bundles.length) {
      return {
        answer:
          "No dead-stock bundles are needed right now—all active SKUs have healthy stock-to-sales ratios.",
        suggestedFollowups: ["Top stockout risks", "Morning executive briefing"],
      };
    }
    const bundleText = bundles
      .map(
        (b) =>
          `- **${b.bundle_id}** (${b.affinity_score_pct}% match): ${b.pitch}`
      )
      .join("\n");
    return {
      answer: `**AI Dead-Stock Rescue Bundles & Markdowns**\n\n${bundleText}`,
      suggestedFollowups: [
        "Top stockout risks & restock cost",
        "Show demand anomalies & spikes",
      ],
    };
  }

  // 5. ABC-XYZ & ML Accuracy
  if (q.includes("abc") || q.includes("segment") || q.includes("cluster") || q.includes("accuracy") || q.includes("model")) {
    const classA = products.filter((p) => p.abc_class === "A").length;
    const classB = products.filter((p) => p.abc_class === "B").length;
    const classC = products.filter((p) => p.abc_class === "C").length;
    const topModels = products.reduce((acc, p) => {
      acc[p.model_used] = (acc[p.model_used] || 0) + 1;
      return acc;
    }, {});
    const modelSummary = Object.entries(topModels)
      .map(([k, v]) => `${k}: ${v} SKUs`)
      .join(", ");

    return {
      answer: `**AI Segmentation & ML Tournament Summary**\n\n- **Average Backtest Accuracy:** ${summary.avg_forecast_accuracy_pct}% across ${products.length} SKUs\n- **Winning Models Selected:** ${modelSummary}\n- **ABC Revenue Tiers:** Class A (high value): **${classA}** SKUs · Class B: **${classB}** SKUs · Class C: **${classC}** SKUs\n- **Dynamic Safety Stock:** Automatically scaled from 10% (predictable C-items) up to 35% (volatile Class-A revenue drivers).`,
      suggestedFollowups: [
        "Top stockout risks & restock cost",
        "Best dead-stock bundles to run today",
      ],
    };
  }

  // 6. Stockout risks & restock cost (or general morning briefing default)
  const riskList = [...critical, ...warning].slice(0, 6);
  const riskLines = riskList
    .map(
      (p) =>
        `- **${p.product_name} (${p.product_id})** [${p.status}]: ${p.days_until_stockout}d left (${p.current_stock} stock, ${p.avg_daily_demand}/day) → Reorder **+${p.recommended_order_qty} units**`
    )
    .join("\n");

  return {
    answer: `**Inventory Intelligence Summary**\n\n- **Critical Alerts:** ${critical.length} SKUs (<= 5d) · **Warning:** ${warning.length} SKUs (6–10d)\n- **Total Recommended Restock Cost:** ${fmtMoney(totalWholesale)} across ${reorderList.length} SKUs\n- **Avg ML Forecast Accuracy:** ${summary.avg_forecast_accuracy_pct || 85}%\n\n**Top Priority SKUs:**\n${riskLines || "All SKUs are healthy!"}`,
    suggestedFollowups: [
      "Draft supplier PO email for critical SKUs",
      "Show demand anomalies & spikes",
      "Best dead-stock bundles to run today",
    ],
  };
}

export async function askInventoryCopilot({
  question,
  products,
  bundles,
  summary,
  storeComparison = [],
  activeStoreName = "Store",
}) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    try {
      const compactContext = {
        active_scope: activeStoreName,
        summary,
        stores: storeComparison,
        top_risks: products.slice(0, 10).map((p) => ({
          store: p.store_name || p.store_id,
          id: p.product_id,
          name: p.product_name,
          status: p.status,
          stock: p.current_stock,
          days_left: p.days_until_stockout,
          avg_daily: p.avg_daily_demand,
          rop: p.reorder_point,
          order_qty: p.recommended_order_qty,
          cluster: p.ai_cluster,
          abc_xyz: p.abc_xyz_label,
          model: p.model_used,
          accuracy_pct: p.accuracy_pct,
          anomalies: p.anomalies,
        })),
        bundles,
      };

      const prompt = `You are StockPulse AI, an expert retail inventory intelligence copilot. Answer concisely in markdown using ONLY the provided live store JSON data.\n\nLIVE DATA:\n${JSON.stringify(compactContext)}\n\nUSER QUESTION: ${question}`;

      const resp = await axios.post(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
        {
          contents: [{ parts: [{ text: prompt }] }],
        },
        { timeout: 15000 }
      );
      const text =
        resp?.data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      if (text.trim()) {
        return {
          answer: text.trim(),
          mode: "gemini",
          suggestedFollowups: [
            "Draft supplier PO email for critical SKUs",
            "Show demand anomalies & spikes",
          ],
        };
      }
    } catch (err) {
      console.warn("Gemini fallback to local AI copilot:", err.message);
    }
  }

  const local = generateLocalCopilotAnswer(
    question,
    products,
    bundles,
    summary,
    storeComparison
  );
  return {
    ...local,
    mode: "local-ai",
  };
}
