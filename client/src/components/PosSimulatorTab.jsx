import { useMemo, useState } from "react";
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
} from "../utils/formatters";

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
      {/* Live Stockout Alert Banner */}
      {posAlerts?.length > 0 && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-rose-900">
                Real-Time Stockout Alert Triggered!
              </h3>
              {posAlerts.map((alert, idx) => (
                <p key={idx} className="text-xs font-medium text-rose-800">
                  {alert.message}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left 2/3: POS SKU Grid */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                POS Billing Simulator (Demo Mode)
              </h2>
              <p className="text-xs text-slate-500">
                Tap products to ring up a simulated customer sale and deduct
                stock live in MongoDB
              </p>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Scan or search SKU..."
                className="w-52 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs focus:border-indigo-500 focus:bg-white focus:outline-none"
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
                      ? "cursor-not-allowed border-slate-200 bg-slate-50 opacity-60"
                      : "border-slate-200 bg-white hover:border-indigo-400 hover:shadow-sm active:scale-[0.99]"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-[11px] font-medium text-slate-400">
                        {product.product_id}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${getStatusBadgeClasses(
                          product.status
                        )}`}
                      >
                        {product.status}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs font-semibold text-slate-900">
                      {product.product_name}
                    </p>
                    {showStoreBadge && product.store_name && (
                      <p className="mt-1 text-[10px] font-medium text-indigo-600">
                        {product.store_name}
                      </p>
                    )}
                  </div>

                  <div className="mt-3 flex items-end justify-between border-t border-slate-100 pt-2">
                    <span className="text-sm font-bold text-indigo-600">
                      {formatCurrency(product.price)}
                    </span>
                    <span className="text-[11px] font-medium text-slate-500">
                      {product.current_stock} in stock
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right 1/3: Active Cart & Checkout */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-indigo-600" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Customer Basket
                </h3>
              </div>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                {cart.reduce((s, i) => s + i.quantity, 0)} items
              </span>
            </div>

            {cart.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                Click any product card on the left to add units to the POS
                checkout basket.
              </div>
            ) : (
              <div className="mt-3 max-h-80 space-y-3 overflow-y-auto pr-1">
                {cart.map((item) => (
                  <div
                    key={item.cartKey}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-900">
                          {item.product_name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {item.store_name ? `${item.store_name} · ` : ""}
                          {formatCurrency(item.price)} each · max{" "}
                          {item.maxStock}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.cartKey)}
                        className="text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between">
                      <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.cartKey, -1)}
                          className="p-1.5 text-slate-600 hover:bg-slate-100"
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
                          className="w-12 border-x border-slate-200 py-1 text-center text-xs font-semibold text-slate-900 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.cartKey, 1)}
                          className="p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      <span className="text-xs font-bold text-slate-900">
                        {formatCurrency(item.price * item.quantity)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-5 border-t border-slate-200 pt-4">
            <div className="mb-3 flex items-center justify-between text-sm">
              <span className="font-medium text-slate-600">Total Bill</span>
              <span className="text-lg font-bold text-slate-900">
                {formatCurrency(cartTotal)}
              </span>
            </div>

            <button
              type="button"
              disabled={cart.length === 0 || checkingOut}
              onClick={handleCheckout}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {checkingOut ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CreditCard className="h-4 w-4" />
              )}
              {checkingOut
                ? "Processing Sale..."
                : "Complete Checkout & Deduct Stock"}
            </button>
          </div>
        </div>
      </div>

      {/* Recent POS Transactions */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-slate-700" />
            <h3 className="text-base font-semibold text-slate-900">
              Recent POS Transactions
            </h3>
          </div>
          {datasetName && (
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
              Active CSV: <strong className="text-slate-900">{datasetName}</strong>
            </span>
          )}
        </div>

        {!recentTransactions?.length ? (
          <p className="text-xs text-slate-500">
            No simulated POS sales recorded yet. Complete a checkout above to
            see live stock deductions.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Qty Sold</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Stock Change</th>
                  <th className="px-4 py-3">Post-Sale Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentTransactions.map((tx) => (
                  <tr key={tx._id}>
                    <td className="px-4 py-3 text-slate-500">
                      {new Date(tx.createdAt).toLocaleTimeString()}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {tx.product_name}{" "}
                      <span className="font-mono text-slate-400">
                        ({tx.product_id}
                        {tx.store_name ? ` · ${tx.store_name}` : ""})
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      -{tx.quantity}
                    </td>
                    <td className="px-4 py-3 font-semibold text-emerald-700">
                      {formatCurrency(tx.total_amount)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {tx.stock_before} →{" "}
                      <strong className="text-slate-900">{tx.stock_after}</strong>
                    </td>
                    <td className="px-4 py-3">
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
        )}
      </div>
    </div>
  );
}
