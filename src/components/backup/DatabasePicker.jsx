import { useEffect, useId, useMemo, useRef, useState } from "react";

import { listDatabases } from "../../api/backup.js";
import { formatBytes, formatNumber, toPayload, validateCredentials } from "../../utils/format.js";
import { ChevronDownIcon, DatabaseIcon, LockIcon, RefreshIcon, SearchIcon, SpinnerIcon } from "../Icons.jsx";
import { useT } from "../../i18n/I18nContext.jsx";

/** What identifies the server being browsed: a new list is needed when any of it changes (not the database name). */
const serverKey = (form, side, target) => {
  const payload = toPayload({ ...form, DB_NAME: "" });
  delete payload.DB_PASSWORD;
  return JSON.stringify([side, target, payload, Boolean(form.DB_PASSWORD)]);
};

/**
 * The database name field with discovery: type a name, or press the list button to load the databases on the server
 * (Oracle: schemas, Redis: numbered databases) and pick one. Free text always works (an empty MongoDB database, for
 * example, is not listed until it has data).
 */
export default function DatabasePicker({ side, form, target, value, onChange, disabled, label, tech, placeholder, sideLabel, hint }) {
  const t = useT();
  const id = useId();
  const listId = `${id}-list`;
  const rootRef = useRef(null);
  const inputRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [filtering, setFiltering] = useState(false); // filter by the typed text only after typing
  const [active, setActive] = useState(-1);
  const [state, setState] = useState({ key: null, loading: false, data: null, error: null });
  const key = serverKey(form, side, target);
  const stale = state.key !== key;

  // A list from another server is never shown.
  useEffect(() => {
    if (stale && (state.data || state.error)) setState({ key: null, loading: false, data: null, error: null });
  }, [stale, state.data, state.error]);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const load = async () => {
    const problem = validateCredentials(form, sideLabel, { requireName: false });
    if (problem) {
      setState({ key, loading: false, data: null, error: problem });
      setOpen(true);
      return;
    }
    setState({ key, loading: true, data: null, error: null });
    setOpen(true);
    try {
      const data = await listDatabases(side, toPayload({ ...form, DB_NAME: "" }), target);
      setState((current) => (current.key === key ? { key, loading: false, data, error: null } : current));
    } catch (error) {
      setState((current) => (current.key === key ? { key, loading: false, data: null, error: error.message } : current));
    }
  };

  const toggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    setFiltering(false);
    setActive(-1);
    if (stale || (!state.data && !state.loading)) void load();
    else setOpen(true);
  };

  const items = useMemo(() => {
    const all = state.data?.databases ?? [];
    const needle = filtering ? String(value ?? "").trim().toLowerCase() : "";
    return needle ? all.filter((item) => item.name.toLowerCase().includes(needle)) : all;
  }, [state.data, filtering, value]);

  const pick = (item) => {
    onChange(item.name);
    setOpen(false);
    setFiltering(false);
    inputRef.current?.focus();
  };

  const onKeyDown = (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        toggle();
        return;
      }
      setActive((index) => Math.min(items.length - 1, index + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => Math.max(0, index - 1));
    } else if (event.key === "Enter" && open && active >= 0 && items[active]) {
      event.preventDefault();
      pick(items[active]);
    } else if (event.key === "Escape" && open) {
      event.stopPropagation();
      setOpen(false);
    }
  };

  const nameLabel = state.data?.name_label || "database";

  return (
    <div ref={rootRef} className="relative space-y-1.5">
      <span className="flex items-baseline justify-between gap-2">
        <label htmlFor={`${id}-input`} className="text-[12.5px] font-medium text-muted">
          {label}
        </label>
        {tech && <code className="tech">{tech}</code>}
      </span>
      <span className="relative flex">
        <input
          id={`${id}-input`}
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && active >= 0 ? `${id}-opt-${active}` : undefined}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
            setFiltering(true);
            setActive(-1);
          }}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          dir="ltr"
          className="field pe-11"
          disabled={disabled}
        />
        <button
          type="button"
          onClick={toggle}
          disabled={disabled}
          className="absolute inset-y-1 end-1 inline-flex w-9 items-center justify-center rounded-lg text-faint transition-colors hover:bg-accent/15 hover:text-accent-soft disabled:opacity-50"
          aria-label={t("Show the databases on this server")}
          title={t("Show the databases on this server")}
        >
          {state.loading ? <SpinnerIcon /> : <ChevronDownIcon className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`} />}
        </button>
      </span>
      {hint && !open && <span className="block text-xs text-faint">{hint}</span>}

      {open && (
        <div className="absolute inset-x-0 top-full z-30 mt-1 animate-fade-in overflow-hidden rounded-xl border border-line-strong bg-panel shadow-2xl shadow-black/40">
          <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2 text-[11px] text-faint">
            <span className="flex min-w-0 items-center gap-1.5">
              <SearchIcon size={11} />
              <span className="truncate">
                {state.loading
                  ? t("Loading the list…")
                  : state.data
                    ? t("{count} on {server}", { count: formatNumber(state.data.databases.length), server: state.data.engine_label + (state.data.server_version ? ` ${state.data.server_version}` : "") })
                    : t("Databases on this server")}
              </span>
            </span>
            {!state.loading && (
              <button type="button" onClick={() => void load()} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-raised hover:text-ink">
                <RefreshIcon size={11} /> {t("Reload")}
              </button>
            )}
          </div>
          {state.error && <p className="px-3 py-2.5 text-[12px] text-rose-300">{state.error}</p>}
          {state.loading && (
            <div className="space-y-2 p-3">
              {[0, 1, 2].map((row) => (
                <div key={row} className="skeleton h-3.5" style={{ width: `${70 - row * 15}%` }} />
              ))}
            </div>
          )}
          {state.data && (
            <ul id={listId} role="listbox" className="max-h-64 overflow-auto py-1">
              {items.map((item, index) => {
                const blocked = item.accessible === false;
                return (
                  <li
                    key={item.name}
                    id={`${id}-opt-${index}`}
                    role="option"
                    aria-selected={item.name === value}
                    aria-disabled={blocked}
                    onMouseEnter={() => setActive(index)}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => !blocked && pick(item)}
                    className={`flex cursor-pointer items-center gap-2.5 px-3 py-2 text-[12.5px] ${
                      blocked ? "cursor-not-allowed opacity-50" : active === index ? "bg-accent/15 text-ink" : "text-muted hover:bg-raised/60"
                    }`}
                  >
                    {blocked ? <LockIcon size={12} className="shrink-0 text-faint" /> : <DatabaseIcon size={12} className="shrink-0 text-accent-soft" />}
                    <span className="min-w-0 flex-1 truncate font-mono" dir="ltr">
                      {item.name}
                    </span>
                    {item.name === value && <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">{t("selected")}</span>}
                    {blocked && <span className="text-[10.5px] text-faint">{t("no access")}</span>}
                    {item.objects !== undefined && item.objects !== null && (
                      <span className="shrink-0 tabular-nums text-[11px] text-faint">{formatNumber(item.objects)}</span>
                    )}
                    {Number(item.size_bytes) > 0 && <span className="w-16 shrink-0 text-end tabular-nums text-[11px] text-faint">{formatBytes(item.size_bytes)}</span>}
                  </li>
                );
              })}
              {items.length === 0 && (
                <li className="px-3 py-3 text-center text-[12px] text-faint">
                  {state.data.databases.length === 0
                    ? t("No {name} found — type the name instead.", { name: t(nameLabel) })
                    : t("Nothing matches “{query}” — the typed name is used as is.", { query: value })}
                </li>
              )}
            </ul>
          )}
          {state.data?.note && <p className="border-t border-line px-3 py-2 text-[11px] text-faint">{state.data.note}</p>}
        </div>
      )}
    </div>
  );
}
