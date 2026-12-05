import { Fragment, useCallback, useEffect, useState } from "react";

import { listHistory } from "../../api/backup.js";
import { formatBytes, formatDuration, formatNumber, isRestoreHostAllowed } from "../../utils/format.js";
import { ChevronDownIcon, ChevronRightIcon, HistoryIcon, LockIcon, SearchIcon, ShieldIcon, SpinnerIcon, UsersIcon } from "../Icons.jsx";
import { Avatar, EmptyState, SkeletonRows, StatusPill } from "../ui.jsx";
import { useI18n, useT } from "../../i18n/I18nContext.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { objectsOf } from "../../utils/engines.js";

const PAGE_SIZE = 10;

/** host:port — a SQLite run has no server (the file was on the computer that ran it). */
const endpoint = (side, engine) => (engine === "sqlite" ? "SQLite file" : `${side.host}:${side.port}`);

/** Labels for the counts stored with a run (each database type stores its own). */
const SUMMARY_LABELS = {
  tables: "tables",
  rows: "rows",
  documents: "documents",
  collections: "collections",
  keys: "keys",
  schemas: "schemas",
  sequences: "sequences",
  constraints: "constraints",
  foreign_keys: "foreign keys",
  indexes: "indexes",
  views: "views",
  materialized_views: "materialized views",
  functions: "functions",
  procedures: "procedures",
  routines: "procedures & functions",
  triggers: "triggers",
  events: "events",
  synonyms: "synonyms",
  types: "types",
  enums: "enums",
  domains: "domains",
  composite_types: "composite types",
  extensions: "extensions",
  packages: "packages",
  expiring: "keys with expiry",
};

/** The counts to show for a run: the PostgreSQL set as before, otherwise every count the engine stored. */
const summaryPairs = (entry) => {
  const summary = entry.summary || {};
  if ((entry.engine || "postgres") === "postgres") {
    return [
      ["tables", summary.tables],
      ["rows", summary.rows],
      ["schemas", summary.schemas],
      ["sequences", summary.sequences],
      ["constraints", summary.constraints],
      ["foreign keys", summary.foreign_keys],
      ["indexes", summary.indexes],
      ["views", (summary.views || 0) + (summary.materialized_views || 0)],
      ["functions", summary.functions],
      ["triggers", summary.triggers],
    ];
  }
  return Object.entries(summary)
    .filter(([, value]) => typeof value === "number" && Number.isFinite(value))
    .map(([key, value]) => [SUMMARY_LABELS[key] ?? key.replace(/_/g, " "), value]);
};

/** The database type of a run. */
function EngineTag({ label }) {
  if (!label) return null;
  return (
    <span className="ms-1.5 inline-flex rounded bg-sky-500/10 px-1 py-px align-middle text-[9.5px] font-bold uppercase tracking-wider text-sky-300 ring-1 ring-inset ring-sky-400/30">
      {label}
    </span>
  );
}

/** Renders a translated sentence whose {slot} placeholders are replaced by React nodes. */
const withSlots = (text, slots) =>
  String(text)
    .split(/\{(\w+)\}/)
    .map((part, index) => (index % 2 === 1 ? <Fragment key={index}>{slots[part] ?? `{${part}}`}</Fragment> : part));

/** Local vs deployed destination, worked out from the stored Restore TO host. */
function TargetBadge({ host }) {
  const t = useT();
  const local = isRestoreHostAllowed(String(host || ""));
  return (
    <span
      className={`ms-1.5 inline-flex rounded px-1 py-px align-middle text-[9.5px] font-bold uppercase tracking-wider ring-1 ring-inset ${
        local ? "bg-violet-500/10 text-violet-300 ring-violet-400/30" : "bg-rose-500/10 text-rose-300 ring-rose-400/35"
      }`}
    >
      {local ? t("Local") : t("Deployed")}
    </span>
  );
}

function Detail({ label, children }) {
  return (
    <div className="rounded-xl border border-line bg-panel/60 p-3">
      <p className="mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-faint">{label}</p>
      <div className="text-[13px]">{children}</div>
    </div>
  );
}

function EntryDetails({ entry }) {
  const { t, locale } = useI18n();
  const summary = entry.summary;
  return (
    <div className="grid animate-fade-in gap-3 bg-field/60 p-4 sm:grid-cols-2 lg:grid-cols-4">
      <Detail label={t("Backup FROM")}>
        <span className="font-semibold text-sky-200">{entry.backup_from.database}</span>
        <span className="block text-xs text-faint">
          <span dir="ltr">{t(endpoint(entry.backup_from, entry.engine))}</span>
          {entry.engine !== "sqlite" && <> · {entry.backup_from.ssl ? t("SSL on") : t("SSL off")}</>}
          {entry.backup_from.server_version && ` · ${entry.engine_label || "PostgreSQL"} ${entry.backup_from.server_version}`}
        </span>
      </Detail>
      <Detail label={t("Restore TO")}>
        <span className="font-semibold text-fuchsia-200">{entry.restore_to.database}</span>
        <TargetBadge host={entry.restore_to.host} />
        <span className="block text-xs text-faint">
          <span dir="ltr">{t(endpoint(entry.restore_to, entry.engine))}</span>
          {entry.restore_to.server_version && ` · ${entry.engine_label || "PostgreSQL"} ${entry.restore_to.server_version}`}
        </span>
        {entry.restore_to.was_empty !== null && (
          <span className="block text-xs text-faint">
            {entry.restore_to.was_empty
              ? t("Destination was empty")
              : objectsOf(entry.engine) === "tables"
                ? t("{count} existing tables replaced", { count: entry.restore_to.replaced_tables })
                : t("{count} existing {noun} replaced", { count: entry.restore_to.replaced_tables, noun: t(objectsOf(entry.engine)) })}
          </span>
        )}
      </Detail>
      <Detail label={t("Run by")}>
        {entry.run_by.name}
        <span className="block text-xs text-faint">{entry.run_by.email}</span>
      </Detail>
      <Detail label={t("Timing")}>
        <span className="block text-xs text-muted">{t("Queued {time}", { time: new Date(entry.created_at).toLocaleString(locale) })}</span>
        {entry.started_at && (
          <span className="block text-xs text-muted">{t("Started {time}", { time: new Date(entry.started_at).toLocaleString(locale) })}</span>
        )}
        {entry.finished_at && (
          <span className="block text-xs text-muted">{t("Finished {time}", { time: new Date(entry.finished_at).toLocaleString(locale) })}</span>
        )}
      </Detail>

      {entry.mode === "SELECTED" && (
        <div className="space-y-3 sm:col-span-2 lg:col-span-4">
          <Detail label={t("Selected tables ({count})", { count: entry.selected_tables.length })}>
            <p className="break-words text-xs text-muted">{entry.selected_tables.join(", ")}</p>
          </Detail>
          {entry.auto_included_tables.length > 0 && (
            <Detail label={t("Added automatically for relationships ({count})", { count: entry.auto_included_tables.length })}>
              <p className="break-words text-xs text-fuchsia-300">{entry.auto_included_tables.join(", ")}</p>
            </Detail>
          )}
        </div>
      )}

      {summary && (
        <div className="sm:col-span-2 lg:col-span-4">
          <Detail label={t("Copied|history")}>
            <div className="flex flex-wrap gap-1.5">
              {summaryPairs(entry).map(([label, value]) => (
                <span key={label} className="rounded-md bg-raised px-2 py-1 text-[11.5px] text-muted">
                  <strong className="tabular-nums text-ink">{formatNumber(value)}</strong> {t(label)}
                </span>
              ))}
            </div>
          </Detail>
        </div>
      )}

      {entry.error_message && (
        <div className="sm:col-span-2 lg:col-span-4">
          <p className="mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-faint">{t("Error")}</p>
          <p className="whitespace-pre-line break-words rounded-xl border border-rose-500/25 bg-rose-500/[0.05] p-3 font-mono text-xs text-rose-200">
            {entry.error_message}
          </p>
        </div>
      )}
    </div>
  );
}

export default function HistoryPanel({ refreshKey, engines = [] }) {
  const { t, locale } = useI18n();
  const { isAdmin: isAdminAccount } = useAuth();
  // Regular users only ever get their own runs (the server enforces it); admins start with everyone's.
  const [scope, setScope] = useState(isAdminAccount ? "all" : "mine");
  const [userId, setUserId] = useState("");
  const [status, setStatus] = useState("");
  const [engine, setEngine] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [expanded, setExpanded] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await listHistory({ scope: isAdminAccount ? scope : "mine", userId: isAdminAccount && scope === "all" ? userId : "", status, engine, search: query, limit: PAGE_SIZE, offset }));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [isAdminAccount, scope, userId, status, engine, query, offset]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setOffset(0);
      setQuery(search);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  // The server says what it actually returned; trust it over the local role.
  const isAdmin = data?.viewer ? data.viewer.is_admin : isAdminAccount;
  const showRunBy = isAdmin;
  const columns = showRunBy ? 8 : 7;
  const filtered = Boolean(status || engine || query || (isAdmin && (scope === "mine" || userId)));
  const runUsers = data?.users ?? [];
  const total = data?.total ?? 0;
  const page = Math.floor(offset / PAGE_SIZE) + 1;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <section className="panel animate-fade-up overflow-hidden" aria-label={t("Backup & restore history")}>
      <div className="panel-header items-center">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-accent/15 text-accent-soft ring-1 ring-inset ring-accent/30">
            <HistoryIcon size={16} />
          </span>
          <div>
            <h2 className="flex items-center gap-2 text-[15px] font-semibold">
              {t("History")}
              {loading && <SpinnerIcon className="text-accent-soft" />}
            </h2>
            <p className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
              {isAdmin ? (
                <>
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-1.5 py-px text-[10.5px] font-semibold text-amber-300 ring-1 ring-inset ring-amber-400/30">
                    <ShieldIcon size={10} /> {t("Admin")}
                  </span>
                  {scope === "mine" ? t("Your own operations") : userId ? t("Operations by the selected user") : t("Every user's backups and restores")}
                </>
              ) : (
                <>
                  <LockIcon size={11} className="text-faint" />
                  {t("Your backups and restores — only you and admins can see them")}
                </>
              )}
            </p>
          </div>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
          {isAdmin && (
            <div className="segmented">
              {[
                ["all", "Everyone"],
                ["mine", "Only mine"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={scope === value}
                  onClick={() => {
                    setScope(value);
                    setOffset(0);
                  }}
                >
                  {t(label)}
                </button>
              ))}
            </div>
          )}
          {isAdmin && scope === "all" && runUsers.length > 0 && (
            <span className="relative block">
              <UsersIcon className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint" />
              <select
                value={userId}
                onChange={(e) => {
                  setUserId(e.target.value);
                  setOffset(0);
                }}
                className="field h-9 w-auto max-w-[220px] ps-8 pe-8 text-xs"
                aria-label={t("Filter by user")}
              >
                <option value="">{t("All users")}</option>
                {runUsers.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name} · {user.email} ({user.runs})
                  </option>
                ))}
              </select>
            </span>
          )}
          {engines.length > 1 && (
            <select
              value={engine}
              onChange={(e) => {
                setEngine(e.target.value);
                setOffset(0);
              }}
              className="field h-9 w-auto pe-8 text-xs"
              aria-label={t("Filter by database type")}
            >
              <option value="">{t("All database types")}</option>
              {engines.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          )}
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setOffset(0);
            }}
            className="field h-9 w-auto pe-8 text-xs"
            aria-label={t("Filter by status")}
          >
            <option value="">{t("All statuses")}</option>
            <option value="COMPLETED">{t("Completed")}</option>
            <option value="FAILED">{t("Failed")}</option>
            <option value="IN_PROGRESS">{t("In Progress")}</option>
            <option value="PENDING">{t("Processing")}</option>
          </select>
          <span className="relative block min-w-0 flex-1 sm:flex-none">
            <SearchIcon className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isAdmin ? t("Search database, host, user…") : t("Search database or host…")}
              aria-label={t("Search history")}
              className="field h-9 w-full ps-9 text-xs sm:w-60"
            />
          </span>
        </div>
      </div>

      {error && <p className="animate-fade-in border-b border-line px-5 py-3 text-[13px] text-rose-400">{error}</p>}

      {/* Phones: cards */}
      <ul className="divide-y divide-line md:hidden">
        {!data && loading &&
          [0, 1, 2].map((row) => (
            <li key={row} className="space-y-2 px-4 py-4">
              <div className="skeleton h-3.5 w-1/3" />
              <div className="skeleton h-3.5 w-2/3" />
            </li>
          ))}
        {data?.items.map((entry, index) => {
          const open = expanded === entry.id;
          return (
            <li key={entry.id} className="animate-fade-in" style={{ animationDelay: `${index * 30}ms` }}>
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setExpanded((current) => (current === entry.id ? null : entry.id))}
                className={`w-full px-4 py-3.5 text-start transition-colors ${open ? "bg-violet-500/[0.07]" : "active:bg-raised/50"}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <StatusPill status={entry.status} label={t(entry.status_label)} />
                  <span className="text-[11px] text-faint">{new Date(entry.created_at).toLocaleString(locale)}</span>
                </span>
                <span className="mt-2 block truncate text-[13px]">
                  <span className="font-semibold text-sky-200">{entry.backup_from.database}</span>
                  {entry.engine !== "postgres" && <EngineTag label={entry.engine_label} />}
                  <span className="mx-1.5 text-accent-soft rtl:inline-block rtl:rotate-180">→</span>
                  <span className="font-semibold text-fuchsia-200">{entry.restore_to.database}</span>
                  <TargetBadge host={entry.restore_to.host} />
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-faint">
                  <span>{entry.mode === "SELECTED" ? t("Selected ({count})", { count: entry.selected_tables.length }) : t("Full")}</span>
                  {entry.rows_copied !== null && <span>{t("{count} rows", { count: formatNumber(entry.rows_copied) })}</span>}
                  {entry.duration_ms !== null && <span>{formatDuration(entry.duration_ms)}</span>}
                  {showRunBy && <span className="truncate">{entry.run_by.name}</span>}
                </span>
              </button>
              {open && <EntryDetails entry={entry} />}
            </li>
          );
        })}
        {data && data.items.length === 0 && (
          <li>
            <EmptyState icon={<HistoryIcon size={20} />} title={filtered ? t("No operations match these filters") : t("No operations yet")}>
              {filtered ? t("Try a different status, search or scope.") : t("Your first backup & restore will show up here with full details.")}
            </EmptyState>
          </li>
        )}
      </ul>

      <div className="hidden overflow-x-auto md:block">
        <table className={`data-table w-full text-[13px] ${showRunBy ? "min-w-[900px]" : "min-w-[760px]"}`}>
          <thead>
            <tr>
              <th className="w-8" />
              <th>{t("When")}</th>
              <th>{t("Status")}</th>
              <th>{t("Backup FROM → Restore TO")}</th>
              <th>{t("Mode")}</th>
              <th className="text-end">{t("Data copied")}</th>
              <th className="text-end">{t("Duration")}</th>
              {showRunBy && <th>{t("Run by")}</th>}
            </tr>
          </thead>
          <tbody>
            {!data && loading && <SkeletonRows rows={5} cols={columns} />}
            {data?.items.map((entry, index) => {
              const open = expanded === entry.id;
              return (
                <Fragment key={entry.id}>
                  <tr
                    className={`group cursor-pointer animate-fade-in ${open ? "bg-violet-500/[0.07]" : "hover:bg-raised/50"}`}
                    style={{ animationDelay: `${index * 30}ms` }}
                    onClick={() => setExpanded((current) => (current === entry.id ? null : entry.id))}
                  >
                    <td className="pe-0 text-faint">
                      {open ? (
                        <ChevronDownIcon className="text-accent-soft" />
                      ) : (
                        <ChevronRightIcon className="group-hover:text-accent-soft rtl:rotate-180" />
                      )}
                    </td>
                    <td className="whitespace-nowrap text-muted">{new Date(entry.created_at).toLocaleString(locale)}</td>
                    <td>
                      <StatusPill status={entry.status} label={t(entry.status_label)} />
                    </td>
                    <td>
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <span>
                          <span className="font-semibold text-sky-200">{entry.backup_from.database}</span>
                          {entry.engine !== "postgres" && <EngineTag label={entry.engine_label} />}
                          <span className="block font-mono text-[10.5px] text-faint" dir="ltr">
                            {t(endpoint(entry.backup_from, entry.engine))}
                          </span>
                        </span>
                        <span className="text-accent-soft rtl:rotate-180">→</span>
                        <span>
                          <span className="font-semibold text-fuchsia-200">{entry.restore_to.database}</span>
                          <TargetBadge host={entry.restore_to.host} />
                          <span className="block font-mono text-[10.5px] text-faint" dir="ltr">
                            {t(endpoint(entry.restore_to, entry.engine))}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td className="text-muted">
                      <span className="inline-flex rounded-md bg-raised px-1.5 py-0.5 text-[11.5px]">
                        {entry.mode === "SELECTED" ? t("Selected ({count})", { count: entry.selected_tables.length }) : t("Full")}
                      </span>
                      {entry.overwrite && <span className="block pt-0.5 text-[10.5px] text-rose-300/80">{t("overwrite")}</span>}
                    </td>
                    <td className="text-end tabular-nums text-muted">
                      {entry.rows_copied === null ? "—" : t("{count} rows", { count: formatNumber(entry.rows_copied) })}
                      {entry.bytes_copied ? <span className="block text-[11px] text-faint">{formatBytes(entry.bytes_copied)}</span> : null}
                    </td>
                    <td className="text-end tabular-nums text-muted">{entry.duration_ms === null ? "—" : formatDuration(entry.duration_ms)}</td>
                    {showRunBy && (
                    <td>
                      <span className="flex items-center gap-2">
                        <Avatar name={entry.run_by.name} size="sm" />
                        <span className="min-w-0">
                          <span className="block truncate text-ink/90">{entry.run_by.name}</span>
                          <span className="block truncate text-[11px] text-faint">{entry.run_by.email}</span>
                        </span>
                      </span>
                    </td>
                    )}
                  </tr>
                  {open && (
                    <tr className="border-t border-line">
                      <td colSpan={columns} className="p-0">
                        <EntryDetails entry={entry} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {data && data.items.length === 0 && (
              <tr>
                <td colSpan={columns} className="p-0">
                  <EmptyState icon={<HistoryIcon size={20} />} title={filtered ? t("No operations match these filters") : t("No operations yet")}>
                    {filtered
                      ? t("Try a different status, search or scope.")
                      : t("Your first backup & restore will show up here with full details.")}
                  </EmptyState>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {total > PAGE_SIZE && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-xs text-muted sm:px-5">
          <span>
            {withSlots(t("{count} operations · page {page} of {pages}", { page, pages }), {
              count: <strong className="text-ink">{formatNumber(total)}</strong>,
            })}
          </span>
          <span className="flex gap-2">
            <button type="button" className="btn-ghost btn-sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>
              {t("Previous")}
            </button>
            <button type="button" className="btn-ghost btn-sm" disabled={offset + PAGE_SIZE >= total} onClick={() => setOffset(offset + PAGE_SIZE)}>
              {t("Next")}
            </button>
          </span>
        </div>
      )}
    </section>
  );
}
