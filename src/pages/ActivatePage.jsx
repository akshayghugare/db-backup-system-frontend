import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { activateLicense, formatPlanPrice, getLicense, openBilling, paymentMode, startFreePlan } from "../api/billing.js";
import { featuredPlan, planBenefits } from "../components/billing/UpgradeCard.jsx";
import {
  AlertIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  CheckIcon,
  CrownIcon,
  ExternalLinkIcon,
  KeyIcon,
  LogOutIcon,
  RefreshIcon,
  SpinnerIcon,
  ZapIcon,
} from "../components/Icons.jsx";
import AppLayout from "../components/layout/AppLayout.jsx";
import PendingApproval from "../components/PendingApproval.jsx";
import { Alert, BrandLoader } from "../components/ui.jsx";
import { isDesktopApp } from "../config/desktop.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useBilling } from "../context/BillingContext.jsx";

const KEY_PLACEHOLDER = "DBR-XXXXX-XXXXX-XXXXX-XXXXX";
const DEVICE_EXHAUSTED = "The free operations on this computer have already been used by another account.";

/** Upper-cases and, for DBR keys, inserts the dashes while typing / pasting. Anything else is left as typed. */
const formatKey = (value) => {
  const raw = String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!raw.startsWith("DBR")) return String(value || "").trim(); // other keys (e.g. an owner master key) stay exactly as typed
  const rest = raw.slice(3, 23);
  const groups = rest.match(/.{1,5}/g) ?? [];
  return ["DBR", ...groups].join("-");
};

const freeOperations = (n) => `${n} free operation${Number(n) === 1 ? "" : "s"}`;

function Card({ children, className = "", highlight = false }) {
  return (
    <section
      className={`panel relative flex animate-fade-up flex-col overflow-hidden p-5 sm:p-6 ${
        highlight ? "border-violet-500/40 shadow-[0_0_40px_-18px_rgb(168_85_247/0.7)]" : ""
      } ${className}`}
    >
      {children}
    </section>
  );
}

function CardTitle({ icon, eyebrow, title, gradient = false }) {
  return (
    <div className="flex items-start gap-3">
      <span
        className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
          gradient
            ? "bg-linear-to-br from-violet-600 to-fuchsia-600 text-white shadow-lg shadow-violet-950/50"
            : "bg-accent/15 text-accent-soft ring-1 ring-inset ring-accent/25"
        }`}
      >
        {icon}
      </span>
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h2 className="text-[16px] font-bold tracking-tight text-ink">{title}</h2>
      </div>
    </div>
  );
}

function ActivateWorkspace() {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const { data, loading, error: loadError, refresh } = useBilling();

  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(null); // "key" | "web" | "free"
  const [failure, setFailure] = useState(null); // { message, code, status }
  const [freeError, setFreeError] = useState(null);

  const inDesktop = isDesktopApp() || paymentMode(data?.billing) === "external";

  /** Opens a website page: in the browser from the desktop app, in-app on the website. */
  const goWebsite = (path) => {
    if (inDesktop && openBilling(data?.billing, path)) return;
    navigate(path);
  };

  const finish = async () => {
    await Promise.resolve(refresh()).catch(() => undefined);
    navigate("/", { replace: true });
  };

  const activate = async (value, source) => {
    const trimmed = String(value || "").trim();
    if (!trimmed) {
      setFailure({ message: "Enter your license key — it looks like DBR-XXXXX-XXXXX-XXXXX-XXXXX." });
      return;
    }
    setBusy(source);
    setFailure(null);
    try {
      await activateLicense(trimmed);
      await finish();
    } catch (err) {
      setFailure({ message: err.message, code: err.code, status: err.status });
      setBusy(null);
    }
  };

  const activateOnWebsite = async () => {
    setBusy("web");
    setFailure(null);
    try {
      const license = await getLicense();
      if (!license?.key) {
        setFailure({ message: "We couldn't find an active key on your account. Open Plans & billing to see your license." });
        setBusy(null);
        return;
      }
      await activateLicense(license.key);
      await finish();
    } catch (err) {
      setFailure({ message: err.message, code: err.code, status: err.status });
      setBusy(null);
    }
  };

  const startFree = async () => {
    setBusy("free");
    setFreeError(null);
    try {
      await startFreePlan();
      await finish();
    } catch (err) {
      setFreeError(err.message);
      setBusy(null);
    }
  };

  if (!data) {
    if (loadError && !loading) {
      return (
        <AppLayout title="Activate DB Backup & Restore">
          <div className="mx-auto max-w-3xl">
            <Alert tone="error">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>Couldn't load your plan: {loadError.message}</span>
                <button type="button" className="btn-ghost btn-sm" onClick={() => refresh().catch(() => undefined)}>
                  <RefreshIcon size={13} /> Try again
                </button>
              </div>
            </Alert>
          </div>
        </AppLayout>
      );
    }
    return <BrandLoader label="Loading your plan" />;
  }

  const usage = data.free_uses ?? {};
  const freeLimit = Math.max(0, Number(usage.limit ?? usage.total) || 0);
  const freeLeft = Math.max(0, Number(usage.left) || 0);
  const freeTotal = Math.max(0, Number(usage.total) || freeLimit);
  const needsActivation = data.blocking_reason === "LICENSE_NOT_ACTIVATED";
  const allSet = data.tier === "admin" || data.is_premium;
  const plan = featuredPlan(data.plans);
  const benefits = planBenefits(data, plan, 3);
  const freeUsedUp = data.free_plan_active && freeLeft <= 0;
  const mode = paymentMode(data.billing);

  /* ------------------------------ error action ------------------------------ */
  const failureAction = (() => {
    if (!failure?.code) return null;
    const button = (label, onClick, icon) => (
      <button type="button" className="btn-ghost btn-sm" onClick={onClick}>
        {icon}
        {label}
      </button>
    );
    const ext = inDesktop ? <ExternalLinkIcon size={13} /> : <ArrowRightIcon size={13} />;
    switch (failure.code) {
      case "LICENSE_EXPIRED":
        return button("Renew subscription", () => goWebsite(inDesktop ? "/billing" : "/billing#plans"), ext);
      case "LICENSE_DEVICE_LIMIT":
        return button("Manage computers", () => goWebsite("/billing#license"), ext);
      case "LICENSE_ALREADY_USED":
        return button(
          "Sign in with the buying account",
          () => {
            logout();
            navigate("/login", { replace: true });
          },
          <LogOutIcon size={13} />
        );
      case "LICENSE_REVOKED":
        return button("See your license in Plans & billing", () => goWebsite("/billing#license"), ext);
      case "LICENSE_DEVICE_UNKNOWN":
        return data.billing?.website_url
          ? button("Get the latest desktop app", () => window.open(`${data.billing.website_url.replace(/\/+$/, "")}/`, "_blank"), <ExternalLinkIcon size={13} />)
          : null;
      default:
        return null;
    }
  })();
  const failureHint =
    failure?.status === 429
      ? "Too many attempts — please wait a few minutes before trying again."
      : failure?.code === "LICENSE_INVALID"
        ? "Check for typos — copy the key from Plans & billing on the website."
        : failure?.code === "LICENSE_DEVICE_LIMIT"
          ? "Remove a computer you no longer use in Plans & billing on the website, then try again."
          : failure?.code === "LICENSE_DEVICE_UNKNOWN"
            ? "Please update the desktop app to the newest version."
            : null;

  /* -------------------------------- sections -------------------------------- */
  const keyCard = (
    <Card highlight>
      <CardTitle icon={<KeyIcon size={17} />} eyebrow={needsActivation ? "Premium" : "Have a key?"} title="Enter your license key" gradient />
      <p className="mt-3 text-[13px] leading-relaxed text-muted">
        {needsActivation ? (
          <>
            Your Premium subscription is active, but it isn't activated on this {inDesktop ? "computer" : "device"} yet.{" "}
            <strong className="text-ink">Your key is in Plans &amp; billing on the website.</strong>
          </>
        ) : (
          <>Your license key comes with Premium and unlocks unlimited operations and every feature on this {inDesktop ? "computer" : "device"}.</>
        )}
      </p>

      {needsActivation && !inDesktop && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] px-3.5 py-3">
          <p className="min-w-0 flex-1 text-[12.5px] text-emerald-100">You're signed in as the key's owner — activate it here in one click.</p>
          <button type="button" className="btn-accent btn-sm" onClick={activateOnWebsite} disabled={Boolean(busy)}>
            {busy === "web" ? <SpinnerIcon size={13} /> : <CheckIcon size={13} />}
            Activate on this website
          </button>
        </div>
      )}

      <form
        className="mt-4 space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          activate(key, "key");
        }}
      >
        <label htmlFor="license-key" className="block text-[12.5px] font-medium text-muted">
          License key
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="license-key"
            className="field min-w-0 flex-1 font-mono text-[14px] uppercase tracking-wider"
            value={key}
            onChange={(event) => {
              setKey(formatKey(event.target.value));
              setFailure(null);
            }}
            placeholder={KEY_PLACEHOLDER}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={40}
            aria-invalid={Boolean(failure)}
            aria-describedby="license-key-hint"
            autoFocus={needsActivation || !data.free_plan_active}
            disabled={Boolean(busy)}
          />
          <button type="submit" className="btn-accent shrink-0" disabled={Boolean(busy) || !key.trim()}>
            {busy === "key" ? <SpinnerIcon size={15} /> : <KeyIcon size={15} />}
            {busy === "key" ? "Activating…" : "Activate"}
          </button>
        </div>
        <p id="license-key-hint" className="text-[11.5px] text-faint">
          {inDesktop
            ? "Copy it from Plans & billing → License key on the website. Each key works on a limited number of computers."
            : "Find it in Plans & billing → License key."}
        </p>
        {inDesktop && needsActivation && (
          <button type="button" className="btn-ghost btn-sm" onClick={() => goWebsite("/billing#license")}>
            <ExternalLinkIcon size={13} /> Open Plans &amp; billing on the website
          </button>
        )}
      </form>

      {failure && (
        <Alert tone="error" className="mt-4">
          <p className="font-semibold">{failure.message}</p>
          {failureHint && <p className="mt-0.5 text-rose-200/90">{failureHint}</p>}
          {failureAction && <div className="mt-2.5">{failureAction}</div>}
        </Alert>
      )}
    </Card>
  );

  let freeCard = null;
  if (!needsActivation) {
    if (!data.free_plan_active) {
      freeCard = (
        <Card>
          <CardTitle icon={<ZapIcon size={17} />} eyebrow="No card needed" title={`Start free plan — ${freeOperations(freeLimit)}`} />
          <p className="mt-3 text-[13px] leading-relaxed text-muted">
            Try every free feature with {freeOperations(freeLimit)}. Only successful backup &amp; restore operations count — failed ones never
            use one up.
          </p>
          {usage.device_exhausted && (
            <Alert tone="warning" className="mt-3" animation="">
              {DEVICE_EXHAUSTED} Get Premium to keep going on this computer.
            </Alert>
          )}
          {freeError && (
            <Alert tone="error" className="mt-3">
              {freeError}
            </Alert>
          )}
          <div className="min-h-4 flex-1" />
          <button type="button" className="btn-ghost w-full" onClick={startFree} disabled={Boolean(busy)}>
            {busy === "free" ? <SpinnerIcon size={15} /> : <ZapIcon size={15} />}
            {busy === "free" ? "Starting…" : "Start free plan"}
          </button>
        </Card>
      );
    } else {
      freeCard = (
        <Card>
          <CardTitle icon={<ZapIcon size={17} />} eyebrow="Free plan" title={freeUsedUp ? "Free operations used up" : "Your free plan is active"} />
          {freeUsedUp ? (
            <p className="mt-3 text-[13px] leading-relaxed text-muted">
              {usage.device_exhausted ? DEVICE_EXHAUSTED : `You've used all ${freeOperations(freeTotal)}.`} Enter a license key above or get Premium to
              keep backing up and restoring.
            </p>
          ) : (
            <>
              <p className="mt-3 text-[13px] leading-relaxed text-muted">
                <strong className="text-ink">
                  {freeLeft} of {freeOperations(freeTotal)}
                </strong>{" "}
                left. Failed operations don't count.
              </p>
              <div className="min-h-4 flex-1" />
              <button type="button" className="btn-ghost w-full" onClick={() => navigate("/", { replace: true })}>
                Continue with the free plan <ArrowRightIcon size={14} />
              </button>
            </>
          )}
        </Card>
      );
    }
  }

  const premiumCard = needsActivation ? null : (
    <Card highlight={freeUsedUp}>
      <CardTitle icon={<CrownIcon size={17} />} eyebrow="Don't have a key?" title="Get Premium" gradient={freeUsedUp} />
      <p className="mt-3 text-[13px] leading-relaxed text-muted">
        Unlimited operations and every feature{plan ? <> — from <strong className="text-ink">{formatPlanPrice(plan)}</strong></> : null}. Your key
        appears in Plans &amp; billing right after you subscribe.
      </p>
      {benefits.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {benefits.map((benefit) => (
            <li key={benefit} className="flex items-start gap-2 text-[12.5px] text-muted">
              <CheckIcon size={13} className="mt-0.5 text-emerald-400" />
              {benefit}
            </li>
          ))}
        </ul>
      )}
      <div className="min-h-4 flex-1" />
      <button
        type="button"
        className={`${freeUsedUp ? "btn-accent" : "btn-ghost"} w-full`}
        onClick={() => goWebsite(inDesktop ? "/billing" : "/billing#plans")}
        disabled={mode === "disabled" && inDesktop}
        title={inDesktop ? "Opens the website in your browser" : undefined}
      >
        <CrownIcon size={15} /> Get Premium {inDesktop ? <ExternalLinkIcon size={13} /> : <ArrowRightIcon size={14} />}
      </button>
    </Card>
  );

  return (
    <AppLayout
      title="Activate DB Backup & Restore"
      subtitle={
        allSet
          ? "You're ready to go."
          : needsActivation
            ? "Enter your license key to use Premium here."
            : "Enter your license key — or start the free plan to try it out."
      }
    >
      <div className="mx-auto max-w-3xl space-y-5">
        {allSet ? (
          <Card highlight>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 ring-1 ring-inset ring-emerald-400/30">
                  <CheckCircleIcon size={18} />
                </span>
                <div>
                  <h2 className="text-[16px] font-bold text-ink">You're all set</h2>
                  <p className="mt-0.5 text-[13px] text-muted">
                    {data.tier === "admin" ? "Admins have every feature — no key needed." : "Premium is active on this device."}
                  </p>
                </div>
              </div>
              <button type="button" className="btn-accent" onClick={() => navigate("/", { replace: true })}>
                Go to workspace <ArrowRightIcon size={14} />
              </button>
            </div>
          </Card>
        ) : (
          <>
            {data.blocking_reason === "PLAN_NOT_CHOSEN" && (
              <p className="flex items-start gap-2 text-[12.5px] text-faint">
                <AlertIcon size={13} className="mt-0.5 shrink-0 text-accent-soft" />
                Choose how you want to use the app before your first backup &amp; restore.
              </p>
            )}
            {keyCard}
            {(freeCard || premiumCard) && (
              <div className={`grid items-stretch gap-5 ${freeCard && premiumCard ? "md:grid-cols-2" : ""}`}>
                {freeCard}
                {premiumCard}
              </div>
            )}
          </>
        )}
      </div>
    </AppLayout>
  );
}

/** Route /activate — license key, free plan or Premium; the workspace sends users here until they choose. */
export default function ActivatePage() {
  const { isApproved } = useAuth();
  return isApproved ? <ActivateWorkspace /> : <PendingApproval />;
}
