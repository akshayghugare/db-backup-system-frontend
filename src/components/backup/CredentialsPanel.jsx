import { useEffect, useMemo, useState } from "react";

import { testConnection } from "../../api/backup.js";
import { FALLBACK_ENGINES, objectNoun, uiDetails } from "../../utils/engines.js";
import { emptyForm, hostOf, isRestoreHostAllowed, parseConnectionUrl, toFormValues, toPayload, validateCredentials } from "../../utils/format.js";
import {
  AlertIcon,
  BookmarkIcon,
  CheckCircleIcon,
  CheckIcon,
  ChevronDownIcon,
  ClipboardIcon,
  DatabaseIcon,
  DownloadIcon,
  FileTextIcon,
  LinkIcon,
  PlugIcon,
  ServerIcon,
  SlidersIcon,
  SpinnerIcon,
  UploadIcon,
  XCircleIcon,
} from "../Icons.jsx";
import DesktopDownloadButton from "../DesktopDownload.jsx";
import { Field, PasswordInput, SectionHeader, Toggle } from "../ui.jsx";
import { useT } from "../../i18n/I18nContext.jsx";
import DatabasePicker from "./DatabasePicker.jsx";
import EnvPasteModal from "./EnvPasteModal.jsx";
import SavedConnectionsModal, { savedEndpoint } from "./SavedConnectionsModal.jsx";

/** Restore TO: localhost → "Local database", anything else → "Deployed database". */
const targetForHost = (host) => (isRestoreHostAllowed(String(host || "")) ? "local" : "remote");

/** The desktop app can show a file dialog for SQLite files (see db-backup-system-desktop/main/preload.js). */
const filePicker = () => (typeof window !== "undefined" ? window.desktopFiles?.pickDatabaseFile : undefined);

/** Label of the "database" field per engine. */
const NAME_LABELS = {
  database: "Database name",
  schema: "Schema (optional — default: the user's own)",
  "database number": "Database number (optional — default 0)",
};

/**
 * The encryption switch, named the way each database's own documentation names it
 * (PostgreSQL sslmode, SQL Server encrypt, Oracle TCPS, MongoDB tls, Redis rediss://).
 */
const SSL_TEXT = {
  postgres: ["Use SSL", "On for managed / cloud databases (sslmode=require). Off for local."],
  cockroachdb: ["Use SSL", "On for CockroachDB Cloud and secure clusters (sslmode=require). Off for an insecure local node."],
  mysql: ["Use SSL/TLS", "On for managed / cloud databases (TLS). Off for local."],
  mariadb: ["Use SSL/TLS", "On for managed / cloud databases (TLS). Off for local."],
  mssql: ["Encrypt connection", "On for Azure SQL and servers that force encryption (Encrypt=true). Off for local."],
  oracle: ["Use TCPS (TLS)", "On for Oracle Autonomous Database and TCPS listeners (often port 2484). Off for local."],
  mongodb: ["Use TLS", "On for managed / cloud databases (tls=true). Always on with SRV."],
  redis: ["Use TLS", "On for rediss:// addresses and managed Redis. Off for local."],
};

/** Settings most connections do not need: kept under "More options" ([form key, label]). */
const MORE_FIELDS = {
  mssql: [["DB_INSTANCE", "Named instance"]],
  oracle: [["DB_NAME", "Schema"]],
  mongodb: [
    ["DB_AUTH_SOURCE", "Authentication database"],
    ["DB_REPLICA_SET", "Replica set"],
  ],
  redis: [["DB_USER", "ACL user name"]],
};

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
  engine = FALLBACK_ENGINES[0],
  engines = FALLBACK_ENGINES,
}) {
  const t = useT();
  const engineId = engine.id;
  const details = uiDetails(engineId);
  const isFile = engineId === "sqlite";
  const remote = side === "to" && target === "remote";
  const text = remote ? SIDE_TEXT.toRemote : SIDE_TEXT[side];
  const [url, setUrl] = useState("");
  const [urlError, setUrlError] = useState(null);
  const [status, setStatus] = useState(null);
  const [dialog, setDialog] = useState(null); // "paste" | "saved" | null
  const [note, setNote] = useState(null); // what the last fill / save did, shown under the toolbar
  const [testRequest, setTestRequest] = useState(0);
  const [pickingId, setPickingId] = useState(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const savedReady = Boolean(saved) && !saved.unavailable;

  // "More options" opens by itself when one of them has a value (pasted settings, a saved connection…), and starts
  // closed again for another database type.
  const moreHasValue = (MORE_FIELDS[engineId] ?? []).some(([key]) => String(form[key] ?? "").trim() !== "");
  useEffect(() => {
    setMoreOpen(moreHasValue);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engineId]);
  useEffect(() => {
    if (moreHasValue) setMoreOpen(true);
  }, [moreHasValue]);

  // A previous test result does not apply to the other kind of target, or to another database type.
  useEffect(() => {
    setStatus(null);
    setUrlError(null);
  }, [target, engineId]);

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

  /**
   * Fills every field at once (pasted config, a connection string or a saved connection), switching Restore TO's target
   * to fit the host. values is a complete form (toFormValues); another DB_ENGINE switches the type for both sides.
   */
  const fillAll = (values, { test = false, message = null } = {}) => {
    if (side === "to" && onTargetChange) {
      const next = targetForHost(hostOf(values));
      if (next !== target) onTargetChange(next); // before onChange, so the filled SSL value wins
    }
    onChange(values);
    setStatus(null);
    setNote(message);
    if (test) setTestRequest((count) => count + 1);
  };

  const applyPasted = (values, { test }) => {
    setDialog(null);
    fillAll(values, { test, message: { kind: "info", text: t("Filled from the pasted configuration.") } });
  };

  const pickSaved = async (item) => {
    const itemEngine = engines.find((option) => option.id === (item.engine || "postgres"));
    if (!itemEngine || itemEngine.available === false) {
      throw new Error(itemEngine?.message || t("This server does not support {engine} yet.", { engine: item.engine_label || item.engine }));
    }
    setPickingId(item.id);
    try {
      const data = await saved.reveal(item.id);
      setDialog(null);
      const missingPassword =
        data.credentials.DB_ENGINE !== "sqlite" && (data.password_unavailable || (item.has_password === false && !data.credentials.DB_PASSWORD));
      fillAll(toFormValues(data.credentials), {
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

  /** Edit: replaces a saved connection's details with what is in this panel (an empty password keeps the saved one). */
  const updateSaved = async (item) => {
    const problem = validateCredentials(form, text.label);
    if (problem) throw new Error(localizeProblem(t, problem));
    const entry = await saved.update(item.id, form, { keepPassword: true });
    setNote({ kind: "ok", text: t("Updated \"{name}\" with the current details.", { name: entry.label }) });
    return entry;
  };

  // Up to three quick picks of this database type: the ones last used on this side first, and for Restore TO those
  // matching the target.
  const recent = useMemo(() => {
    if (!savedReady) return [];
    const score = (item) =>
      (item.last_side === side ? 2 : 0) + (side === "to" ? (targetForHost(item.host) === target ? 1 : -1) : 0);
    return saved.items
      .filter((item) => (item.engine || "postgres") === engineId)
      .sort((a, b) => score(b) - score(a))
      .slice(0, 3);
  }, [savedReady, saved?.items, side, target, engineId]);

  const pickFromChip = (item) =>
    pickSaved(item).catch((error) => setNote({ kind: "warn", text: error.message }));

  const fillFromUrl = () => {
    const parsed = parseConnectionUrl(url, engineId);
    if (!parsed) {
      setUrlError(engineId === "postgres" ? "Not a valid postgres:// or postgresql:// connection URL" : "Not a connection string this app can read");
      return;
    }
    const next = engines.find((item) => item.id === parsed.DB_ENGINE);
    if (!next || next.available === false) {
      setUrlError(next?.message || t("This server does not support {engine} yet.", { engine: parsed.DB_ENGINE }));
      return;
    }
    setUrlError(null);
    setUrl("");
    // Same engine: keep what the string does not mention (e.g. SSL); another engine starts from its defaults.
    const base = parsed.DB_ENGINE === engineId ? form : emptyForm(parsed.DB_ENGINE);
    fillAll(toFormValues({ ...base, ...parsed }), { message: { kind: "info", text: t("Filled from the connection string.") } });
  };

  const pickFile = async () => {
    const pick = filePicker();
    if (!pick) return;
    try {
      const file = await pick({ mode: side === "to" ? "save" : "open" });
      if (file) update({ DB_FILE: file });
    } catch (error) {
      setNote({ kind: "warn", text: error.message });
    }
  };

  const runTest = async () => {
    const problem = validateCredentials(form, text.label);
    if (problem) {
      setStatus({ kind: "fail", text: localizeProblem(t, problem) });
      return;
    }
    if (side === "to" && target === "local" && !isRestoreHostAllowed(hostOf(form))) {
      setStatus({ kind: "fail", text: t(restoreNotLocalMessage) });
      return;
    }
    if (remote && isRestoreHostAllowed(hostOf(form))) {
      setStatus({ kind: "fail", text: t("This host is this computer. Choose \"Local database\" for it.") });
      return;
    }
    setStatus({ kind: "busy", text: t("Connecting…") });
    try {
      const data = await testConnection(side, toPayload(form), target);
      const label = data.engine_label || engine.label;
      let contents;
      if (engineId === "postgres") {
        contents =
          side === "to"
            ? data.empty
              ? t("the database is empty")
              : t("contains {tables} tables ({objects} objects) — tick Overwrite to replace them", { tables: data.tables, objects: data.objects })
            : t("{count} tables", { count: data.tables });
      } else {
        const noun = t(objectNoun(engine, data.tables));
        contents =
          side === "to"
            ? data.empty
              ? data.note || t("the database is empty")
              : t("contains {count} {noun} — tick Overwrite to replace them", { count: data.tables, noun })
            : t("{count} {noun}", { count: data.tables, noun });
      }
      setStatus({
        kind: "ok",
        text:
          engineId === "postgres"
            ? t("Connected to \"{database}\" (PostgreSQL {version}) — {contents}", { database: data.database, version: data.server_version, contents })
            : t("Connected to \"{database}\" ({engine} {version}) — {contents}", { database: data.database, engine: label, version: data.server_version, contents }),
      });
    } catch (error) {
      setStatus({ kind: "fail", text: error.message });
    }
  };

  const complete =
    !validateCredentials(form, text.label) &&
    (side === "from" || (remote ? !isRestoreHostAllowed(hostOf(form)) : isRestoreHostAllowed(hostOf(form))));
  const nameLabel = NAME_LABELS[engine.name_label] ?? "Database name";
  const userOptional = engine.user === "optional";
  const filled = (key) => String(form[key] ?? "").trim() !== "";
  const showPort = !(engineId === "mongodb" && form.DB_SRV) && !(engineId === "mssql" && filled("DB_INSTANCE"));
  // MongoDB: the password (and authentication database) only mean something together with a user name.
  const mongoAuth = filled("DB_USER") || filled("DB_PASSWORD") || filled("DB_AUTH_SOURCE");
  const showPassword = engineId !== "mongodb" || mongoAuth;
  const sslText = SSL_TEXT[engineId] ?? SSL_TEXT.mysql;
  const sslForced = engineId === "mongodb" && form.DB_SRV === true; // mongodb+srv:// always uses TLS
  const moreKeys = MORE_FIELDS[engineId] ?? [];
  const moreFields = moreKeys.filter(([key]) => key !== "DB_AUTH_SOURCE" || mongoAuth).map(([, field]) => field);
  const moreFilled = moreKeys.filter(([key]) => filled(key)).length;
  const namePicker = (
    <DatabasePicker
      side={side}
      form={form}
      target={target}
      value={form.DB_NAME}
      onChange={(value) => update({ DB_NAME: value })}
      disabled={disabled}
      label={t(nameLabel)}
      tech="DB_NAME"
      sideLabel={text.label}
      placeholder={engineId === "redis" ? "0" : engineId === "oracle" ? t("e.g. APP") : t(text.nameExample)}
    />
  );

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
      <div className={`hud-line bg-linear-to-r ${text.bar}`} />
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
        {side === "to" && onTargetChange && !isFile && (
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
                  title={savedEndpoint(item)}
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
        {!isFile && (
        <div className="space-y-1.5">
          <div className="flex gap-2">
            <span className="relative block flex-1">
              <LinkIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
              <input
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && url.trim() && fillFromUrl()}
                placeholder={engineId === "postgres" ? t("Paste postgresql://user:pass@host:5432/db") : t("Paste {example}", { example: details.urlExample })}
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
        )}

        <div className="relative flex items-center gap-3 text-[10.5px] font-mono font-medium uppercase tracking-[0.14em] text-faint">
          <span className="h-px flex-1 bg-line" /> {isFile ? t("database file") : t("or enter details")} <span className="h-px flex-1 bg-line" />
        </div>

        {isFile ? (
          <div className="space-y-1.5">
            <Field label={t("SQLite database file")} tech="DB_FILE">
              <span className="flex gap-2">
                <input
                  type="text"
                  value={form.DB_FILE}
                  onChange={set("DB_FILE")}
                  placeholder={side === "to" ? "C:\\data\\copy.db" : "C:\\data\\app.db"}
                  autoComplete="off"
                  spellCheck={false}
                  dir="ltr"
                  className="field flex-1"
                  disabled={disabled}
                />
                {filePicker() && (
                  <button type="button" onClick={() => void pickFile()} disabled={disabled} className="btn-ghost shrink-0">
                    <FileTextIcon size={13} /> {t("Browse…")}
                  </button>
                )}
              </span>
            </Field>
            <span className="block text-[11.5px] text-faint">
              {side === "to"
                ? t("The full path of a file on this computer. It is created if it does not exist; an existing file is only replaced when Overwrite is ticked.")
                : t("The full path of a file on this computer. It is only read.")}
            </span>
          </div>
        ) : (
        <>
        <div className="grid grid-cols-3 gap-3">
          <div className={showPort ? "col-span-2" : "col-span-3"}>
            <Field label={t("Host")} tech="DB_HOST">
              <input
                type="text"
                value={form.DB_HOST}
                onChange={set("DB_HOST")}
                placeholder={engineId === "mongodb" && form.DB_SRV ? "cluster0.abcde.mongodb.net" : t(text.hostExample)}
                autoComplete="off"
                spellCheck={false}
                dir="ltr"
                className="field"
                disabled={disabled}
              />
            </Field>
          </div>
          {showPort && (
            <Field label={t("Port")} tech="DB_PORT">
              <input
                type="number"
                min={1}
                max={65535}
                value={form.DB_PORT}
                onChange={set("DB_PORT")}
                placeholder={String(engine.default_port || 5432)}
                dir="ltr"
                className="field"
                disabled={disabled}
              />
            </Field>
          )}
        </div>
        {!showPort && (
          <p className="-mt-2 animate-fade-in text-[11.5px] text-faint">
            {engineId === "mongodb"
              ? t("No port with SRV — the servers are found through DNS.")
              : t("No port with a named instance — SQL Server Browser finds it.")}
          </p>
        )}

        {hostWarning && (
          <p role="alert" className="flex animate-shake items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/[0.07] p-3 text-[12.5px] text-rose-200">
            <AlertIcon className="mt-0.5 text-rose-400" /> {t(hostWarning)}
          </p>
        )}

        {engineId === "oracle" && (
          <Field label={t("Service name")} tech="DB_SERVICE">
            <input
              type="text"
              value={form.DB_SERVICE}
              onChange={set("DB_SERVICE")}
              placeholder={t("e.g. ORCLPDB1 or FREEPDB1")}
              autoComplete="off"
              spellCheck={false}
              dir="ltr"
              className="field"
              disabled={disabled}
            />
          </Field>
        )}

        {engineId !== "oracle" && namePicker}

        {engineId === "redis" ? (
          <Field label={t("Password (if the server has one)")} tech="DB_PASSWORD">
            <PasswordInput value={form.DB_PASSWORD} onChange={set("DB_PASSWORD")} placeholder={t("Empty if none")} disabled={disabled} />
          </Field>
        ) : (
          <div className={`grid grid-cols-1 gap-3 ${showPassword ? "@xs:grid-cols-2" : ""}`}>
            <Field label={userOptional ? t("User name (optional)") : t("User name")} tech="DB_USER">
              <input
                type="text"
                value={form.DB_USER}
                onChange={set("DB_USER")}
                placeholder={userOptional ? t("Empty if the server has no authentication") : t("e.g. {user}", { user: details.userExample || "postgres" })}
                autoComplete="off"
                spellCheck={false}
                dir="ltr"
                className="field"
                disabled={disabled}
              />
            </Field>
            {showPassword && (
              <Field label={t("Password")} tech="DB_PASSWORD">
                <PasswordInput value={form.DB_PASSWORD} onChange={set("DB_PASSWORD")} placeholder={t("Empty if none")} disabled={disabled} />
              </Field>
            )}
          </div>
        )}

        {engineId === "mongodb" && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-field/50 px-3.5 py-3">
            <span>
              <span className="block text-[13px] font-medium">
                {t("Use DNS seed list (SRV)")} <code className="tech ms-1">DB_SRV</code>
              </span>
              <span className="block text-[11.5px] text-faint">{t("On for mongodb+srv:// addresses such as MongoDB Atlas. The port is then not used.")}</span>
            </span>
            <Toggle
              checked={form.DB_SRV}
              onChange={(next) => update(next ? { DB_SRV: true, DB_SSL: true } : { DB_SRV: false })}
              disabled={disabled}
              label={t("{side}: use SRV", { side: t(text.label) })}
            />
          </div>
        )}

        <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-field/50 px-3.5 py-3">
          <span>
            <span className="block text-[13px] font-medium">
              {t(sslText[0])} <code className="tech ms-1">DB_SSL</code>
            </span>
            <span className="block text-[11.5px] text-faint">{t(sslText[1])}</span>
          </span>
          <Toggle
            checked={sslForced || form.DB_SSL}
            onChange={(next) => update({ DB_SSL: next })}
            disabled={disabled || sslForced}
            label={t("{side}: {setting}", { side: t(text.label), setting: t(sslText[0]) })}
          />
        </div>

        {moreFields.length > 0 && (
          <div className="rounded-xl border border-dashed border-line-strong/70">
            <button
              type="button"
              onClick={() => setMoreOpen((open) => !open)}
              aria-expanded={moreOpen}
              className="flex w-full items-center gap-2 px-3.5 py-2.5 text-start text-[12.5px] font-medium text-muted transition-colors hover:text-ink"
            >
              <SlidersIcon size={13} />
              <span className="flex-1">
                {t("More options")} <span className="font-normal text-faint">· {moreFields.map((field) => t(field)).join(" · ")}</span>
              </span>
              {moreFilled > 0 && (
                <span className="rounded-md bg-accent/20 px-1.5 text-[10.5px] font-bold tabular-nums text-accent-soft">{moreFilled}</span>
              )}
              <ChevronDownIcon size={14} className={`transition-transform duration-200 ${moreOpen ? "rotate-180" : ""}`} />
            </button>
            {moreOpen && (
              <div className="animate-fade-in space-y-3 border-t border-line px-3.5 pb-3.5 pt-3">
                {engineId === "mssql" && (
                  <Field label={t("Named instance")} tech="DB_INSTANCE">
                    <input
                      type="text"
                      value={form.DB_INSTANCE}
                      onChange={set("DB_INSTANCE")}
                      placeholder={t("e.g. SQLEXPRESS — empty for the default instance")}
                      autoComplete="off"
                      spellCheck={false}
                      dir="ltr"
                      className="field"
                      disabled={disabled}
                    />
                  </Field>
                )}
                {engineId === "oracle" && namePicker}
                {engineId === "redis" && (
                  <Field label={t("ACL user name (Redis 6+)")} tech="DB_USER">
                    <input
                      type="text"
                      value={form.DB_USER}
                      onChange={set("DB_USER")}
                      placeholder={t("Empty for the default user")}
                      autoComplete="off"
                      spellCheck={false}
                      dir="ltr"
                      className="field"
                      disabled={disabled}
                    />
                  </Field>
                )}
                {engineId === "mongodb" && (
                  <div className={`grid grid-cols-1 gap-3 ${mongoAuth ? "@xs:grid-cols-2" : ""}`}>
                    {mongoAuth && (
                      <Field label={t("Authentication database")} tech="DB_AUTH_SOURCE">
                        <input
                          type="text"
                          value={form.DB_AUTH_SOURCE}
                          onChange={set("DB_AUTH_SOURCE")}
                          placeholder={t("e.g. admin")}
                          autoComplete="off"
                          spellCheck={false}
                          dir="ltr"
                          className="field"
                          disabled={disabled}
                        />
                      </Field>
                    )}
                    <Field label={t("Replica set (optional)")} tech="DB_REPLICA_SET">
                      <input
                        type="text"
                        value={form.DB_REPLICA_SET}
                        onChange={set("DB_REPLICA_SET")}
                        placeholder={t("e.g. rs0")}
                        autoComplete="off"
                        spellCheck={false}
                        dir="ltr"
                        className="field"
                        disabled={disabled}
                      />
                    </Field>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
        </>
        )}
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
        <EnvPasteModal
          side={side}
          sideLabel={text.label}
          target={target}
          engine={engineId}
          engines={engines}
          onClose={() => setDialog(null)}
          onApply={applyPasted}
        />
      )}
      {dialog === "saved" && savedReady && (
        <SavedConnectionsModal
          saved={saved}
          side={side}
          sideLabel={text.label}
          target={target}
          engine={engineId}
          engineLabel={engine.label}
          canSaveCurrent={!validateCredentials(form, text.label)}
          onSaveCurrent={saveCurrent}
          onUpdateCurrent={updateSaved}
          onUse={pickSaved}
          onClose={() => setDialog(null)}
        />
      )}
    </section>
  );
}
