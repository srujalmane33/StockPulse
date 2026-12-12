import { useEffect, useState } from "react";
import { CheckCircle2, FileText, Loader2, PackagePlus, X } from "lucide-react";
import { formatCurrency, getStatusBadgeClasses } from "../utils/formatters";

export default function PurchaseOrderModal({
  product,
  onClose,
  onSubmitPo,
  submitting,
}) {
  const [orderQty, setOrderQty] = useState(50);
  const [supplierName, setSupplierName] = useState(
    "FreshLine Wholesale Distributors"
  );
  const [notes, setNotes] = useState("");
  const [receiveNow, setReceiveNow] = useState(false);

  useEffect(() => {
    if (product) {
      const suggested =
        product.recommended_order_qty > 0
          ? product.recommended_order_qty
          : Math.max(20, Math.round(product.predicted_14d_demand || 30));
      setOrderQty(suggested);
      setNotes(
        `Auto-generated replenishment for ${product.product_id} (ROP: ${product.reorder_point} units)`
      );
      setReceiveNow(false);
    }
  }, [product]);

  if (!product) return null;

  const estUnitCost = Number((product.price * 0.65).toFixed(2));
  const estTotal = Number((orderQty * estUnitCost).toFixed(2));

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmitPo({
      product_id: product.product_id,
      store_id: product.store_id,
      order_qty: Number(orderQty),
      supplier_name: supplierName,
      notes,
      receive_now: receiveNow,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Generate Purchase Order
              </h3>
              <p className="text-xs text-slate-500">
                Smart replenishment based on 14-day ML demand &amp; ROP
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {/* Product Summary */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {product.product_name}
                </p>
                <p className="text-xs font-mono text-slate-500">
                  {product.product_id}
                  {product.store_name ? ` · ${product.store_name}` : ""}
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${getStatusBadgeClasses(
                  product.status
                )}`}
              >
                {product.status}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-200 pt-3 text-xs">
              <div>
                <span className="text-slate-500">Current Stock</span>
                <p className="font-semibold text-slate-900">
                  {product.current_stock} units
                </p>
              </div>
              <div>
                <span className="text-slate-500">Smart ROP</span>
                <p className="font-semibold text-slate-900">
                  {product.reorder_point} units
                </p>
              </div>
              <div>
                <span className="text-slate-500">14d Forecast</span>
                <p className="font-semibold text-slate-900">
                  {product.predicted_14d_demand} units
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Order Quantity (units)
              </label>
              <input
                type="number"
                min={1}
                required
                value={orderQty}
                onChange={(e) => setOrderQty(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Supplier Name
              </label>
              <input
                type="text"
                required
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              PO Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
            <input
              type="checkbox"
              checked={receiveNow}
              onChange={(e) => setReceiveNow(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-emerald-300 text-emerald-600 focus:ring-emerald-500"
            />
            <div className="text-xs">
              <span className="font-semibold text-emerald-900">
                Receive stock immediately (Demo Mode)
              </span>
              <p className="text-emerald-700">
                Immediately adds {orderQty} units to MongoDB inventory and
                recalculates stockout status.
              </p>
            </div>
          </label>

          <div className="flex items-center justify-between rounded-xl bg-slate-900 px-4 py-3 text-white">
            <div className="text-xs text-slate-300">
              Est. Wholesale Cost ({formatCurrency(estUnitCost)}/unit)
            </div>
            <div className="text-base font-bold">
              {formatCurrency(estTotal)}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : receiveNow ? (
                <PackagePlus className="h-4 w-4" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {submitting
                ? "Submitting..."
                : receiveNow
                ? "Create & Receive Stock"
                : "Submit Purchase Order"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
