import { useEffect, useState } from "react";

import { listLicenses, resetLicenseDevices, revokeLicense } from "../../api/admin.js";
import { BanIcon, CloseIcon, KeyIcon, MonitorIcon, RefreshIcon, SearchIcon, SpinnerIcon } from "../Icons.jsx";
import { Avatar, EmptyState, Field, SkeletonRows } from "../ui.jsx";
import { ConfirmDialog } from "./AdminModal.jsx";
import { LicenseStatePill, SubscriptionStatusPill } from "./BillingBadges.jsx";
import { formatDate, formatDateTime } from "./format.js";
import { Notices, TabPanel, useAdminData } from "./shared.jsx";
import { useT } from "../../i18n/I18nContext.jsx";

/** Admin → Subscriptions & revenue → Licenses: every license key, with revoke / sign-out-all-computers. */
export default function LicensesTab() {
  const t = useT();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const { data, loading, error, reload } = useAdminData(() => listLicenses(query), query);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [confirm, setConfirm] = useState(null); // { kind: "revoke" | "reset", license }
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  // Debounce the search box.
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const act = async () => {
    const { kind, license } = confirm;
    setBusy(true);
    setNotice(null);
    setActionError(null);
    try {
      const who = license.user?.email ?? t("the user");
      if (kind === "revoke") {
        await revokeLicense(license.id, reason.trim() || undefined);
        setNotice({ tone: "success", text: t("Key ••{last4} of {who} was revoked. It no longer works anywhere.", { last4: license.last4, who }) });
      } else {
        const result = await resetLicenseDevices(license.id);
        const n = Number(result?.reset) || 0;
        setNotice({
          tone: "success",
          text:
            n === 1
              ? t("Key ••{last4} of {who} was signed out of {count} computer.", { last4: license.last4, who, count: n })
              : t("Key ••{last4} of {who} was signed out of {count} computers.", { last4: license.last4, who, count: n }),
        });
      }
      setConfirm(null);
      setReason("");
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
      icon={<KeyIcon size={16} />}
      title={t("Licenses")}
      subtitle={t("One key per subscriber — unlocks Premium on the website and the desktop app")}
      right={
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative block w-full sm:w-64">
            <span className="sr-only">{t("Search licenses")}</span>
            <SearchIcon className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("Name, email or last 4")}
              maxLength={100}
              className="field h-9 ps-9 pe-9"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label={t("Clear search")}
                className="absolute end-1.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-faint hover:bg-raised hover:text-ink"
              >
                <CloseIcon size={13} />
              </button>
            )}
          </label>
          <button type="button" className="btn-ghost btn-sm" onClick={() => void reload()} disabled={loading}>
            {loading ? <SpinnerIcon /> : <RefreshIcon />} {t("Refresh")}
          </button>
        </div>
      }
    >
      <Notices notice={notice} error={actionError ?? error} />
      <div className="overflow-x-auto">
        <table className="data-table w-full min-w-[1080px] text-[13px]">
          <thead>
            <tr>
              <th>{t("User")}</th>
              <th>{t("Key")}</th>
              <th>{t("State")}</th>
              <th>{t("Subscription")}</th>
              <th>{t("Valid until")}</th>
              <th className="text-end">{t("Computers")}</th>
              <th>{t("Last seen")}</th>
              <th>{t("Created")}</th>
              <th className="text-end">{t("Actions")}</th>
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 && <SkeletonRows rows={4} cols={9} />}
            {rows.map((license, index) => {
              const revoked = license.state === "revoked";
              return (
                <tr key={license.id} className="animate-fade-in hover:bg-raised/40" style={{ animationDelay: `${index * 30}ms` }}>
                  <td>
                    <span className="flex items-center gap-3">
                      <Avatar name={license.user?.name ?? ""} size="sm" />
                      <span className="min-w-0">
                        <span className="block font-medium text-ink">{license.user?.name ?? t("Deleted user")}</span>
                        <span className="block text-[11.5px] text-faint" dir="ltr">
                          {license.user?.email ?? "—"}
                        </span>
                      </span>
                    </span>
                  </td>
                  <td>
                    <code className="font-mono text-[12.5px] text-ink" dir="ltr">
                      ••{license.last4 ?? "????"}
                    </code>
                  </td>
                  <td>
                    <LicenseStatePill state={license.state} />
                    {revoked && (
                      <span className="mt-1 block max-w-[200px] text-[11px] text-faint" title={license.revoked_reason ?? undefined}>
                        {formatDate(license.revoked_at)}
                        {license.revoked_reason ? ` · ${license.revoked_reason}` : ""}
                      </span>
                    )}
                  </td>
                  <td>
                    {license.subscription_status ? (
                      <SubscriptionStatusPill subscription={{ status: license.subscription_status }} />
                    ) : (
                      <span className="text-faint">—</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap text-muted">{formatDate(license.valid_until)}</td>
                  <td className="whitespace-nowrap text-end tabular-nums">
                    <span className="inline-flex items-center gap-1 text-muted">
                      <MonitorIcon size={11} className="text-faint" /> {license.desktops ?? 0}
                    </span>
                  </td>
                  <td className="whitespace-nowrap text-muted" title={license.last_seen_at ? formatDateTime(license.last_seen_at) : undefined}>
                    {license.last_seen_at ? formatDate(license.last_seen_at) : t("Never")}
                  </td>
                  <td className="whitespace-nowrap text-muted">{formatDate(license.created_at)}</td>
                  <td className="text-end">
                    {revoked ? (
                      <span className="text-xs text-faint">—</span>
                    ) : (
                      <span className="inline-flex gap-2">
                        <button
                          type="button"
                          className="btn-ghost btn-sm"
                          onClick={() => setConfirm({ kind: "reset", license })}
                          disabled={!(license.desktops > 0)}
                          title={license.desktops > 0 ? t("Sign the key out of every computer") : t("No computers are signed in")}
                        >
                          <MonitorIcon /> {t("Reset computers")}
                        </button>
                        <button
                          type="button"
                          className="btn-ghost btn-sm border-rose-500/30 text-rose-300 enabled:hover:border-rose-400/60 enabled:hover:bg-rose-500/15 enabled:hover:text-rose-200"
                          onClick={() => {
                            setReason("");
                            setConfirm({ kind: "revoke", license });
                          }}
                        >
                          <BanIcon /> {t("Revoke")}
                        </button>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
            {data && rows.length === 0 && !loading && (
              <tr>
                <td colSpan={9} className="p-0">
                  <EmptyState icon={<KeyIcon size={20} />} title={t("No license keys")}>
                    {query ? t("Nothing matches this search.") : t("Keys are created automatically when users subscribe.")}
                  </EmptyState>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {confirm?.kind === "revoke" && (
        <ConfirmDialog
          title={t("Revoke key ••{last4}?", { last4: confirm.license.last4 })}
          confirmLabel={t("Revoke key")}
          icon={<BanIcon size={18} />}
          busy={busy}
          onCancel={() => setConfirm(null)}
          onConfirm={act}
        >
          <p>
            {t(
              "This is permanent. The key stops working on the website and every computer right away. {who} can only get a new key if an admin issues one (Users → Manage), or by generating a new key while their subscription is active. The subscription itself is not cancelled.",
              { who: confirm.license.user?.email ?? t("The user") }
            )}
          </p>
          <div className="mt-3">
            <Field label={t("Reason (optional, shown to the user)")}>
              <textarea
                value={reason}
                maxLength={300}
                rows={2}
                onChange={(event) => setReason(event.target.value)}
                className="field h-auto py-2"
                placeholder={t("e.g. Key shared publicly")}
              />
            </Field>
          </div>
        </ConfirmDialog>
      )}
      {confirm?.kind === "reset" && (
        <ConfirmDialog
          title={t("Sign out all computers?")}
          confirmLabel={t("Sign out all")}
          confirmTone="accent"
          icon={<MonitorIcon size={18} />}
          busy={busy}
          onCancel={() => setConfirm(null)}
          onConfirm={act}
        >
          {confirm.license.desktops === 1
            ? t("Key ••{last4} is signed out of all {count} desktop computer. The key keeps working — the user can enter it again on the computers they use.", {
                last4: confirm.license.last4,
                count: confirm.license.desktops ?? 0,
              })
            : t("Key ••{last4} is signed out of all {count} desktop computers. The key keeps working — the user can enter it again on the computers they use.", {
                last4: confirm.license.last4,
                count: confirm.license.desktops ?? 0,
              })}
        </ConfirmDialog>
      )}
    </TabPanel>
  );
}
