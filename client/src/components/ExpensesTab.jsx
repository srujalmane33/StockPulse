import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Download,
  Loader2,
  PackageCheck,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
} from "lucide-react";
import { fetchExpensesLedger } from "../api/inventoryApi";
import { useTheme } from "../context/ThemeContext";
import { formatCurrency, formatNumber } from "../utils/formatters";
import {
  AnimatedCountUp,
  BlurFadeUpBlock,
  DashboardStaggerContainer,
  EDITORIAL_EASE,
  SpotlightSurface,
  TactileButton,
} from "./MotionPrimitives";

function formatShortDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function formatDateTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function ChartTooltipCard({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white/95 px-3.5 py-2.5 text-xs shadow-lg backdrop-blur-md dark:border-[#1E293B] dark:bg-[#0F172A]/95">
      <p className="mb-1.5 font-semibold text-[#0F172A] dark:text-white">
        {label}
      </p>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div
            key={entry.dataKey || entry.name}
            className="flex items-center justify-between gap-4 tabular-nums"
          >
            <span className="flex items-center gap-1.5 text-[#64748B] dark:text-slate-400">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <span className="font-semibold text-[#0F172A] dark:text-white">
              {formatCurrency(entry.value)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ExpensesTab({
  activeStoreId,
  datasetName,
  products = [],
  onOpenPoModal,
  onReceivePo,
  receivingPoId,
  onGoToPos,
  refreshTrigger = 0,
}) {
  const { isDark } = useTheme();
  const [ledgerData, setLedgerData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [ledgerFilter, setLedgerFilter] = useState("ALL"); // ALL | SALES | PO | BY_SKU
  const [poStatusFilter, setPoStatusFilter] = useState("ALL"); // ALL | ORDERED | RECEIVED
  const [searchQuery, setSearchQuery] = useState("");
  const [chartView, setChartView] = useState("timeline"); // timeline | store
  const [quickPoKey, setQuickPoKey] = useState("");

  const loadLedger = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchExpensesLedger(activeStoreId);
      setLedgerData(res);
    } catch (err) {
      setError(
        err?.response?.data?.error ||
          "Failed to load Sales & Purchase Order expenses."
      );
    } finally {
      setLoading(false);
    }
  }, [activeStoreId]);

  useEffect(() => {
    loadLedger();
  }, [loadLedger, refreshTrigger]);

  useEffect(() => {
    if (!quickPoKey && products.length > 0) {
      const first = products[0];
      setQuickPoKey(`${first.store_id || "default"}::${first.product_id}`);
    }
  }, [products, quickPoKey]);

  const summary = ledgerData?.summary || {
    total_sales_revenue: 0,
    total_sales_units: 0,
    sales_count: 0,
    avg_sale_value: 0,
    total_po_spend: 0,
    received_po_spend: 0,
    ordered_po_spend: 0,
    total_po_units: 0,
    po_count: 0,
    received_po_count: 0,
    ordered_po_count: 0,
    net_cash_flow: 0,
    po_to_sales_ratio_pct: 0,
    historical_csv_revenue: 0,
    historical_csv_units: 0,
    historical_csv_cogs: 0,
  };

  const salesTransactions = ledgerData?.salesTransactions || [];
  const purchaseOrders = ledgerData?.purchaseOrders || [];
  const timeline = ledgerData?.timeline || [];
  const byStore = ledgerData?.byStore || [];
  const bySupplier = ledgerData?.bySupplier || [];
  const byProduct = ledgerData?.byProduct || [];

  // Unified ledger entries sorted newest first
  const unifiedEntries = useMemo(() => {
    const salesRows = salesTransactions.map((tx) => ({
      id: tx._id || `sale-${tx.createdAt}-${tx.product_id}`,
      type: "SALE",
      ref: `POS-${String(tx._id || "").slice(-6).toUpperCase() || "SALE"}`,
      date: tx.createdAt,
      product_id: tx.product_id,
      product_name: tx.product_name,
      store_id: tx.store_id,
      store_name: tx.store_name || tx.store_id,
      qty: tx.quantity,
      unit_price: tx.unit_price,
      amount: tx.total_amount,
      status: tx.status_after || "COMPLETED",
      meta: `Stock ${tx.stock_before} → ${tx.stock_after}`,
      raw: tx,
    }));

    const poRows = purchaseOrders.map((po) => ({
      id: po._id || po.po_number,
      type: "PO",
      ref: po.po_number,
      date: po.createdAt,
      product_id: po.product_id,
      product_name: po.product_name,
      store_id: po.store_id,
      store_name: po.store_name || po.store_id,
      qty: po.order_qty,
      unit_price: po.unit_price,
      amount: po.estimated_cost,
      status: po.status || "ORDERED",
      meta: po.supplier_name || "Primary Wholesale Supplier",
      raw: po,
    }));

    return [...salesRows, ...poRows].sort(
      (a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()
    );
  }, [salesTransactions, purchaseOrders]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedEntries.filter((row) => {
      if (ledgerFilter === "SALES" && row.type !== "SALE") return false;
      if (ledgerFilter === "PO" && row.type !== "PO") return false;
      if (
        (ledgerFilter === "PO" || ledgerFilter === "ALL") &&
        row.type === "PO" &&
        poStatusFilter !== "ALL" &&
        row.status !== poStatusFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        String(row.ref).toLowerCase().includes(q) ||
        String(row.product_id).toLowerCase().includes(q) ||
        String(row.product_name).toLowerCase().includes(q) ||
        String(row.store_name).toLowerCase().includes(q) ||
        String(row.meta).toLowerCase().includes(q)
      );
    });
  }, [unifiedEntries, ledgerFilter, poStatusFilter, searchQuery]);

  const filteredSkuRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return byProduct;
    return byProduct.filter(
      (r) =>
        String(r.product_id).toLowerCase().includes(q) ||
        String(r.product_name).toLowerCase().includes(q) ||
        String(r.store_name).toLowerCase().includes(q)
    );
  }, [byProduct, searchQuery]);

  const handleExportLedgerCsv = () => {
    const headers = [
      "Date",
      "Type",
      "Reference",
      "Store",
      "Product_ID",
      "Product_Name",
      "Quantity",
      "Unit_Price_Or_Cost",
      "Amount_USD",
      "Status",
      "Details",
    ];
    const rows = filteredEntries.map((e) => [
      e.date ? new Date(e.date).toISOString() : "",
      e.type === "SALE" ? "POS_SALE" : "PURCHASE_ORDER",
      e.ref,
      `"${String(e.store_name || "").replace(/"/g, '""')}"`,
      e.product_id,
      `"${String(e.product_name || "").replace(/"/g, '""')}"`,
      e.qty,
      e.unit_price,
      e.type === "PO" ? -Math.abs(e.amount) : e.amount,
      e.status,
      `"${String(e.meta || "").replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `stockpulse_expenses_orders_${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateQuickPo = () => {
    if (!products.length || !onOpenPoModal) return;
    const match =
      products.find(
        (p) => `${p.store_id || "default"}::${p.product_id}` === quickPoKey
      ) || products[0];
    if (match) onOpenPoModal(match);
  };

  // Theme-aware Recharts palette
  const gridColor = isDark ? "#1E293B" : "#E2E8F0";
  const tickColor = isDark ? "#94A3B8" : "#64748B";
  const salesColor = isDark ? "#2DD4BF" : "#0D9488";
  const poColor = isDark ? "#F59E0B" : "#0F172A";
  const receivedColor = isDark ? "#2DD4BF" : "#0D9488";
  const orderedColor = isDark ? "#F59E0B" : "#64748B";

  const poStatusPieData = useMemo(() => {
    const items = [];
    if (summary.received_po_spend > 0) {
      items.push({
        name: "Received PO Spend",
        value: summary.received_po_spend,
        color: receivedColor,
      });
    }
    if (summary.ordered_po_spend > 0) {
      items.push({
        name: "Pending Ordered POs",
        value: summary.ordered_po_spend,
        color: orderedColor,
      });
    }
    return items;
  }, [summary, receivedColor, orderedColor]);

  const netPositive = summary.net_cash_flow >= 0;
  const activeCsvLabel = datasetName || ledgerData?.activeDatasetName || null;

  return (
    <DashboardStaggerContainer className="space-y-8">
      {/* Header Row & Quick Financial Actions */}
      <BlurFadeUpBlock className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#64748B] dark:text-slate-400">
            — Financial Ledger &amp; Procurement Tracker
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-bold tracking-tight text-[#0F172A] dark:text-white">
              Sales &amp; Purchase Order Expenses
            </h2>
            {activeCsvLabel && (
              <span className="rounded-full border border-[#E2E8F0] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#64748B] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-slate-400">
                Active CSV:{" "}
                <strong className="text-[#0F172A] dark:text-white">
                  {activeCsvLabel}
                </strong>
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            Scoped strictly to your active uploaded CSV dataset — showing live POS sales, wholesale purchase orders, and net cash flow.
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
          {products.length > 0 && onOpenPoModal && (
            <div className="flex w-full items-center justify-between gap-1.5 rounded-xl border border-[#E2E8F0] bg-white p-1 dark:border-[#1E293B] dark:bg-[#0F172A] sm:w-auto">
              <select
                value={quickPoKey}
                onChange={(e) => setQuickPoKey(e.target.value)}
                aria-label="Select SKU for Purchase Order"
                className="min-w-0 flex-1 truncate bg-transparent px-2 py-1 text-xs font-medium text-[#0F172A] focus:outline-none dark:text-slate-200 sm:max-w-[190px]"
              >
                {products.map((p) => {
                  const k = `${p.store_id || "default"}::${p.product_id}`;
                  return (
                    <option
                      key={k}
                      value={k}
                      className="bg-white text-[#0F172A] dark:bg-[#0F172A] dark:text-white"
                    >
                      {p.product_name} ({p.product_id})
                    </option>
                  );
                })}
              </select>
              <TactileButton
                onClick={handleCreateQuickPo}
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1E293B] dark:bg-teal-500 dark:text-[#090D16] dark:hover:bg-teal-400"
              >
                <Plus className="h-3.5 w-3.5" />
                New PO
              </TactileButton>
            </div>
          )}

          {onGoToPos && (
            <TactileButton
              onClick={onGoToPos}
              className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] transition hover:bg-slate-50 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-slate-200 dark:hover:bg-slate-800 sm:min-h-[36px]"
            >
              <ShoppingCart className="h-3.5 w-3.5 text-[#0D9488] dark:text-teal-400" />
              New POS Sale
            </TactileButton>
          )}

          <TactileButton
            onClick={handleExportLedgerCsv}
            disabled={filteredEntries.length === 0}
            className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#475569] transition hover:text-[#0F172A] disabled:opacity-40 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-slate-300 dark:hover:text-white sm:min-h-[36px]"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </TactileButton>

          <TactileButton
            onClick={loadLedger}
            disabled={loading}
            className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#475569] transition hover:text-[#0F172A] disabled:opacity-40 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-slate-300 dark:hover:text-white sm:min-h-[36px]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </TactileButton>
        </div>
      </BlurFadeUpBlock>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-[#E11D48] dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-400">
          {error}
        </div>
      )}

      {/* 4-Column Editorial Financial KPI Row */}
      <BlurFadeUpBlock className="rounded-xl border border-[#E2E8F0] bg-white/60 px-4 py-4 dark:border-[#1E293B] dark:bg-[#0F172A]/60 sm:rounded-none sm:border-x-0 sm:px-0 sm:py-5">
        <div className="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-[#E2E8F0] dark:lg:divide-[#1E293B]">
          <div className="min-w-0 lg:pr-6">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#64748B] dark:text-slate-400 sm:text-[11px] sm:tracking-[0.14em]">
              <ArrowDownLeft className="h-3.5 w-3.5 shrink-0 text-[#0D9488] dark:text-teal-400" />
              <span className="truncate">Total POS Sales</span>
            </div>
            <p className="mt-1.5 truncate text-xl font-bold tracking-tight tabular-nums text-[#0D9488] dark:text-teal-400 sm:mt-2 sm:text-2xl lg:text-3xl">
              <AnimatedCountUp
                value={summary.total_sales_revenue}
                format="currency"
                decimals={2}
              />
            </p>
            <p className="mt-1 text-[11px] tabular-nums text-[#64748B] dark:text-slate-400 sm:mt-1.5 sm:text-xs">
              {formatNumber(summary.sales_count)} checkout orders ·{" "}
              {formatNumber(summary.total_sales_units)} units sold
            </p>
          </div>

          <div className="min-w-0 lg:px-6">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#64748B] dark:text-slate-400 sm:text-[11px] sm:tracking-[0.14em]">
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#0F172A] dark:text-amber-400" />
              <span className="truncate">Total Purchase Orders</span>
            </div>
            <p className="mt-1.5 truncate text-xl font-bold tracking-tight tabular-nums text-[#0F172A] dark:text-white sm:mt-2 sm:text-2xl lg:text-3xl">
              <AnimatedCountUp
                value={summary.total_po_spend}
                format="currency"
                decimals={2}
              />
            </p>
            <p className="mt-1 text-[11px] tabular-nums text-[#64748B] dark:text-slate-400 sm:mt-1.5 sm:text-xs">
              {formatNumber(summary.po_count)} POs ({summary.received_po_count} received ·{" "}
              {summary.ordered_po_count} pending) · {formatNumber(summary.total_po_units)} units
            </p>
          </div>

          <div className="min-w-0 lg:px-6">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#64748B] dark:text-slate-400 sm:text-[11px] sm:tracking-[0.14em]">
              <TrendingUp className="h-3.5 w-3.5 shrink-0 text-[#0D9488] dark:text-teal-400" />
              <span className="truncate">Net Cash Flow</span>
            </div>
            <p
              className={`mt-1.5 truncate text-xl font-bold tracking-tight tabular-nums sm:mt-2 sm:text-2xl lg:text-3xl ${
                netPositive
                  ? "text-[#0F172A] dark:text-white"
                  : "text-[#E11D48] dark:text-rose-400"
              }`}
            >
              {summary.net_cash_flow < 0 ? "-" : ""}
              <AnimatedCountUp
                value={Math.abs(summary.net_cash_flow)}
                format="currency"
                decimals={2}
              />
            </p>
            <p className="mt-1 text-[11px] tabular-nums text-[#64748B] dark:text-slate-400 sm:mt-1.5 sm:text-xs">
              Avg POS ticket {formatCurrency(summary.avg_sale_value)} · PO/Sales{" "}
              {summary.po_to_sales_ratio_pct}%
            </p>
          </div>

          <div className="min-w-0 lg:pl-6">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#64748B] dark:text-slate-400 sm:text-[11px] sm:tracking-[0.14em]">
              <ShoppingBag className="h-3.5 w-3.5 shrink-0 text-[#64748B] dark:text-slate-400" />
              <span className="truncate">Dataset CSV History</span>
            </div>
            <p className="mt-1.5 truncate text-xl font-bold tracking-tight tabular-nums text-[#0F172A] dark:text-white sm:mt-2 sm:text-2xl lg:text-3xl">
              <AnimatedCountUp
                value={summary.historical_csv_revenue}
                format="currency"
                decimals={2}
              />
            </p>
            <p className="mt-1 text-[11px] tabular-nums text-[#64748B] dark:text-slate-400 sm:mt-1.5 sm:text-xs">
              {formatNumber(summary.historical_csv_units)} CSV units · Est. COGS{" "}
              {formatCurrency(summary.historical_csv_cogs)}
            </p>
          </div>
        </div>
      </BlurFadeUpBlock>

      {/* Analytics Row: Sales vs PO Spend Chart + Supplier & PO Status Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <BlurFadeUpBlock className="lg:col-span-7">
          <SpotlightSurface className="flex h-full flex-col justify-between p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#64748B] dark:text-slate-400">
                  Cash Inflow vs Procurement Spend
                </p>
                <h3 className="mt-0.5 text-sm font-semibold text-[#0F172A] dark:text-white">
                  {chartView === "timeline"
                    ? "Daily Sales Revenue vs Purchase Order Spend"
                    : "Store-Level Sales vs Purchase Order Spend"}
                </h3>
              </div>

              <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-xs dark:border-[#1E293B] dark:bg-[#090D16]">
                <button
                  type="button"
                  onClick={() => setChartView("timeline")}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    chartView === "timeline"
                      ? "bg-white text-[#0F172A] shadow-sm dark:bg-[#0F172A] dark:text-white"
                      : "text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  By Date
                </button>
                <button
                  type="button"
                  onClick={() => setChartView("store")}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    chartView === "store"
                      ? "bg-white text-[#0F172A] shadow-sm dark:bg-[#0F172A] dark:text-white"
                      : "text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  By Store
                </button>
              </div>
            </div>

            {chartView === "timeline" ? (
              timeline.length === 0 ? (
                <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-6 text-center dark:border-[#1E293B] dark:bg-[#090D16]">
                  <Receipt className="h-7 w-7 text-[#94A3B8] dark:text-slate-500" />
                  <p className="mt-2 text-xs font-medium text-[#475569] dark:text-slate-300">
                    No live POS sales or Purchase Orders recorded yet.
                  </p>
                  <p className="mt-1 text-[11px] text-[#64748B] dark:text-slate-400">
                    Record a POS checkout or generate a Purchase Order to populate the cash-flow chart.
                  </p>
                </div>
              ) : (
                <div className="h-[240px] w-full sm:h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={timeline.map((d) => ({
                        ...d,
                        label: formatShortDate(d.date),
                      }))}
                      margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke={gridColor}
                      />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: tickColor }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: tickColor }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v) => `$${v}`}
                      />
                      <Tooltip content={<ChartTooltipCard />} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar
                        dataKey="sales_revenue"
                        name="POS Sales Revenue"
                        fill={salesColor}
                        radius={[6, 6, 0, 0]}
                        maxBarSize={38}
                      />
                      <Bar
                        dataKey="po_spend"
                        name="Purchase Order Spend"
                        fill={poColor}
                        radius={[6, 6, 0, 0]}
                        maxBarSize={38}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )
            ) : byStore.length === 0 ? (
              <div className="flex h-64 items-center justify-center text-xs text-[#64748B] dark:text-slate-400">
                No store activity yet.
              </div>
            ) : (
              <div className="h-[240px] w-full sm:h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={byStore}
                    margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke={gridColor}
                    />
                    <XAxis
                      dataKey="store_name"
                      tick={{ fontSize: 11, fill: tickColor }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: tickColor }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `$${v}`}
                    />
                    <Tooltip content={<ChartTooltipCard />} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar
                      dataKey="sales_revenue"
                      name="POS Sales Revenue"
                      fill={salesColor}
                      radius={[6, 6, 0, 0]}
                      maxBarSize={42}
                    />
                    <Bar
                      dataKey="po_spend"
                      name="Purchase Order Spend"
                      fill={poColor}
                      radius={[6, 6, 0, 0]}
                      maxBarSize={42}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </SpotlightSurface>
        </BlurFadeUpBlock>

        {/* Right: PO Fulfillment & Supplier Spend */}
        <BlurFadeUpBlock className="lg:col-span-5">
          <SpotlightSurface className="flex h-full flex-col justify-between p-6">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#64748B] dark:text-slate-400">
                Procurement Breakdown
              </p>
              <h3 className="mt-0.5 text-sm font-semibold text-[#0F172A] dark:text-white">
                PO Fulfillment Status &amp; Suppliers
              </h3>
            </div>

            <div className="my-4 grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
              <div className="h-40">
                {poStatusPieData.length === 0 ? (
                  <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] text-center text-[11px] text-[#64748B] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-slate-400">
                    No POs placed yet
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={poStatusPieData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={38}
                        outerRadius={60}
                        paddingAngle={3}
                        stroke="none"
                      >
                        {poStatusPieData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTooltipCard />} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>

              <div className="space-y-3 text-xs tabular-nums">
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#1E293B] dark:bg-[#090D16]">
                  <div className="flex items-center justify-between text-[#64748B] dark:text-slate-400">
                    <span className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: receivedColor }}
                      />
                      Received POs
                    </span>
                    <span>{summary.received_po_count}</span>
                  </div>
                  <p className="mt-1 text-base font-bold text-[#0F172A] dark:text-white">
                    {formatCurrency(summary.received_po_spend)}
                  </p>
                </div>

                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#1E293B] dark:bg-[#090D16]">
                  <div className="flex items-center justify-between text-[#64748B] dark:text-slate-400">
                    <span className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: orderedColor }}
                      />
                      Ordered (Pending)
                    </span>
                    <span>{summary.ordered_po_count}</span>
                  </div>
                  <p className="mt-1 text-base font-bold text-[#0F172A] dark:text-white">
                    {formatCurrency(summary.ordered_po_spend)}
                  </p>
                </div>
              </div>
            </div>

            <div className="border-t border-[#E2E8F0] pt-3 dark:border-[#1E293B]">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#64748B] dark:text-slate-400">
                Top Suppliers by PO Spend
              </p>
              {bySupplier.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Supplier totals appear once a Purchase Order is created.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {bySupplier.slice(0, 4).map((sup) => {
                    const share =
                      summary.total_po_spend > 0
                        ? Math.round((sup.po_spend / summary.total_po_spend) * 100)
                        : 0;
                    return (
                      <div key={sup.supplier_name} className="text-xs">
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5 font-medium text-[#0F172A] dark:text-slate-200">
                            <Building2 className="h-3.5 w-3.5 text-[#94A3B8] dark:text-slate-500" />
                            {sup.supplier_name}
                          </span>
                          <span className="font-semibold tabular-nums text-[#0F172A] dark:text-white">
                            {formatCurrency(sup.po_spend)}{" "}
                            <span className="font-normal text-[#64748B] dark:text-slate-400">
                              ({sup.po_count} POs)
                            </span>
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${Math.max(4, share)}%` }}
                            transition={{ duration: 0.5, ease: EDITORIAL_EASE }}
                            className="h-full rounded-full bg-[#0D9488] dark:bg-teal-400"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </SpotlightSurface>
        </BlurFadeUpBlock>
      </div>

      {/* Unified Sales & Purchase Orders Ledger Table */}
      <BlurFadeUpBlock>
        <SpotlightSurface hoverLift={false} className="overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-[#E2E8F0] px-4 py-4 dark:border-[#1E293B] sm:px-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 lg:flex-wrap lg:pb-0">
              {[
                {
                  id: "ALL",
                  label: "All Activity",
                  count: unifiedEntries.length,
                },
                {
                  id: "SALES",
                  label: "POS Sales Orders",
                  count: salesTransactions.length,
                },
                {
                  id: "PO",
                  label: "Purchase Orders",
                  count: purchaseOrders.length,
                },
                {
                  id: "BY_SKU",
                  label: "SKU Breakdown",
                  count: byProduct.length,
                },
              ].map((tab) => {
                const active = ledgerFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLedgerFilter(tab.id)}
                    className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "bg-[#0F172A] text-white dark:bg-teal-500 dark:text-[#090D16]"
                        : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-slate-300 dark:hover:text-white"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                        active
                          ? "bg-white/20 text-white dark:bg-[#090D16]/20 dark:text-[#090D16]"
                          : "bg-white text-[#64748B] dark:bg-[#0F172A] dark:text-slate-400"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}

              {(ledgerFilter === "PO" || ledgerFilter === "ALL") && (
                <select
                  value={poStatusFilter}
                  onChange={(e) => setPoStatusFilter(e.target.value)}
                  aria-label="Filter PO status"
                  className="min-h-[34px] shrink-0 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#475569] focus:outline-none dark:border-[#1E293B] dark:bg-[#090D16] dark:text-slate-300"
                >
                  <option value="ALL">All PO Statuses</option>
                  <option value="ORDERED">Ordered (Pending)</option>
                  <option value="RECEIVED">Received</option>
                </select>
              )}
            </div>

            <div className="relative w-full lg:w-auto">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8] dark:text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search PO #, SKU, supplier..."
                className="min-h-[38px] w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pl-8 pr-3 text-xs text-[#0F172A] transition focus:border-[#0F172A] focus:bg-white focus:outline-none dark:border-[#1E293B] dark:bg-[#090D16] dark:text-white dark:focus:border-teal-400 sm:min-h-0 lg:w-60"
              />
            </div>
          </div>

          {loading && !ledgerData ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-[#64748B] dark:text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-[#0D9488] dark:text-teal-400" />
              Loading financial ledger...
            </div>
          ) : ledgerFilter === "BY_SKU" ? (
            filteredSkuRows.length === 0 ? (
              <p className="p-8 text-center text-xs text-[#64748B] dark:text-slate-400">
                No SKU sales or purchase order records match your search.
              </p>
            ) : (
              <>
                {/* Mobile SKU Breakdown Cards (< md) */}
                <div className="block divide-y divide-[#E2E8F0] dark:divide-[#1E293B] md:hidden">
                  {filteredSkuRows.map((row) => (
                    <div key={`mob-sku-${row.key}`} className="space-y-2.5 p-4 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#0F172A] dark:text-white">
                            {row.product_name}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                            <span className="font-mono">{row.product_id}</span> · {row.store_name}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 font-bold tabular-nums ${
                            row.net_contribution >= 0
                              ? "text-[#0D9488] dark:text-teal-400"
                              : "text-[#E11D48] dark:text-rose-400"
                          }`}
                        >
                          {row.net_contribution >= 0 ? "+" : "-"}
                          {formatCurrency(Math.abs(row.net_contribution))}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 tabular-nums dark:border-[#1E293B] dark:bg-[#090D16]">
                        <div>
                          <span className="text-[10px] uppercase text-[#64748B] dark:text-slate-400">
                            POS Sales
                          </span>
                          <p className="font-semibold text-[#0D9488] dark:text-teal-400">
                            {formatCurrency(row.sales_revenue)} ({formatNumber(row.sales_units)} u)
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase text-[#64748B] dark:text-slate-400">
                            PO Spend
                          </span>
                          <p className="font-semibold text-[#0F172A] dark:text-white">
                            {formatCurrency(row.po_spend)} ({formatNumber(row.po_units)} u)
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop SKU Breakdown Table (>= md) */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs dark:divide-[#1E293B]">
                    <thead className="bg-[#F8FAFC] text-[10px] font-semibold uppercase tracking-[0.12em] text-[#64748B] dark:bg-[#090D16] dark:text-slate-400">
                      <tr>
                        <th className="px-6 py-3">SKU / Product</th>
                        <th className="px-4 py-3">Store</th>
                        <th className="px-4 py-3 text-right">POS Units Sold</th>
                        <th className="px-4 py-3 text-right">POS Sales Rev</th>
                        <th className="px-4 py-3 text-right">PO Units Ordered</th>
                        <th className="px-4 py-3 text-right">PO Spend</th>
                        <th className="px-6 py-3 text-right">Net Contribution</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                      {filteredSkuRows.map((row) => (
                        <tr
                          key={row.key}
                          className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-6 py-3.5">
                            <p className="font-semibold text-[#0F172A] dark:text-white">
                              {row.product_name}
                            </p>
                            <p className="text-[11px] font-mono text-[#64748B] dark:text-slate-400">
                              {row.product_id}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 text-[#475569] dark:text-slate-300">
                            {row.store_name}
                          </td>
                          <td className="px-4 py-3.5 text-right tabular-nums text-[#0F172A] dark:text-slate-200">
                            {formatNumber(row.sales_units)}
                          </td>
                          <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-[#0D9488] dark:text-teal-400">
                            {formatCurrency(row.sales_revenue)}
                          </td>
                          <td className="px-4 py-3.5 text-right tabular-nums text-[#0F172A] dark:text-slate-200">
                            {formatNumber(row.po_units)}
                          </td>
                          <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-[#0F172A] dark:text-white">
                            {formatCurrency(row.po_spend)}
                          </td>
                          <td
                            className={`px-6 py-3.5 text-right font-bold tabular-nums ${
                              row.net_contribution >= 0
                                ? "text-[#0D9488] dark:text-teal-400"
                                : "text-[#E11D48] dark:text-rose-400"
                            }`}
                          >
                            {row.net_contribution >= 0 ? "+" : "-"}
                            {formatCurrency(Math.abs(row.net_contribution))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )
          ) : filteredEntries.length === 0 ? (
            <div className="p-10 text-center">
              <Receipt className="mx-auto h-8 w-8 text-[#94A3B8] dark:text-slate-500" />
              <p className="mt-2 text-sm font-semibold text-[#0F172A] dark:text-white">
                No matching orders found
              </p>
              <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
                Complete a checkout in POS Billing Simulator or create a Purchase Order to track your sales and expenses here.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Ledger Cards (< md) */}
              <div className="block divide-y divide-[#E2E8F0] dark:divide-[#1E293B] md:hidden">
                {filteredEntries.map((entry) => {
                  const isSale = entry.type === "SALE";
                  const isReceiving =
                    receivingPoId && receivingPoId === entry.ref;
                  return (
                    <div
                      key={`mob-${entry.id}`}
                      className="space-y-2.5 p-4 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isSale ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-[#0D9488] ring-1 ring-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:ring-teal-500/30">
                              <ArrowDownLeft className="h-3 w-3" />
                              POS SALE
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-[#0F172A] ring-1 ring-slate-300 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30">
                              <ArrowUpRight className="h-3 w-3" />
                              PO
                            </span>
                          )}
                          <span className="font-mono font-semibold text-[#0F172A] dark:text-white">
                            {entry.ref}
                          </span>
                        </div>
                        <span
                          className={`shrink-0 text-sm font-bold tabular-nums ${
                            isSale
                              ? "text-[#0D9488] dark:text-teal-400"
                              : "text-[#E11D48] dark:text-rose-400"
                          }`}
                        >
                          {isSale ? "+" : "-"}
                          {formatCurrency(entry.amount)}
                        </span>
                      </div>

                      <div>
                        <p className="font-semibold text-[#0F172A] dark:text-white">
                          {entry.product_name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                          {entry.product_id} · {entry.store_name} · {formatDateTime(entry.date)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 tabular-nums dark:border-[#1E293B] dark:bg-[#090D16]">
                        <span className="text-[#475569] dark:text-slate-300">
                          <strong className="text-[#0F172A] dark:text-white">
                            {formatNumber(entry.qty)} u
                          </strong>{" "}
                          @ {formatCurrency(entry.unit_price)}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            isSale || entry.status === "RECEIVED"
                              ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30"
                              : "bg-amber-50 text-amber-700 ring-1 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30"
                          }`}
                        >
                          {entry.status}
                        </span>
                      </div>

                      {!isSale && entry.status === "ORDERED" && onReceivePo && (
                        <TactileButton
                          onClick={() => onReceivePo(entry.ref)}
                          disabled={Boolean(receivingPoId)}
                          className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-[#0D9488] transition hover:bg-teal-100 disabled:opacity-50 dark:border-teal-500/30 dark:bg-teal-500/15 dark:text-teal-300 dark:hover:bg-teal-500/25"
                        >
                          {isReceiving ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <PackageCheck className="h-3.5 w-3.5" />
                          )}
                          Mark Received &amp; Add to Stock
                        </TactileButton>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Desktop Ledger Table (>= md) */}
              <div className="hidden overflow-x-auto md:block">
                <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs dark:divide-[#1E293B]">
                  <thead className="bg-[#F8FAFC] text-[10px] font-semibold uppercase tracking-[0.12em] text-[#64748B] dark:bg-[#090D16] dark:text-slate-400">
                    <tr>
                      <th className="px-6 py-3">Date &amp; Time</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Reference</th>
                      <th className="px-4 py-3">Product &amp; Store</th>
                      <th className="px-4 py-3 text-right">Qty</th>
                      <th className="px-4 py-3 text-right">Unit Price/Cost</th>
                      <th className="px-4 py-3 text-right">Total</th>
                      <th className="px-4 py-3">Status &amp; Details</th>
                      <th className="px-6 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                    <AnimatePresence initial={false}>
                      {filteredEntries.map((entry) => {
                        const isSale = entry.type === "SALE";
                        const isReceiving =
                          receivingPoId && receivingPoId === entry.ref;
                        return (
                          <motion.tr
                            key={entry.id}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                          >
                            <td className="whitespace-nowrap px-6 py-3.5 tabular-nums text-[#64748B] dark:text-slate-400">
                              {formatDateTime(entry.date)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5">
                              {isSale ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-[10px] font-semibold text-[#0D9488] ring-1 ring-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:ring-teal-500/30">
                                  <ArrowDownLeft className="h-3 w-3" />
                                  POS SALE
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-[#0F172A] ring-1 ring-slate-300 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30">
                                  <ArrowUpRight className="h-3 w-3" />
                                  PURCHASE ORDER
                                </span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5 font-mono font-semibold text-[#0F172A] dark:text-white">
                              {entry.ref}
                            </td>
                            <td className="px-4 py-3.5">
                              <p className="font-semibold text-[#0F172A] dark:text-white">
                                {entry.product_name}
                              </p>
                              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                                {entry.product_id} · {entry.store_name}
                              </p>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium tabular-nums text-[#0F172A] dark:text-slate-200">
                              {formatNumber(entry.qty)} units
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-[#64748B] dark:text-slate-400">
                              {formatCurrency(entry.unit_price)}
                            </td>
                            <td
                              className={`whitespace-nowrap px-4 py-3.5 text-right font-bold tabular-nums ${
                                isSale
                                  ? "text-[#0D9488] dark:text-teal-400"
                                  : "text-[#E11D48] dark:text-rose-400"
                              }`}
                            >
                              {isSale ? "+" : "-"}
                              {formatCurrency(entry.amount)}
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex flex-col gap-0.5">
                                <span
                                  className={`inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    isSale || entry.status === "RECEIVED"
                                      ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30"
                                      : "bg-amber-50 text-amber-700 ring-1 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30"
                                  }`}
                                >
                                  {entry.status}
                                </span>
                                <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                                  {entry.meta}
                                </span>
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-6 py-3.5 text-right">
                              {!isSale && entry.status === "ORDERED" && onReceivePo ? (
                                <TactileButton
                                  onClick={() => onReceivePo(entry.ref)}
                                  disabled={Boolean(receivingPoId)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-[#0D9488] transition hover:bg-teal-100 disabled:opacity-50 dark:border-teal-500/30 dark:bg-teal-500/15 dark:text-teal-300 dark:hover:bg-teal-500/25"
                                >
                                  {isReceiving ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <PackageCheck className="h-3 w-3" />
                                  )}
                                  Mark Received
                                </TactileButton>
                              ) : !isSale && entry.status === "RECEIVED" ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                                  <CheckCircle2 className="h-3.5 w-3.5 text-[#0D9488] dark:text-teal-400" />
                                  Stocked
                                </span>
                              ) : (
                                <span className="text-[11px] text-[#94A3B8] dark:text-slate-500">
                                  Settled
                                </span>
                              )}
                            </td>
                          </motion.tr>
                        );
                      })}
                    </AnimatePresence>
                  </tbody>
                </table>
              </div>
            </>
          )}
        </SpotlightSurface>
      </BlurFadeUpBlock>
    </DashboardStaggerContainer>
  );
}
