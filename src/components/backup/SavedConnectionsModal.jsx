import { useId, useMemo, useRef, useState } from "react";

import Dialog from "../Dialog.jsx";
import { BookmarkIcon, CheckIcon, CloseIcon, DatabaseIcon, LockIcon, PencilIcon, PlusIcon, RefreshIcon, SearchIcon, ServerIcon, SpinnerIcon, TrashIcon } from "../Icons.jsx";
import { Alert, EmptyState } from "../ui.jsx";
import { useI18n } from "../../i18n/I18nContext.jsx";
import { isRestoreHostAllowed } from "../../utils/format.js";

/** "3 minutes ago", "yesterday"… in the current language. */
export const relativeTime = (value, locale) => {
  if (!value) return "";
  const seconds = Math.round((Date.parse(value) - Date.now()) / 1000);
  const units = [
    ["year", 31_536_000],
    ["month", 2_592_000],
    ["week", 604_800],
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  for (const [unit, size] of units) if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
  return format.format(0, "second");
};

/** Where a saved connection points, written the way its database type usually is. */
export const savedEndpoint = (item) => {
  const options = item.options || {};
  if (item.engine === "sqlite") return options.DB_FILE || item.database;
  const user = item.user ? `${item.user}@` : "";
  if (item.engine === "mongodb" && options.DB_SRV) return `${user}${item.host} (SRV)/${item.database}`;
  if (item.engine === "oracle") return `${user}${item.host}:${item.port}/${options.DB_SERVICE || ""} · ${item.database}`;
  if (item.engine === "mssql" && options.DB_INSTANCE) return `${user}${item.host}\\${options.DB_INSTANCE}:${item.port}/${item.database}`;
  return `${user}${item.host}:${item.port}/${item.database}`;
};

/** The database type of a saved connection. */
export function EngineBadge({ label }) {
  if (!label) return null;
  return (
    <span className="inline-flex rounded bg-sky-500/10 px-1 py-px text-[9.5px] font-mono font-semibold uppercase tracking-wider text-sky-300 ring-1 ring-inset ring-sky-400/30">
      {label}
    </span>
  );
}

/** Local (this computer) vs deployed badge, from the host. */
export function HostKindBadge({ host }) {
  const { t } = useI18n();
  const local = isRestoreHostAllowed(String(host || ""));
  return (
    <span
      className={`inline-flex rounded px-1 py-px text-[9.5px] font-mono font-semibold uppercase tracking-wider ring-1 ring-inset ${
        local ? "bg-violet-500/10 text-violet-300 ring-violet-400/30" : "bg-rose-500/10 text-rose-300 ring-rose-400/35"
      }`}
    >
      {local ? t("Local") : t("Deployed")}
    </span>
  );
}

function ConnectionRow({ item, index, busy, onUse, onRename, onDelete, onUpdate, sideLabel, locale }) {
  const { t } = useI18n();
  const [mode, setMode] = useState("view"); // view | rename | update | delete
  const [label, setLabel] = useState(item.label);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState(null);
  const local = isRestoreHostAllowed(item.host);

  const run = async (work) => {
    setWorking(true);
    setError(null);
    try {
      await work();
      setMode("view");
    } catch (err) {
      setError(err.message);
    } finally {
      setWorking(false);
    }
  };

  return (
    <li
      className="group animate-fade-up rounded-2xl border border-line bg-field/40 p-3 transition-all duration-200 hover:border-accent/40 hover:bg-accent/[0.04]"
      style={{ animationDelay: `${Math.min(index, 8) * 35}ms` }}
    >
      <div className="flex items-start gap-3">
        <span
          className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${
            local ? "bg-violet-500/15 text-violet-300 ring-violet-400/30" : "bg-rose-500/10 text-rose-300 ring-rose-400/30"
          }`}
        >
          {local ? <DatabaseIcon size={16} /> : <ServerIcon size={16} />}
        </span>
        <div className="min-w-0 flex-1">
          {mode === "rename" ? (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void run(() => onRename(item.id, label));
              }}
            >
              <input
                autoFocus
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                maxLength={100}
                className="field h-8 text-[12.5px]"
                aria-label={t("Name")}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    setMode("view");
                    setLabel(item.label);
                  }
                }}
              />
              <button type="submit" className="btn-ghost btn-sm" disabled={working} aria-label={t("Save")}>
                {working ? <SpinnerIcon /> : <CheckIcon />}
              </button>
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={() => {
                  setMode("view");
                  setLabel(item.label);
                }}
                aria-label={t("Cancel")}
              >
                <CloseIcon />
              </button>
            </form>
          ) : (
            <p className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-[13.5px] font-semibold text-ink">{item.label}</span>
              <EngineBadge label={item.engine_label} />
              <HostKindBadge host={item.host} />
              {item.ssl && (
                <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/10 px-1 py-px text-[9.5px] font-mono font-semibold uppercase tracking-wider text-emerald-300 ring-1 ring-inset ring-emerald-400/30">
                  <LockIcon size={9} /> SSL
                </span>
              )}
              {!item.has_password && item.engine !== "sqlite" && (
                <span className="rounded bg-raised px-1 py-px text-[9.5px] font-mono font-medium uppercase tracking-wider text-faint ring-1 ring-inset ring-line-strong">
                  {t("no password")}
                </span>
              )}
            </p>
          )}
          <p className="mt-0.5 truncate font-mono text-[11.5px] text-faint" dir="ltr">
            {savedEndpoint(item)}
          </p>
          <p className="mt-0.5 text-[11px] text-faint">
            {item.last_used_at ? t("Used {when}", { when: relativeTime(item.last_used_at, locale) }) : t("Saved {when}", { when: relativeTime(item.created_at, locale) })}
            {item.use_count > 1 && ` · ${t("{count} times", { count: item.use_count })}`}
          </p>
          {error && <p className="mt-1 text-[11.5px] text-rose-300">{error}</p>}
        </div>

        {mode === "view" && (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-faint transition-colors hover:bg-accent/15 hover:text-ink sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
              onClick={() => setMode("rename")}
              aria-label={t("Rename {name}", { name: item.label })}
              title={t("Rename")}
            >
              <PencilIcon size={13} />
            </button>
            {onUpdate && (
              <button
                type="button"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-faint transition-colors hover:bg-accent/15 hover:text-ink sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                onClick={() => setMode("update")}
                aria-label={t("Update {name} with the current details", { name: item.label })}
                title={t("Update with the current details")}
              >
                <RefreshIcon size={13} />
              </button>
            )}
            <button
              type="button"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-faint transition-colors hover:bg-rose-500/15 hover:text-rose-300 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
              onClick={() => setMode("delete")}
              aria-label={t("Delete {name}", { name: item.label })}
              title={t("Delete")}
            >
              <TrashIcon size={13} />
            </button>
            <button type="button" className="btn-accent h-8 rounded-lg px-3 text-xs" onClick={() => onUse(item)} disabled={busy}>
              {busy ? <SpinnerIcon /> : <CheckIcon size={12} />}
              {t("Use")}
            </button>
          </div>
        )}
      </div>

      {mode === "update" && (
        <div className="mt-2.5 flex animate-fade-in flex-wrap items-center justify-end gap-2 rounded-xl border border-violet-500/30 bg-violet-500/[0.06] px-3 py-2">
          <span className="me-auto text-[12px] text-violet-100">
            {t("Replace the saved details with the current {side} details? An empty password field keeps the saved password.", { side: t(sideLabel) })}
          </span>
          <button type="button" className="btn-ghost btn-sm" onClick={() => setMode("view")}>
            {t("Cancel")}
          </button>
          <button type="button" className="btn-accent btn-sm" disabled={working} onClick={() => void run(() => onUpdate(item))}>
            {working ? <SpinnerIcon /> : <RefreshIcon size={12} />} {t("Update")}
          </button>
        </div>
      )}

      {mode === "delete" && (
        <div className="mt-2.5 flex animate-fade-in flex-wrap items-center justify-end gap-2 rounded-xl border border-rose-500/30 bg-rose-500/[0.06] px-3 py-2">
          <span className="me-auto text-[12px] text-rose-200">{t("Delete this saved connection? The database itself is not affected.")}</span>
          <button type="button" className="btn-ghost btn-sm" onClick={() => setMode("view")}>
            {t("Keep")}
          </button>
          <button
            type="button"
            className="btn-sm inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50"
            disabled={working}
            onClick={() => void run(() => onDelete(item.id))}
          >
            {working ? <SpinnerIcon /> : <TrashIcon size={12} />} {t("Delete")}
          </button>
        </div>
      )}
    </li>
  );
}

/**
 * The user's saved connections: search, pick one to fill the panel, rename, delete, or save the current details.
 * Only the signed-in user's own connections are listed (enforced by the server).
 */
export default function SavedConnectionsModal({ saved, side, sideLabel, target, engine, engineLabel, canSaveCurrent, onSaveCurrent, onUpdateCurrent, onUse, onClose }) {
  const { t, locale } = useI18n();
  const titleId = useId();
  const searchRef = useRef(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  // Connections of the selected database type first; "All types" also shows the others (picking one switches the type).
  const otherTypes = saved.items.some((item) => (item.engine || "postgres") !== engine);
  const [typeFilter, setTypeFilter] = useState(() => (saved.items.some((item) => (item.engine || "postgres") === engine) ? "this" : "all"));
  const [usingId, setUsingId] = useState(null);
  const [useError, setUseError] = useState(null);
  const [saveName, setSaveName] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveResult, setSaveResult] = useState(null);

  const items = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return saved.items.filter((item) => {
      if (typeFilter === "this" && (item.engine || "postgres") !== engine) return false;
      const local = isRestoreHostAllowed(item.host);
      if (filter === "local" && !local) return false;
      if (filter === "deployed" && local) return false;
      const haystack = `${item.label} ${item.host} ${item.database} ${item.user} ${item.engine_label || ""} ${item.options?.DB_FILE || ""}`.toLowerCase();
      return words.every((word) => haystack.includes(word));
    });
  }, [saved.items, query, filter, typeFilter, engine]);

  const use = async (item) => {
    setUsingId(item.id);
    setUseError(null);
    try {
      await onUse(item);
    } catch (error) {
      setUseError(error.message);
      setUsingId(null);
    }
  };

  const saveCurrent = async () => {
    setSaving(true);
    setSaveResult(null);
    try {
      const entry = await onSaveCurrent(saveName.trim());
      setSaveName("");
      setSaveResult({ kind: "ok", text: t("Saved as \"{name}\"", { name: entry.label }) });
    } catch (error) {
      setSaveResult({ kind: "error", text: error.message });
    } finally {
      setSaving(false);
    }
  };

  const localCount = saved.items.filter((item) => isRestoreHostAllowed(item.host)).length;

  return (
    <Dialog
      onClose={onClose}
      labelledBy={titleId}
      size="md"
      icon={<BookmarkIcon size={18} />}
      title={t("Saved connections")}
      subtitle={t("Pick one to fill {side}. Only you can see these. Passwords are stored encrypted and are only filled in when you pick a connection.", {
        side: t(sideLabel),
      })}
      initialFocusRef={saved.items.length > 0 ? searchRef : undefined}
      footer={
        <button type="button" className="btn-ghost" onClick={onClose}>
          {t("Close")}
        </button>
      }
    >
      <div className="space-y-3">
        {!saved.enabled && (
          <Alert tone="warning" animation="animate-fade-in">
            {t("Saving connections is not set up on this server. An admin must set CREDENTIALS_SECRET (or JWT_SECRET) on the server.")}
          </Alert>
        )}
        {saved.error && <Alert tone="error">{saved.error}</Alert>}
        {useError && <Alert tone="error">{useError}</Alert>}

        {saved.items.length > 0 && (
          <div className="sticky top-0 z-10 -mx-1 flex flex-col gap-2 bg-panel/95 px-1 pb-1 pt-0.5 backdrop-blur sm:flex-row">
            <span className="relative block flex-1">
              <SearchIcon className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint" />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("Search name, host, database…")}
                className="field h-9 ps-9 text-[12.5px]"
                aria-label={t("Search saved connections")}
              />
            </span>
            {otherTypes && (
              <div className="segmented shrink-0 self-start">
                {[
                  ["this", engineLabel || engine],
                  ["all", t("All types")],
                ].map(([value, label]) => (
                  <button key={value} type="button" aria-pressed={typeFilter === value} onClick={() => setTypeFilter(value)}>
                    {label}
                  </button>
                ))}
              </div>
            )}
            {localCount > 0 && localCount < saved.items.length && (
              <div className="segmented shrink-0 self-start">
                {[
                  ["all", "All"],
                  ["local", "Local"],
                  ["deployed", "Deployed"],
                ].map(([value, label]) => (
                  <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>
                    {t(label)}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {saved.loading && saved.items.length === 0 ? (
          <div className="space-y-2">
            {[0, 1, 2].map((row) => (
              <div key={row} className="skeleton h-[74px] rounded-2xl" />
            ))}
          </div>
        ) : saved.items.length === 0 ? (
          <EmptyState icon={<BookmarkIcon size={20} />} title={t("No saved connections yet")}>
            {t("Connections are saved when you run a backup with \"Remember these connections\" on, or when you press Save below.")}
          </EmptyState>
        ) : items.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-faint">{t("No saved connection matches \"{query}\".", { query })}</p>
        ) : (
          <ul className="space-y-2">
            {items.map((item, index) => (
              <ConnectionRow
                key={item.id}
                item={item}
                index={index}
                locale={locale}
                busy={usingId === item.id}
                onUse={use}
                onRename={saved.rename}
                onDelete={saved.remove}
                onUpdate={canSaveCurrent && onUpdateCurrent ? onUpdateCurrent : null}
                sideLabel={sideLabel}
              />
            ))}
          </ul>
        )}

        {saved.enabled && (
          <div className="rounded-2xl border border-dashed border-line-strong p-3">
            <p className="mb-2 flex items-center gap-1.5 text-[12.5px] font-medium text-muted">
              <PlusIcon size={13} /> {t("Save the current {side} details", { side: t(sideLabel) })}
            </p>
            <form
              className="flex flex-col gap-2 sm:flex-row"
              onSubmit={(e) => {
                e.preventDefault();
                if (canSaveCurrent) void saveCurrent();
              }}
            >
              <input
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                maxLength={100}
                placeholder={t("Name (optional), e.g. Staging")}
                className="field h-9 flex-1 text-[12.5px]"
                disabled={!canSaveCurrent}
                aria-label={t("Name")}
              />
              <button type="submit" className="btn-ghost h-9" disabled={!canSaveCurrent || saving}>
                {saving ? <SpinnerIcon /> : <BookmarkIcon size={13} />} {t("Save")}
              </button>
            </form>
            {!canSaveCurrent && (
              <p className="mt-1.5 text-[11.5px] text-faint">
                {engine === "sqlite" ? t("Choose the database file first.") : t("Fill in the host, database name and user name first.")}
              </p>
            )}
            {saveResult && (
              <p key={saveResult.text} className={`mt-1.5 animate-fade-in text-[12px] ${saveResult.kind === "ok" ? "text-emerald-300" : "text-rose-300"}`}>
                {saveResult.text}
              </p>
            )}
          </div>
        )}
        {side === "to" && target === "local" && saved.items.length > localCount && (
          <p className="text-[11.5px] text-faint">{t("Picking a deployed connection switches Restore TO to \"Deployed database\".")}</p>
        )}
      </div>
    </Dialog>
  );
}
