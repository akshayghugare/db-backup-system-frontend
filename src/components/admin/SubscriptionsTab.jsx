import { useState } from "react";

import { cancelSubscription, listSubscriptions } from "../../api/admin.js";
import { CreditCardIcon, RefreshIcon, SpinnerIcon, XCircleIcon } from "../Icons.jsx";
import { Avatar, EmptyState, SkeletonRows } from "../ui.jsx";
import { ConfirmDialog } from "./AdminModal.jsx";
import { SubscriptionStatusPill, isLiveSubscription } from "./BillingBadges.jsx";
import { formatDate, formatMoney, intervalLabel } from "./format.js";
import { Notices, Segmented, TabPanel, useAdminData } from "./shared.jsx";
import { translate, useT } from "../../i18n/I18nContext.jsx";

const FILTERS = [
  { value: "", label: "All" },
  { value: "active", label: "Active" },
  { value: "past_due", label: "Past due" },
  { value: "canceling", label: "Canceling" },
  { value: "ended", label: "Ended" },
];

/** Translated version of intervalLabel() from format.js ("month", "3 months", …). */
const intervalText = (interval, count = 1) => {
  const n = Number(count) || 1;
  if (interval === "week") return n === 1 ? translate("week") : translate("{count} weeks", { count: n });
  if (interval === "month") return n === 1 ? translate("month") : translate("{count} months", { count: n });
  if (interval === "year") return n === 1 ? translate("year") : translate("{count} years", { count: n });
  return intervalLabel(interval, count);
};

export default function SubscriptionsTab() {
  const t = useT();
  const [filter, setFilter] = useState("");
  const { data, loading, error, reload } = useAdminData(() => listSubscriptions(filter), filter);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);

  const doCancel = async () => {
    const { sub, atPeriodEnd } = confirm;
    setBusy(true);
    setNotice(null);
    setActionError(null);
    try {
      await cancelSubscription(sub.id, atPeriodEnd);
      setNotice({
        tone: "success",
        text: atPeriodEnd
          ? sub.user?.email
            ? t("{email} will end on {date}.", { email: sub.user.email, date: formatDate(sub.current_period_end) })
            : t("The subscription will end on {date}.", { date: formatDate(sub.current_period_end) })
          : t("The subscription of {who} was cancelled immediately.", { who: sub.user?.email ?? t("the user") }),
      });
      setConfirm(null);
      await reload();
    } catch (err) {
      setActionError(err.message);
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  };

  const rows = data ?? [];

  return (
    <TabPanel
      icon={<CreditCardIcon size={16} />}
      title={t("Subscriptions")}
      subtitle={t("Every Stripe subscription, newest first")}
      right={
        <div className="flex flex-wrap items-center gap-2">
          <Segmented options={FILTERS.map((option) => ({ ...option, label: t(option.label) }))} value={filter} onChange={setFilter} label={t("Subscription filter")} />
          <button type="button" className="btn-ghost btn-sm" onClick={() => void reload()} disabled={loading}>
            {loading ? <SpinnerIcon /> : <RefreshIcon />} {t("Refresh")}
          </button>
        </div>
      }
    >
      <Notices notice={notice} error={actionError ?? error} />
      <div className="overflow-x-auto">
        <table className="data-table w-full min-w-[1040px] text-[13px]">
          <thead>
            <tr>
              <th>{t("User")}</th>
              <th>{t("Plan")}</th>
              <th>{t("Status")}</th>
              <th className="text-end">{t("Amount")}</th>
              <th>{t("Period end")}</th>
              <th>{t("Cancel at end")}</th>
              <th className="text-end">{t("Total paid")}</th>
              <th className="text-end">{t("Actions")}</th>
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 && <SkeletonRows rows={4} cols={8} />}
            {rows.map((sub, index) => {
              const live = isLiveSubscription(sub);
              return (
                <tr key={sub.id} className="animate-fade-in hover:bg-raised/40" style={{ animationDelay: `${index * 30}ms` }}>
                  <td>
                    <span className="flex items-center gap-3">
                      <Avatar name={sub.user?.name ?? ""} size="sm" />
                      <span className="min-w-0">
                        <span className="block font-medium text-ink">{sub.user?.name ?? t("Deleted user")}</span>
                        <span className="block text-[11.5px] text-faint" dir="ltr">
                          {sub.user?.email ?? "—"}
                        </span>
                      </span>
                    </span>
                  </td>
                  <td>
                    <span className="block font-medium text-ink">{sub.plan_name ?? "—"}</span>
                    {sub.stripe_subscription_id && (
                      <code className="tech" dir="ltr">
                        {sub.stripe_subscription_id}
                      </code>
                    )}
                  </td>
                  <td>
                    <SubscriptionStatusPill subscription={sub} />
                  </td>
                  <td className="whitespace-nowrap text-end tabular-nums">
                    <span className="font-semibold text-ink">{formatMoney(sub.amount, sub.currency)}</span>
                    {sub.interval && <span className="block text-[11px] text-faint">/ {intervalText(sub.interval, sub.interval_count)}</span>}
                  </td>
                  <td className="whitespace-nowrap text-muted">
                    {formatDate(sub.ended_at ?? sub.current_period_end)}
                    {sub.ended_at && <span className="block text-[11px] text-faint">{t("ended")}</span>}
                  </td>
                  <td>
                    {sub.cancel_at_period_end ? (
                      <span className="rounded-md bg-amber-500/12 px-2 py-0.5 text-[11.5px] font-semibold text-amber-300 ring-1 ring-inset ring-amber-400/30">{t("Yes")}</span>
                    ) : (
                      <span className="text-faint">{t("No")}</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap text-end tabular-nums text-muted">{formatMoney(sub.total_paid ?? 0, sub.currency)}</td>
                  <td className="text-end">
                    {live ? (
                      <span className="inline-flex gap-2">
                        {!sub.cancel_at_period_end && (
                          <button type="button" className="btn-ghost btn-sm" onClick={() => setConfirm({ sub, atPeriodEnd: true })}>
                            {t("At period end")}
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn-ghost btn-sm border-rose-500/30 text-rose-300 enabled:hover:border-rose-400/60 enabled:hover:bg-rose-500/15 enabled:hover:text-rose-200"
                          onClick={() => setConfirm({ sub, atPeriodEnd: false })}
                        >
                          <XCircleIcon /> {t("Cancel now")}
                        </button>
                      </span>
                    ) : (
                      <span className="text-xs text-faint">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
            {data && rows.length === 0 && !loading && (
              <tr>
                <td colSpan={8} className="p-0">
                  <EmptyState icon={<CreditCardIcon size={20} />} title={t("No subscriptions")}>
                    {filter ? t("Nothing matches this filter.") : t("Subscriptions appear here once users pay with Stripe.")}
                  </EmptyState>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {confirm && (
        <ConfirmDialog
          title={confirm.atPeriodEnd ? t("Cancel at the end of the period?") : t("Cancel the subscription now?")}
          confirmLabel={confirm.atPeriodEnd ? t("Cancel at period end") : t("Cancel immediately")}
          confirmTone={confirm.atPeriodEnd ? "accent" : "danger"}
          icon={<CreditCardIcon size={18} />}
          busy={busy}
          onCancel={() => setConfirm(null)}
          onConfirm={doCancel}
        >
          {confirm.atPeriodEnd
            ? t("{who} keeps premium until {date} and is not charged again.", {
                who: confirm.sub.user?.email ?? t("The user"),
                date: formatDate(confirm.sub.current_period_end),
              })
            : t("{who} loses premium right away. Stripe does not refund the current period automatically.", { who: confirm.sub.user?.email ?? t("The user") })}
        </ConfirmDialog>
      )}
    </TabPanel>
  );
}
