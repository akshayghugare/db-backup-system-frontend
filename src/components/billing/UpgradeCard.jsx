import { Link } from "react-router-dom";

import { formatInterval, formatMoney, formatPlanPrice, formatPromotionDiscount, openBilling, paymentMode } from "../../api/billing.js";
import { useBilling } from "../../context/BillingContext.jsx";
import { ArrowRightIcon, CheckIcon, CrownIcon, ExternalLinkIcon, LockIcon, SparklesIcon, TagIcon } from "../Icons.jsx";

export const featuredPlan = (plans) => (plans ?? []).find((plan) => plan.is_featured) ?? (plans ?? [])[0] ?? null;

/** Up to `count` short benefits: the featured plan's own list, else derived from the premium-only features. */
export const planBenefits = (data, plan, count = 3) => {
  const own = (plan?.benefits ?? []).filter(Boolean);
  if (own.length) return own.slice(0, count);
  const paid = (data?.features ?? []).filter((feature) => feature.tier === "paid").map((feature) => feature.label);
  return ["Unlimited backup & restore operations", ...paid].slice(0, count);
};

function copyFor(reason, data, featureLabel) {
  const left = Number(data.free_uses?.left) || 0;
  if (reason === "feature") {
    return {
      icon: <LockIcon size={16} />,
      headline: `${featureLabel || "This option"} is a Premium feature`,
      message: "Upgrade to unlock it, along with unlimited backup & restore operations.",
    };
  }
  if (reason === "reminder" && left > 0) {
    return {
      icon: <SparklesIcon size={16} />,
      headline: `You have ${left} free operation${left === 1 ? "" : "s"} left`,
      message: "Enjoying it? Premium gives you unlimited operations whenever you're ready.",
    };
  }
  if (data.free_uses?.device_exhausted) {
    return {
      icon: <CrownIcon size={16} />,
      headline: "No free operations left on this computer",
      message: "The free operations on this computer have already been used by another account. Subscribe to keep backing up and restoring without limits.",
    };
  }
  return {
    icon: <CrownIcon size={16} />,
    headline: data.upgrade?.headline || "You've used your free operations",
    message: data.upgrade?.message || "Subscribe to keep backing up and restoring without limits.",
  };
}

function UpgradeAction({ data, compact }) {
  const mode = paymentMode(data.billing);
  const label = compact ? "See plans" : "Upgrade to Premium";
  const cls = `btn-accent ${compact ? "btn-sm" : ""}`;
  if (mode === "external") {
    return (
      <button type="button" className={cls} onClick={() => openBilling(data.billing, "/billing")} title="Opens the website in your browser">
        {label}
        <ExternalLinkIcon size={13} />
      </button>
    );
  }
  return (
    <Link to="/billing" className={`${cls} no-underline`}>
      {label}
      <ArrowRightIcon size={13} />
    </Link>
  );
}

/**
 * Inline (never a popup) upgrade card.
 * reason: "limit" (free operations used up) | "feature" (premium-only option) | "reminder" (gentle, operations still left)
 */
export default function UpgradeCard({ reason = "limit", featureLabel, compact = false, className = "" }) {
  const { data } = useBilling();
  if (!data || data.is_premium || data.tier !== "free") return null;

  const copy = copyFor(reason, data, featureLabel);
  const plan = featuredPlan(data.plans);
  const promotion = data.promotion;
  const discount = formatPromotionDiscount(promotion);
  const soft = reason === "reminder";

  if (compact) {
    return (
      <section
        aria-label="Upgrade to Premium"
        className={`flex animate-fade-up flex-wrap items-center gap-3 rounded-xl border px-3.5 py-2.5 ${
          soft ? "border-line bg-raised/40" : "border-violet-500/30 bg-violet-500/[0.07]"
        } ${className}`}
      >
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-accent-soft ring-1 ring-inset ring-accent/25">
          {copy.icon}
        </span>
        <p className="min-w-0 flex-1 text-[13px]">
          <span className="font-semibold text-ink">{copy.headline}</span>
          {plan && <span className="text-faint"> · Premium from {formatPlanPrice(plan)}</span>}
          {promotion && discount && <span className="text-fuchsia-200"> · {discount} with {promotion.code}</span>}
        </p>
        <UpgradeAction data={data} compact />
      </section>
    );
  }

  const benefits = planBenefits(data, plan);
  return (
    <section
      aria-label="Upgrade to Premium"
      className={`@container panel relative animate-fade-up overflow-hidden p-5 ${soft ? "" : "border-violet-500/35"} ${className}`}
    >
      <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-fuchsia-600/10 blur-3xl" />
      <div className="relative flex flex-col gap-5 @xl:flex-row @xl:items-center @xl:justify-between">
        <div className="min-w-0 max-w-xl">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-violet-600 to-fuchsia-600 text-white shadow-lg shadow-violet-950/50">
              {copy.icon}
            </span>
            <div className="min-w-0">
              <p className="eyebrow">Premium</p>
              <h3 className="text-[16px] font-bold tracking-tight text-ink">{copy.headline}</h3>
              <p className="mt-1 text-[13px] leading-relaxed text-muted">{copy.message}</p>
            </div>
          </div>
          {benefits.length > 0 && (
            <ul className="mt-4 grid gap-1.5 @md:grid-cols-2">
              {benefits.map((benefit) => (
                <li key={benefit} className="flex items-start gap-2 text-[12.5px] text-muted">
                  <CheckIcon size={13} className="mt-0.5 text-emerald-400" />
                  {benefit}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-start gap-2.5 @xl:items-end">
          {plan && (
            <p className="text-[13px] text-faint">
              <span className="text-[20px] font-bold text-ink">{formatMoney(plan.amount, plan.currency)}</span> /{" "}
              {formatInterval(plan.interval, plan.interval_count)}
            </p>
          )}
          {promotion && discount && (
            <p className="inline-flex items-center gap-1.5 rounded-full border border-fuchsia-500/30 bg-fuchsia-500/[0.08] px-2.5 py-1 text-[11.5px] text-fuchsia-100">
              <TagIcon size={11} className="text-fuchsia-300" />
              {discount} with <code className="font-mono font-semibold">{promotion.code}</code>
            </p>
          )}
          <UpgradeAction data={data} compact={false} />
        </div>
      </div>
    </section>
  );
}
