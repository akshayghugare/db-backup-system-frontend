import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";

import {
  changePlan,
  formatDate,
  formatInterval,
  formatMoney,
  formatPlanPrice,
  formatPromotionDiscount,
  formatPromotionDuration,
  listMyPayments,
  openBilling,
  openPortal,
  paymentMode,
  startCheckout,
  startFreePlan,
  syncCheckout,
} from "../api/billing.js";
import CopyButton from "../components/billing/CopyButton.jsx";
import LicenseSection from "../components/billing/LicenseSection.jsx";
import UpgradeCard from "../components/billing/UpgradeCard.jsx";
import DesktopDownloadButton from "../components/DesktopDownload.jsx";
import {
  CheckIcon,
  CreditCardIcon,
  CrownIcon,
  ExternalLinkIcon,
  LayersIcon,
  LockIcon,
  MonitorIcon,
  ReceiptIcon,
  RefreshIcon,
  ShieldIcon,
  SparklesIcon,
  SpinnerIcon,
  TagIcon,
  ZapIcon,
} from "../components/Icons.jsx";
import { isDesktopApp } from "../config/desktop.js";
import AppLayout from "../components/layout/AppLayout.jsx";
import PendingApproval from "../components/PendingApproval.jsx";
import TypedEngine from "../components/TypedEngine.jsx";
import { Alert, EmptyState, LoadingDots, ProgressBar, SectionHeader, SkeletonRows, StatusPill } from "../components/ui.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useBilling } from "../context/BillingContext.jsx";
import { translate, useT } from "../i18n/I18nContext.jsx";

/** Puts JSX (a <strong>, a link…) in place of {name} slots of an already translated sentence. */
const renderSlots = (text, slots) =>
  String(text)
    .split(/(\{\w+\})/)
    .map((part, index) => {
      const name = part.match(/^\{(\w+)\}$/)?.[1];
      return name && name in slots ? <Fragment key={index}>{slots[name]}</Fragment> : part;
    });

/* ------------------------------------------------------------------ */
/* Checkout return (?checkout=success&session_id=… / ?checkout=cancelled) */
/* ------------------------------------------------------------------ */

const SYNC_RETRY_MS = 3000;
const SYNC_MAX_RETRIES = 5;
// Module-level so React StrictMode's double effect (and re-renders) share one sync per session id.
const syncInFlight = new Map();
const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

function syncWithRetry(sessionId) {
  if (!syncInFlight.has(sessionId)) {
    const promise = (async () => {
      for (let attempt = 0; ; attempt += 1) {
        try {
          return await syncCheckout(sessionId);
        } catch (error) {
          if (error?.code === "PAYMENT_PENDING" && attempt < SYNC_MAX_RETRIES) {
            await wait(SYNC_RETRY_MS);
            continue;
          }
          throw error;
        }
      }
    })();
    syncInFlight.set(sessionId, promise);
  }
  return syncInFlight.get(sessionId);
}

function useCheckoutReturn(refresh, onPaid) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const checkout = params.get("checkout");
  const sessionId = params.get("session_id");
  const [state, setState] = useState(() =>
    checkout === "success" && sessionId ? { status: "confirming" } : checkout === "cancelled" ? { status: "cancelled" } : null
  );
  const [attempt, setAttempt] = useState(0);
  const refreshRef = useRef(refresh);
  const onPaidRef = useRef(onPaid);
  useEffect(() => {
    refreshRef.current = refresh;
    onPaidRef.current = onPaid;
  }, [refresh, onPaid]);

  useEffect(() => {
    if (checkout === "cancelled") {
      setState({ status: "cancelled" });
      navigate("/billing", { replace: true });
      return undefined;
    }
    if (checkout !== "success" || !sessionId) return undefined;

    let active = true;
    setState({ status: "confirming" });
    syncWithRetry(sessionId).then(
      async () => {
        await Promise.resolve(refreshRef.current?.()).catch(() => undefined);
        if (!active) return;
        setState({ status: "success" });
        onPaidRef.current?.();
        navigate("/billing", { replace: true });
      },
      (error) => {
        if (!active) return;
        syncInFlight.delete(sessionId); // allow "Check again" / a reload to start over
        if (error?.code === "PAYMENT_PENDING") {
          setState({ status: "pending" }); // keep the query so a reload confirms again
          return;
        }
        setState({ status: "error", message: error?.message });
        navigate("/billing", { replace: true });
      }
    );
    return () => {
      active = false;
    };
  }, [checkout, sessionId, attempt, navigate]);

  const retry = useCallback(() => setAttempt((current) => current + 1), []);
  const dismiss = useCallback(() => setState(null), []);
  return { state, retry, dismiss };
}

function CheckoutNotice({ state, onRetry, onDismiss }) {
  const t = useT();
  if (!state) return null;
  if (state.status === "confirming") {
    return (
      <Alert tone="info" role="status">
        <span className="flex flex-wrap items-center gap-2">
          <strong className="font-semibold">{t("Confirming your payment…")}</strong>
          <span className="text-violet-200/80">{t("This only takes a few seconds.")}</span>
          <LoadingDots />
        </span>
      </Alert>
    );
  }
  if (state.status === "success") {
    return (
      <Alert tone="success" role="status">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <span>
            <strong className="block font-semibold">{t("Welcome to Premium!")}</strong>
            {t("Your subscription is active — enjoy unlimited backup & restore operations and every Premium feature.")}{" "}
            {renderSlots(t("Your {licenseKey} for the desktop app is below."), {
              licenseKey: (
                <a href="#license" className="font-semibold underline underline-offset-2 hover:text-ink">
                  {t("license key")}
                </a>
              ),
            })}
          </span>
          <button type="button" className="btn-ghost btn-sm" onClick={onDismiss}>
            {t("Dismiss")}
          </button>
        </div>
      </Alert>
    );
  }
  if (state.status === "pending") {
    return (
      <Alert tone="warning" role="status">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <span>
            <strong className="block font-semibold">{t("Your payment is still being confirmed")}</strong>
            {t("Stripe hasn't finished processing it yet. This can take a minute — nothing is lost.")}
          </span>
          <button type="button" className="btn-ghost btn-sm" onClick={onRetry}>
            <RefreshIcon size={13} /> {t("Check again")}
          </button>
        </div>
      </Alert>
    );
  }
  if (state.status === "error") {
    return (
      <Alert tone="error">
        <strong className="block font-semibold">{t("We couldn't confirm your payment")}</strong>
        {state.message ? t(state.message) : t("Something went wrong.")}{" "}
        {t("If you were charged, it will appear below shortly — otherwise contact your admin.")}
      </Alert>
    );
  }
  return (
    <Alert tone="info" role="status">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span>{t("Checkout cancelled — no payment was taken.")}</span>
        <button type="button" className="btn-ghost btn-sm" onClick={onDismiss}>
          {t("Dismiss")}
        </button>
      </div>
    </Alert>
  );
}

/* ------------------------------------------------------------------ */
/* Small shared pieces                                                  */
/* ------------------------------------------------------------------ */

const freeOperations = (n) =>
  Number(n) === 1 ? translate("{count} free operation", { count: n }) : translate("{count} free operations", { count: n });

function TierBadge({ data }) {
  const t = useT();
  if (data.tier === "admin") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-200 ring-1 ring-inset ring-sky-400/30">
        <ShieldIcon size={11} /> {t("Admin")}
      </span>
    );
  }
  if (data.is_premium) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-fuchsia-500/10 px-2.5 py-1 text-[11px] font-semibold text-fuchsia-100 ring-1 ring-inset ring-fuchsia-400/35">
        <CrownIcon size={11} className="text-fuchsia-300" />
        {data.premium_source === "complimentary" ? t("Premium · complimentary") : data.premium_source === "master" ? t("Full access") : t("Premium")}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-raised px-2.5 py-1 text-[11px] font-semibold text-muted ring-1 ring-inset ring-line-strong">
      <ZapIcon size={11} /> {t("Free plan")}
    </span>
  );
}

const SUBSCRIPTION_STATUS = {
  active: { pill: "APPROVED", label: "Active" },
  trialing: { pill: "IN_PROGRESS", label: "Trial" },
  past_due: { pill: "WAITING", label: "Payment overdue" },
  unpaid: { pill: "FAILED", label: "Unpaid" },
  canceled: { pill: "REJECTED", label: "Canceled" },
  incomplete: { pill: "WAITING", label: "Incomplete" },
  incomplete_expired: { pill: "REJECTED", label: "Expired" },
  paused: { pill: "PENDING", label: "Paused" },
};

/* ------------------------------------------------------------------ */
/* a. Current plan                                                      */
/* ------------------------------------------------------------------ */

const DEVICE_EXHAUSTED = "The free operations on this computer have already been used by another account.";

function FreeUsage({ data, onStartFree, freeBusy, freeError }) {
  const t = useT();
  const usage = data.free_uses ?? {};
  const total = Math.max(0, Number(usage.total) || 0);
  const used = Math.max(0, Math.min(total, Number(usage.used) || 0));
  const left = Math.max(0, Number(usage.left) || 0);
  const bonus = Number(usage.bonus) || 0;
  const ended = data.subscription && !data.subscription.is_premium ? data.subscription.ended_at || data.subscription.canceled_at : null;

  if (!data.free_plan_active) {
    const offered = total || Math.max(0, Number(usage.limit) || 0);
    return (
      <div className="space-y-3">
        <p className="text-[16px] font-bold text-ink">{t("Free plan — not started yet")}</p>
        <p className="text-[13px] leading-relaxed text-muted">
          {renderSlots(t("Start the free plan to get {operations} — no card needed."), {
            operations: <strong className="text-ink">{freeOperations(offered)}</strong>,
          })}{" "}
          {t("Or choose Premium below for unlimited operations.")}
        </p>
        {usage.device_exhausted && (
          <Alert tone="warning" animation="">
            {t(DEVICE_EXHAUSTED)}
          </Alert>
        )}
        {freeError && <Alert tone="error">{t(freeError)}</Alert>}
        <button type="button" className="btn-accent btn-sm" onClick={onStartFree} disabled={freeBusy}>
          {freeBusy ? <SpinnerIcon size={13} /> : <ZapIcon size={13} />}
          {freeBusy ? t("Starting…") : t("Start free plan")}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-[14px] font-semibold text-ink">
          {renderSlots(t("{used} of {total} free operations used"), {
            used: <span className="tabular-nums">{used}</span>,
            total: <span className="tabular-nums">{total}</span>,
          })}
        </p>
        <p className={`text-[12.5px] font-medium ${left === 0 ? "text-rose-300" : left === 1 ? "text-amber-300" : "text-faint"}`}>
          {left === 0 ? t("None left") : t("{count} left", { count: left })}
        </p>
      </div>
      <ProgressBar percent={total ? (used / total) * 100 : 100} tone={left === 0 ? "danger" : "accent"} animated={false} size="sm" />
      <p className="text-[12.5px] leading-relaxed text-muted">
        {t("A free operation is counted only when a backup & restore finishes successfully — failed operations never use one up.")}
        {bonus > 0 &&
          ` ${
            bonus === 1
              ? t("This includes {count} bonus operation from your admin.", { count: bonus })
              : t("This includes {count} bonus operations from your admin.", { count: bonus })
          }`}
      </p>
      {usage.device_exhausted && (
        <Alert tone="warning" animation="">
          {t(DEVICE_EXHAUSTED)} {t("Subscribe for unlimited operations on this computer.")}
        </Alert>
      )}
      {left === 0 && !usage.device_exhausted && (
        <p className="text-[12.5px] leading-relaxed text-muted">
          {t("You've used every free operation. Subscribe for unlimited operations — your history and connections stay exactly as they are.")}
        </p>
      )}
      {ended && <p className="text-[12px] text-faint">{t("Your previous subscription ended on {date}.", { date: formatDate(ended) })}</p>}
    </div>
  );
}

function SubscriptionDetails({ subscription, paymentIssue, onManage, manageBusy, manageDisabled }) {
  const t = useT();
  const status = SUBSCRIPTION_STATUS[subscription.status] ?? { pill: "PENDING", label: subscription.status };
  const end = formatDate(subscription.current_period_end);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <p className="text-[16px] font-bold text-ink">{subscription.plan_name || t("Premium")}</p>
        <StatusPill
          status={subscription.cancel_at_period_end ? "WAITING" : status.pill}
          label={subscription.cancel_at_period_end ? t("Canceling") : t(status.label)}
        />
      </div>
      <p className="text-[13px] text-muted">
        {formatMoney(subscription.amount, subscription.currency)} / {formatInterval(subscription.interval, subscription.interval_count)}
        {end && (
          <>
            {" · "}
            {subscription.cancel_at_period_end ? (
              <span className="text-amber-200">{t("Cancels on {date} — you keep Premium until then", { date: end })}</span>
            ) : subscription.status === "trialing" ? (
              t("Trial ends on {date}", { date: end })
            ) : (
              t("Renews on {date}", { date: end })
            )}
          </>
        )}
      </p>
      {paymentIssue && (
        <Alert tone="warning" animation="">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              <strong className="block font-semibold">{t("Your last payment didn't go through")}</strong>
              {t("Stripe will retry automatically. Update your card to keep Premium without interruption.")}
            </span>
            <button type="button" className="btn-accent btn-sm" onClick={onManage} disabled={manageBusy || manageDisabled}>
              {manageBusy ? <SpinnerIcon size={13} /> : <CreditCardIcon size={13} />}
              {t("Update payment method")}
            </button>
          </div>
        </Alert>
      )}
    </div>
  );
}

function CurrentPlanCard({ data, mode, onManage, manageBusy, onStartFree, freeBusy, freeError }) {
  const t = useT();
  const subscription = data.subscription?.is_premium ? data.subscription : null;
  const manageDisabled = mode === "disabled";

  let body;
  if (data.tier === "admin") {
    body = <p className="text-[13.5px] leading-relaxed text-muted">{t("Admins have every feature — unlimited operations, no subscription needed.")}</p>;
  } else if (data.is_premium && data.premium_source === "subscription" && subscription) {
    body = (
      <SubscriptionDetails
        subscription={subscription}
        paymentIssue={data.payment_issue}
        onManage={onManage}
        manageBusy={manageBusy}
        manageDisabled={manageDisabled}
      />
    );
  } else if (data.is_premium && data.premium_source === "master") {
    body = (
      <div className="space-y-1.5">
        <p className="text-[16px] font-bold text-ink">{t("Full access (owner key)")}</p>
        <p className="text-[13px] leading-relaxed text-muted">
          {t(
            "This account has permanent full access — every feature and unlimited operations on the website and the desktop app. No subscription needed."
          )}
        </p>
      </div>
    );
  } else if (data.is_premium && data.premium_source === "complimentary") {
    body = (
      <div className="space-y-1.5">
        <p className="text-[16px] font-bold text-ink">
          {data.comp_premium_until
            ? t("Premium (complimentary) until {date}", { date: formatDate(data.comp_premium_until) })
            : t("Premium (complimentary)")}
        </p>
        <p className="text-[13px] leading-relaxed text-muted">
          {t("Your admin gave you Premium — every feature and unlimited operations.")}
          {data.comp_premium_until && ` ${t("When it ends you'll be back on the free plan unless you subscribe.")}`}
        </p>
      </div>
    );
  } else if (data.is_premium) {
    body = <p className="text-[13.5px] text-muted">{t("You have Premium — every feature and unlimited operations.")}</p>;
  } else if (subscription) {
    // Paid, but the license key is not activated on this device (desktop app on a new computer).
    body = (
      <div className="space-y-3">
        <SubscriptionDetails
          subscription={subscription}
          paymentIssue={data.payment_issue}
          onManage={onManage}
          manageBusy={manageBusy}
          manageDisabled={manageDisabled}
        />
        {data.blocking_reason === "LICENSE_NOT_ACTIVATED" && (
          <Alert tone="warning" animation="">
            {isDesktopApp()
              ? t("Your license key isn't activated on this computer yet, so Premium is paused here.")
              : t("Your license key isn't activated on this device yet, so Premium is paused here.")}{" "}
            <a href="#license" className="font-semibold underline underline-offset-2 hover:text-ink">
              {t("Activate it below")}
            </a>
            .
          </Alert>
        )}
      </div>
    );
  } else {
    body = <FreeUsage data={data} onStartFree={onStartFree} freeBusy={freeBusy} freeError={freeError} />;
  }

  return (
    <section className="panel animate-fade-up overflow-hidden" aria-labelledby="current-plan-title">
      <SectionHeader
        icon={
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent-soft ring-1 ring-inset ring-accent/25">
            <CrownIcon size={16} />
          </span>
        }
        title={<span id="current-plan-title">{t("Current plan")}</span>}
        subtitle={t("What you have today and how many operations you have used.")}
        right={
          <div className="flex flex-wrap items-center gap-2">
            <TierBadge data={data} />
            {subscription && (
              <button type="button" className="btn-ghost btn-sm" onClick={onManage} disabled={manageBusy || manageDisabled}>
                {manageBusy ? <SpinnerIcon size={13} /> : mode === "external" ? <ExternalLinkIcon size={13} /> : <CreditCardIcon size={13} />}
                {t("Manage subscription")}
              </button>
            )}
            {!data.is_premium && data.tier === "free" && !subscription && (
              <a href="#plans" className="btn-ghost btn-sm no-underline">
                {t("See plans")}
              </a>
            )}
          </div>
        }
      />
      <div className="px-5 py-5">{body}</div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* b. Promotion                                                         */
/* ------------------------------------------------------------------ */

function PromotionBanner({ promotion, canApply, onUse }) {
  const t = useT();
  const discount = formatPromotionDiscount(promotion);
  const duration = formatPromotionDuration(promotion);
  const expires = formatDate(promotion.expires_at);
  return (
    <section
      aria-label={t("Current offer")}
      className="relative animate-fade-up overflow-hidden rounded-2xl border border-fuchsia-500/30 bg-linear-to-r from-violet-600/[0.12] via-fuchsia-600/[0.08] to-purple-600/[0.1] p-4 sm:p-5"
    >
      <div className="pointer-events-none absolute -end-10 -top-16 h-40 w-40 rounded-full bg-fuchsia-500/15 blur-3xl" />
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-fuchsia-500/20 text-fuchsia-200 ring-1 ring-inset ring-fuchsia-400/30">
            <TagIcon size={17} />
          </span>
          <div className="min-w-0">
            <p className="text-[15px] font-bold text-ink">
              {discount ? (
                <>
                  <span className="gradient-text">{discount}</span> {duration}
                </>
              ) : (
                t("Special offer")
              )}
            </p>
            {promotion.description && <p className="mt-0.5 text-[13px] text-muted">{promotion.description}</p>}
            {expires && <p className="mt-0.5 text-[12px] text-faint">{t("Offer ends {date}", { date: expires })}</p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <code dir="ltr" className="inline-flex h-8 items-center rounded-lg border border-dashed border-fuchsia-400/50 bg-field/80 px-3 font-mono text-[13px] font-semibold tracking-wider text-fuchsia-100">
            {promotion.code}
          </code>
          <CopyButton text={promotion.code} label={t("Copy")} srLabel={t("Copy promo code {code}", { code: promotion.code })} />
          {canApply && (
            <button type="button" className="btn-ghost btn-sm" onClick={() => onUse(promotion.code)}>
              {t("Use this code")}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* c. Plans                                                             */
/* ------------------------------------------------------------------ */

function PlanCard({ plan, button, onSubscribe }) {
  const t = useT();
  const featured = plan.is_featured;
  return (
    <article
      className={`relative flex flex-col rounded-2xl border p-5 transition-all duration-200 ${
        featured
          ? "border-violet-500/50 bg-linear-to-b from-violet-600/[0.14] to-fuchsia-600/[0.04] shadow-[0_0_40px_-18px_rgb(72_229_255/0.55)]"
          : "border-line bg-field/40 hover:border-line-strong"
      }`}
      aria-labelledby={`plan-${plan.id}-name`}
    >
      {featured && (
        <span className="absolute -top-2.5 start-5 inline-flex items-center gap-1 rounded-full bg-linear-to-r from-violet-600 to-fuchsia-600 px-2.5 py-0.5 text-[10.5px] font-mono font-semibold uppercase tracking-wider text-white shadow-md shadow-violet-950/60">
          <SparklesIcon size={10} /> {t("Recommended")}
        </span>
      )}
      <h3 id={`plan-${plan.id}-name`} className="text-[15px] font-semibold text-ink">
        {plan.name}
      </h3>
      <p className="mt-2 flex items-baseline gap-1.5">
        <span className="kpi-value text-[34px] text-ink">{formatMoney(plan.amount, plan.currency)}</span>
        <span className="text-[13px] text-faint">/ {formatInterval(plan.interval, plan.interval_count)}</span>
      </p>
      {plan.description && <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{t(plan.description)}</p>}
      {plan.benefits?.length > 0 && (
        <ul className="mt-4 space-y-2">
          {plan.benefits.map((benefit) => (
            <li key={benefit} className="flex items-start gap-2 text-[12.5px] text-muted">
              <CheckIcon size={13} className="mt-0.5 text-emerald-400" />
              <span>{t(benefit)}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto pt-5">
        <button
          type="button"
          className={`${featured ? "btn-accent" : "btn-ghost"} w-full`}
          onClick={() => onSubscribe(plan)}
          disabled={button.disabled}
          aria-label={`${button.label}: ${plan.name}, ${formatPlanPrice(plan)}`}
        >
          {button.icon}
          {button.label}
        </button>
      </div>
    </article>
  );
}

function PlansSection({
  data,
  mode,
  busy,
  onSubscribe,
  onManage,
  promo,
  setPromo,
  promoOpen,
  setPromoOpen,
  promoError,
  actionError,
  switchTarget,
  onConfirmSwitch,
  onCancelSwitch,
  switchNotice,
}) {
  const plans = data.plans ?? [];
  const subscription = data.subscription?.is_premium ? data.subscription : null;
  const isAdmin = data.tier === "admin";
  const showPromo = mode === "local" && !subscription && !isAdmin && plans.length > 0;
  const t = useT();

  const buttonFor = (plan) => {
    if (isAdmin) return { label: t("Included for admins"), disabled: true, icon: <ShieldIcon size={14} /> };
    if (subscription) {
      if (plan.id === subscription.plan_id) return { label: t("Current plan"), disabled: true, icon: <CheckIcon size={14} /> };
      if (mode === "disabled") return { label: t("Switch to this plan"), disabled: true, icon: <RefreshIcon size={14} /> };
      if (busy === `switch:${plan.id}`) return { label: t("Switching…"), disabled: true, icon: <SpinnerIcon size={14} /> };
      return {
        label: t("Switch to this plan"),
        disabled: Boolean(busy) || Boolean(switchTarget),
        icon: mode === "external" ? <ExternalLinkIcon size={14} /> : <RefreshIcon size={14} />,
      };
    }
    if (mode === "disabled") return { label: t("Subscribe"), disabled: true, icon: <CreditCardIcon size={14} /> };
    if (busy === plan.id) return { label: t("Opening checkout…"), disabled: true, icon: <SpinnerIcon size={14} /> };
    return {
      label: t("Subscribe"),
      disabled: Boolean(busy),
      icon: mode === "external" ? <ExternalLinkIcon size={14} /> : <CreditCardIcon size={14} />,
    };
  };

  return (
    <section id="plans" className="panel animate-fade-up scroll-mt-24 overflow-hidden" aria-labelledby="plans-title">
      <SectionHeader
        icon={
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent-soft ring-1 ring-inset ring-accent/25">
            <LayersIcon size={16} />
          </span>
        }
        title={<span id="plans-title">{t("Plans")}</span>}
        subtitle={
          mode === "external"
            ? t("Payments open on the website in your browser.")
            : t("Secure payment by Stripe. Cancel any time from the customer portal.")
        }
        right={
          showPromo && !promoOpen ? (
            <button type="button" className="btn-ghost btn-sm" onClick={() => setPromoOpen(true)}>
              <TagIcon size={13} /> {t("Have a promo code?")}
            </button>
          ) : null
        }
      />
      <div className="space-y-4 px-5 py-5">
        {showPromo && promoOpen && (
          <div className="max-w-sm animate-fade-up">
            <label htmlFor="promo-code" className="mb-1.5 block text-[12.5px] font-medium text-muted">
              {t("Promo code")}
            </label>
            <input
              id="promo-code"
              dir="ltr"
              className="field font-mono uppercase tracking-wider"
              value={promo}
              onChange={(event) => setPromo(event.target.value.toUpperCase().replace(/\s+/g, ""))}
              placeholder={t("e.g. {code}", { code: "WELCOME20" })}
              autoComplete="off"
              spellCheck={false}
              maxLength={40}
              aria-invalid={Boolean(promoError)}
              aria-describedby="promo-code-hint"
            />
            <p id="promo-code-hint" className={`mt-1.5 text-xs ${promoError ? "text-rose-300" : "text-faint"}`}>
              {promoError ? t(promoError) : t("Applied when you choose a plan below.")}
            </p>
          </div>
        )}

        {actionError && <Alert tone="error">{t(actionError)}</Alert>}
        {switchNotice && (
          <Alert tone="success" role="status">
            {switchNotice}
          </Alert>
        )}
        {switchTarget && subscription && (
          <Alert tone="warning">
            <p>
              <strong className="font-semibold">
                {t("Switch to {plan} for {price}?", { plan: switchTarget.name, price: formatPlanPrice(switchTarget) })}
              </strong>{" "}
              {t("You're currently on {plan} ({price}).", {
                plan: subscription.plan_name || t("your plan"),
                price: `${formatMoney(subscription.amount, subscription.currency)} / ${formatInterval(subscription.interval, subscription.interval_count)}`,
              })}{" "}
              {t(
                "Stripe prorates the change — the unused part of your current period is credited and the difference appears on your next invoice. Your license key stays the same."
              )}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button type="button" className="btn-accent btn-sm" onClick={onConfirmSwitch} disabled={busy === `switch:${switchTarget.id}`}>
                {busy === `switch:${switchTarget.id}` ? <SpinnerIcon size={13} /> : <RefreshIcon size={13} />}
                {t("Yes, switch plan")}
              </button>
              <button type="button" className="btn-ghost btn-sm" onClick={onCancelSwitch} disabled={busy === `switch:${switchTarget.id}`}>
                {t("Cancel")}
              </button>
            </div>
          </Alert>
        )}

        {plans.length === 0 ? (
          <EmptyState icon={<LayersIcon size={20} />} title={t("No plans available yet")}>
            {t("Plans will appear here once your admin publishes them.")}
          </EmptyState>
        ) : (
          <div className="grid gap-5 pt-1 sm:grid-cols-2 xl:grid-cols-3">
            {plans.map((plan) => (
              <PlanCard key={plan.id} plan={plan} button={buttonFor(plan)} onSubscribe={onSubscribe} />
            ))}
          </div>
        )}

        {subscription && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-raised/40 px-4 py-3">
            <p className="text-[12.5px] text-muted">
              {mode === "external"
                ? t("Switch plans, change your card or cancel on the website.")
                : t("Need to change your card, download invoices or cancel? Do it in the Stripe customer portal.")}
            </p>
            <button type="button" className="btn-ghost btn-sm" onClick={onManage} disabled={busy === "portal" || mode === "disabled"}>
              {busy === "portal" ? <SpinnerIcon size={13} /> : mode === "external" ? <ExternalLinkIcon size={13} /> : <CreditCardIcon size={13} />}
              {t("Manage subscription")}
            </button>
          </div>
        )}
        {!subscription && data.is_premium && data.premium_source === "complimentary" && plans.length > 0 && (
          <p className="text-[12.5px] text-faint">
            {t("You already have complimentary Premium. Subscribing now keeps Premium going after it ends.")}
          </p>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* d. Free vs Premium                                                   */
/* ------------------------------------------------------------------ */

function Included({ yes, label }) {
  const t = useT();
  return yes ? (
    <span className="inline-flex items-center gap-1.5 text-emerald-300">
      <CheckIcon size={14} />
      <span className="sr-only">{t("Included")}</span>
      {label && <span className="text-[12.5px] text-muted">{label}</span>}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-faint">
      <LockIcon size={13} />
      <span className="text-[12.5px]">{t("Premium only")}</span>
    </span>
  );
}

function ComparisonTable({ data }) {
  const t = useT();
  const freeLimit = Number(data.free_uses?.limit ?? data.free_uses?.total) || 0;
  const currentIsFree = data.tier === "free" && !data.is_premium;
  const head = (label, current) => (
    <span className="inline-flex items-center gap-1.5">
      {label}
      {current && <span className="rounded-full bg-accent/20 px-1.5 py-0.5 text-[9.5px] font-bold normal-case tracking-normal text-accent-soft">{t("You")}</span>}
    </span>
  );
  return (
    <section className="panel animate-fade-up overflow-hidden" aria-labelledby="compare-title">
      <SectionHeader
        icon={
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent-soft ring-1 ring-inset ring-accent/25">
            <SparklesIcon size={16} />
          </span>
        }
        title={<span id="compare-title">{t("Free vs Premium")}</span>}
        subtitle={t("Everything included in each plan.")}
      />
      <div className="overflow-x-auto">
        <table className="data-table w-full min-w-[420px]">
          <caption className="sr-only">{t("Feature comparison between the Free and Premium plans")}</caption>
          <thead>
            <tr>
              <th scope="col">{t("Feature")}</th>
              <th scope="col" className="w-[28%]">
                {head(t("Free"), currentIsFree)}
              </th>
              <th scope="col" className="w-[28%]">
                {head(t("Premium"), data.is_premium)}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row" className="px-4 py-3 text-start font-medium text-ink">
                {t("Backup & restore operations")}
              </th>
              <td className="text-[12.5px] text-muted">{freeOperations(freeLimit)}</td>
              <td className="text-[12.5px] font-semibold text-emerald-300">{t("Unlimited")}</td>
            </tr>
            {(data.features ?? []).map((feature) => (
              <tr key={feature.key}>
                <th scope="row" className="px-4 py-3 text-start font-normal">
                  <span className="block font-medium text-ink">{t(feature.label)}</span>
                  {feature.description && <span className="mt-0.5 block text-[11.5px] text-faint">{t(feature.description)}</span>}
                </th>
                <td>
                  <Included yes={feature.tier === "free"} />
                </td>
                <td>
                  <Included yes />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* e. Desktop app                                                       */
/* ------------------------------------------------------------------ */

function DesktopSection({ data }) {
  const feature = (data.features ?? []).find((item) => item.key === "desktop_app");
  const locked = feature ? !feature.available : false;
  const freeLimit = Number(data.free_uses?.limit ?? data.free_uses?.total) || 0;
  const inDesktop = isDesktopApp();
  const t = useT();
  const steps = [
    t("Download and install the desktop app (Windows)."),
    locked
      ? t("Sign in with this account and enter your license key from the section above.")
      : t("Sign in with this account and enter your license key from the section above — or start the free plan ({operations}).", {
          operations: freeOperations(freeLimit),
        }),
    t("Restore TO localhost now works — same account and history as here."),
  ];

  return (
    <section className="panel animate-fade-up overflow-hidden" aria-labelledby="desktop-title">
      <SectionHeader
        icon={
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent-soft ring-1 ring-inset ring-accent/25">
            <MonitorIcon size={16} />
          </span>
        }
        title={
          <span id="desktop-title" className="inline-flex items-center gap-2">
            {t("Desktop app")}
            {locked && (
              <span className="inline-flex items-center gap-1 rounded-full bg-raised px-2 py-0.5 text-[10.5px] font-semibold text-faint ring-1 ring-inset ring-line-strong">
                <LockIcon size={10} /> {t("Premium")}
              </span>
            )}
          </span>
        }
        subtitle={renderSlots(t("Restore straight into the {engine} on your own computer (localhost)."), { engine: <TypedEngine inline /> })}
      />
      <div className="space-y-4 px-5 py-5">
        <p className="text-[13px] leading-relaxed text-muted">
          {t(
            "This website runs in the cloud, so it can't reach a database on your machine. The desktop app is the same app — same login and history — running locally."
          )}{" "}
          {renderSlots(
            locked
              ? t("Sign in on the desktop app and enter this {licenseKey}.")
              : t("Sign in on the desktop app and enter this {licenseKey} (or start the free plan)."),
            { licenseKey: <strong className="text-ink">{t("license key")}</strong> }
          )}
        </p>

        <ol className="space-y-2">
          {steps.map((text, index) => (
            <li key={text} className="flex items-start gap-3 rounded-xl border border-line bg-field/40 px-3.5 py-2.5">
              <span className="mt-px inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-raised text-[11px] font-bold text-muted">
                {index + 1}
              </span>
              <span className="text-[12.5px] leading-relaxed text-muted">{text}</span>
            </li>
          ))}
        </ol>

        {locked && (
          <div className="space-y-3">
            <p className="flex items-center gap-2 rounded-xl border border-line bg-field/40 px-3.5 py-3 text-[12.5px] text-faint">
              <LockIcon size={14} /> {t("The desktop app is part of Premium — your license key unlocks it.")}
            </p>
            <UpgradeCard reason="feature" featureLabel={feature?.label || t("The desktop app")} compact />
          </div>
        )}

        <div className="border-t border-line pt-4">
          {inDesktop ? (
            <p className="flex items-center gap-2 text-[12.5px] text-emerald-300">
              <CheckIcon size={14} /> {t("You're using the desktop app right now.")}
            </p>
          ) : (
            <DesktopDownloadButton variant="primary" label={t("Download desktop app")} />
          )}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* f. Payment history                                                   */
/* ------------------------------------------------------------------ */

function PaymentHistory({ reloadKey }) {
  const t = useT();
  const [payments, setPayments] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    listMyPayments()
      .then((rows) => !cancelled && setPayments(Array.isArray(rows) ? rows : []))
      .catch((err) => {
        if (cancelled) return;
        setError(err.message);
        setPayments((current) => current ?? []);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  return (
    <section className="panel animate-fade-up overflow-hidden" aria-labelledby="payments-title">
      <SectionHeader
        icon={
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent-soft ring-1 ring-inset ring-accent/25">
            <ReceiptIcon size={16} />
          </span>
        }
        title={<span id="payments-title">{t("Payment history")}</span>}
        subtitle={t("Every charge for your subscription, with Stripe invoices.")}
      />
      {error && (
        <div className="px-5 pt-4">
          <Alert tone="error">{t(error)}</Alert>
        </div>
      )}
      {payments && payments.length === 0 && !error ? (
        <EmptyState icon={<ReceiptIcon size={20} />} title={t("No payments yet")}>
          {t("When you subscribe, your payments and invoices show up here.")}
        </EmptyState>
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table w-full min-w-[640px]">
            <caption className="sr-only">{t("Your payments")}</caption>
            <thead>
              <tr>
                <th scope="col">{t("Date")}</th>
                <th scope="col">{t("Description")}</th>
                <th scope="col">{t("Amount")}</th>
                <th scope="col">{t("Status")}</th>
                <th scope="col">
                  <span className="sr-only">{t("Invoice")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {payments === null ? (
                <SkeletonRows rows={3} cols={5} />
              ) : (
                payments.map((payment) => {
                  const discount = Number(payment.discount) || 0;
                  const period =
                    payment.period_start && payment.period_end ? `${formatDate(payment.period_start)} – ${formatDate(payment.period_end)}` : null;
                  return (
                    <tr key={payment.id} className="hover:bg-tint/[0.02]">
                      <td className="whitespace-nowrap text-muted">{formatDate(payment.paid_at || payment.created_at)}</td>
                      <td>
                        <span className="block text-ink">{payment.description || t("Subscription payment")}</span>
                        {period && <span className="block text-[11.5px] text-faint">{period}</span>}
                      </td>
                      <td className="whitespace-nowrap">
                        <span className="block font-semibold tabular-nums text-ink">{formatMoney(payment.amount, payment.currency)}</span>
                        {discount > 0 && (
                          <span className="block text-[11.5px] text-emerald-300">
                            {t("−{amount} discount", { amount: formatMoney(discount, payment.currency) })}
                          </span>
                        )}
                      </td>
                      <td>
                        <StatusPill
                          status={payment.status === "paid" ? "COMPLETED" : "FAILED"}
                          label={payment.status === "paid" ? t("Paid") : t("Failed")}
                        />
                        {payment.status !== "paid" && payment.failure_message && (
                          <span className="mt-1 block max-w-[220px] text-[11.5px] text-rose-300/90">{payment.failure_message}</span>
                        )}
                      </td>
                      <td className="text-end">
                        {payment.invoice_url && (
                          <a
                            href={payment.invoice_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12.5px] font-medium text-accent-soft hover:text-violet-200 hover:underline"
                          >
                            {t("Invoice")} <ExternalLinkIcon size={12} />
                            <span className="sr-only">{t("(opens in a new tab)")}</span>
                          </a>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                 */
/* ------------------------------------------------------------------ */

function PaymentModeNotice({ data, mode }) {
  const t = useT();
  if (data.tier === "admin") return null;
  if (mode === "local") {
    // Desktop app: everything works here; only Stripe's secure pages open in the browser.
    return data.billing?.in_desktop_app && !data.is_premium ? (
      <Alert tone="info">
        {t("Subscribing opens Stripe's secure payment page in your browser. This window updates by itself when the payment is done.")}
      </Alert>
    ) : null;
  }
  if (mode === "external") {
    let host = data.billing.external_url;
    try {
      host = new URL(data.billing.external_url).host;
    } catch {
      /* keep the raw value */
    }
    return (
      <Alert tone="info">
        {renderSlots(t("Payments open on the website — subscribing or managing your plan opens {host} in your browser."), {
          host: (
            <strong dir="ltr" className="font-semibold">
              {host}
            </strong>
          ),
        })}
      </Alert>
    );
  }
  return <Alert tone="warning">{t("Payments are not set up yet. Please contact your admin.")}</Alert>;
}

function PageSkeleton() {
  const t = useT();
  return (
    <div className="space-y-6" aria-busy="true" aria-label={t("Loading billing")}>
      {[140, 320, 220].map((height) => (
        <div key={height} className="panel p-5">
          <div className="skeleton h-4 w-40" />
          <div className="skeleton mt-3 h-3 w-64 max-w-full" />
          <div className="skeleton mt-5 w-full" style={{ height: height - 80 }} />
        </div>
      ))}
    </div>
  );
}

function BillingWorkspace() {
  const t = useT();
  const { data, loading, error, refresh } = useBilling();
  const location = useLocation();
  const [paymentsKey, setPaymentsKey] = useState(0);
  const bumpPayments = useCallback(() => setPaymentsKey((current) => current + 1), []);
  const checkout = useCheckoutReturn(refresh, bumpPayments);

  const [busy, setBusy] = useState(null); // plan id | "portal" | "switch:<plan id>"
  const [actionError, setActionError] = useState(null);
  // Desktop app: a checkout running in the browser that this page is waiting for.
  const [desktopCheckout, setDesktopCheckout] = useState(null);
  const [portalError, setPortalError] = useState(null);
  const [promo, setPromo] = useState("");
  const [promoOpen, setPromoOpen] = useState(false);
  const [promoError, setPromoError] = useState(null);
  const [retrying, setRetrying] = useState(false);
  const [switchTarget, setSwitchTarget] = useState(null);
  const [switchNotice, setSwitchNotice] = useState(null);
  const [freeBusy, setFreeBusy] = useState(false);
  const [freeError, setFreeError] = useState(null);

  const mode = paymentMode(data?.billing);
  const hasData = Boolean(data);

  useEffect(() => {
    if (!desktopCheckout) return undefined;
    let stopped = false;
    let timer;
    const poll = async () => {
      if (stopped) return;
      try {
        await syncCheckout(desktopCheckout.sessionId);
        if (stopped) return;
        setDesktopCheckout(null);
        await Promise.resolve(refresh()).catch(() => undefined);
        bumpPayments();
        setSwitchNotice(
          translate("Payment received — welcome to Premium ({plan})! This computer is activated.", { plan: desktopCheckout.plan.name })
        );
        return;
      } catch (err) {
        if (stopped) return;
        if (err.code !== "PAYMENT_PENDING" && err.status !== 0 && err.status < 500) {
          setDesktopCheckout(null);
          setActionError(err.message);
          return;
        }
      }
      // Keep waiting (up to 30 minutes) while the payment is finished in the browser.
      if (Date.now() - desktopCheckout.startedAt < 30 * 60_000) timer = window.setTimeout(poll, 3000);
      else setDesktopCheckout(null);
    };
    timer = window.setTimeout(poll, 4000);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [desktopCheckout, refresh, bumpPayments]);

  // /billing#license, #plans… → scroll there once the sections exist.
  useEffect(() => {
    if (!hasData || !location.hash) return undefined;
    const target = decodeURIComponent(location.hash.slice(1));
    const timer = window.setTimeout(() => document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
    return () => window.clearTimeout(timer);
  }, [hasData, location.hash]);

  const subscribe = async (plan) => {
    setActionError(null);
    setPromoError(null);
    if (mode === "external") {
      openBilling(data.billing, "/billing");
      return;
    }
    if (mode !== "local") return;
    setBusy(plan.id);
    try {
      const { url, session_id: sessionId } = await startCheckout(plan.id, promoOpen ? promo : undefined);
      if (data.billing?.in_desktop_app) {
        // Desktop app: Stripe opens in the browser; this page confirms the payment by itself.
        window.open(url, "_blank");
        setBusy(null);
        setDesktopCheckout({ sessionId, url, plan, startedAt: Date.now() });
        return;
      }
      window.location.assign(url); // Stripe Checkout
    } catch (err) {
      setBusy(null);
      if (err.code === "INVALID_PROMOTION") {
        setPromoOpen(true);
        setPromoError(err.message || t("That promo code isn't valid."));
      } else if (err.code === "ALREADY_SUBSCRIBED") {
        setActionError(err.message || t("You already have an active subscription."));
        refresh().catch(() => undefined);
      } else if (err.code === "PAYMENTS_NOT_CONFIGURED") {
        setActionError(t("Payments are not set up yet. Please contact your admin."));
      } else {
        setActionError(err.message);
      }
    }
  };

  // Plan button: subscribe, or switch when there is already an active subscription.
  const choosePlan = (plan) => {
    const subscription = data.subscription?.is_premium ? data.subscription : null;
    if (!subscription) {
      subscribe(plan);
      return;
    }
    setActionError(null);
    setSwitchNotice(null);
    if (mode === "external") {
      openBilling(data.billing, "/billing#plans");
      return;
    }
    if (mode === "local") setSwitchTarget(plan);
  };

  const confirmSwitch = async () => {
    const plan = switchTarget;
    if (!plan) return;
    setBusy(`switch:${plan.id}`);
    setActionError(null);
    try {
      await changePlan(plan.id);
      setSwitchTarget(null);
      await Promise.resolve(refresh()).catch(() => undefined);
      bumpPayments();
      setSwitchNotice(
        t("You're now on {plan} ({price}). The prorated difference appears on your next invoice.", { plan: plan.name, price: formatPlanPrice(plan) })
      );
    } catch (err) {
      setSwitchTarget(null);
      setActionError(err.message);
      if (err.code === "NO_SUBSCRIPTION" || err.code === "SAME_PLAN") refresh().catch(() => undefined);
    } finally {
      setBusy(null);
    }
  };

  const startFree = async () => {
    setFreeBusy(true);
    setFreeError(null);
    try {
      await startFreePlan();
      await Promise.resolve(refresh()).catch(() => undefined);
    } catch (err) {
      setFreeError(err.message);
    } finally {
      setFreeBusy(false);
    }
  };

  // "Get Premium" / "Renew subscription" from the license section.
  const goToPlans = () => {
    if (mode === "external") {
      openBilling(data.billing, "/billing#plans");
      return;
    }
    document.getElementById("plans")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const manage = async () => {
    setPortalError(null);
    if (mode === "external") {
      openBilling(data.billing, "/billing");
      return;
    }
    if (mode !== "local") return;
    setBusy("portal");
    try {
      const { url } = await openPortal();
      if (data.billing?.in_desktop_app) {
        window.open(url, "_blank"); // opens in the browser; changes show here when you come back
        setBusy(null);
        setSwitchNotice(t("Stripe's customer portal opened in your browser. Changes appear here when you come back to the app."));
        return;
      }
      window.location.assign(url); // Stripe customer portal
    } catch (err) {
      setBusy(null);
      setPortalError(err.status === 404 ? t("There is no subscription to manage yet.") : err.message);
    }
  };

  const applyPromo = (code) => {
    setPromo(code);
    setPromoError(null);
    setPromoOpen(true);
    document.getElementById("plans")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const retryLoad = async () => {
    setRetrying(true);
    await refresh().catch(() => undefined);
    setRetrying(false);
  };

  // Key holders see the license right under their plan; everyone else after the plans.
  const licenseFirst = Boolean(data) && data.tier !== "admin" && (data.license?.state ?? "none") !== "none";
  const license = data ? <LicenseSection data={data} mode={mode} refresh={refresh} onGetPremium={goToPlans} /> : null;

  return (
    <AppLayout
      title={t("Plans & billing")}
      subtitle={t("Your plan, free operations, license key, payments and the desktop app — all in one place.")}
    >
      <div className="space-y-6">
        <CheckoutNotice state={checkout.state} onRetry={checkout.retry} onDismiss={checkout.dismiss} />

        {!data ? (
          error && !loading ? (
            <Alert tone="error">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>{t("Couldn't load your plan: {message}", { message: t(error.message) })}</span>
                <button type="button" className="btn-ghost btn-sm" onClick={retryLoad} disabled={retrying}>
                  {retrying ? <SpinnerIcon size={13} /> : <RefreshIcon size={13} />} {t("Try again")}
                </button>
              </div>
            </Alert>
          ) : (
            <PageSkeleton />
          )
        ) : (
          <>
            <PaymentModeNotice data={data} mode={mode} />
            {portalError && <Alert tone="error">{t(portalError)}</Alert>}
            <CurrentPlanCard
              data={data}
              mode={mode}
              onManage={manage}
              manageBusy={busy === "portal"}
              onStartFree={startFree}
              freeBusy={freeBusy}
              freeError={freeError}
            />
            {licenseFirst && license}
            {data.promotion && !data.is_premium && data.tier !== "admin" && (
              <PromotionBanner promotion={data.promotion} canApply={mode === "local"} onUse={applyPromo} />
            )}
            {desktopCheckout && (
              <Alert tone="info" role="status">
                <p className="flex items-center gap-2 font-semibold text-ink">
                  <LoadingDots /> {t("Finish the payment in your browser")}
                </p>
                <p className="mt-1 text-muted">
                  {renderSlots(t("Stripe's secure payment page opened in your browser for {plan}."), {
                    plan: <strong className="text-ink">{desktopCheckout.plan.name}</strong>,
                  })}{" "}
                  {t("Keep this window open — it updates by itself as soon as the payment is done.")}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" className="btn-ghost btn-sm" onClick={() => window.open(desktopCheckout.url, "_blank")}>
                    {t("Open the payment page again")}
                  </button>
                  <button type="button" className="btn-ghost btn-sm" onClick={() => setDesktopCheckout(null)}>
                    {t("Stop waiting")}
                  </button>
                </div>
              </Alert>
            )}
            <PlansSection
              data={data}
              mode={mode}
              busy={busy}
              onSubscribe={choosePlan}
              onManage={manage}
              promo={promo}
              setPromo={(value) => {
                setPromo(value);
                setPromoError(null);
              }}
              promoOpen={promoOpen}
              setPromoOpen={setPromoOpen}
              promoError={promoError}
              actionError={actionError}
              switchTarget={switchTarget}
              onConfirmSwitch={confirmSwitch}
              onCancelSwitch={() => setSwitchTarget(null)}
              switchNotice={switchNotice}
            />
            {!licenseFirst && license}
            <div className="grid items-start gap-6 lg:grid-cols-2">
              <ComparisonTable data={data} />
              <DesktopSection data={data} />
            </div>
            <PaymentHistory reloadKey={paymentsKey} />
          </>
        )}
      </div>
    </AppLayout>
  );
}

/** Route /billing — plans, usage, license key, payments and the desktop app. */
export default function BillingPage() {
  const { isApproved } = useAuth();
  return isApproved ? <BillingWorkspace /> : <PendingApproval />;
}
