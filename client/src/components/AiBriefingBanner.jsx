import { useState } from "react";
import { Bot, ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import { formatCurrency } from "../utils/formatters";

export default function AiBriefingBanner({ briefing, onOpenCopilot }) {
  const [collapsed, setCollapsed] = useState(false);

  if (!briefing) return null;

  return (
    <section className="mb-6 overflow-hidden rounded-2xl border border-indigo-200/80 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/25 ring-1 ring-indigo-400/40">
            <Sparkles className="h-4 w-4 text-indigo-300" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
                AI Morning Executive Briefing
              </span>
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                Restock Est: {formatCurrency(briefing.estimated_restock_cost)}
              </span>
              {briefing.projected_cash_recovery > 0 && (
                <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-medium text-violet-200">
                  Markdown Recovery: {formatCurrency(briefing.projected_cash_recovery)}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-sm font-semibold text-white">
              {briefing.headline}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenCopilot}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-400"
          >
            <Bot className="h-3.5 w-3.5" />
            Ask AI Copilot
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Toggle briefing"
          >
            {collapsed ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronUp className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {!collapsed && briefing.highlights?.length > 0 && (
        <div className="grid grid-cols-1 gap-2 border-t border-white/10 bg-white/5 px-5 py-3 text-xs text-slate-200 md:grid-cols-2">
          {briefing.highlights.map((item, idx) => (
            <div key={idx} className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
