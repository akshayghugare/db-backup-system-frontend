import { BanIcon, CrownIcon, GiftIcon, KeyIcon, ShieldIcon } from "../Icons.jsx";
import { StatusPill } from "../ui.jsx";
import { useT } from "../../i18n/I18nContext.jsx";
import { formatDate } from "./format.js";

const SUB_STATUS = {
  active: { pill: "COMPLETED", label: "Active" },
  trialing: { pill: "PENDING", label: "Trialing" },
  past_due: { pill: "WAITING", label: "Past due" },
  unpaid: { pill: "FAILED", label: "Unpaid" },
  incomplete: { pill: "WAITING", label: "Incomplete" },
  incomplete_expired: { pill: "ENDED", label: "Expired" },
  canceled: { pill: "ENDED", label: "Ended" },
  paused: { pill: "ENDED", label: "Paused" },
};

export const PREMIUM_STATUSES = ["active", "trialing", "past_due"];

export const isLiveSubscription = (subscription) => Boolean(subscription && PREMIUM_STATUSES.includes(subscription.status));

export function SubscriptionStatusPill({ subscription }) {
  const t = useT();
  if (!subscription) return null;
  const canceling = isLiveSubscription(subscription) && subscription.cancel_at_period_end;
  if (canceling) return <StatusPill status="WAITING" label={t("Canceling")} />;
  const style = SUB_STATUS[subscription.status] ?? { pill: "ENDED", label: subscription.status };
  return <StatusPill status={style.pill} label={t(style.label)} />;
}

const BADGE = {
  free: { box: "bg-raised text-muted ring-line-strong", icon: null, label: "Free" },
  premium: { box: "bg-fuchsia-500/12 text-fuchsia-200 ring-fuchsia-400/35", icon: <CrownIcon size={11} />, label: "Premium" },
  complimentary: { box: "bg-sky-500/10 text-sky-200 ring-sky-400/30", icon: <GiftIcon size={11} />, label: "Complimentary" },
  master: { box: "bg-amber-500/10 text-amber-200 ring-amber-400/30", icon: <GiftIcon size={11} />, label: "Full access (owner key)" },
  admin: { box: "bg-accent/15 text-accent-soft ring-accent/30", icon: <ShieldIcon size={11} />, label: "Admin" },
};

export function TierBadge({ kind }) {
  const t = useT();
  const style = BADGE[kind] ?? BADGE.free;
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[11.5px] font-semibold ring-1 ring-inset ${style.box}`}>
      {style.icon}
      {t(style.label)}
    </span>
  );
}

const LICENSE_STATE = {
  active: { pill: "COMPLETED", label: "Active", text: "text-emerald-300" },
  expired: { pill: "WAITING", label: "Expired", text: "text-amber-300" },
  revoked: { pill: "FAILED", label: "Revoked", text: "text-rose-300" },
};

export function LicenseStatePill({ state }) {
  const t = useT();
  const style = LICENSE_STATE[state] ?? { pill: "ENDED", label: state || "—" };
  return <StatusPill status={style.pill} label={t(style.label)} />;
}

/** Small "Key ••AB12 · Active" badge for the users table. */
export function LicenseBadge({ license }) {
  const t = useT();
  if (!license) return null;
  const style = LICENSE_STATE[license.state] ?? { label: license.state, text: "text-faint" };
  const stateLabel = t(style.label);
  return (
    <span
      className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-field/70 px-1.5 py-0.5 text-[10.5px] text-faint ring-1 ring-inset ring-line"
      title={`${t("License key ending in {last4}", { last4: license.last4 ?? "????" })} — ${stateLabel}${license.desktops != null ? ` · ${t(license.desktops === 1 ? "{count} computer" : "{count} computers", { count: license.desktops })}` : ""}${license.revoked_reason ? ` · ${license.revoked_reason}` : ""}`}
    >
      <KeyIcon size={10} />
      <span className="font-mono">{t("Key ••{last4}", { last4: license.last4 ?? "????" })}</span>
      <span className={`font-semibold ${style.text}`}>{stateLabel}</span>
    </span>
  );
}

/** Plan column of the users table: tier badge + subscription status and renew / end date (+ license key badge). */
export function PlanCell({ plan, license }) {
  const t = useT();
  if (!plan) return <span className="text-faint">—</span>;
  const kind = plan.tier === "admin" ? "admin" : plan.source === "master" ? "master" : plan.source === "complimentary" ? "complimentary" : plan.tier === "premium" ? "premium" : "free";
  const sub = plan.subscription;
  const live = isLiveSubscription(sub);
  return (
    <span className="flex flex-col items-start gap-1">
      <TierBadge kind={kind} />
      {kind === "complimentary" && plan.comp_premium_until && (
        <span className="text-[11px] text-faint">{t("until {date}", { date: formatDate(plan.comp_premium_until) })}</span>
      )}
      {sub && kind !== "admin" && (
        <span className="flex flex-wrap items-center gap-1.5 text-[11px] text-faint">
          <SubscriptionStatusPill subscription={sub} />
          {sub.current_period_end && (
            <span className="whitespace-nowrap">
              {t(live ? (sub.cancel_at_period_end ? "ends {date}" : "renews {date}") : "ended {date}", { date: formatDate(sub.current_period_end) })}
            </span>
          )}
        </span>
      )}
      {license && kind !== "admin" && <LicenseBadge license={license} />}
    </span>
  );
}

export function BlockedPill({ reason }) {
  const t = useT();
  return (
    <span
      title={reason ? t("Blocked: {reason}", { reason }) : t("Blocked (no reason given)")}
      className="inline-flex cursor-help items-center gap-1 rounded-full bg-rose-500/12 px-2 py-0.5 text-[10.5px] font-semibold text-rose-300 ring-1 ring-inset ring-rose-400/35"
    >
      <BanIcon size={10} /> {t("Blocked")}
    </span>
  );
}

/** used / total meter for free operations. */
export function FreeRunsMeter({ freeUses, tier, freePlanActive }) {
  const t = useT();
  if (!freeUses) return <span className="text-faint">—</span>;
  if (tier === "admin") return <span className="text-[12px] text-faint">{t("Unlimited")}</span>;
  const { used = 0, total = 0, bonus = 0 } = freeUses;
  const percent = total > 0 ? Math.min(100, (used / total) * 100) : used > 0 ? 100 : 0;
  const full = used >= total;
  return (
    <span className="block w-[120px]" title={`${t("{used} of {total} free operations used", { used, total })}${bonus ? ` ${t("(includes {bonus} bonus)", { bonus })}` : ""}`}>
      <span className="flex items-baseline justify-between text-[11.5px]">
        <span className={`font-semibold tabular-nums ${full ? "text-amber-300" : "text-ink"}`}>
          {used}
          <span className="font-normal text-faint"> / {total}</span>
        </span>
        {bonus > 0 && <span className="text-[10.5px] text-accent-soft">{t("+{bonus} bonus", { bonus })}</span>}
      </span>
      <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-track ring-1 ring-inset ring-tint/5">
        <span
          className={`block h-full rounded-full bg-linear-to-r transition-[width] duration-700 ${full ? "from-amber-500 to-orange-400" : "from-violet-600 to-fuchsia-500"}`}
          style={{ width: `${percent}%` }}
        />
      </span>
      {tier === "premium" && <span className="mt-0.5 block text-[10.5px] text-faint">{t("premium — not counted")}</span>}
      {tier !== "premium" && freePlanActive === false && <span className="mt-0.5 block text-[10.5px] text-faint">{t("free plan not started")}</span>}
    </span>
  );
}
