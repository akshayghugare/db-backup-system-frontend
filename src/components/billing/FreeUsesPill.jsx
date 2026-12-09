import { Link } from "react-router-dom";

import { useBilling } from "../../context/BillingContext.jsx";
import { ACTIVATION_REASONS } from "../../api/billing.js";
import { useT } from "../../i18n/I18nContext.jsx";
import { AlertIcon, CrownIcon, KeyIcon, ZapIcon } from "../Icons.jsx";

const TONES = {
  normal: {
    box: "border-violet-500/30 bg-violet-500/[0.08] text-violet-100 hover:border-violet-400/60 hover:bg-violet-500/15",
    on: "bg-linear-to-r from-violet-400 to-fuchsia-400",
    icon: "text-accent-soft",
  },
  low: {
    box: "border-amber-500/35 bg-amber-500/[0.08] text-amber-100 hover:border-amber-400/60 hover:bg-amber-500/15",
    on: "bg-amber-400",
    icon: "text-amber-300",
  },
  empty: {
    box: "border-rose-500/35 bg-rose-500/[0.08] text-rose-100 hover:border-rose-400/60 hover:bg-rose-500/15",
    on: "bg-rose-400",
    icon: "text-rose-300",
  },
};

const PILL = "inline-flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-[12.5px] font-medium transition-all duration-200";

/** Tiny meter: one segment per free operation (or a bar when there are many). */
function Meter({ left, total, tone }) {
  if (total <= 0) return null;
  if (total > 8) {
    return (
      <span className="relative hidden h-1.5 w-12 overflow-hidden rounded-full bg-tint/10 sm:inline-block" aria-hidden>
        <span className={`absolute inset-y-0 left-0 rounded-full ${TONES[tone].on}`} style={{ width: `${(left / total) * 100}%` }} />
      </span>
    );
  }
  return (
    <span className="hidden items-center gap-[3px] sm:inline-flex" aria-hidden>
      {Array.from({ length: total }, (_, index) => (
        <span key={index} className={`h-1.5 w-2.5 rounded-full ${index < left ? TONES[tone].on : "bg-tint/10"}`} />
      ))}
    </span>
  );
}

/** Header pill: free operations left (free tier) or a subtle Premium badge. Renders nothing for admins or while loading. */
export default function FreeUsesPill({ className = "" }) {
  const { data } = useBilling();
  const t = useT();
  if (!data || data.tier === "admin") return null;

  if (data.is_premium || data.tier === "premium") {
    if (data.payment_issue) {
      return (
        <Link
          to="/billing"
          className={`${PILL} border-amber-500/35 bg-amber-500/[0.08] text-amber-200 hover:border-amber-400/60 hover:bg-amber-500/15 ${className}`}
          title={t("Your last payment failed — update your payment method")}
        >
          <AlertIcon size={13} className="text-amber-300" />
          <span>{t("Payment issue")}</span>
        </Link>
      );
    }
    return (
      <Link
        to="/billing"
        className={`${PILL} border-fuchsia-500/25 bg-fuchsia-500/[0.06] text-fuchsia-100 hover:border-fuchsia-400/50 hover:bg-fuchsia-500/10 ${className}`}
        title={t("Premium plan — view billing")}
      >
        <CrownIcon size={13} className="text-fuchsia-300" />
        <span className="gradient-text font-semibold">{t("Premium")}</span>
      </Link>
    );
  }

  // No plan chosen yet / key not activated on this device.
  if (ACTIVATION_REASONS.includes(data.blocking_reason)) {
    const activating = data.blocking_reason === "LICENSE_NOT_ACTIVATED";
    const label = activating ? t("Activate your key") : t("Choose a plan");
    const hint = activating ? t("Activate your key to start backing up") : t("Choose a plan to start backing up");
    return (
      <Link to="/activate" className={`${PILL} ${TONES.normal.box} ${className}`} title={hint}>
        <KeyIcon size={13} className={TONES.normal.icon} />
        <span className="whitespace-nowrap">{label}</span>
      </Link>
    );
  }

  const total = Math.max(0, Number(data.free_uses?.total) || 0);
  const left = Math.max(0, Math.min(total, Number(data.free_uses?.left) || 0));
  const tone = left <= 0 ? "empty" : left === 1 ? "low" : "normal";
  const full =
    left <= 0
      ? t("Free operations used up")
      : total === 1
        ? t("{left} of {total} free operation left", { left, total })
        : t("{left} of {total} free operations left", { left, total });
  const short = left <= 0 ? t("0 left") : `${left}/${total}`;

  return (
    <Link to="/billing" className={`${PILL} ${TONES[tone].box} ${className}`} title={t("{status} — see plans", { status: full })} aria-label={t("{status}. See plans and billing.", { status: full })}>
      {tone === "empty" ? <AlertIcon size={13} className={TONES[tone].icon} /> : <ZapIcon size={13} className={TONES[tone].icon} />}
      <span className="hidden whitespace-nowrap sm:inline">{full}</span>
      <span className="whitespace-nowrap tabular-nums sm:hidden">{short}</span>
      <Meter left={left} total={total} tone={tone} />
    </Link>
  );
}
