import { useEffect, useMemo, useState } from "react";

import { testConnection } from "../../api/backup.js";
import { isRestoreHostAllowed, parseConnectionUrl, toPayload, validateCredentials } from "../../utils/format.js";
import {
  AlertIcon,
  BookmarkIcon,
  CheckCircleIcon,
  CheckIcon,
  ClipboardIcon,
  DatabaseIcon,
  DownloadIcon,
  LinkIcon,
  PlugIcon,
  ServerIcon,
  SpinnerIcon,
  UploadIcon,
  XCircleIcon,
} from "../Icons.jsx";
import DesktopDownloadButton from "../DesktopDownload.jsx";
import { Field, PasswordInput, SectionHeader, Toggle } from "../ui.jsx";
import { useT } from "../../i18n/I18nContext.jsx";
import EnvPasteModal from "./EnvPasteModal.jsx";
import SavedConnectionsModal from "./SavedConnectionsModal.jsx";

/** Restore TO: localhost → "Local database", anything else → "Deployed database". */
const targetForHost = (host) => (isRestoreHostAllowed(String(host || "")) ? "local" : "remote");

/** Translates a frontend validation message such as "Backup FROM: enter the host". */
const localizeProblem = (t, text) => {
  if (!text) return text;
  const match = /^(Backup FROM|Restore TO): ([\s\S]+)$/.exec(text);
  return match ? `${t(match[1])}: ${t(match[2])}` : t(text);
};

const SIDE_TEXT = {
  from: {
    step: "1",
    label: "Backup FROM",
    title: "Backup FROM",
    kicker: "Source database",
    subtitle: "The database you want to copy. It is only READ — nothing in it is changed or deleted.",
    hostExample: "e.g. staging-db.example.com",
    nameExample: "e.g. rlkdbmain",
    bar: "from-sky-500 via-cyan-400 to-sky-500",
    chip: "bg-sky-500/10 text-sky-300 ring-sky-400/30",
    icon: <UploadIcon size={12} />,
  },
  to: {
    step: "2",
    label: "Restore TO",
    title: "Restore TO",
    kicker: "Destination · local database",
    subtitle:
      "The database that receives the copy. Everything already in it is REPLACED. It must already exist and can be completely empty.",
    hostExample: "e.g. localhost",
    nameExample: "e.g. rlkdb",
    bar: "from-fuchsia-500 via-violet-500 to-fuchsia-500",
    chip: "bg-fuchsia-500/10 text-fuchsia-300 ring-fuchsia-400/30",
    icon: <DownloadIcon size={12} />,
  },
  // Restore TO a deployed server (staging, production…).
  toRemote: {
    step: "2",
    label: "Restore TO",
    title: "Restore TO",
    kicker: "Destination · deployed database",
    subtitle:
      "A database on a server (staging, production…). Everything already in it is REPLACED — apps using it see the new data immediately. It must already exist.",
    hostExample: "e.g. staging-db.example.com",
    nameExample: "e.g. rlkdb_staging",
    bar: "from-rose-500 via-orange-400 to-rose-500",
    chip: "bg-rose-500/10 text-rose-300 ring-rose-400/30",
    icon: <DownloadIcon size={12} />,
  },
};

const TARGETS = [
  { value: "local", title: "Local database", text: "A database on this computer (localhost). Safe for development.", icon: <DownloadIcon size={16} /> },
  { value: "remote", title: "Deployed database", text: "Staging, production or any other server. Replaces its data.", icon: <ServerIcon size={16} /> },
];

/** "Local database" / "Deployed database" choice for Restore TO. */
function TargetSelector({ target, onChange, disabled, localUnavailableMessage }) {
  const t = useT();
  return (
    <div className="@container space-y-2">
      <p className="text-[12.5px] font-medium text-muted">{t("Restore into")}</p>
      <div className="grid gap-2 @lg:grid-cols-2" role="radiogroup" aria-label={t("Restore into")}>
        {TARGETS.map((option) => {
          const active = target === option.value;
          const remote = option.value === "remote";
          const box = active
            ? remote
              ? "border-rose-500/55 bg-rose-500/[0.08] shadow-[0_0_0_4px_rgb(244_63_94/0.08)]"
              : "border-violet-500/55 bg-violet-500/[0.10] shadow-[0_0_0_4px_rgb(139_92_246/0.08)]"
            : "border-line bg-field/40 hover:border-line-strong";
          const tile = active
            ? remote
              ? "bg-rose-500/20 text-rose-200"
              : "bg-linear-to-br from-violet-600 to-fuchsia-600 text-white"
            : "bg-raised text-faint";
          const dot = active ? (remote ? "border-transparent bg-rose-500 text-white" : "border-transparent bg-accent text-white") : "border-line-strong";
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => onChange(option.value)}
              className={"group relative flex items-start gap-3 rounded-xl border p-3 text-start transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-60 " + box}
            >
              <span className={"inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg " + tile}>{option.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold text-ink">{t(option.title)}</span>
                <span className="mt-0.5 block text-[11.5px] leading-snug text-faint">{t(option.text)}</span>
              </span>
              <span className={"mt-0.5 inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border " + dot}>
                {active && <CheckIcon size={10} />}
              </span>
            </button>
          );
        })}
      </div>
      {target === "local" && localUnavailableMessage && (
        <div className="animate-fade-in rounded-xl border border-amber-500/30 bg-amber-500/[0.06] px-3 py-2.5 text-[12px] leading-relaxed text-amber-200">
          {localUnavailableMessage}
          <div className="mt-2">
            <DesktopDownloadButton variant="link" label={t("Get the desktop app")} />
          </div>
        </div>
      )}
      {target === "remote" && (
        <p className="flex animate-fade-in items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/[0.06] px-3 py-2.5 text-[12px] leading-relaxed text-rose-200">
          <AlertIcon className="mt-0.5 shrink-0 text-rose-400" />
          {t(
            "Restoring into a deployed database replaces its data for everyone using it. Double-check the host and database name — you will be asked to confirm before it runs.",
          )}
        </p>
      )}
    </div>
  );
}

export default function CredentialsPanel({
  side,
  form,
  onChange,
  disabled,
  hostWarning,
  restoreNotLocalMessage,
  target = "local",
  onTargetChange,
  localUnavailableMessage,
  saved,
}) {
  const t = useT();
  const remote = side === "to" && target === "remote";
  const text = remote ? SIDE_TEXT.toRemote : SIDE_TEXT[side];
  const [url, setUrl] = useState("");
  const [urlError, setUrlError] = useState(null);
  const [status, setStatus] = useState(null);
  const [dialog, setDialog] = useState(null); // "paste" | "saved" | null
  const [note, setNote] = useState(null); // what the last fill / save did, shown under the toolbar
  const [testRequest, setTestRequest] = useState(0);
  const [pickingId, setPickingId] = useState(null);
  const savedReady = Boolean(saved) && !saved.unavailable;

  // A previous test result does not apply to the other kind of target.
  useEffect(() => setStatus(null), [target]);

  // "Test after filling": runs once the new values (and target) have been rendered. Declared after the reset above so
  // that, in the same commit, the reset runs first and this test's status is kept.
  useEffect(() => {
    if (testRequest > 0) void runTest();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [testRequest]);

  const update = (patch) => {
    setStatus(null);
    setNote(null);
    onChange({ ...form, ...patch });
  };
  const set = (key) => (event) => update({ [key]: event.target.value });

  /** Fills every field at once (pasted config or a saved connection), switching Restore TO's target to fit the host. */
  const fillAll = (values, { test = false, message = null } = {}) => {
    if (side === "to" && onTargetChange) {
      const next = targetForHost(values.DB_HOST);
      if (next !== target) onTargetChange(next); // before onChange, so the filled SSL value wins
    }
    onChange({ ...form, ...values, DB_PORT: String(values.DB_PORT ?? form.DB_PORT) });
    setStatus(null);
    setNote(message);
    if (test) setTestRequest((count) => count + 1);
  };

  const applyPasted = (values, { test }) => {
    setDialog(null);
    fillAll(values, { test, message: { kind: "info", text: t("Filled from the pasted configuration.") } });
  };

  const pickSaved = async (item) => {
    setPickingId(item.id);
    try {
      const data = await saved.reveal(item.id);
      setDialog(null);
      const missingPassword = data.password_unavailable || (item.has_password === false && !data.credentials.DB_PASSWORD);
      fillAll(data.credentials, {
        test: !missingPassword,
        message: {
          kind: missingPassword ? "warn" : "info",
          text: data.password_unavailable
            ? t("Filled from \"{name}\", but its saved password can no longer be read — type the password and save it again.", { name: data.label })
            : missingPassword
              ? t("Filled from \"{name}\" — no password is saved, type it if the database needs one.", { name: data.label })
              : t("Filled from \"{name}\".", { name: data.label }),
        },
      });
    } finally {
      setPickingId(null);
    }
  };

  const saveCurrent = async (label) => {
    const problem = validateCredentials(form, text.label);
    if (problem) throw new Error(localizeProblem(t, problem));
    const entry = await saved.save(form, side, label || undefined);
    setNote({ kind: "ok", text: t("Saved to your connections as \"{name}\".", { name: entry.label }) });
    return entry;
  };

  // Up to three quick picks: the ones last used on this side first, and for Restore TO those matching the target.
  const recent = useMemo(() => {
    if (!savedReady) return [];
    const score = (item) =>
      (item.last_side === side ? 2 : 0) + (side === "to" ? (targetForHost(item.host) === target ? 1 : -1) : 0);
    return [...saved.items].sort((a, b) => score(b) - score(a)).slice(0, 3);
  }, [savedReady, saved?.items, side, target]);

  const pickFromChip = (item) =>
    pickSaved(item).catch((error) => setNote({ kind: "warn", text: error.message }));

  const fillFromUrl = () => {
    const parsed = parseConnectionUrl(url);
    if (!parsed) {
      setUrlError("Not a valid postgres:// or postgresql:// connection URL");
      return;
    }
    setUrlError(null);
    setUrl("");
    update(parsed);
  };

  const runTest = async () => {
    const problem = validateCredentials(form, text.label);
    if (problem) {
      setStatus({ kind: "fail", text: localizeProblem(t, problem) });
      return;
    }
    if (side === "to" && target === "local" && !isRestoreHostAllowed(form.DB_HOST)) {
      setStatus({ kind: "fail", text: t(restoreNotLocalMessage) });
      return;
    }
    if (remote && isRestoreHostAllowed(form.DB_HOST)) {
      setStatus({ kind: "fail", text: t("This host is this computer. Choose \"Local database\" for it.") });
      return;
    }
    setStatus({ kind: "busy", text: t("Connecting…") });
    try {
      const data = await testConnection(side, toPayload(form), target);
      const contents =
        side === "to"
          ? data.empty
            ? t("the database is empty")
            : t("contains {tables} tables ({objects} objects) — tick Overwrite to replace them", { tables: data.tables, objects: data.objects })
          : t("{count} tables", { count: data.tables });
      setStatus({
        kind: "ok",
        text: t("Connected to \"{database}\" (PostgreSQL {version}) — {contents}", {
          database: data.database,
          version: data.server_version,
          contents,
        }),
      });
    } catch (error) {
      setStatus({ kind: "fail", text: error.message });
    }
  };

  const complete =
    !validateCredentials(form, text.label) && (side === "from" || (remote ? !isRestoreHostAllowed(form.DB_HOST) : isRestoreHostAllowed(form.DB_HOST)));

  const statusStyle =
    status?.kind === "ok"
      ? "border-emerald-500/30 bg-emerald-500/[0.07] text-emerald-200"
      : status?.kind === "fail"
        ? "border-rose-500/30 bg-rose-500/[0.07] text-rose-200"
        : status?.kind === "busy"
          ? "border-violet-500/30 bg-violet-500/[0.08] text-violet-200"
          : "border-line bg-field/50 text-faint";
  const noteStyle = { ok: "text-emerald-300", info: "text-violet-200", warn: "text-amber-300" };

  return (
    <section className="@container panel flex h-full animate-fade-up flex-col overflow-hidden" aria-label={`${t(text.title)} — ${t(text.kicker)}`}>
      <div className={`h-1 bg-linear-to-r ${text.bar}`} />
      <SectionHeader
        step={text.step}
        done={complete}
        title={
          <>
            {t(text.title)}
            <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold ring-1 ring-inset ${text.chip}`}>
              {text.icon}
              {side === "from" ? t("read only") : t("gets replaced")}
            </span>
          </>
        }
        subtitle={
          <>
            <span className="font-medium text-ink/80">{t(text.kicker)}.</span> {t(text.subtitle)}
          </>
        }
      />
      <div className="flex-1 space-y-4 p-5">
        {side === "to" && onTargetChange && (
          <TargetSelector target={target} onChange={onTargetChange} disabled={disabled} localUnavailableMessage={localUnavailableMessage} />
        )}

        {/* Quick ways to fill everything at once */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setDialog("paste")} disabled={disabled} className="btn-ghost btn-sm">
              <ClipboardIcon size={13} /> {t("Paste .env")}
            </button>
            {savedReady && (
              <button type="button" onClick={() => setDialog("saved")} disabled={disabled} className="btn-ghost btn-sm">
                <BookmarkIcon size={13} /> {t("Saved connections")}
                {saved.items.length > 0 && (
                  <span className="rounded-md bg-accent/20 px-1.5 text-[10.5px] font-bold tabular-nums text-accent-soft">{saved.items.length}</span>
                )}
              </button>
            )}
          </div>
          {recent.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5" aria-label={t("Recent connections")}>
              <span className="text-[11px] font-medium text-faint">{t("Recent:")}</span>
              {recent.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={disabled || pickingId !== null}
                  onClick={() => void pickFromChip(item)}
                  title={`${item.user}@${item.host}:${item.port}/${item.database}`}
                  className="group inline-flex max-w-full animate-pop-in items-center gap-1.5 rounded-full border border-line-strong bg-field/60 py-1 pe-2.5 ps-1.5 text-[11.5px] text-muted transition-all duration-200 enabled:hover:-translate-y-px enabled:hover:border-accent/50 enabled:hover:text-ink disabled:opacity-50"
                >
                  <span
                    className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                      isRestoreHostAllowed(item.host) ? "bg-violet-500/20 text-violet-300" : "bg-rose-500/15 text-rose-300"
                    }`}
                  >
                    {pickingId === item.id ? <SpinnerIcon size={9} /> : isRestoreHostAllowed(item.host) ? <DatabaseIcon size={9} /> : <ServerIcon size={9} />}
                  </span>
                  <span className="max-w-[170px] truncate">{item.label}</span>
                </button>
              ))}
            </div>
          )}
          {note && (
            <p key={note.text} className={`flex animate-fade-in items-start gap-1.5 text-[12px] ${noteStyle[note.kind] ?? "text-muted"}`} role="status">
              {note.kind === "warn" ? <AlertIcon className="mt-px shrink-0" /> : <CheckCircleIcon className="mt-px shrink-0" />}
              {note.text}
            </p>
          )}
        </div>
        <div className="space-y-1.5">
          <div className="flex gap-2">
            <span className="relative block flex-1">
              <LinkIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
              <input
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && url.trim() && fillFromUrl()}
                placeholder={t("Paste postgresql://user:pass@host:5432/db")}
                aria-label={t("{side} connection URL", { side: t(text.label) })}
                autoComplete="off"
                spellCheck={false}
                dir="ltr"
                className="field pl-9"
                disabled={disabled}
              />
            </span>
            <button type="button" onClick={fillFromUrl} disabled={disabled || !url.trim()} className="btn-ghost">
              {t("Fill")}
            </button>
          </div>
          {urlError ? (
            <span className="block animate-fade-in text-xs text-rose-400">{t(urlError)}</span>
          ) : (
            <span className="block text-[11.5px] text-faint">{t("Optional — the URL is parsed in your browser only.")}</span>
          )}
        </div>

        <div className="relative flex items-center gap-3 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-faint">
          <span className="h-px flex-1 bg-line" /> {t("or enter details")} <span className="h-px flex-1 bg-line" />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <Field label={t("Host")} tech="DB_HOST">
              <input
                type="text"
                value={form.DB_HOST}
                onChange={set("DB_HOST")}
                placeholder={t(text.hostExample)}
                autoComplete="off"
                spellCheck={false}
                dir="ltr"
                className="field"
                disabled={disabled}
              />
            </Field>
          </div>
          <Field label={t("Port")} tech="DB_PORT">
            <input
              type="number"
              min={1}
              max={65535}
              value={form.DB_PORT}
              onChange={set("DB_PORT")}
              placeholder="5432"
              dir="ltr"
              className="field"
              disabled={disabled}
            />
          </Field>
        </div>

        {hostWarning && (
          <p role="alert" className="flex animate-shake items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/[0.07] p-3 text-[12.5px] text-rose-200">
            <AlertIcon className="mt-0.5 text-rose-400" /> {t(hostWarning)}
          </p>
        )}

        <Field label={t("Database name")} tech="DB_NAME">
          <input
            type="text"
            value={form.DB_NAME}
            onChange={set("DB_NAME")}
            placeholder={t(text.nameExample)}
            autoComplete="off"
            spellCheck={false}
            dir="ltr"
            className="field"
            disabled={disabled}
          />
        </Field>

        <div className="grid grid-cols-1 gap-3 @xs:grid-cols-2">
          <Field label={t("User name")} tech="DB_USER">
            <input
              type="text"
              value={form.DB_USER}
              onChange={set("DB_USER")}
              placeholder={t("e.g. postgres")}
              autoComplete="off"
              spellCheck={false}
              dir="ltr"
              className="field"
              disabled={disabled}
            />
          </Field>
          <Field label={t("Password")} tech="DB_PASSWORD">
            <PasswordInput value={form.DB_PASSWORD} onChange={set("DB_PASSWORD")} placeholder={t("Empty if none")} disabled={disabled} />
          </Field>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-field/50 px-3.5 py-3">
          <span>
            <span className="block text-[13px] font-medium">
              {t("Use SSL")} <code className="tech ms-1">DB_SSL</code>
            </span>
            <span className="block text-[11.5px] text-faint">{t("On for managed / cloud databases (sslmode=require). Off for local.")}</span>
          </span>
          <Toggle
            checked={form.DB_SSL}
            onChange={(next) => update({ DB_SSL: next })}
            disabled={disabled}
            label={t("{side}: use SSL", { side: t(text.label) })}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-line bg-raised/30 px-5 py-3.5">
        <button type="button" onClick={runTest} disabled={disabled || status?.kind === "busy"} className="btn-ghost btn-sm">
          {status?.kind === "busy" ? <SpinnerIcon /> : <PlugIcon />} {t("Test connection")}
        </button>
        <span
          key={status ? `${status.kind}:${status.text}` : "idle"}
          className={`inline-flex min-w-0 flex-1 animate-fade-in items-start gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${statusStyle}`}
        >
          <span className="mt-px">
            {status?.kind === "ok" && <CheckCircleIcon className="text-emerald-400" />}
            {status?.kind === "fail" && <XCircleIcon className="text-rose-400" />}
            {status?.kind === "busy" && <SpinnerIcon className="text-violet-300" />}
            {!status && <span className="inline-block h-2 w-2 rounded-full bg-faint/60" />}
          </span>
          <span className="break-words">{status ? status.text : t("Not checked yet")}</span>
        </span>
      </div>

      {dialog === "paste" && (
        <EnvPasteModal side={side} sideLabel={text.label} target={target} onClose={() => setDialog(null)} onApply={applyPasted} />
      )}
      {dialog === "saved" && savedReady && (
        <SavedConnectionsModal
          saved={saved}
          side={side}
          sideLabel={text.label}
          target={target}
          canSaveCurrent={!validateCredentials(form, text.label)}
          onSaveCurrent={saveCurrent}
          onUse={pickSaved}
          onClose={() => setDialog(null)}
        />
      )}
    </section>
  );
}
