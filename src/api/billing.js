import { translate } from "../i18n/I18nContext.jsx";
import { requestJson } from "./client.js";

/* ------------------------------------------------------------------ */
/* User billing endpoints (signed-in, approved users).                  */
/* ------------------------------------------------------------------ */

/** Plan, free operations, features, subscription, license, promotion and payment setup for the signed-in user (device-aware). */
export const getBillingMe = async () => (await requestJson("/api/billing/me")).data;

/** Public plan list (no sign-in needed). */
export const getPublicPlans = async () => (await requestJson("/api/billing/plans", { auth: false })).data;

/** Creates a Stripe Checkout session for the plan and returns `{ url }`. */
export const startCheckout = async (planId, promotionCode) => {
  const body = { plan_id: planId };
  const code = typeof promotionCode === "string" ? promotionCode.trim() : "";
  if (code) body.promotion_code = code;
  return (await requestJson("/api/billing/checkout", { method: "POST", body })).data;
};

/** After Stripe redirects back: verifies the checkout session and returns the user's entitlement. */
export const syncCheckout = async (sessionId) =>
  (await requestJson("/api/billing/sync", { method: "POST", body: { session_id: sessionId } })).data;

/** Stripe customer portal (change card, cancel, invoices) → `{ url }`. */
export const openPortal = async () => (await requestJson("/api/billing/portal", { method: "POST", body: {} })).data;

/** The signed-in user's payments, newest first. */
export const listMyPayments = async () => (await requestJson("/api/billing/payments")).data ?? [];

/** Starts the free plan (idempotent) → entitlement. */
export const startFreePlan = async () => (await requestJson("/api/billing/free-plan", { method: "POST", body: {} })).data;

/** Switches an active subscription to another plan (Stripe prorates; same license key) → entitlement. */
export const changePlan = async (planId) =>
  (await requestJson("/api/billing/change-plan", { method: "POST", body: { plan_id: planId } })).data;

/* ------------------------------------------------------------------ */
/* License keys.                                                        */
/* ------------------------------------------------------------------ */

/** The user's license, including the full `key` for the owner (null when none / revoked). */
export const getLicense = async () => (await requestJson("/api/license")).data;

/** Activates a license key on this device (the website or this computer) → entitlement. */
export const activateLicense = async (key) =>
  (await requestJson("/api/license/activate", { method: "POST", body: { key: String(key || "").trim().toUpperCase() } })).data;

/** New key → `{ key, last4 }`. The old key and every desktop activation stop working. */
export const regenerateLicense = async () => (await requestJson("/api/license/regenerate", { method: "POST", body: {} })).data;

/** Removes a desktop computer from the key (frees a slot) → license object. */
export const deactivateLicenseDevice = async (activationId) =>
  (await requestJson(`/api/license/devices/${encodeURIComponent(activationId)}/deactivate`, { method: "POST", body: {} })).data;

/** "DBR-ABCDE-FGHIJ-KLMNO-PQRST" → "DBR-•••••-•••••-•••••-PQRST"; falls back to last4 when the key is not loaded. */
export const maskLicenseKey = (key, last4) => {
  if (key) {
    const parts = String(key).split("-");
    return parts.map((part, index) => (index === 0 || index === parts.length - 1 ? part : "•".repeat(part.length))).join("-");
  }
  return last4 ? `DBR-•••••-•••••-•••••-•${last4}` : "";
};

/** Reasons the workspace sends the user to /activate. */
export const ACTIVATION_REASONS = ["PLAN_NOT_CHOSEN", "LICENSE_NOT_ACTIVATED"];

/* ------------------------------------------------------------------ */
/* Formatting helpers.                                                  */
/* ------------------------------------------------------------------ */

/** "₹15", "₹15.50" — money is in major units. */
export const formatMoney = (amount, currency = "INR") => {
  const value = Number(amount) || 0;
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency || "INR",
      minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${value} ${currency || ""}`.trim();
  }
};

/** "month", "3 months", "year" (in the current language). */
export const formatInterval = (interval, count = 1) => {
  const n = Number(count) || 1;
  if (!interval) return "";
  const many = n > 1;
  switch (interval) {
    case "day":
      return many ? translate("{count} days", { count: n }) : translate("day");
    case "week":
      return many ? translate("{count} weeks", { count: n }) : translate("week");
    case "month":
      return many ? translate("{count} months", { count: n }) : translate("month");
    case "year":
      return many ? translate("{count} years", { count: n }) : translate("year");
    default:
      return many ? `${n} ${interval}s` : interval;
  }
};

/** "₹15 / month", "₹999 / 3 months". */
export const formatPlanPrice = (plan) =>
  plan ? `${formatMoney(plan.amount, plan.currency)} / ${formatInterval(plan.interval, plan.interval_count)}` : "";

/** "26 Nov 2026" (or "" when missing). */
export const formatDate = (iso) => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

/** "20% off" / "₹100 off". */
export const formatPromotionDiscount = (promotion) => {
  if (!promotion) return "";
  if (promotion.percent_off != null) return translate("{percent}% off", { percent: promotion.percent_off });
  if (promotion.amount_off != null) return translate("{amount} off", { amount: formatMoney(promotion.amount_off, promotion.currency) });
  return "";
};

/** "on your first payment" / "for 3 months" / "forever". */
export const formatPromotionDuration = (promotion) => {
  if (!promotion) return "";
  if (promotion.duration === "forever") return translate("forever");
  if (promotion.duration === "repeating") {
    const months = Number(promotion.duration_in_months) || 1;
    return months === 1 ? translate("for 1 month") : translate("for {count} months", { count: months });
  }
  return translate("on your first payment");
};

/* ------------------------------------------------------------------ */
/* Where payments happen.                                               */
/* ------------------------------------------------------------------ */

/**
 * "local"    → Stripe checkout / portal from this app,
 * "external" → inside the desktop app: open the website in the browser,
 * "disabled" → payments are not set up on the server.
 */
export const paymentMode = (billing) => {
  if (billing?.payments_enabled) return "local";
  if (billing?.external_url) return "external";
  return "disabled";
};

/** Opens the website's billing page in the browser (desktop app). Returns false when there is nowhere to go. */
export const openBilling = (billing, path = "/billing") => {
  const base = (billing?.external_url || "").replace(/\/+$/, "");
  if (!base) return false;
  const suffix = path.startsWith("/") ? path : `/${path}`;
  window.open(`${base}${suffix}`, "_blank", "noopener,noreferrer");
  return true;
};
