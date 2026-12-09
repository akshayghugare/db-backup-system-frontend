import { Fragment, useState } from "react";

import { getBillingOverview } from "../../api/admin.js";
import {
  ActivityIcon,
  AlertIcon,
  BanIcon,
  CrownIcon,
  RefreshIcon,
  SpinnerIcon,
  TrendingUpIcon,
  UsersIcon,
  WalletIcon,
  XCircleIcon,
  ZapIcon,
  ReceiptIcon,
} from "../Icons.jsx";
import { Alert, AnimatedNumber } from "../ui.jsx";
import { formatCount, formatMoney, formatRate, monthLabel, moneyList } from "./format.js";
import { TabPanel, useAdminData } from "./shared.jsx";
import { useI18n, useT } from "../../i18n/I18nContext.jsx";

// Aurora palette, validated (dataviz validator, dark surface #101827): purple #9b7bff + cyan #0ea5c6 pass the
// lightness band, chroma, CVD (ΔE 9.6) and contrast checks. Revenue is shown alone in aurora blue. Admins stay a
// neutral slate (a de-emphasised bucket, not a categorical hue).
const SERIES = {
  signups: { color: "#9b7bff", label: "Sign-ups" },
  paying: { color: "#0ea5c6", label: "New paying users" },
  revenue: { color: "#638cff", label: "Revenue" },
};
const RUN_SERIES = [
  { key: "free", label: "Free plan", color: "#9b7bff" },
  { key: "premium", label: "Premium", color: "#0ea5c6" },
  { key: "admin", label: "Admins", color: "#66718c" },
];

/** Replaces {name} placeholders in an already translated sentence with JSX parts. */
const withParts = (text, parts) =>
  String(text)
    .split(/(\{\w+\})/)
    .map((piece, index) => {
      const match = piece.match(/^\{(\w+)\}$/);
      return match && parts[match[1]] !== undefined ? <Fragment key={index}>{parts[match[1]]}</Fragment> : piece;
    });

const niceMax = (value) => {
  if (value <= 2) return 2;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((s) => s * power >= value) ?? 10;
  return step * power;
};

function KpiCard({ label, value, hint, icon, tone }) {
  return (
    <div className="panel group relative overflow-hidden p-5">
      <div className={`pointer-events-none absolute -end-10 -top-10 h-32 w-32 rounded-full bg-linear-to-br ${tone} opacity-[0.14] blur-2xl transition-opacity group-hover:opacity-30`} />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="label-mono">{label}</p>
          <p className="kpi-value mt-3 truncate text-[32px] 2xl:text-[36px]">{value}</p>
        </div>
        <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-linear-to-br text-white ring-1 ring-inset ring-white/25 shadow-[0_0_20px_-6px_currentColor] ${tone}`}>{icon}</span>
      </div>
      {hint && <p className="relative mt-2 text-[11.5px] text-faint">{hint}</p>}
    </div>
  );
}

function Funnel({ users, conversion }) {
  const t = useT();
  const steps = [
    { label: t("Registered|count"), value: users.total ?? 0 },
    { label: t("Tried a free operation"), value: users.tried_free ?? 0 },
    { label: t("Used all free operations"), value: users.reached_limit ?? 0 },
    { label: t("Paid"), value: conversion.paying_users ?? 0 },
  ];
  const top = Math.max(1, steps[0].value);
  const stepRates = [
    null,
    users.total > 0 ? Math.round(((users.tried_free ?? 0) / users.total) * 1000) / 10 : 0,
    conversion.tried_to_limit_rate,
    conversion.limit_to_paid_rate,
  ];
  return (
    <div className="space-y-3 p-5">
      <ol className="space-y-2.5">
        {steps.map((step, index) => {
          const width = Math.max(2, (step.value / top) * 100);
          return (
            <li key={step.label}>
              {index > 0 && (
                <p className="mb-1 flex items-center gap-1.5 ps-1 text-[11px] text-faint">
                  <span aria-hidden className="inline-block rtl:-scale-x-100">↳</span>
                  <span className="font-semibold text-accent-soft">{formatRate(stepRates[index])}</span>
                  <span>{t("of the previous step")}</span>
                </p>
              )}
              <div className="flex items-center gap-3">
                <div className="relative h-9 flex-1 overflow-hidden rounded-lg bg-track ring-1 ring-inset ring-tint/5">
                  <div
                    className="absolute inset-y-0 left-0 rounded-lg bg-linear-to-r from-violet-600/85 to-fuchsia-500/70 transition-[width] duration-700 ease-out"
                    style={{ width: `${width}%`, opacity: 1 - index * 0.12 }}
                  />
                  <span className="relative flex h-full items-center px-3 text-[12.5px] font-medium text-ink">{step.label}</span>
                </div>
                <span className="w-16 text-end text-[15px] font-bold tabular-nums">{formatCount(step.value)}</span>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-raised/40 px-3.5 py-2.5 text-[12.5px] text-muted">
        <TrendingUpIcon className="text-accent-soft" />
        {t("Overall sign-up → paid conversion:")} <span className="font-bold text-ink">{formatRate(conversion.signup_to_paid_rate)}</span>
      </div>
    </div>
  );
}

/** Small bar chart (pure CSS). `series` = [{ key, color, label }], one bar per series per month. */
function MonthBars({ months, series, format = formatCount, title }) {
  const { t, dir } = useI18n();
  const [hover, setHover] = useState(null);
  const max = niceMax(Math.max(0, ...months.flatMap((month) => series.map((s) => Number(month[s.key]) || 0))));
  const ticks = [max, max / 2, 0];
  return (
    <figure className="relative">
      <figcaption className="sr-only">{title}</figcaption>
      {/* The time axis always runs left → right (also in RTL) so the tooltip position matches the bars. */}
      <div className="flex gap-2" dir="ltr">
        <div className="flex h-40 w-12 shrink-0 flex-col justify-between text-right text-[10.5px] tabular-nums text-faint" aria-hidden>
          {ticks.map((tick) => (
            <span key={tick}>
              {format(tick)}
            </span>
          ))}
        </div>
        <div className="relative flex-1">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-40" aria-hidden>
            {ticks.map((tick, index) => (
              <div key={tick} className="absolute inset-x-0 border-t border-dashed border-line" style={{ top: `${(index / (ticks.length - 1)) * 100}%` }} />
            ))}
          </div>
          <div className="relative flex h-40 items-end justify-around gap-1" aria-hidden>
            {months.map((month, index) => (
              <div
                key={month.month}
                className={`flex h-full flex-1 cursor-default items-end justify-center gap-[2px] rounded-md transition-colors ${hover === index ? "bg-tint/[0.04]" : ""}`}
                onMouseEnter={() => setHover(index)}
                onMouseLeave={() => setHover(null)}
              >
                {series.map((s) => {
                  const value = Number(month[s.key]) || 0;
                  return (
                    <span
                      key={s.key}
                      className="block w-full max-w-[16px] rounded-t-[4px] transition-[height] duration-700 ease-out"
                      style={{ height: `${(value / max) * 100}%`, minHeight: value > 0 ? 3 : 0, backgroundColor: s.color }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex justify-around gap-1 text-[10.5px] text-faint" aria-hidden>
            {months.map((month) => (
              <span key={month.month} className="flex-1 text-center">
                {monthLabel(month.month)}
              </span>
            ))}
          </div>
          {hover !== null && months[hover] && (
            <div
              dir={dir}
              className="pointer-events-none absolute top-0 z-10 min-w-[140px] -translate-x-1/2 animate-fade-in rounded-xl border border-line-strong bg-panel px-3 py-2 text-[11.5px] shadow-xl shadow-black/50"
              style={{ left: `${((hover + 0.5) / months.length) * 100}%` }}
            >
              <p className="mb-1 font-semibold text-ink">{monthLabel(months[hover].month)} {String(months[hover].month).slice(0, 4)}</p>
              {series.map((s) => (
                <p key={s.key} className="flex items-center justify-between gap-3 text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: s.color }} />
                    {t(s.label)}
                  </span>
                  <span className="font-semibold tabular-nums text-ink">{format(Number(months[hover][s.key]) || 0)}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th>{t("Month")}</th>
            {series.map((s) => (
              <th key={s.key}>{t(s.label)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {months.map((month) => (
            <tr key={month.month}>
              <td>{month.month}</td>
              {series.map((s) => (
                <td key={s.key}>{format(Number(month[s.key]) || 0)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

function Legend({ items }) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center gap-3 text-[11.5px] text-muted">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: item.color }} aria-hidden />
          {t(item.label)}
        </span>
      ))}
    </div>
  );
}

function RunsSplit({ runs }) {
  const t = useT();
  const total = RUN_SERIES.reduce((sum, s) => sum + (runs?.[s.key] ?? 0), 0);
  return (
    <div className="space-y-4 p-5">
      <p className="kpi-value text-[34px]">
        <AnimatedNumber value={total} />
        <span className="ms-2 text-[12px] font-medium text-faint">{t("operations in the last 30 days")}</span>
      </p>
      <div className="flex h-4 w-full gap-[2px] overflow-hidden rounded-full bg-track" role="img" aria-label={RUN_SERIES.map((s) => `${t(s.label)}: ${runs?.[s.key] ?? 0}`).join(", ")}>
        {total > 0 &&
          RUN_SERIES.map((s) => {
            const value = runs?.[s.key] ?? 0;
            if (!value) return null;
            return <span key={s.key} title={`${t(s.label)}: ${formatCount(value)}`} className="block h-full transition-[width] duration-700" style={{ width: `${(value / total) * 100}%`, backgroundColor: s.color }} />;
          })}
      </div>
      <ul className="grid gap-2 sm:grid-cols-3">
        {RUN_SERIES.map((s) => {
          const value = runs?.[s.key] ?? 0;
          return (
            <li key={s.key} className="rounded-xl border border-line bg-raised/30 px-3 py-2">
              <p className="flex items-center gap-1.5 text-[11.5px] text-muted">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: s.color }} aria-hidden />
                {t(s.label)}
              </p>
              <p className="mt-0.5 text-[16px] font-bold tabular-nums">
                {formatCount(value)}
                <span className="ms-1.5 text-[11px] font-medium text-faint">{total ? formatRate((value / total) * 100) : "0%"}</span>
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function BillingOverview() {
  const t = useT();
  const { data, loading, error, reload } = useAdminData(getBillingOverview);

  if (!data) {
    return (
      <div className="space-y-4">
        {error && (
          <Alert tone="error">
            {error}{" "}
            <button type="button" className="underline underline-offset-2" onClick={() => void reload()}>
              {t("Try again")}
            </button>
          </Alert>
        )}
        {loading && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true">
            {Array.from({ length: 8 }, (_, index) => (
              <div key={index} className="panel p-5">
                <div className="skeleton h-3 w-24" />
                <div className="skeleton mt-3 h-7 w-20" />
                <div className="skeleton mt-3 h-2.5 w-32" />
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const { users = {}, subscriptions = {}, conversion = {}, months = [] } = data;
  const revenue = data.revenue ?? [];
  const currencyOf = revenue[0]?.currency ?? data.mrr?.[0]?.currency ?? "INR";
  const formatRevenue = (value) => formatMoney(value, currencyOf);
  const totalPayments = revenue.reduce((sum, entry) => sum + (entry.payments ?? 0), 0);

  const kpis = [
    {
      label: t("Registered users"),
      value: <AnimatedNumber value={users.total ?? 0} />,
      hint: t("{new} new in 30 days · {pending} pending", { new: formatCount(users.new_30d), pending: formatCount(users.pending) }),
      icon: <UsersIcon size={18} />,
      tone: "from-violet-600 to-purple-600",
    },
    {
      label: t("Premium now"),
      value: <AnimatedNumber value={users.premium ?? 0} />,
      hint: t("{subscribed} subscribed · {complimentary} complimentary", {
        subscribed: formatCount(subscriptions.active),
        complimentary: formatCount(users.complimentary),
      }),
      icon: <CrownIcon size={18} />,
      tone: "from-fuchsia-500 to-pink-500",
    },
    {
      label: t("Free users"),
      value: <AnimatedNumber value={users.free ?? 0} />,
      hint: t("{count} have used all free operations", { count: formatCount(users.reached_limit) }),
      icon: <ZapIcon size={18} />,
      tone: "from-sky-500 to-violet-500",
    },
    {
      label: t("MRR"),
      value: moneyList(data.mrr, "amount"),
      hint: t("{canceling} canceling · {pastDue} past due", {
        canceling: formatCount(subscriptions.canceling),
        pastDue: formatCount(subscriptions.past_due),
      }),
      icon: <TrendingUpIcon size={18} />,
      tone: "from-emerald-500 to-teal-500",
    },
    {
      label: t("Revenue this month"),
      value: moneyList(revenue, "this_month"),
      hint: t("{amount} in the last 30 days", { amount: moneyList(revenue, "last_30d") }),
      icon: <WalletIcon size={18} />,
      tone: "from-indigo-500 to-violet-500",
    },
    {
      label: t("Revenue total"),
      value: moneyList(revenue, "total"),
      hint:
        totalPayments === 1
          ? t("{invoices} paid invoice · {ever} ever subscribed", { invoices: formatCount(totalPayments), ever: formatCount(subscriptions.users_ever) })
          : t("{invoices} paid invoices · {ever} ever subscribed", { invoices: formatCount(totalPayments), ever: formatCount(subscriptions.users_ever) }),
      icon: <ReceiptIcon size={18} />,
      tone: "from-purple-500 to-fuchsia-600",
    },
    {
      label: t("Failed payments (30 days)"),
      value: <AnimatedNumber value={data.failed_payments_30d ?? 0} />,
      hint: subscriptions.past_due
        ? t("{count} subscription(s) waiting for a card update", { count: formatCount(subscriptions.past_due) })
        : t("No subscriptions past due"),
      icon: <XCircleIcon size={18} />,
      tone: "from-rose-500 to-pink-500",
    },
    {
      label: t("Blocked|count"),
      value: <AnimatedNumber value={users.blocked ?? 0} />,
      hint: t("Cannot sign in or use the app"),
      icon: <BanIcon size={18} />,
      tone: "from-slate-500 to-rose-700",
    },
  ];

  return (
    <div className="space-y-6">
      {data.payments_enabled && data.stripe_problems?.length > 0 && (
        <Alert tone="warning">
          <span className="font-semibold">{t("Check your Stripe settings:")}</span>
          <ul className="mt-1 list-disc space-y-0.5 ps-5">
            {data.stripe_problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </Alert>
      )}
      {!data.payments_enabled && data.external_url && (
        <Alert tone="info">
          {withParts(t("Payments are taken on the website ({url}). These numbers come from the shared database; manage Stripe there."), {
            url: <strong dir="ltr">{data.external_url}</strong>,
          })}
        </Alert>
      )}
      {!data.payments_enabled && !data.external_url && (
        <Alert tone="warning">
          <span className="font-semibold">{t("Stripe is not configured")}</span> —{" "}
          {withParts(t("set {secretKey} and {webhookSecret} on the server. Users cannot subscribe until then."), {
            secretKey: <code className="tech text-amber-200">STRIPE_SECRET_KEY</code>,
            webhookSecret: <code className="tech text-amber-200">STRIPE_WEBHOOK_SECRET</code>,
          })}
        </Alert>
      )}
      {error && <Alert tone="error">{error}</Alert>}

      <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => (
          <KpiCard key={kpi.label} {...kpi} />
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <TabPanel icon={<TrendingUpIcon size={16} />} title={t("Free → paid funnel")} subtitle={t("All time, every registered user")}>
          <Funnel users={users} conversion={conversion} />
        </TabPanel>

        <TabPanel
          icon={<ActivityIcon size={16} />}
          title={t("Last 6 months")}
          subtitle={t("Hover a month for exact numbers")}
          right={
            <button type="button" className="btn-ghost btn-sm" onClick={() => void reload()} disabled={loading}>
              {loading ? <SpinnerIcon /> : <RefreshIcon />} {t("Refresh")}
            </button>
          }
        >
          {months.length === 0 ? (
            <p className="flex items-center gap-2 p-5 text-[13px] text-faint">
              <AlertIcon /> {t("No data yet.")}
            </p>
          ) : (
            <div className="grid gap-6 p-5 lg:grid-cols-2">
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[12.5px] font-semibold text-ink">{t("Sign-ups vs new paying users")}</p>
                  <Legend items={[SERIES.signups, SERIES.paying]} />
                </div>
                <MonthBars
                  months={months}
                  title={t("Sign-ups and new paying users per month")}
                  series={[
                    { key: "signups", ...SERIES.signups },
                    { key: "new_paying", ...SERIES.paying },
                  ]}
                />
              </div>
              <div>
                <p className="mb-3 text-[12.5px] font-semibold text-ink">{t("Revenue per month")}</p>
                <MonthBars months={months} title={t("Revenue per month")} format={formatRevenue} series={[{ key: "revenue", ...SERIES.revenue }]} />
              </div>
            </div>
          )}
        </TabPanel>
      </div>

      <TabPanel icon={<ZapIcon size={16} />} title={t("Operations in the last 30 days")} subtitle={t("Backup & restore operations by plan")}>
        <RunsSplit runs={data.runs_30d} />
      </TabPanel>
    </div>
  );
}
