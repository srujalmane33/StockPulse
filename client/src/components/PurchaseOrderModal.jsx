import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, FileText, Loader2, PackagePlus, X } from "lucide-react";
import {
  formatCurrency,
  getStatusBadgeClasses,
  getStatusDisplayLabel,
} from "../utils/formatters";
import { EDITORIAL_EASE, TactileButton } from "./MotionPrimitives";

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

  const estUnitCost = product ? Number((product.price * 0.65).toFixed(2)) : 0;
  const estTotal = Number((orderQty * estUnitCost).toFixed(2));

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!product) return;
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
    <AnimatePresence>
      {product && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#0F172A]/40 p-0 backdrop-blur-sm dark:bg-black/60 sm:items-center sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 16 }}
            transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] w-full overflow-y-auto rounded-t-2xl border border-[#E2E8F0] bg-white shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A] sm:max-w-lg sm:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4 dark:border-[#1E293B]">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#0D9488] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-teal-400">
                  <FileText className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                    Generate Purchase Order
                  </h3>
                  <p className="text-xs text-[#64748B] dark:text-slate-400">
                    Smart replenishment based on 14-day ML demand &amp; ROP
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-6">
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#1E293B] dark:bg-[#090D16]">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A] dark:text-white">
                      {product.product_name}
                    </p>
                    <p className="font-mono text-xs text-[#64748B] dark:text-slate-400">
                      {product.product_id}
                      {product.store_name ? ` · ${product.store_name}` : ""}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getStatusBadgeClasses(
                      product.is_overstock ? "OVERSTOCK" : product.status
                    )}`}
                  >
                    {getStatusDisplayLabel(product)}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[#E2E8F0] pt-3 text-xs tabular-nums dark:border-[#1E293B]">
                  <div>
                    <span className="text-[#64748B] dark:text-slate-400">Current Stock</span>
                    <p className="font-semibold text-[#0F172A] dark:text-white">
                      {product.current_stock} units
                    </p>
                  </div>
                  <div>
                    <span className="text-[#64748B] dark:text-slate-400">Smart ROP</span>
                    <p className="font-semibold text-[#0F172A] dark:text-white">
                      {product.reorder_point} units
                    </p>
                  </div>
                  <div>
                    <span className="text-[#64748B] dark:text-slate-400">14d Forecast</span>
                    <p className="font-semibold text-[#0F172A] dark:text-white">
                      {product.predicted_14d_demand} units
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#475569] dark:text-slate-300">
                    Order Quantity (units)
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={orderQty}
                    onChange={(e) => setOrderQty(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium tabular-nums text-[#0F172A] focus:border-[#0F172A] focus:outline-none dark:border-[#1E293B] dark:bg-[#090D16] dark:text-white dark:focus:border-teal-400"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#475569] dark:text-slate-300">
                    Supplier Name
                  </label>
                  <input
                    type="text"
                    required
                    value={supplierName}
                    onChange={(e) => setSupplierName(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none dark:border-[#1E293B] dark:bg-[#090D16] dark:text-white dark:focus:border-teal-400"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#475569] dark:text-slate-300">
                  PO Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#475569] focus:border-[#0F172A] focus:outline-none dark:border-[#1E293B] dark:bg-[#090D16] dark:text-slate-300 dark:focus:border-teal-400"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50/60 p-3 dark:border-teal-500/30 dark:bg-teal-500/10">
                <input
                  type="checkbox"
                  checked={receiveNow}
                  onChange={(e) => setReceiveNow(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-teal-300 text-[#0D9488] focus:ring-[#0D9488]"
                />
                <div className="text-xs">
                  <span className="font-semibold text-[#0F172A] dark:text-white">
                    Receive stock immediately (Demo Mode)
                  </span>
                  <p className="text-[#475569] dark:text-slate-300">
                    Immediately adds {orderQty} units to inventory and recalculates stockout status.
                  </p>
                </div>
              </label>

              <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-[#0F172A] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-white">
                <div className="text-xs tabular-nums text-[#64748B] dark:text-slate-400">
                  Est. Wholesale Cost ({formatCurrency(estUnitCost)}/unit)
                </div>
                <div className="text-base font-bold tabular-nums">
                  {formatCurrency(estTotal)}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-slate-50 dark:border-[#1E293B] dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <TactileButton
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1E293B] disabled:opacity-50 dark:bg-teal-500 dark:text-[#090D16] dark:hover:bg-teal-400"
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
                </TactileButton>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
