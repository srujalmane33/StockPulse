import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AnimatedCheckmark, EDITORIAL_EASE } from "./MotionPrimitives";

const MIN_VISIBLE_MS = 1150;
const COMPLETE_HOLD_MS = 280;

const STAGE_LABELS = [
  { max: 29, label: "Initializing workspace" },
  { max: 59, label: "Syncing multi-store inventory" },
  { max: 89, label: "Calibrating forecast models" },
  { max: 99, label: "Preparing executive dashboard" },
  { max: 100, label: "Ready" },
];

const MILESTONES = [25, 50, 75, 100];

const SIGNAL_BARS = [
  { id: "b1", baseHeight: 34, peakHeight: 48, delay: 0 },
  { id: "b2", baseHeight: 50, peakHeight: 64, delay: 0.12 },
  { id: "b3", baseHeight: 42, peakHeight: 56, delay: 0.24 },
  { id: "b4", baseHeight: 66, peakHeight: 82, delay: 0.36 },
  { id: "b5", baseHeight: 78, peakHeight: 94, delay: 0.48 },
];

function getStageLabel(progress) {
  for (const stage of STAGE_LABELS) {
    if (progress <= stage.max) return stage.label;
  }
  return "Ready";
}

function ForecastBrandMark({ progress, isComplete }) {
  const pathProgress = Math.max(0.14, Math.min(1, progress / 100));

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.88, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.48, ease: EDITORIAL_EASE }}
      className="relative flex h-14 w-14 items-center justify-center sm:h-[72px] sm:w-[72px] [@media(max-height:500px)]:h-12 [@media(max-height:500px)]:w-12"
    >
      {/* Expanding radar/telemetry ring */}
      <motion.span
        aria-hidden="true"
        animate={{ scale: [1, 1.32, 1.38], opacity: [0.35, 0.08, 0] }}
        transition={{ duration: 2.4, repeat: Infinity, ease: "easeOut" }}
        className="pointer-events-none absolute inset-0 rounded-2xl border border-[#0D9488]/40 dark:border-teal-400/35"
      />

      {/* Secondary soft ambient halo */}
      <motion.span
        aria-hidden="true"
        animate={{ opacity: isComplete ? 0.55 : [0.22, 0.42, 0.22] }}
        transition={{
          duration: isComplete ? 0.25 : 2.2,
          repeat: isComplete ? 0 : Infinity,
          ease: "easeInOut",
        }}
        className="pointer-events-none absolute -inset-2 rounded-3xl bg-[#0D9488]/15 blur-xl dark:bg-teal-400/15"
      />

      {/* Framed architectural icon surface */}
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_12px_32px_-12px_rgba(15,23,42,0.12)] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-[0_12px_32px_-12px_rgba(0,0,0,0.65)]">
        {/* Corner precision ticks */}
        <span className="absolute left-1.5 top-1.5 h-1.5 w-1.5 border-l border-t border-[#0D9488]/50 dark:border-teal-400/50" />
        <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 border-r border-t border-[#0D9488]/50 dark:border-teal-400/50" />
        <span className="absolute bottom-1.5 left-1.5 h-1.5 w-1.5 border-b border-l border-[#0D9488]/50 dark:border-teal-400/50" />
        <span className="absolute bottom-1.5 right-1.5 h-1.5 w-1.5 border-b border-r border-[#0D9488]/50 dark:border-teal-400/50" />

        {/* Live animated inventory bars */}
        <div
          aria-hidden="true"
          className="relative flex h-8 w-9 items-end justify-between gap-[3px] px-0.5 pb-0.5 sm:h-10 sm:w-11 [@media(max-height:500px)]:h-7 [@media(max-height:500px)]:w-8"
        >
          {SIGNAL_BARS.map((bar, idx) => {
            const lit = progress >= idx * 18 + 8;
            return (
              <motion.span
                key={bar.id}
                initial={{ height: "12%", opacity: 0.25 }}
                animate={
                  isComplete
                    ? { height: `${bar.peakHeight}%`, opacity: 1 }
                    : {
                        height: [
                          `${bar.baseHeight}%`,
                          `${bar.peakHeight}%`,
                          `${bar.baseHeight}%`,
                        ],
                        opacity: lit ? 0.9 : 0.3,
                      }
                }
                transition={
                  isComplete
                    ? { duration: 0.3, ease: EDITORIAL_EASE }
                    : {
                        height: {
                          duration: 1.5,
                          repeat: Infinity,
                          delay: bar.delay,
                          ease: "easeInOut",
                        },
                        opacity: { duration: 0.35 },
                      }
                }
                className={`w-[5px] rounded-[2px] transition-colors duration-300 ${
                  lit
                    ? "bg-[#0D9488]/25 dark:bg-teal-400/30"
                    : "bg-slate-200 dark:bg-slate-700/80"
                }`}
              />
            );
          })}

          {/* Self-drawing forecast trendline SVG overlay */}
          <svg
            viewBox="0 0 44 40"
            fill="none"
            className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          >
            <motion.path
              d="M 3 27 L 12 20 L 22 23 L 32 12 L 41 6"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-[#0D9488] dark:text-teal-400"
              initial={{ pathLength: 0.08, opacity: 0.7 }}
              animate={{ pathLength: pathProgress, opacity: 1 }}
              transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
            />
            {isComplete && (
              <motion.circle
                cx="41"
                cy="6"
                r="3.2"
                className="fill-[#0D9488] dark:fill-teal-300"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.24, ease: EDITORIAL_EASE }}
              />
            )}
          </svg>
        </div>
      </div>
    </motion.div>
  );
}

export default function PageLoader({
  isLoading,
  onComplete,
  title = "UpStock AI",
}) {
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(true);
  const startTimeRef = useRef(Date.now());
  const progressRef = useRef(0);
  const isFinishingRef = useRef(false);

  const isComplete = progress >= 100;
  const stageLabel = getStageLabel(progress);

  // Split trailing "AI" for brand accent styling when present
  const hasAiSuffix = title.trim().endsWith(" AI");
  const primaryTitle = hasAiSuffix ? title.trim().slice(0, -3) : title;
  const accentTitle = hasAiSuffix ? "AI" : "";

  // Lock body scroll while loader is visible
  useEffect(() => {
    if (!visible) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [visible]);

  // Smooth asymptotic progress while initial API fetch is in flight
  useEffect(() => {
    if (!visible) return;
    let rafId = null;
    let lastTick = performance.now();

    const step = (now) => {
      if (isFinishingRef.current) return;
      const dt = Math.min(now - lastTick, 80);
      lastTick = now;

      const current = progressRef.current;
      const target = 90;
      const speed = current < 35 ? 0.0048 : current < 65 ? 0.0025 : 0.001;
      const next = Math.min(target, current + (target - current) * speed * dt);

      if (Math.round(next) !== Math.round(current)) {
        setProgress(Math.round(next));
      }
      progressRef.current = next;

      if (next < 89.8) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [visible]);

  // Once data resolves, sweep to 100%, hold briefly, then blur-lift out
  useEffect(() => {
    if (isLoading || isFinishingRef.current || !visible) return;
    isFinishingRef.current = true;

    let sweepRaf = null;
    let startDelayTimer = null;
    let holdTimer = null;

    const elapsed = Date.now() - startTimeRef.current;
    const waitMs = Math.max(0, MIN_VISIBLE_MS - elapsed - 320);

    const runSweepTo100 = () => {
      const from = progressRef.current;
      const sweepStart = performance.now();
      const sweepDuration = 340;

      const animateSweep = (now) => {
        const t = Math.min(1, (now - sweepStart) / sweepDuration);
        const eased = 1 - Math.pow(1 - t, 3);
        const value = from + (100 - from) * eased;
        progressRef.current = value;
        setProgress(Math.round(value));

        if (t < 1) {
          sweepRaf = requestAnimationFrame(animateSweep);
        } else {
          progressRef.current = 100;
          setProgress(100);
          holdTimer = setTimeout(() => {
            setVisible(false);
          }, COMPLETE_HOLD_MS);
        }
      };

      sweepRaf = requestAnimationFrame(animateSweep);
    };

    if (waitMs > 0) {
      startDelayTimer = setTimeout(runSweepTo100, waitMs);
    } else {
      runSweepTo100();
    }

    return () => {
      if (startDelayTimer) clearTimeout(startDelayTimer);
      if (holdTimer) clearTimeout(holdTimer);
      if (sweepRaf) cancelAnimationFrame(sweepRaf);
      isFinishingRef.current = false;
    };
  }, [isLoading, visible]);

  return (
    <AnimatePresence onExitComplete={onComplete}>
      {visible && (
        <motion.div
          key="page-loader"
          role="status"
          aria-live="polite"
          aria-label={`Loading ${title}: ${progress}%`}
          initial={{ opacity: 1 }}
          exit={{
            opacity: 0,
            y: -14,
            scale: 1.01,
            filter: "blur(6px)",
            transition: { duration: 0.45, ease: EDITORIAL_EASE },
          }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-x-hidden overflow-y-auto overscroll-none bg-blueprint-grid text-[#0F172A] dark:text-[#F8FAFC]"
          style={{
            paddingTop: "max(1.25rem, env(safe-area-inset-top))",
            paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))",
            paddingLeft: "max(1rem, env(safe-area-inset-left))",
            paddingRight: "max(1rem, env(safe-area-inset-right))",
          }}
        >
          {/* Clipped background effects layer so glow & scan line never create scroll overflow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
          >
            {/* Soft radial vignette so the blueprint grid frames the center */}
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.45)_0%,rgba(248,250,252,0.92)_68%,#F8FAFC_100%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(11,17,32,0.35)_0%,rgba(9,13,22,0.92)_68%,#090D16_100%)]" />

            {/* Subtle drifting teal ambient glow */}
            <div className="absolute inset-0 flex items-center justify-center">
              <motion.div
                animate={{ scale: [1, 1.08, 1], opacity: [0.45, 0.72, 0.45] }}
                transition={{ duration: 4.6, repeat: Infinity, ease: "easeInOut" }}
                className="h-[240px] w-[240px] rounded-full bg-[#0D9488]/10 blur-3xl dark:bg-teal-500/10 sm:h-[420px] sm:w-[420px] lg:h-[460px] lg:w-[460px]"
              />
            </div>

            {/* Subtle horizontal blueprint scan line */}
            <div className="animate-grid-scan absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#0D9488]/35 to-transparent dark:via-teal-400/30" />
          </div>

          {/* Foreground Content */}
          <div className="relative z-10 my-auto flex w-full max-w-[360px] flex-col items-center sm:max-w-md">
            <ForecastBrandMark progress={progress} isComplete={isComplete} />

            {/* Eyebrow */}
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.1, ease: EDITORIAL_EASE }}
              className="mt-5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#64748B] dark:text-slate-400 sm:mt-6 sm:text-[11px] sm:tracking-[0.22em] [@media(max-height:500px)]:mt-3"
            >
              — Inventory Intelligence
            </motion.p>

            {/* Brand Wordmark with masked rise reveal */}
            <div className="mt-1.5 overflow-hidden sm:mt-2 [@media(max-height:500px)]:mt-1">
              <motion.h1
                initial={{ opacity: 0, y: 24, filter: "blur(4px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                transition={{ duration: 0.5, delay: 0.16, ease: EDITORIAL_EASE }}
                className="whitespace-nowrap text-center text-[1.7rem] font-bold leading-tight tracking-tight text-[#0F172A] dark:text-white sm:text-4xl [@media(max-height:500px)]:text-2xl"
              >
                {primaryTitle}
                {accentTitle && (
                  <span className="ml-1.5 bg-gradient-to-r from-[#0F766E] to-[#14B8A6] bg-clip-text text-transparent dark:from-teal-300 dark:to-teal-500 sm:ml-2">
                    {accentTitle}
                  </span>
                )}
              </motion.h1>
            </div>

            {/* Subtle editorial subtitle */}
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.45, delay: 0.26, ease: EDITORIAL_EASE }}
              className="mt-1 max-w-[280px] text-center text-[11px] font-medium leading-snug text-[#64748B] dark:text-slate-400 sm:mt-1.5 sm:max-w-none sm:text-xs"
            >
              Demand Forecasting &amp; Multi-Store Control
            </motion.p>

            {/* Progress Card Surface */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.24, ease: EDITORIAL_EASE }}
              className="mt-6 w-full rounded-xl border border-[#E2E8F0] bg-white/85 px-3.5 py-3.5 shadow-[0_12px_36px_-18px_rgba(15,23,42,0.14)] backdrop-blur-md dark:border-[#1E293B] dark:bg-[#0F172A]/85 dark:shadow-[0_12px_36px_-18px_rgba(0,0,0,0.6)] sm:mt-8 sm:rounded-2xl sm:px-5 sm:py-4 [@media(max-height:500px)]:mt-4 [@media(max-height:500px)]:py-3"
            >
              {/* Status & Percentage Header */}
              <div className="mb-2.5 flex items-center justify-between gap-2.5 sm:mb-3 sm:gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  {isComplete ? (
                    <AnimatedCheckmark className="h-3.5 w-3.5 shrink-0 text-[#0D9488] dark:text-teal-400" />
                  ) : (
                    <span className="relative flex h-2 w-2 shrink-0">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#0D9488] opacity-60 dark:bg-teal-400" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-[#0D9488] dark:bg-teal-400" />
                    </span>
                  )}

                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={stageLabel}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
                      className={`truncate text-[11px] font-medium sm:text-xs ${
                        isComplete
                          ? "text-[#0D9488] dark:text-teal-300"
                          : "text-[#475569] dark:text-slate-300"
                      }`}
                    >
                      {stageLabel}
                    </motion.span>
                  </AnimatePresence>
                </div>

                <span className="shrink-0 min-w-[3.4ch] text-right text-xs font-bold tabular-nums tracking-tight text-[#0F172A] dark:text-white sm:text-sm">
                  {progress}%
                </span>
              </div>

              {/* Architectural Progress Track */}
              <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-slate-100 ring-1 ring-inset ring-[#E2E8F0] dark:bg-slate-800/80 dark:ring-[#1E293B] sm:h-2">
                <motion.div
                  className="relative h-full overflow-hidden rounded-full bg-gradient-to-r from-[#0F766E] via-[#0D9488] to-[#14B8A6] dark:from-teal-500 dark:via-teal-400 dark:to-teal-300"
                  initial={{ width: "0%" }}
                  animate={{ width: `${progress}%` }}
                  transition={{ duration: 0.16, ease: "linear" }}
                >
                  {/* Continuous glossy sheen traveling across the fill */}
                  <span
                    aria-hidden="true"
                    className="animate-loader-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/45 to-transparent"
                  />
                </motion.div>
              </div>

              {/* Milestone Ticks */}
              <div className="mt-2 flex items-center justify-between text-[9px] font-medium tabular-nums sm:mt-2.5 sm:text-[10px]">
                {MILESTONES.map((step) => {
                  const reached = progress >= step;
                  return (
                    <span
                      key={step}
                      className={`flex items-center gap-1 transition-colors duration-200 ${
                        reached
                          ? "text-[#0D9488] dark:text-teal-400"
                          : "text-[#94A3B8] dark:text-slate-500"
                      }`}
                    >
                      <span
                        className={`h-1 w-1 rounded-full transition-all duration-200 ${
                          reached
                            ? "scale-125 bg-[#0D9488] dark:bg-teal-400"
                            : "bg-slate-300 dark:bg-slate-700"
                        }`}
                      />
                      {step}%
                    </span>
                  );
                })}
              </div>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
