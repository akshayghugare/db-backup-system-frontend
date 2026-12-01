import { translate } from "../../i18n/I18nContext.jsx";

const moneyFormatters = new Map();

/** Date locale that follows the UI language (<html lang> is kept in sync by the I18nProvider). */
const dateLocale = () => {
  const lang = typeof document !== "undefined" ? document.documentElement.lang : "";
  return lang === "ar" ? "ar-u-nu-latn" : lang === "hi" ? "hi-IN" : undefined;
};

/** ₹ formatting as the contract asks: major units + ISO currency. */
export const formatMoney = (amount, currency = "INR") => {
  const code = (currency || "INR").toUpperCase();
  if (!moneyFormatters.has(code)) {
    moneyFormatters.set(code, new Intl.NumberFormat("en-IN", { style: "currency", currency: code, maximumFractionDigits: 2 }));
  }
  return moneyFormatters.get(code).format(Number(amount) || 0);
};

export const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString(dateLocale(), { year: "numeric", month: "short", day: "numeric" }) : "—";

export const formatDateTime = (value) => (value ? new Date(value).toLocaleString(dateLocale()) : "—");

export const formatCount = (value) => Number(value || 0).toLocaleString("en-IN");

export const formatRate = (value) => `${(Number(value) || 0).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`;

const INTERVAL_SINGULAR = { day: "day", week: "week", month: "month", year: "year" };
const INTERVAL_PLURAL = { day: "{count} days", week: "{count} weeks", month: "{count} months", year: "{count} years" };

export const intervalLabel = (interval, count = 1) => {
  const n = Number(count) || 1;
  if (n === 1) return INTERVAL_SINGULAR[interval] ? translate(INTERVAL_SINGULAR[interval]) : interval;
  return INTERVAL_PLURAL[interval] ? translate(INTERVAL_PLURAL[interval], { count: n }) : `${n} ${interval}s`;
};

export const planPriceLabel = (plan) => `${formatMoney(plan.amount, plan.currency)} / ${intervalLabel(plan.interval, plan.interval_count)}`;

export const discountLabel = (promo) =>
  promo.percent_off !== null && promo.percent_off !== undefined
    ? translate("{percent}% off", { percent: Number(promo.percent_off).toLocaleString("en-US", { maximumFractionDigits: 2 }) })
    : translate("{amount} off", { amount: formatMoney(promo.amount_off, promo.currency) });

export const durationLabel = (promo) =>
  promo.duration === "forever"
    ? translate("Forever")
    : promo.duration === "repeating"
      ? translate(promo.duration_in_months === 1 ? "{count} month" : "{count} months", { count: promo.duration_in_months })
      : translate("First payment");

export const monthLabel = (month) => {
  const [year, m] = String(month).split("-").map(Number);
  if (!year || !m) return month;
  return new Date(year, m - 1, 1).toLocaleDateString(dateLocale(), { month: "short" });
};

/** Sums the entries of a per-currency list ([{currency, <key>}]) into one label, e.g. "₹1,200". */
export const moneyList = (list, key) => {
  if (!list || list.length === 0) return formatMoney(0, "INR");
  return list.map((entry) => formatMoney(entry[key], entry.currency)).join(" + ");
};
