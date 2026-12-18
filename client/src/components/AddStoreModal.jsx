import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Building2, Loader2, MapPin, PlusCircle, Sparkles, User, X } from "lucide-react";
import { EDITORIAL_EASE, TactileButton } from "./MotionPrimitives";

const STORE_TYPES = [
  "Flagship",
  "Urban Express",
  "Mall Outlet",
  "Warehouse",
  "Pop-Up",
];

export default function AddStoreModal({
  open,
  onClose,
  onCreateStore,
  submitting,
}) {
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [storeType, setStoreType] = useState("Mall Outlet");
  const [managerName, setManagerName] = useState("");
  const [seedSample, setSeedSample] = useState(true);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    const ok = await onCreateStore({
      name: name.trim(),
      location: location.trim() || "City Center",
      store_type: storeType,
      manager_name: managerName.trim() || "Store Manager",
      seed_sample: seedSample,
    });
    if (ok) {
      setName("");
      setLocation("");
      setManagerName("");
      setSeedSample(true);
    }
  };

  return (
    <AnimatePresence>
      {open && (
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
                  <Building2 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                    Add Retail Store Location
                  </h3>
                  <p className="text-xs text-[#64748B] dark:text-slate-400">
                    Manage independent inventory, CSV forecasts, and POS streams per store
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
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#475569] dark:text-slate-300">
                  Store Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Brooklyn Heights Market"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none dark:border-[#1E293B] dark:bg-[#090D16] dark:text-white dark:focus:border-teal-400"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-[#475569] dark:text-slate-300">
                    <MapPin className="h-3.5 w-3.5 text-[#94A3B8]" />
                    Location / City
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Brooklyn, NY"
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none dark:border-[#1E293B] dark:bg-[#090D16] dark:text-white dark:focus:border-teal-400"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#475569] dark:text-slate-300">
                    Store Format
                  </label>
                  <select
                    value={storeType}
                    onChange={(e) => setStoreType(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none dark:border-[#1E293B] dark:bg-[#090D16] dark:text-white dark:focus:border-teal-400"
                  >
                    {STORE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-[#475569] dark:text-slate-300">
                  <User className="h-3.5 w-3.5 text-[#94A3B8]" />
                  Store Manager
                </label>
                <input
                  type="text"
                  value={managerName}
                  onChange={(e) => setManagerName(e.target.value)}
                  placeholder="e.g. Jordan Taylor"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none dark:border-[#1E293B] dark:bg-[#090D16] dark:text-white dark:focus:border-teal-400"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50/50 p-3.5 dark:border-teal-500/30 dark:bg-teal-500/10">
                <input
                  type="checkbox"
                  checked={seedSample}
                  onChange={(e) => setSeedSample(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-teal-300 text-[#0D9488] focus:ring-[#0D9488]"
                />
                <div className="text-xs">
                  <span className="flex items-center gap-1 font-semibold text-[#0F172A] dark:text-white">
                    <Sparkles className="h-3.5 w-3.5 text-[#0D9488] dark:text-teal-400" />
                    Seed with 60-day store sales profile &amp; run ML forecast
                  </span>
                  <p className="mt-0.5 text-[#475569] dark:text-slate-300">
                    Generates distinct store demand &amp; stock levels immediately, or uncheck to start empty and upload your own CSV.
                  </p>
                </div>
              </label>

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
                  disabled={submitting || !name.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1E293B] disabled:opacity-50 dark:bg-teal-500 dark:text-[#090D16] dark:hover:bg-teal-400"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <PlusCircle className="h-4 w-4" />
                  )}
                  {submitting ? "Creating & Forecasting..." : "Create Store"}
                </TactileButton>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
