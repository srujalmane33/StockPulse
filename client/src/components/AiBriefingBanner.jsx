import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bot, ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import { formatCurrency } from "../utils/formatters";
import {
  BlurFadeUpBlock,
  EDITORIAL_EASE,
  TactileButton,
} from "./MotionPrimitives";

export default function AiBriefingBanner({
  briefing,
  onOpenCopilot,
  loading = false,
}) {
  const [expanded, setExpanded] = useState(false);

  if (!briefing && loading) {
    return (
      <BlurFadeUpBlock className="mb-6 border-l-2 border-[#0D9488] py-1 pl-4 dark:border-teal-400">
        <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-slate-400">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0D9488] dark:text-teal-400" />
          <span className="font-semibold uppercase tracking-wider text-[#475569] dark:text-slate-300">
            Executive Briefing
          </span>
          <span>— Generating ML insights &amp; risk narrative...</span>
        </div>
        <div className="mt-2 h-3.5 w-2/3 rounded animate-shimmer" />
      </BlurFadeUpBlock>
    );
  }

  if (!briefing) return null;

  const primaryHighlight = briefing.highlights?.[0] || "";
  const extraHighlights = briefing.highlights?.slice(1) || [];

  return (
    <BlurFadeUpBlock className="mb-6 border-l-2 border-[#0D9488] py-0.5 pl-3 dark:border-teal-400 sm:mb-7 sm:pl-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:gap-4">
        <div className="min-w-0 max-w-4xl">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0D9488] dark:text-teal-400">
              Executive Briefing
            </span>
            <span className="text-xs font-semibold text-[#0F172A] dark:text-white">
              {briefing.headline}
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#475569] dark:text-slate-300">
            {primaryHighlight}{" "}
            <span className="tabular-nums font-medium text-[#0F172A] dark:text-white">
              (Est. Restock {formatCurrency(briefing.estimated_restock_cost)}
              {briefing.projected_cash_recovery > 0
                ? ` · Markdown Recovery ${formatCurrency(briefing.projected_cash_recovery)}`
                : ""}
              )
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {extraHighlights.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-[#475569] transition hover:bg-slate-100 hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              {expanded ? "Less" : "More insights"}
              {expanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          <TactileButton
            onClick={onOpenCopilot}
            className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:border-slate-300 hover:bg-slate-50 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-slate-100 dark:hover:border-slate-700 dark:hover:bg-slate-800"
          >
            <Bot className="h-3.5 w-3.5 text-[#0D9488] dark:text-teal-400" />
            Ask AI Copilot
          </TactileButton>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {expanded && extraHighlights.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
            className="overflow-hidden"
          >
            <div className="mt-3 grid grid-cols-1 gap-2 border-t border-[#E2E8F0] pt-3 text-xs text-[#475569] dark:border-[#1E293B] dark:text-slate-300 md:grid-cols-2">
              {extraHighlights.map((item, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0D9488] dark:bg-teal-400" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </BlurFadeUpBlock>
  );
}
