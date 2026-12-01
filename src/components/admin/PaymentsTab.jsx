import { useState } from "react";

import { listPayments } from "../../api/admin.js";
import { ExternalLinkIcon, ReceiptIcon, RefreshIcon, SpinnerIcon } from "../Icons.jsx";
import { Alert, EmptyState, SkeletonRows, StatusPill } from "../ui.jsx";
import { formatDate, formatDateTime, formatMoney } from "./format.js";
import { Segmented, TabPanel, useAdminData } from "./shared.jsx";
import { useT } from "../../i18n/I18nContext.jsx";

const FILTERS = [
  { value: "", label: "All" },
  { value: "paid", label: "Paid" },
  { value: "failed", label: "Failed" },
];

export default function PaymentsTab() {
  const t = useT();
  const [status, setStatus] = useState("");
  const { data, loading, error, reload } = useAdminData(() => listPayments(status), status);
  const rows = data ?? [];

  return (
    <TabPanel
      icon={<ReceiptIcon size={16} />}
      title={t("Payments")}
      subtitle={t("Stripe invoices, newest first (last 500)")}
      right={
        <div className="flex flex-wrap items-center gap-2">
          <Segmented options={FILTERS.map((option) => ({ ...option, label: t(option.label) }))} value={status} onChange={setStatus} label={t("Payment filter")} />
          <button type="button" className="btn-ghost btn-sm" onClick={() => void reload()} disabled={loading}>
            {loading ? <SpinnerIcon /> : <RefreshIcon />} {t("Refresh")}
          </button>
        </div>
      }
    >
      {error && (
        <div className="border-b border-line px-5 py-3">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="data-table w-full min-w-[980px] text-[13px]">
          <thead>
            <tr>
              <th>{t("Date")}</th>
              <th>{t("User")}</th>
              <th>{t("Description")}</th>
              <th className="text-end">{t("Amount")}</th>
              <th>{t("Status")}</th>
              <th>{t("Failure")}</th>
              <th className="text-end">{t("Invoice")}</th>
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 && <SkeletonRows rows={5} cols={7} />}
            {rows.map((payment, index) => (
              <tr key={payment.id} className="animate-fade-in hover:bg-raised/40" style={{ animationDelay: `${index * 25}ms` }}>
                <td className="whitespace-nowrap text-muted" title={formatDateTime(payment.paid_at ?? payment.created_at)}>
                  {formatDate(payment.paid_at ?? payment.created_at)}
                </td>
                <td>
                  <span className="block font-medium text-ink">{payment.user?.name ?? "—"}</span>
                  <span className="block text-[11.5px] text-faint" dir="ltr">
                    {payment.user?.email ?? ""}
                  </span>
                </td>
                <td className="text-muted">
                  {payment.description ?? "—"}
                  {payment.period_start && payment.period_end && (
                    <span className="block text-[11px] text-faint">
                      {formatDate(payment.period_start)} – {formatDate(payment.period_end)}
                    </span>
                  )}
                </td>
                <td className="whitespace-nowrap text-end tabular-nums">
                  <span className="font-semibold text-ink">{formatMoney(payment.amount, payment.currency)}</span>
                  {payment.discount > 0 && (
                    <span className="block text-[11px] text-emerald-300">{t("−{amount} discount", { amount: formatMoney(payment.discount, payment.currency) })}</span>
                  )}
                </td>
                <td>
                  <StatusPill status={payment.status === "paid" ? "COMPLETED" : "FAILED"} label={payment.status === "paid" ? t("Paid") : t("Failed")} />
                </td>
                <td className="max-w-[260px] text-[12px] text-rose-300/90">{payment.failure_message ?? <span className="text-faint">—</span>}</td>
                <td className="text-end">
                  {payment.invoice_url ? (
                    <a href={payment.invoice_url} target="_blank" rel="noopener noreferrer" className="btn-ghost btn-sm">
                      <ExternalLinkIcon /> {t("Invoice")}
                    </a>
                  ) : (
                    <span className="text-xs text-faint">—</span>
                  )}
                </td>
              </tr>
            ))}
            {data && rows.length === 0 && !loading && (
              <tr>
                <td colSpan={7} className="p-0">
                  <EmptyState icon={<ReceiptIcon size={20} />} title={t("No payments")}>
                    {status ? t("Nothing matches this filter.") : t("Payments appear here after the first Stripe invoice.")}
                  </EmptyState>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </TabPanel>
  );
}
