import { useEffect, useState } from "react";
import { CheckCircle2, Cpu, Loader2, Sparkles } from "lucide-react";

const PIPELINE_STEPS = [
  "Auto-mapping CSV schema & resampling daily time-series",
  "Running Holt-Winters vs Random Forest ML tournament",
  "Scanning anomalies with IsolationForest",
  "Computing K-Means ABC-XYZ clusters & rescue bundles",
];

export function MlPipelineProgressBanner() {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setStepIdx((prev) => (prev < PIPELINE_STEPS.length - 1 ? prev + 1 : prev));
    }, 650);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="mb-6 rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-950 via-slate-900 to-indigo-950 p-5 text-white shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/20 ring-1 ring-indigo-400/40">
            <Cpu className="h-5 w-5 animate-pulse text-indigo-300" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">
              AI Forecasting Pipeline Running
            </h3>
            <p className="text-xs text-indigo-200/80">
              Executing multi-model backtesting, anomaly detection &amp; portfolio optimization
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-medium text-indigo-200">
          <Sparkles className="h-3.5 w-3.5" />
          Live ML Engine
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {PIPELINE_STEPS.map((label, idx) => {
          const done = idx < stepIdx;
          const active = idx === stepIdx;
          return (
            <div
              key={label}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs transition ${
                done
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                  : active
                  ? "border-indigo-400/60 bg-indigo-500/20 text-white"
                  : "border-slate-700/80 bg-slate-800/40 text-slate-400"
              }`}
            >
              {done ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              ) : active ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-300" />
              ) : (
                <span className="h-2 w-2 shrink-0 rounded-full bg-slate-600" />
              )}
              <span className="line-clamp-2 leading-tight">{label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function SkeletonDashboard({ isProcessing = false }) {
  return (
    <div className="space-y-6">
      {isProcessing && <MlPipelineProgressBanner />}

      {/* Briefing skeleton */}
      <div className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-lg bg-slate-200" />
          <div className="h-4 w-72 rounded bg-slate-200" />
        </div>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="h-3 rounded bg-slate-100" />
          <div className="h-3 rounded bg-slate-100" />
          <div className="h-3 rounded bg-slate-100" />
        </div>
      </div>

      {/* KPI cards skeleton */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex items-start justify-between">
              <div className="space-y-2.5">
                <div className="h-3 w-28 rounded bg-slate-200" />
                <div className="h-7 w-24 rounded bg-slate-200" />
              </div>
              <div className="h-10 w-10 rounded-xl bg-slate-200" />
            </div>
            <div className="mt-4 h-3 w-36 rounded bg-slate-100" />
          </div>
        ))}
      </div>

      {/* Chart + What-If Simulator skeleton */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div className="space-y-2">
              <div className="h-4 w-48 rounded bg-slate-200" />
              <div className="h-3 w-64 rounded bg-slate-100" />
            </div>
            <div className="h-8 w-44 rounded-lg bg-slate-200" />
          </div>
          <div className="h-72 w-full rounded-xl bg-slate-100" />
        </div>

        <div className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="h-4 w-40 rounded bg-slate-200" />
          <div className="mt-6 space-y-6">
            <div className="space-y-2">
              <div className="h-3 w-32 rounded bg-slate-200" />
              <div className="h-2 w-full rounded bg-slate-100" />
            </div>
            <div className="space-y-2">
              <div className="h-3 w-32 rounded bg-slate-200" />
              <div className="h-2 w-full rounded bg-slate-100" />
            </div>
          </div>
          <div className="mt-8 h-28 rounded-xl bg-slate-100" />
        </div>
      </div>

      {/* Table skeleton */}
      <div className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div className="h-4 w-40 rounded bg-slate-200" />
          <div className="h-8 w-56 rounded-lg bg-slate-100" />
        </div>
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((row) => (
            <div
              key={row}
              className="grid grid-cols-6 gap-4 border-t border-slate-100 pt-3"
            >
              <div className="col-span-2 h-4 rounded bg-slate-200" />
              <div className="h-4 rounded bg-slate-100" />
              <div className="h-4 rounded bg-slate-100" />
              <div className="h-4 rounded bg-slate-100" />
              <div className="h-4 rounded bg-slate-200" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
