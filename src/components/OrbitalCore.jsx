import { useId } from "react";

/**
 * Decorative JARVIS "core": a planet with a tilted orbit and a satellite travelling along it, plus HUD tags pinned
 * to the left and right with lead lines. Purely visual: the tags only show text passed in by the caller.
 *
 *   left / right: { icon, title, detail?, tone?: "ice" | "violet" | "ok" | "warn" }
 *   active: speeds the satellite up (e.g. while a copy is running)
 */
const TONES = {
  ice: { pip: "bg-fuchsia-400/15 text-fuchsia-300", dot: "#48e5ff" },
  violet: { pip: "bg-violet-400/15 text-violet-300", dot: "#9b7bff" },
  ok: { pip: "bg-emerald-400/15 text-emerald-300", dot: "#45e6a0" },
  warn: { pip: "bg-amber-400/15 text-amber-300", dot: "#fbbf24" },
};

function HudTag({ tag, side }) {
  const tone = TONES[tag.tone] ?? TONES.ice;
  return (
    <div
      className={`absolute top-1/2 z-10 flex max-w-[46%] -translate-y-1/2 items-center gap-2.5 rounded-full py-1.5 pe-3.5 ps-1.5 glass-menu ${
        side === "left" ? "start-0" : "end-0"
      }`}
    >
      <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${tone.pip}`}>{tag.icon}</span>
      <span className="min-w-0 leading-tight">
        <b className="block truncate text-[12.5px] font-medium text-ink">{tag.title}</b>
        {tag.detail && <span className="block truncate font-mono text-[10.5px] text-faint">{tag.detail}</span>}
      </span>
    </div>
  );
}

export default function OrbitalCore({ left, right, active = false, className = "", height = 260 }) {
  const id = useId().replace(/:/g, "");
  const duration = active ? "5s" : "16s";
  // Ellipse orbit around the centre (viewBox 600 × 260).
  const orbit = "M70,130 a230,58 0 1,0 460,0 a230,58 0 1,0 -460,0";
  return (
    <div className={`relative w-full ${className}`} style={{ height }}>
      <svg viewBox="0 0 600 260" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid meet" aria-hidden>
        <defs>
          <radialGradient id={`planet-${id}`} cx="0.36" cy="0.3" r="0.75">
            <stop offset="0" stopColor="#e9fbff" />
            <stop offset="0.22" stopColor="#7eedff" />
            <stop offset="0.5" stopColor="#638cff" />
            <stop offset="0.78" stopColor="#3a2a78" />
            <stop offset="1" stopColor="#0a0f24" />
          </radialGradient>
          <radialGradient id={`halo-${id}`} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0.55" stopColor="#638cff" stopOpacity="0.35" />
            <stop offset="1" stopColor="#638cff" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`ring-${id}`} x1="0" x2="1">
            <stop offset="0" stopColor="#9b7bff" stopOpacity="0.15" />
            <stop offset="0.5" stopColor="#48e5ff" stopOpacity="0.7" />
            <stop offset="1" stopColor="#9b7bff" stopOpacity="0.15" />
          </linearGradient>
          <filter id={`glow-${id}`} x="-200%" y="-200%" width="500%" height="500%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
        </defs>

        {/* Link between the two tags */}
        <path d="M60 130 H540" stroke="var(--color-tint)" strokeOpacity="0.08" strokeWidth="1" />
        <path
          d="M60 130 H540"
          stroke={`url(#ring-${id})`}
          strokeWidth="1.5"
          strokeDasharray="6 8"
          className={active ? "animate-flow" : ""}
          opacity={active ? 1 : 0.55}
        />

        <g transform="rotate(-8 300 130)">
          {/* back half of the orbit (behind the planet) */}
          <path d="M70,130 a230,58 0 0,1 460,0" fill="none" stroke={`url(#ring-${id})`} strokeWidth="1.2" />
          {/* outer orbit */}
          <ellipse cx="300" cy="130" rx="280" ry="78" fill="none" stroke="#9b7bff" strokeOpacity="0.16" strokeDasharray="2 7" />
        </g>

        {/* planet */}
        <circle cx="300" cy="130" r="96" fill={`url(#halo-${id})`} />
        <circle cx="300" cy="130" r="62" fill={`url(#planet-${id})`} />
        <circle cx="300" cy="130" r="62" fill="none" stroke="#7eedff" strokeOpacity="0.35" />

        <g transform="rotate(-8 300 130)">
          {/* front half of the orbit (in front of the planet) */}
          <path d="M530,130 a230,58 0 0,1 -460,0" fill="none" stroke={`url(#ring-${id})`} strokeWidth="1.6" />
          {/* satellite */}
          <circle r="7" fill="#48e5ff" filter={`url(#glow-${id})`} opacity="0.9">
            <animateMotion dur={duration} repeatCount="indefinite" path={orbit} />
          </circle>
          <circle r="3.2" fill="#e9fbff">
            <animateMotion dur={duration} repeatCount="indefinite" path={orbit} />
          </circle>
        </g>
      </svg>
      {left && <HudTag tag={left} side="left" />}
      {right && <HudTag tag={right} side="right" />}
    </div>
  );
}
