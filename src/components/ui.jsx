import { useEffect, useRef, useState } from "react";

import { useT } from "../i18n/I18nContext.jsx";
import { AlertIcon, CheckCircleIcon, EyeIcon, EyeOffIcon, XCircleIcon } from "./Icons.jsx";

export function Field({ label, tech, hint, children }) {
  return (
    <label className="block space-y-1.5">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-[12.5px] font-medium text-muted">{label}</span>
        {tech && <code className="tech">{tech}</code>}
      </span>
      {children}
      {hint && <span className="block text-xs text-faint">{hint}</span>}
    </label>
  );
}

export function PasswordInput({ value, onChange, placeholder, disabled, autoComplete = "new-password", id }) {
  const [visible, setVisible] = useState(false);
  const t = useT();
  return (
    <span className="relative block">
      <input
        id={id}
        type={visible ? "text" : "password"}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete={autoComplete}
        disabled={disabled}
        className="field pe-11"
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        className="absolute end-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-faint transition-colors hover:bg-accent/15 hover:text-accent-soft"
        aria-label={visible ? t("Hide password") : t("Show password")}
        disabled={disabled}
      >
        {visible ? <EyeOffIcon /> : <EyeIcon />}
      </button>
    </span>
  );
}

export function Toggle({ checked, onChange, disabled, label }) {
  const t = useT();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2 text-[12px] font-medium text-muted disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span
        className={`relative h-[24px] w-[44px] rounded-full ring-1 ring-inset transition-all duration-300 ${
          checked
            ? "bg-linear-to-r from-purple-500 to-fuchsia-400 shadow-[0_0_16px_-2px_rgb(72_229_255/0.6)] ring-transparent"
            : "bg-tint/10 ring-tint/15"
        }`}
      >
        <span
          className={`absolute left-[3px] top-[3px] h-[18px] w-[18px] rounded-full shadow-[0_2px_6px_rgb(0_0_0/0.4)] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
            checked ? "translate-x-[20px] bg-white" : "bg-[#dde6ff]"
          }`}
        />
      </span>
      <span className="min-w-[24px] text-start">{checked ? t("On") : t("Off")}</span>
    </button>
  );
}

export function StepBadge({ children, done = false }) {
  return (
    <span
      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-[11.5px] font-medium transition-all duration-300 ${
        done
          ? "bg-emerald-500/15 text-emerald-300 shadow-[0_0_14px_-4px_rgb(69_230_160/0.7)] ring-1 ring-emerald-400/45"
          : "bg-[radial-gradient(circle_at_32%_28%,rgb(126_237_255/0.9),var(--color-accent)_58%,#2b2370)] text-white shadow-[0_0_16px_-4px_rgb(72_229_255/0.6)] ring-1 ring-inset ring-white/25"
      }`}
    >
      {done ? <CheckSmall /> : children}
    </span>
  );
}

function CheckSmall() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12l5 5L20 7" strokeDasharray="24" className="animate-check" />
    </svg>
  );
}

const STATUS_STYLES = {
  PENDING: { box: "bg-sky-500/10 text-sky-300 ring-sky-400/30", dot: "bg-sky-400", live: true },
  IN_PROGRESS: { box: "bg-violet-500/15 text-violet-200 ring-violet-400/40", dot: "bg-violet-400", live: true },
  COMPLETED: { box: "bg-emerald-500/10 text-emerald-300 ring-emerald-400/30", dot: "bg-emerald-400" },
  FAILED: { box: "bg-rose-500/10 text-rose-300 ring-rose-400/30", dot: "bg-rose-400" },
  APPROVED: { box: "bg-emerald-500/10 text-emerald-300 ring-emerald-400/30", dot: "bg-emerald-400" },
  REJECTED: { box: "bg-rose-500/10 text-rose-300 ring-rose-400/30", dot: "bg-rose-400" },
  WAITING: { box: "bg-amber-500/10 text-amber-300 ring-amber-400/30", dot: "bg-amber-400", live: true },
};

export function StatusPill({ status, label }) {
  const style = STATUS_STYLES[status] ?? { box: "bg-raised text-muted ring-line", dot: "bg-faint" };
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 font-mono text-[10px] font-medium uppercase leading-none tracking-[0.1em] ring-1 ring-inset ${style.box}`}>
      <span className="relative inline-flex h-1.5 w-1.5">
        {style.live && <span className={`absolute inset-0 rounded-full ${style.dot} animate-ping-slow`} />}
        <span className={`relative h-1.5 w-1.5 rounded-full shadow-[0_0_8px_currentColor] ${style.dot}`} />
      </span>
      {label}
    </span>
  );
}

/** Brand mark: a small planet with a spinning orbit ring (JARVIS Aurora Orbital core). */
export function BrandMark({ size = "md" }) {
  const box = size === "lg" ? "h-14 w-14" : size === "sm" ? "h-8 w-8" : "h-10 w-10";
  return <span className={`brand-orb ${box}`} aria-hidden />;
}

/** Full-screen branded loader used while the session is checked: the core with two orbits. */
export function BrandLoader({ label }) {
  const t = useT();
  const text = label ?? t("Loading…");
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6" role="status" aria-live="polite">
      <div className="relative flex h-32 w-32 items-center justify-center">
        <span className="absolute inset-0 rounded-full border border-tint/10" />
        <span className="absolute inset-0 animate-spin rounded-full border border-transparent border-t-fuchsia-400 border-r-violet-400/60 [animation-duration:1.4s]" />
        <span className="absolute inset-4 animate-spin-slow rounded-full border border-transparent border-b-purple-400/80 [animation-direction:reverse]" />
        <span className="absolute inset-8 rounded-full bg-fuchsia-400/10 blur-xl" />
        <span className="animate-glow-pulse rounded-full">
          <BrandMark size="lg" />
        </span>
      </div>
      <div className="text-center">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">{text}</p>
        <LoadingDots className="mt-3" />
      </div>
    </div>
  );
}

export function LoadingDots({ className = "" }) {
  return (
    <span className={`inline-flex items-center gap-1 ${className}`} aria-hidden>
      {[0, 150, 300].map((delay) => (
        <span key={delay} className="h-1.5 w-1.5 animate-bounce rounded-full bg-accent-soft" style={{ animationDelay: `${delay}ms` }} />
      ))}
    </span>
  );
}

/** Animated linear progress bar with moving stripes and a shimmer sweep. */
export function ProgressBar({ percent, size = "md", tone = "accent", animated = true, indeterminate = false }) {
  if (indeterminate) {
    const h = size === "sm" ? "h-1.5" : size === "lg" ? "h-3.5" : "h-2.5";
    return (
      <div className={`relative w-full overflow-hidden rounded-full bg-track ring-1 ring-inset ring-tint/5 ${h}`} role="progressbar" aria-busy="true">
        <div className="absolute inset-y-0 left-0 w-1/3 animate-indeterminate rounded-full bg-linear-to-r from-violet-500 via-fuchsia-400 to-violet-500 shadow-[0_0_14px_rgb(72_229_255/0.55)]" />
      </div>
    );
  }
  const height = size === "sm" ? "h-1.5" : size === "lg" ? "h-3.5" : "h-2.5";
  const fill =
    tone === "success"
      ? "from-emerald-500 to-teal-400"
      : tone === "danger"
        ? "from-rose-600 to-pink-500"
        : "from-violet-500 via-purple-400 to-fuchsia-400";
  const value = Math.max(0, Math.min(100, percent));
  return (
    <div
      className={`relative w-full overflow-hidden rounded-full bg-track ring-1 ring-inset ring-tint/5 ${height}`}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
    >
      <div
        className={`relative h-full overflow-hidden rounded-full bg-linear-to-r ${fill} shadow-[0_0_14px_rgb(72_229_255/0.5)] transition-[width] duration-700 ease-out`}
        style={{ width: `${value}%` }}
      >
        {animated && (
          <>
            <span
              className="absolute inset-0 animate-stripes opacity-25"
              style={{
                backgroundImage:
                  "linear-gradient(45deg, rgba(255,255,255,.55) 25%, transparent 25%, transparent 50%, rgba(255,255,255,.55) 50%, rgba(255,255,255,.55) 75%, transparent 75%, transparent)",
                backgroundSize: "28px 28px",
              }}
            />
            <span className="absolute inset-0 animate-shimmer bg-linear-to-r from-transparent via-tint/40 to-transparent" />
          </>
        )}
      </div>
    </div>
  );
}

/** Circular progress ring with the percentage in the middle. */
export function ProgressRing({ percent, size = 96, stroke = 8, children }) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const value = Math.max(0, Math.min(100, percent));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <defs>
          <linearGradient id="ring-gradient" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#9b7bff" />
            <stop offset="100%" stopColor="#48e5ff" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={radius} stroke="var(--color-track)" strokeWidth={stroke} fill="none" />
        {/* HUD tick ring inside the track */}
        {radius - stroke - 4 > 8 && (
          <circle cx={size / 2} cy={size / 2} r={radius - stroke - 4} stroke="var(--color-tint)" strokeOpacity="0.16" strokeWidth="2" strokeDasharray="1 5" fill="none" />
        )}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="url(#ring-gradient)"
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - value / 100)}
          style={{ transition: "stroke-dashoffset 0.7s ease-out", filter: "drop-shadow(0 0 7px rgb(72 229 255 / 0.55))" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

/** Counts up from the previous value to the new one. */
export function AnimatedNumber({ value, duration = 900, format = (n) => Math.round(n).toLocaleString("en-US") }) {
  const [display, setDisplay] = useState(0);
  // The value currently on screen (survives re-renders and React StrictMode's double effects).
  const shownRef = useRef(0);
  useEffect(() => {
    const target = Number(value) || 0;
    const from = shownRef.current;
    const show = (n) => {
      shownRef.current = n;
      setDisplay(n);
    };
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (from === target || reduced) {
      show(target);
      return undefined;
    }
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      show(t < 1 ? from + (target - from) * (1 - Math.pow(1 - t, 3)) : target);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    // Always end on the real value, even if animation frames do not run (background tab).
    const settle = setTimeout(() => show(target), duration + 100);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(settle);
    };
  }, [value, duration]);
  return <span className="tabular-nums">{format(display)}</span>;
}

const ALERT_TONES = {
  error: { box: "border-rose-500/35 bg-rose-500/[0.07] text-rose-200", icon: <XCircleIcon size={16} className="text-rose-400" /> },
  warning: { box: "border-amber-500/35 bg-amber-500/[0.07] text-amber-200", icon: <AlertIcon size={16} className="text-amber-400" /> },
  success: { box: "border-emerald-500/35 bg-emerald-500/[0.07] text-emerald-200", icon: <CheckCircleIcon size={16} className="text-emerald-400" /> },
  info: { box: "border-fuchsia-400/30 bg-fuchsia-400/[0.06] text-fuchsia-100", icon: <AlertIcon size={16} className="text-fuchsia-300" /> },
};

export function Alert({ tone = "info", children, className = "", role, animation = "animate-fade-up" }) {
  const style = ALERT_TONES[tone];
  return (
    <div role={role ?? (tone === "error" ? "alert" : undefined)} className={`flex ${animation} items-start gap-2.5 rounded-2xl border px-4 py-3 text-[13px] backdrop-blur-sm ${style.box} ${className}`}>
      <span className="mt-px">{style.icon}</span>
      <div className="min-w-0 flex-1 break-words">{children}</div>
    </div>
  );
}

const AVATAR_GRADIENTS = [
  "from-violet-500 to-fuchsia-500",
  "from-purple-500 to-indigo-500",
  "from-fuchsia-500 to-pink-500",
  "from-indigo-500 to-violet-500",
  "from-sky-500 to-violet-500",
];

export function Avatar({ name = "", size = "md" }) {
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "?";
  const hash = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const box = size === "sm" ? "h-8 w-8 text-[11px]" : size === "lg" ? "h-11 w-11 text-sm" : "h-9 w-9 text-xs";
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-linear-to-br font-bold text-white ring-2 ring-tint/10 ${AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length]} ${box}`}
      aria-hidden
    >
      {initials}
    </span>
  );
}

export function EmptyState({ icon, title, children }) {
  return (
    <div className="flex animate-fade-in flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <span className="relative mb-2 inline-flex h-14 w-14 items-center justify-center rounded-full text-glow">
        <span className="absolute inset-0 rounded-full border border-dashed border-glow/30" />
        <span className="absolute inset-[-7px] animate-orbit rounded-full border border-transparent border-t-glow/40 [animation-duration:9s]" />
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-glow/10 ring-1 ring-inset ring-glow/25">{icon}</span>
      </span>
      <p className="text-[15px] font-medium text-ink">{title}</p>
      {children && <p className="max-w-sm text-[13px] text-faint">{children}</p>}
    </div>
  );
}

export function SkeletonRows({ rows = 4, cols = 5 }) {
  return Array.from({ length: rows }, (_, row) => (
    <tr key={row} className="border-t border-line">
      {Array.from({ length: cols }, (_, col) => (
        <td key={col} className="px-4 py-3.5">
          <div className="skeleton h-3.5" style={{ width: `${55 + ((row * 7 + col * 13) % 40)}%` }} />
        </td>
      ))}
    </tr>
  ));
}

export function SectionHeader({ step, done, icon, title, subtitle, right }) {
  return (
    <div className="panel-header">
      <div className="flex min-w-0 items-start gap-3">
        {step ? <StepBadge done={done}>{step}</StepBadge> : icon}
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-[15.5px] font-medium tracking-[-0.01em] text-ink">{title}</h2>
          {subtitle && <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{subtitle}</p>}
        </div>
      </div>
      {right}
    </div>
  );
}
