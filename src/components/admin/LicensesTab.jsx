import { useEffect, useState } from "react";

import { listLicenses, resetLicenseDevices, revokeLicense } from "../../api/admin.js";
import { BanIcon, CloseIcon, KeyIcon, MonitorIcon, RefreshIcon, SearchIcon, SpinnerIcon } from "../Icons.jsx";
import { Avatar, EmptyState, Field, SkeletonRows } from "../ui.jsx";
import { ConfirmDialog } from "./AdminModal.jsx";
import { LicenseStatePill, SubscriptionStatusPill } from "./BillingBadges.jsx";
import { formatDate, formatDateTime } from "./format.js";
import { Notices, TabPanel, useAdminData } from "./shared.jsx";

/** Admin → Subscriptions & revenue → Licenses: every license key, with revoke / sign-out-all-computers. */
export default function LicensesTab() {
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
      const who = license.user?.email ?? "the user";
      if (kind === "revoke") {
        await revokeLicense(license.id, reason.trim() || undefined);
        setNotice({ tone: "success", text: `Key ••${license.last4} of ${who} was revoked. It no longer works anywhere.` });
      } else {
        const result = await resetLicenseDevices(license.id);
        const n = Number(result?.reset) || 0;
        setNotice({ tone: "success", text: `Key ••${license.last4} of ${who} was signed out of ${n} computer${n === 1 ? "" : "s"}.` });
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
      title="Licenses"
      subtitle="One key per subscriber — unlocks Premium on the website and the desktop app"
      right={
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative block w-full sm:w-64">
            <span className="sr-only">Search licenses</span>
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name, email or last 4"
              maxLength={100}
              className="field h-9 pl-9 pr-9"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-faint hover:bg-raised hover:text-ink"
              >
                <CloseIcon size={13} />
              </button>
            )}
          </label>
          <button type="button" className="btn-ghost btn-sm" onClick={() => void reload()} disabled={loading}>
            {loading ? <SpinnerIcon /> : <RefreshIcon />} Refresh
          </button>
        </div>
      }
    >
      <Notices notice={notice} error={actionError ?? error} />
      <div className="overflow-x-auto">
        <table className="data-table w-full min-w-[1080px] text-[13px]">
          <thead>
            <tr>
              <th>User</th>
              <th>Key</th>
              <th>State</th>
              <th>Subscription</th>
              <th>Valid until</th>
              <th className="text-right">Computers</th>
              <th>Last seen</th>
              <th>Created</th>
              <th className="text-right">Actions</th>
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
                        <span className="block font-medium text-ink">{license.user?.name ?? "Deleted user"}</span>
                        <span className="block text-[11.5px] text-faint">{license.user?.email ?? "—"}</span>
                      </span>
                    </span>
                  </td>
                  <td>
                    <code className="font-mono text-[12.5px] text-ink">••{license.last4 ?? "????"}</code>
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
                  <td className="whitespace-nowrap text-right tabular-nums">
                    <span className="inline-flex items-center gap-1 text-muted">
                      <MonitorIcon size={11} className="text-faint" /> {license.desktops ?? 0}
                    </span>
                  </td>
                  <td className="whitespace-nowrap text-muted" title={license.last_seen_at ? formatDateTime(license.last_seen_at) : undefined}>
                    {license.last_seen_at ? formatDate(license.last_seen_at) : "Never"}
                  </td>
                  <td className="whitespace-nowrap text-muted">{formatDate(license.created_at)}</td>
                  <td className="text-right">
                    {revoked ? (
                      <span className="text-xs text-faint">—</span>
                    ) : (
                      <span className="inline-flex gap-2">
                        <button
                          type="button"
                          className="btn-ghost btn-sm"
                          onClick={() => setConfirm({ kind: "reset", license })}
                          disabled={!(license.desktops > 0)}
                          title={license.desktops > 0 ? "Sign the key out of every computer" : "No computers are signed in"}
                        >
                          <MonitorIcon /> Reset computers
                        </button>
                        <button
                          type="button"
                          className="btn-ghost btn-sm border-rose-500/30 text-rose-300 enabled:hover:border-rose-400/60 enabled:hover:bg-rose-500/15 enabled:hover:text-rose-200"
                          onClick={() => {
                            setReason("");
                            setConfirm({ kind: "revoke", license });
                          }}
                        >
                          <BanIcon /> Revoke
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
                  <EmptyState icon={<KeyIcon size={20} />} title="No license keys">
                    {query ? "Nothing matches this search." : "Keys are created automatically when users subscribe."}
                  </EmptyState>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {confirm?.kind === "revoke" && (
        <ConfirmDialog
          title={`Revoke key ••${confirm.license.last4}?`}
          confirmLabel="Revoke key"
          icon={<BanIcon size={18} />}
          busy={busy}
          onCancel={() => setConfirm(null)}
          onConfirm={act}
        >
          <p>
            This is permanent. The key stops working on the website and every computer right away. {confirm.license.user?.email ?? "The user"} can only
            get a new key if an admin issues one (Users → Manage), or by generating a new key while their subscription is active. The subscription itself
            is not cancelled.
          </p>
          <div className="mt-3">
            <Field label="Reason (optional, shown to the user)">
              <textarea
                value={reason}
                maxLength={300}
                rows={2}
                onChange={(event) => setReason(event.target.value)}
                className="field h-auto py-2"
                placeholder="e.g. Key shared publicly"
              />
            </Field>
          </div>
        </ConfirmDialog>
      )}
      {confirm?.kind === "reset" && (
        <ConfirmDialog
          title="Sign out all computers?"
          confirmLabel="Sign out all"
          confirmTone="accent"
          icon={<MonitorIcon size={18} />}
          busy={busy}
          onCancel={() => setConfirm(null)}
          onConfirm={act}
        >
          Key ••{confirm.license.last4} is signed out of all {confirm.license.desktops ?? 0} desktop computer{confirm.license.desktops === 1 ? "" : "s"}. The key
          keeps working — the user can enter it again on the computers they use.
        </ConfirmDialog>
      )}
    </TabPanel>
  );
}
