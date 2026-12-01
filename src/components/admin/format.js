const moneyFormatters = new Map();

/** ₹ formatting as the contract asks: major units + ISO currency. */
export const formatMoney = (amount, currency = "INR") => {
  const code = (currency || "INR").toUpperCase();
  if (!moneyFormatters.has(code)) {
    moneyFormatters.set(code, new Intl.NumberFormat("en-IN", { style: "currency", currency: code, maximumFractionDigits: 2 }));
  }
  return moneyFormatters.get(code).format(Number(amount) || 0);
};

export const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "—";

export const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : "—");

export const formatCount = (value) => Number(value || 0).toLocaleString("en-IN");

export const formatRate = (value) => `${(Number(value) || 0).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`;

export const intervalLabel = (interval, count = 1) => {
  const n = Number(count) || 1;
  return n === 1 ? interval : `${n} ${interval}s`;
};

export const planPriceLabel = (plan) => `${formatMoney(plan.amount, plan.currency)} / ${intervalLabel(plan.interval, plan.interval_count)}`;

export const discountLabel = (promo) =>
  promo.percent_off !== null && promo.percent_off !== undefined
    ? `${Number(promo.percent_off).toLocaleString("en-US", { maximumFractionDigits: 2 })}% off`
    : `${formatMoney(promo.amount_off, promo.currency)} off`;

export const durationLabel = (promo) =>
  promo.duration === "forever"
    ? "Forever"
    : promo.duration === "repeating"
      ? `${promo.duration_in_months} month${promo.duration_in_months === 1 ? "" : "s"}`
      : "First payment";

export const monthLabel = (month) => {
  const [year, m] = String(month).split("-").map(Number);
  if (!year || !m) return month;
  return new Date(year, m - 1, 1).toLocaleDateString(undefined, { month: "short" });
};

/** Sums the entries of a per-currency list ([{currency, <key>}]) into one label, e.g. "₹1,200". */
export const moneyList = (list, key) => {
  if (!list || list.length === 0) return formatMoney(0, "INR");
  return list.map((entry) => formatMoney(entry[key], entry.currency)).join(" + ");
};
