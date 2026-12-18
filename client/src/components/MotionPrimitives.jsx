import { useEffect, useRef, useState } from "react";
import {
  motion,
  useMotionTemplate,
  useMotionValue,
} from "framer-motion";
import { formatCurrency, formatNumber } from "../utils/formatters";

export const EDITORIAL_EASE = [0.22, 1, 0.36, 1];

export const staggerContainerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.06,
      delayChildren: 0.02,
    },
  },
};

export const blurFadeUpVariants = {
  hidden: {
    opacity: 0,
    y: 12,
    filter: "blur(4px)",
  },
  visible: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: {
      duration: 0.32,
      ease: EDITORIAL_EASE,
    },
  },
};

export const fadeDownVariants = {
  hidden: {
    opacity: 0,
    y: -10,
  },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.28,
      ease: EDITORIAL_EASE,
    },
  },
};

export function DashboardStaggerContainer({ children, className = "" }) {
  return (
    <motion.div
      variants={staggerContainerVariants}
      initial="hidden"
      animate="visible"
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function BlurFadeUpBlock({ children, className = "", delay = 0 }) {
  return (
    <motion.div
      variants={blurFadeUpVariants}
      transition={{ duration: 0.32, delay, ease: EDITORIAL_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function FadeDownBlock({ children, className = "" }) {
  return (
    <motion.div
      variants={fadeDownVariants}
      initial="hidden"
      animate="visible"
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function SpotlightSurface({
  children,
  className = "",
  hoverLift = true,
  spotlightColor = "rgba(13, 148, 136, 0.07)",
}) {
  const mouseX = useMotionValue(-300);
  const mouseY = useMotionValue(-300);
  const [hovered, setHovered] = useState(false);

  const background = useMotionTemplate`radial-gradient(280px circle at ${mouseX}px ${mouseY}px, ${spotlightColor}, transparent 75%)`;

  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
  };

  return (
    <motion.div
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      whileHover={hoverLift ? { y: -2 } : undefined}
      transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
      className={`group relative overflow-hidden rounded-xl border border-[#E2E8F0] bg-white transition-colors duration-200 hover:border-slate-300 dark:border-[#1E293B] dark:bg-[#0F172A] dark:hover:border-slate-700 ${className}`}
    >
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          background,
          opacity: hovered ? 1 : 0,
        }}
      />
      <div className="relative z-10">{children}</div>
    </motion.div>
  );
}

export function AnimatedCountUp({
  value = 0,
  format = "number",
  decimals = 0,
  suffix = "",
  duration = 520,
}) {
  const target = Number(value || 0);
  const [display, setDisplay] = useState(0);
  const rafRef = useRef(null);
  const prevTargetRef = useRef(0);

  useEffect(() => {
    const startVal = prevTargetRef.current;
    const endVal = Number.isFinite(target) ? target : 0;
    const startTime = performance.now();

    const step = (now) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      const current = startVal + (endVal - startVal) * eased;
      setDisplay(current);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        prevTargetRef.current = endVal;
      }
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [target, duration]);

  let formatted;
  if (format === "currency") {
    formatted = formatCurrency(display);
  } else {
    formatted = formatNumber(display, decimals);
  }

  return (
    <span className="tabular-nums">
      {formatted}
      {suffix}
    </span>
  );
}

export function TactileButton({
  children,
  className = "",
  disabled = false,
  onClick,
  type = "button",
  ...rest
}) {
  return (
    <motion.button
      type={type}
      disabled={disabled}
      onClick={onClick}
      whileHover={disabled ? undefined : { y: -1 }}
      whileTap={disabled ? undefined : { scale: 0.97 }}
      transition={{ duration: 0.15, ease: EDITORIAL_EASE }}
      className={className}
      {...rest}
    >
      {children}
    </motion.button>
  );
}

export function LowStockPulseDot({ className = "" }) {
  return (
    <span className={`relative inline-flex h-2 w-2 shrink-0 ${className}`}>
      <motion.span
        animate={{ scale: [1, 1.85, 1], opacity: [0.65, 0, 0.65] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
        className="absolute inline-flex h-full w-full rounded-full bg-[#E11D48]"
      />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-[#E11D48]" />
    </span>
  );
}

export function StockProgressBar({
  pct = 0,
  barColor = "#0D9488",
  heightClass = "h-1.5",
}) {
  const clamped = Math.max(0, Math.min(100, Number(pct || 0)));
  return (
    <div className={`w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 ${heightClass}`}>
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${clamped}%` }}
        transition={{ duration: 0.55, ease: EDITORIAL_EASE }}
        className="h-full rounded-full"
        style={{ backgroundColor: barColor }}
      />
    </div>
  );
}

export function AnimatedCheckmark({ className = "h-4 w-4 text-[#0D9488]" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <motion.path
        d="M5 13l4 4L19 7"
        initial={{ pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.35, ease: EDITORIAL_EASE }}
      />
    </svg>
  );
}
