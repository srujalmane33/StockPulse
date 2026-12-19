import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Cpu, Loader2 } from "lucide-react";
import { AnimatedCheckmark, EDITORIAL_EASE } from "./MotionPrimitives";

const PIPELINE_STEPS = [
  "Auto-mapping CSV schema & resampling daily time-series",
  "Running Holt-Winters vs Random Forest ML tournament",
  "Scanning anomalies with IsolationForest",
  "Computing K-Means clusters & executive briefing",
];

export function MlPipelineProgressBanner() {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setStepIdx((prev) =>
        prev < PIPELINE_STEPS.length - 1 ? prev + 1 : prev
      );
    }, 650);
    return () => clearInterval(timer);
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.25, ease: EDITORIAL_EASE }}
      className="mb-6 rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#0D9488] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-teal-400">
            <Cpu className="h-4 w-4 animate-pulse" />
          </div>
          <div>
            <h3 className="text-xs font-semibold text-[#0F172A] dark:text-white">
              AI Forecasting Pipeline Running in Background
            </h3>
            <p className="text-[11px] text-[#64748B] dark:text-slate-400">
              Baseline metrics are interactive now — full ML accuracy &amp; anomalies will hydrate automatically
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#0D9488] dark:border-teal-500/30 dark:bg-teal-500/15 dark:text-teal-300">
          <Loader2 className="h-3 w-3 animate-spin" />
          Live ML Engine
        </span>
      </div>

      <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {PIPELINE_STEPS.map((label, idx) => {
          const done = idx < stepIdx;
          const active = idx === stepIdx;
          return (
            <div
              key={label}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-[11px] transition ${
                done
                  ? "border-teal-200 bg-teal-50/50 text-[#0F172A] dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-200"
                  : active
                  ? "border-slate-300 bg-[#F8FAFC] font-medium text-[#0F172A] dark:border-slate-700 dark:bg-slate-800/60 dark:text-white"
                  : "border-[#E2E8F0] bg-white text-[#94A3B8] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-slate-500"
              }`}
            >
              {done ? (
                <AnimatedCheckmark className="h-3.5 w-3.5 shrink-0 text-[#0D9488] dark:text-teal-400" />
              ) : active ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#0D9488] dark:text-teal-400" />
              ) : (
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300 dark:bg-slate-700" />
              )}
              <span className="line-clamp-2 leading-tight">{label}</span>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}

export default function SkeletonDashboard({ isProcessing = false }) {
  return (
    <div className="space-y-6">
      {isProcessing && <MlPipelineProgressBanner />}

      <div className="border-l-2 border-slate-200 py-1 pl-4 dark:border-slate-800">
        <div className="h-3 w-48 rounded animate-shimmer" />
        <div className="mt-2 h-3.5 w-3/4 rounded animate-shimmer" />
      </div>

      <div className="rounded-xl border border-[#E2E8F0] bg-white/60 px-4 py-4 dark:border-[#1E293B] dark:bg-[#0F172A]/60 sm:rounded-none sm:border-x-0 sm:px-0 sm:py-5">
        <div className="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-[#E2E8F0] dark:lg:divide-[#1E293B]">
          {[1, 2, 3, 4].map((i, idx) => (
            <div
              key={i}
              className={`${idx === 0 ? "lg:pr-6" : "lg:px-6"} ${
                idx === 3 ? "lg:pl-6 lg:pr-0" : ""
              }`}
            >
              <div className="h-2.5 w-28 rounded animate-shimmer" />
              <div className="mt-3 h-7 w-32 rounded animate-shimmer" />
              <div className="mt-2.5 h-2.5 w-40 rounded animate-shimmer" />
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div className="space-y-2">
              <div className="h-4 w-48 rounded animate-shimmer" />
              <div className="h-3 w-64 rounded animate-shimmer" />
            </div>
            <div className="h-8 w-44 rounded-lg animate-shimmer" />
          </div>
          <div className="h-72 w-full rounded-xl animate-shimmer" />
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="h-4 w-40 rounded animate-shimmer" />
          <div className="mt-6 space-y-6">
            <div className="space-y-2">
              <div className="h-3 w-32 rounded animate-shimmer" />
              <div className="h-2 w-full rounded animate-shimmer" />
            </div>
            <div className="space-y-2">
              <div className="h-3 w-32 rounded animate-shimmer" />
              <div className="h-2 w-full rounded animate-shimmer" />
            </div>
          </div>
          <div className="mt-8 h-28 rounded-xl animate-shimmer" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {[1, 2].map((chart) => (
          <div
            key={chart}
            className="rounded-xl border border-[#E2E8F0] bg-white p-5 dark:border-[#1E293B] dark:bg-[#0F172A]"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="space-y-2">
                <div className="h-4 w-40 rounded animate-shimmer" />
                <div className="h-3 w-52 rounded animate-shimmer" />
              </div>
              <div className="h-6 w-20 rounded-full animate-shimmer" />
            </div>
            <div className="h-56 w-full rounded-xl animate-shimmer" />
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="mb-4 flex items-center justify-between">
          <div className="h-4 w-40 rounded animate-shimmer" />
          <div className="h-8 w-56 rounded-lg animate-shimmer" />
        </div>
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((row) => (
            <div
              key={row}
              className="grid grid-cols-6 gap-4 border-t border-[#E2E8F0] pt-3 dark:border-[#1E293B]"
            >
              <div className="col-span-2 h-4 rounded animate-shimmer" />
              <div className="h-4 rounded animate-shimmer" />
              <div className="h-4 rounded animate-shimmer" />
              <div className="h-4 rounded animate-shimmer" />
              <div className="h-4 rounded animate-shimmer" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
