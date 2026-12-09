import { useId, useMemo, useRef, useState } from "react";

import CopyButton from "../billing/CopyButton.jsx";
import Dialog from "../Dialog.jsx";
import { AlertIcon, CheckCircleIcon, ClipboardIcon, CodeIcon, EyeIcon, EyeOffIcon, FileTextIcon, SparklesIcon, XCircleIcon } from "../Icons.jsx";
import { useT } from "../../i18n/I18nContext.jsx";
import { envKeysFor, findEngine } from "../../utils/engines.js";
import { MAX_ENV_TEXT, exampleConfig, parseEnvConfig } from "../../utils/envConfig.js";
import { hostOf, isRestoreHostAllowed, toFormValues, validateCredentials } from "../../utils/format.js";

/** Example with the keys and the values coloured differently, so it is obvious which part to replace. */
function ExampleBlock({ text }) {
  return (
    <pre className="overflow-x-auto whitespace-pre rounded-xl border border-line bg-field/80 px-3.5 py-3 font-mono text-[12px] leading-6" dir="ltr">
      {text.split("\n").map((line) => {
        const [key, ...rest] = line.split("=");
        return (
          <span key={line} className="block">
            <span className="text-accent-soft">{key}</span>
            <span className="text-faint">=</span>
            <span className="text-emerald-300">{rest.join("=")}</span>
          </span>
        );
      })}
    </pre>
  );
}

function DetectedField({ name, value, state, source }) {
  const t = useT();
  const [visible, setVisible] = useState(false);
  const shown =
    value === undefined
      ? t("not found")
      : name === "DB_SSL" || name === "DB_SRV"
        ? value
          ? t("On")
          : t("Off")
        : name === "DB_PASSWORD"
          ? value === ""
            ? t("(empty)")
            : visible
              ? value
              : "•".repeat(Math.min(12, value.length))
          : value;
  const badge =
    state === "found"
      ? "bg-emerald-500/10 text-emerald-300 ring-emerald-400/30"
      : state === "default"
        ? "bg-amber-500/10 text-amber-300 ring-amber-400/30"
        : "bg-rose-500/10 text-rose-300 ring-rose-400/30";
  return (
    <div className={`flex min-w-0 items-center gap-2.5 rounded-xl border px-3 py-2 transition-colors duration-200 ${state === "missing" ? "border-rose-500/25 bg-rose-500/[0.04]" : "border-line bg-field/50"}`}>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[11px] text-faint">
          <code className="font-mono">{name}</code>
          {source && source !== name && <span className="truncate">· {t("from {name}", { name: source })}</span>}
        </p>
        <p className={`truncate font-mono text-[12.5px] ${value === undefined ? "italic text-faint" : "text-ink"}`} dir="ltr">
          {shown}
        </p>
      </div>
      {name === "DB_PASSWORD" && value && (
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-faint transition-colors hover:bg-accent/15 hover:text-accent-soft"
          aria-label={visible ? t("Hide password") : t("Show password")}
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      )}
      <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-mono font-medium uppercase tracking-wide ring-1 ring-inset ${badge}`}>
        {state === "found" ? t("found") : state === "default" ? t("default") : t("missing")}
      </span>
    </div>
  );
}

/**
 * "Paste .env" — like Render's "Add from .env": copy the example, replace the values, paste it back, and every field
 * is filled at once. Parsed in the browser; the pasted text is never stored or sent.
 */
export default function EnvPasteModal({ side, sideLabel, target = "local", engine = "postgres", engines = [], onClose, onApply }) {
  const t = useT();
  const titleId = useId();
  const descId = useId();
  const textRef = useRef(null);
  const fileRef = useRef(null);
  const [text, setText] = useState("");
  const [testAfter, setTestAfter] = useState(true);
  const [notice, setNotice] = useState(null);
  const [dragging, setDragging] = useState(false);
  const example = exampleConfig(side, target, engine);

  const parsed = useMemo(() => parseEnvConfig(text, { side, target, engine }), [text, side, target, engine]);
  const errors = parsed.problems.filter((problem) => problem.kind === "error");
  const warnings = parsed.problems.filter((problem) => problem.kind === "warning");

  // The pasted settings may be for another database type: then both sides switch to it.
  const detected = findEngine(engines, parsed.engine);
  const known = engines.some((item) => item.id === parsed.engine);
  const switchesEngine = !parsed.empty && parsed.engine !== engine;
  const engineProblem =
    parsed.empty || (known && detected.available !== false)
      ? null
      : known
        ? t(detected.message || "This database type is not available here.")
        : t("This server does not support {engine} yet.", { engine: parsed.engine });
  const envKeys = envKeysFor(known ? detected : null).filter((key) => key !== "DB_SRV" || parsed.values.DB_SRV !== undefined);
  const optionalKey = (key) =>
    ["DB_INSTANCE", "DB_AUTH_SOURCE", "DB_REPLICA_SET", "DB_SRV"].includes(key) ||
    (key === "DB_NAME" && ["oracle", "redis"].includes(parsed.engine)) ||
    (key === "DB_USER" && detected.user === "optional");

  const merged = toFormValues(parsed.values, parsed.engine);
  const invalid = parsed.empty ? null : validateCredentials(merged, sideLabel);
  const ready = !parsed.empty && errors.length === 0 && !invalid && !engineProblem;

  // Restore TO: the pasted host decides between "Local database" and "Deployed database".
  const nextTarget =
    side === "to" && (parsed.values.DB_HOST || parsed.engine === "sqlite") ? (isRestoreHostAllowed(hostOf(merged)) ? "local" : "remote") : target;
  const switchesTarget = side === "to" && ready && nextTarget !== target;

  const stateOf = (key) =>
    parsed.values[key] === undefined ? (optionalKey(key) ? "default" : "missing") : parsed.defaults.includes(key) ? "default" : "found";
  const foundCount = envKeys.filter((key) => parsed.values[key] !== undefined && !parsed.defaults.includes(key)).length;

  const loadText = (value, source) => {
    if (value.length > MAX_ENV_TEXT) {
      setNotice({ kind: "error", text: t("The text is too long (at most 64 KB).") });
      return;
    }
    setText(value);
    setNotice(source ? { kind: "ok", text: source } : null);
    requestAnimationFrame(() => textRef.current?.focus({ preventScroll: true }));
  };

  const readFile = (file) => {
    if (!file) return;
    if (file.size > MAX_ENV_TEXT) {
      setNotice({ kind: "error", text: t("{name} is too large (at most 64 KB).", { name: file.name }) });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => loadText(String(reader.result || ""), t("Loaded {name}", { name: file.name }));
    reader.onerror = () => setNotice({ kind: "error", text: t("Could not read {name}.", { name: file.name }) });
    reader.readAsText(file);
  };

  const pasteFromClipboard = async () => {
    try {
      const value = await navigator.clipboard.readText();
      if (!value.trim()) {
        setNotice({ kind: "error", text: t("The clipboard is empty.") });
        return;
      }
      loadText(value, t("Pasted from the clipboard"));
    } catch {
      setNotice({ kind: "error", text: t("Clipboard access was blocked — click in the box and press Ctrl+V (⌘V on Mac) instead.") });
      textRef.current?.focus();
    }
  };

  const apply = () => {
    if (!ready) return;
    onApply(merged, { test: testAfter, target: nextTarget, engine: parsed.engine });
  };

  return (
    <Dialog
      onClose={onClose}
      labelledBy={titleId}
      describedBy={descId}
      size="lg"
      icon={<CodeIcon size={18} />}
      title={t("Paste {side} credentials", { side: t(sideLabel) })}
      subtitle={t("Copy the example, replace the values with your own, and paste everything here. It is read in your browser — the text itself is never saved or sent.")}
      footer={
        <>
          <label className="me-auto flex cursor-pointer items-center gap-2 text-[12.5px] text-muted">
            <input type="checkbox" checked={testAfter} onChange={(e) => setTestAfter(e.target.checked)} className="h-4 w-4" />
            {t("Test the connection after filling")}
          </label>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t("Cancel")}
          </button>
          <button type="button" className="btn-accent" onClick={apply} disabled={!ready} title={t("Ctrl+Enter")}>
            <CheckCircleIcon />
            {t("Fill fields")}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Step 1: the example */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[12.5px] font-medium text-muted">
              <span className="me-1.5 inline-flex h-5 w-5 items-center justify-center rounded-md bg-accent/15 text-[11px] font-bold text-accent-soft">1</span>
              {t("Example — all the keys you need")}
            </p>
            <div className="flex gap-2">
              <CopyButton text={example} label={t("Copy example")} />
              <button type="button" className="btn-ghost btn-sm" onClick={() => loadText(example, t("Example inserted — now replace the values"))}>
                <SparklesIcon size={13} /> {t("Use as starting point")}
              </button>
            </div>
          </div>
          <ExampleBlock text={example} />
        </div>

        {/* Step 2: paste */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={`${titleId}-text`} className="text-[12.5px] font-medium text-muted">
              <span className="me-1.5 inline-flex h-5 w-5 items-center justify-center rounded-md bg-accent/15 text-[11px] font-bold text-accent-soft">2</span>
              {t("Your configuration")}
            </label>
            <div className="flex gap-2">
              <button type="button" className="btn-ghost btn-sm" onClick={pasteFromClipboard}>
                <ClipboardIcon size={13} /> {t("Paste from clipboard")}
              </button>
              <button type="button" className="btn-ghost btn-sm" onClick={() => fileRef.current?.click()}>
                <FileTextIcon size={13} /> {t("Choose a file")}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".env,.txt,.json,text/plain,application/json"
                className="hidden"
                onChange={(e) => {
                  readFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </div>
          </div>
          <textarea
            id={`${titleId}-text`}
            ref={textRef}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setNotice(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                apply();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              readFile(e.dataTransfer.files?.[0]);
            }}
            rows={7}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            dir="ltr"
            placeholder={
              engine === "sqlite"
                ? "DB_FILE=C:\\data\\app.db"
                : ["DB_HOST=…", `DB_PORT=${findEngine(engines, engine).default_port || 5432}`, "DB_NAME=…", "DB_USER=…", "DB_PASSWORD=…", "DB_SSL=true"].join("\n")
            }
            className={`field h-auto min-h-[150px] resize-y py-2.5 font-mono text-[12.5px] leading-6 ${dragging ? "border-accent ring-4 ring-accent/20" : ""}`}
          />
          <p className="text-[11.5px] text-faint">
            {engine === "postgres"
              ? t("Also accepted: DATABASE_URL=postgres://…, PGHOST / PGUSER / POSTGRES_PASSWORD…, export KEY=…, quotes, # comments, or a JSON object. Drop a .env file onto the box to load it.")
              : t("Also accepted: a connection string (DATABASE_URL=…, MONGODB_URI=…, REDIS_URL=…, JDBC or ADO.NET), MYSQL_* / MONGO_* / REDIS_* style keys, export KEY=…, quotes, # comments, or a JSON object. Drop a .env file onto the box to load it.")}
          </p>
          {notice && (
            <p key={notice.text} className={`flex animate-fade-in items-start gap-1.5 text-[12px] ${notice.kind === "error" ? "text-rose-300" : "text-emerald-300"}`}>
              {notice.kind === "error" ? <XCircleIcon className="mt-px" /> : <CheckCircleIcon className="mt-px" />}
              {notice.text}
            </p>
          )}
        </div>

        {/* Step 3: what was understood */}
        {!parsed.empty && (
          <div className="animate-fade-in space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[12.5px] font-medium text-muted">
                <span className="me-1.5 inline-flex h-5 w-5 items-center justify-center rounded-md bg-accent/15 text-[11px] font-bold text-accent-soft">3</span>
                {t("Detected")}
              </p>
              <span className="text-[11.5px] tabular-nums text-faint">{t("{found} of {total} keys found", { found: foundCount, total: envKeys.length })}</span>
            </div>
            {switchesEngine && !engineProblem && (
              <p className="flex items-start gap-2 rounded-lg border border-violet-500/30 bg-violet-500/[0.07] px-3 py-2 text-[12px] text-violet-100">
                <AlertIcon className="mt-0.5 shrink-0 text-violet-300" />
                {t("These are {engine} settings — the database type switches to {engine} for both sides.", { engine: detected.label })}
              </p>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
              {envKeys.map((key) => (
                <DetectedField key={key} name={key} value={parsed.values[key]} state={stateOf(key)} source={parsed.sources[key]} />
              ))}
            </div>
            {parsed.defaults.filter((key) => key !== "DB_PASSWORD").length > 0 && (
              <p className="text-[11.5px] text-amber-300/90">
                {t("Not in the text, a default is used: {keys}", {
                  keys: parsed.defaults
                    .filter((key) => key !== "DB_PASSWORD")
                    .map((key) => `${key} (${key === "DB_SSL" ? (parsed.values.DB_SSL ? t("On") : t("Off")) : parsed.values[key]})`)
                    .join(", "),
                })}
              </p>
            )}
            {parsed.ignored.length > 0 && (
              <p className="break-words text-[11.5px] text-faint">
                {t("Ignored (not database settings): {keys}", { keys: parsed.ignored.slice(0, 12).join(", ") + (parsed.ignored.length > 12 ? "…" : "") })}
              </p>
            )}
            {[...errors, ...warnings].map((problem, index) => (
              <p
                key={`${problem.text}-${index}`}
                className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-[12px] ${
                  problem.kind === "error" ? "border-rose-500/30 bg-rose-500/[0.06] text-rose-200" : "border-amber-500/30 bg-amber-500/[0.06] text-amber-200"
                }`}
              >
                <AlertIcon className="mt-0.5 shrink-0" /> {t(problem.text, problem.vars)}
              </p>
            ))}
            {engineProblem && (
              <p className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/[0.06] px-3 py-2 text-[12px] text-rose-200">
                <AlertIcon className="mt-0.5 shrink-0" /> {engineProblem}
              </p>
            )}
            {errors.length === 0 && !engineProblem && invalid && (
              <p className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/[0.06] px-3 py-2 text-[12px] text-rose-200">
                <AlertIcon className="mt-0.5 shrink-0" /> {invalid}
              </p>
            )}
            {switchesTarget && (
              <p className="flex items-start gap-2 rounded-lg border border-violet-500/30 bg-violet-500/[0.07] px-3 py-2 text-[12px] text-violet-100">
                <AlertIcon className="mt-0.5 shrink-0 text-violet-300" />
                {nextTarget === "remote"
                  ? t("This host is not this computer, so Restore TO will switch to \"Deployed database\".")
                  : t("This host is this computer, so Restore TO will switch to \"Local database\".")}
              </p>
            )}
            {ready && (
              <p className="flex animate-fade-in items-center gap-2 text-[12px] text-emerald-300">
                <CheckCircleIcon /> {t("Looks good — press Fill fields (or Ctrl+Enter).")}
              </p>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}
