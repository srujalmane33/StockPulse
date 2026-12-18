import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CreditCard,
  Loader2,
  Minus,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import {
  formatCurrency,
  getStatusBadgeClasses,
  getStatusDisplayLabel,
} from "../utils/formatters";
import {
  EDITORIAL_EASE,
  LowStockPulseDot,
  SpotlightSurface,
  TactileButton,
} from "./MotionPrimitives";

export default function PosSimulatorTab({
  products,
  datasetName,
  recentTransactions,
  posAlerts,
  onCheckout,
  checkingOut,
  showStoreBadge = false,
}) {
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState([]);

  const getCartKey = (item) => `${item.store_id || "default"}::${item.product_id}`;

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (products || []).filter(
      (p) =>
        !q ||
        p.product_name.toLowerCase().includes(q) ||
        p.product_id.toLowerCase().includes(q) ||
        (p.store_name || "").toLowerCase().includes(q)
    );
  }, [products, search]);

  const addToCart = (product) => {
    if (product.current_stock <= 0) return;
    const pKey = getCartKey(product);
    setCart((prev) => {
      const existing = prev.find((i) => i.cartKey === pKey);
      if (existing) {
        if (existing.quantity >= product.current_stock) return prev;
        return prev.map((i) =>
          i.cartKey === pKey
            ? { ...i, quantity: i.quantity + 1 }
            : i
        );
      }
      return [
        ...prev,
        {
          cartKey: pKey,
          store_id: product.store_id,
          store_name: product.store_name,
          product_id: product.product_id,
          product_name: product.product_name,
          price: product.price,
          maxStock: product.current_stock,
          quantity: 1,
        },
      ];
    });
  };

  const updateCartQty = (cartKey, delta) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.cartKey !== cartKey) return item;
          const nextQty = Math.min(item.maxStock, item.quantity + delta);
          return { ...item, quantity: nextQty };
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const setExactQty = (cartKey, rawVal) => {
    const num = Math.max(1, Number(rawVal) || 1);
    setCart((prev) =>
      prev.map((item) =>
        item.cartKey === cartKey
          ? { ...item, quantity: Math.min(item.maxStock, num) }
          : item
      )
    );
  };

  const removeFromCart = (cartKey) => {
    setCart((prev) => prev.filter((i) => i.cartKey !== cartKey));
  };

  const cartTotal = useMemo(
    () =>
      cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [cart]
  );

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    const payload = cart.map((i) => ({
      store_id: i.store_id,
      product_id: i.product_id,
      quantity: i.quantity,
    }));
    const ok = await onCheckout(payload);
    if (ok) {
      setCart([]);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Stockout Alert Banner with subtle 1-time Out-of-Stock Shake */}
      {posAlerts?.length > 0 && (
        <motion.div
          key={posAlerts.map((a) => `${a.product_id}-${a.current_stock}`).join(",")}
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0, x: [0, -6, 6, -4, 4, 0] }}
          transition={{ duration: 0.42, ease: EDITORIAL_EASE }}
          className="rounded-xl border border-rose-200 bg-rose-50/90 p-4 dark:border-rose-500/30 dark:bg-rose-500/10"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#E11D48] dark:text-rose-400" />
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <LowStockPulseDot />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#E11D48] dark:text-rose-400">
                  Real-Time Stockout Alert Triggered
                </h3>
              </div>
              {posAlerts.map((alert, idx) => (
                <p key={idx} className="text-xs font-medium text-[#0F172A] dark:text-white">
                  {alert.message}
                </p>
              ))}
            </div>
          </div>
        </motion.div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left 2/3: POS SKU Grid */}
        <SpotlightSurface hoverLift={false} className="p-5 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
                POS Billing Simulator (Demo Mode)
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Tap products to ring up a simulated customer sale and deduct
                stock live in MongoDB
              </p>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Scan or search SKU..."
                className="w-52 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pl-9 pr-3 text-xs text-[#0F172A] focus:border-[#0F172A] focus:bg-white focus:outline-none dark:border-[#1E293B] dark:bg-[#090D16] dark:text-white dark:focus:border-teal-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {filteredProducts.map((product) => {
              const outOfStock = product.current_stock <= 0;
              const pKey = getCartKey(product);
              return (
                <button
                  key={pKey}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => addToCart(product)}
                  className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition ${
                    outOfStock
                      ? "cursor-not-allowed border-[#E2E8F0] bg-[#F8FAFC] opacity-60 dark:border-[#1E293B] dark:bg-[#090D16]"
                      : "border-[#E2E8F0] bg-white hover:border-[#0D9488] hover:shadow-sm active:scale-[0.99] dark:border-[#1E293B] dark:bg-[#090D16] dark:hover:border-teal-400"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-[11px] font-medium text-[#94A3B8] dark:text-slate-500">
                        {product.product_id}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${getStatusBadgeClasses(
                          product.is_overstock ? "OVERSTOCK" : product.status
                        )}`}
                      >
                        {getStatusDisplayLabel(product)}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs font-semibold text-[#0F172A] dark:text-white">
                      {product.product_name}
                    </p>
                    {showStoreBadge && product.store_name && (
                      <p className="mt-1 text-[10px] font-medium text-[#0D9488] dark:text-teal-400">
                        {product.store_name}
                      </p>
                    )}
                  </div>

                  <div className="mt-3 flex items-end justify-between border-t border-[#E2E8F0] pt-2 tabular-nums dark:border-[#1E293B]">
                    <span className="text-sm font-bold text-[#0F172A] dark:text-white">
                      {formatCurrency(product.price)}
                    </span>
                    <span className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                      {product.current_stock} in stock
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </SpotlightSurface>

        {/* Right 1/3: Active Cart & Checkout */}
        <SpotlightSurface hoverLift={false} className="flex flex-col justify-between p-5">
          <div>
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-[#1E293B]">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-[#0D9488] dark:text-teal-400" />
                <h3 className="text-sm font-semibold text-[#0F172A] dark:text-white">
                  Customer Basket
                </h3>
              </div>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-[#0F172A] dark:bg-slate-800 dark:text-slate-200">
                {cart.reduce((s, i) => s + i.quantity, 0)} items
              </span>
            </div>

            {cart.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#94A3B8] dark:text-slate-500">
                Click any product card on the left to add units to the POS
                checkout basket.
              </div>
            ) : (
              <div className="mt-3 max-h-80 space-y-3 overflow-y-auto pr-1">
                {cart.map((item) => (
                  <div
                    key={item.cartKey}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#1E293B] dark:bg-[#090D16]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#0F172A] dark:text-white">
                          {item.product_name}
                        </p>
                        <p className="text-[11px] tabular-nums text-[#64748B] dark:text-slate-400">
                          {item.store_name ? `${item.store_name} · ` : ""}
                          {formatCurrency(item.price)} each · max{" "}
                          {item.maxStock}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.cartKey)}
                        className="text-[#94A3B8] hover:text-[#E11D48] dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between">
                      <div className="inline-flex items-center rounded-lg border border-[#E2E8F0] bg-white dark:border-[#1E293B] dark:bg-[#0F172A]">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.cartKey, -1)}
                          className="p-1.5 text-[#475569] hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={item.maxStock}
                          value={item.quantity}
                          onChange={(e) =>
                            setExactQty(item.cartKey, e.target.value)
                          }
                          className="w-12 border-x border-[#E2E8F0] bg-transparent py-1 text-center text-xs font-semibold tabular-nums text-[#0F172A] focus:outline-none dark:border-[#1E293B] dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.cartKey, 1)}
                          className="p-1.5 text-[#475569] hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      <span className="text-xs font-bold tabular-nums text-[#0F172A] dark:text-white">
                        {formatCurrency(item.price * item.quantity)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-5 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
            <div className="mb-3 flex items-center justify-between text-sm">
              <span className="font-medium text-[#475569] dark:text-slate-400">Total Bill</span>
              <span className="text-lg font-bold tabular-nums text-[#0F172A] dark:text-white">
                {formatCurrency(cartTotal)}
              </span>
            </div>

            <TactileButton
              disabled={cart.length === 0 || checkingOut}
              onClick={handleCheckout}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#1E293B] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-teal-500 dark:text-[#090D16] dark:hover:bg-teal-400"
            >
              {checkingOut ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CreditCard className="h-4 w-4 text-[#0D9488] dark:text-[#090D16]" />
              )}
              {checkingOut
                ? "Processing Sale..."
                : "Complete Checkout & Deduct Stock"}
            </TactileButton>
          </div>
        </SpotlightSurface>
      </div>

      {/* Recent POS Transactions */}
      <SpotlightSurface hoverLift={false} className="p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-[#0D9488] dark:text-teal-400" />
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
              Recent POS Transactions
            </h3>
          </div>
          {datasetName && (
            <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-xs font-medium text-[#64748B] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-slate-400">
              Active CSV: <strong className="text-[#0F172A] dark:text-white">{datasetName}</strong>
            </span>
          )}
        </div>

        {!recentTransactions?.length ? (
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            No simulated POS sales recorded yet. Complete a checkout above to
            see live stock deductions.
          </p>
        ) : (
          <>
            {/* Mobile Transaction Cards (< md) */}
            <div className="block space-y-2.5 md:hidden">
              {recentTransactions.map((tx) => (
                <div
                  key={`mobile-${tx._id}`}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs dark:border-[#1E293B] dark:bg-[#090D16]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#0F172A] dark:text-white">
                        {tx.product_name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                        <span className="font-mono">{tx.product_id}</span>
                        {tx.store_name ? ` · ${tx.store_name}` : ""} ·{" "}
                        {new Date(tx.createdAt).toLocaleTimeString()}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${getStatusBadgeClasses(
                        tx.status_after
                      )}`}
                    >
                      {tx.status_after}
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-[#E2E8F0] pt-2 tabular-nums dark:border-[#1E293B]">
                    <div>
                      <span className="text-[10px] uppercase text-[#64748B] dark:text-slate-400">
                        Qty Sold
                      </span>
                      <p className="font-semibold text-[#0F172A] dark:text-white">
                        -{tx.quantity}
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-[#64748B] dark:text-slate-400">
                        Amount
                      </span>
                      <p className="font-semibold text-[#0D9488] dark:text-teal-400">
                        {formatCurrency(tx.total_amount)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-[#64748B] dark:text-slate-400">
                        Stock
                      </span>
                      <p className="font-semibold text-[#0F172A] dark:text-white">
                        {tx.stock_before} → {tx.stock_after}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs dark:divide-[#1E293B]">
                <thead className="bg-[#F8FAFC] font-semibold uppercase text-[#64748B] dark:bg-[#090D16] dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Time</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Qty Sold</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Stock Change</th>
                    <th className="px-4 py-3">Post-Sale Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                  {recentTransactions.map((tx) => (
                    <tr key={tx._id}>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums text-[#64748B] dark:text-slate-400">
                        {new Date(tx.createdAt).toLocaleTimeString()}
                      </td>
                      <td className="px-4 py-3 font-medium text-[#0F172A] dark:text-white">
                        {tx.product_name}{" "}
                        <span className="font-mono text-[#94A3B8] dark:text-slate-500">
                          ({tx.product_id}
                          {tx.store_name ? ` · ${tx.store_name}` : ""})
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-semibold tabular-nums text-[#0F172A] dark:text-white">
                        -{tx.quantity}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-semibold tabular-nums text-[#0D9488] dark:text-teal-400">
                        {formatCurrency(tx.total_amount)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums text-[#475569] dark:text-slate-300">
                        {tx.stock_before} →{" "}
                        <strong className="text-[#0F172A] dark:text-white">{tx.stock_after}</strong>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-semibold ${getStatusBadgeClasses(
                            tx.status_after
                          )}`}
                        >
                          {tx.status_after}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </SpotlightSurface>
    </div>
  );
}
