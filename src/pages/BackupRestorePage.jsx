import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";

import { fetchConfig, getActiveJob, getJob, listTables, startJob } from "../api/backup.js";
import { ACTIVATION_REASONS } from "../api/billing.js";
import CredentialsPanel from "../components/backup/CredentialsPanel.jsx";
import JobProgress, { TopProgress, jobPercent } from "../components/backup/JobProgress.jsx";
import { JobCompleted, JobFailed } from "../components/backup/JobResult.jsx";
import HistoryPanel from "../components/backup/HistoryPanel.jsx";
import ReviewModal from "../components/backup/ReviewModal.jsx";
import TablePicker, { requiredParents } from "../components/backup/TablePicker.jsx";
import { AlertIcon, BookmarkIcon, CheckIcon, DatabaseIcon, DownloadIcon, LockIcon, SpinnerIcon, UploadIcon } from "../components/Icons.jsx";
import AppLayout from "../components/layout/AppLayout.jsx";
import DesktopDownloadButton from "../components/DesktopDownload.jsx";
import PendingApproval from "../components/PendingApproval.jsx";
import { Alert, BrandLoader, Field, StepBadge, Toggle } from "../components/ui.jsx";
import UpgradeCard from "../components/billing/UpgradeCard.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useBilling } from "../context/BillingContext.jsx";
import useSavedConnections from "../hooks/useSavedConnections.js";
import { EMPTY_FORM, formatNumber, isRestoreHostAllowed, toPayload, validateCredentials } from "../utils/format.js";
import { translate, useT } from "../i18n/I18nContext.jsx";

const POLL_INTERVAL_MS = 1500;
const DEFAULT_NOT_LOCAL =
  "Restore to staging or remote databases is not allowed. You can only restore backups to the local development database (localhost).";
const isActive = (job) => job && (job.status === "PENDING" || job.status === "IN_PROGRESS");
const BASE_TITLE = "Database Backup & Restore";

/** Renders a translated sentence whose {slot} placeholders are replaced by React nodes. */
const withSlots = (text, slots) =>
  String(text)
    .split(/\{(\w+)\}/)
    .map((part, index) => (index % 2 === 1 ? <Fragment key={index}>{slots[part] ?? `{${part}}`}</Fragment> : part));

/** Translates a frontend validation message such as "Backup FROM: enter the host". */
const localizeProblem = (t, text) => {
  if (!text) return text;
  const match = /^(Backup FROM|Restore TO): ([\s\S]+)$/.exec(text);
  return match ? `${t(match[1])}: ${t(match[2])}` : t(text);
};

export default function BackupRestorePage() {
  const t = useT();
  const { isApproved, isAdmin } = useAuth();
  const { data: billing, loading, error } = useBilling();
  if (!isApproved) return <PendingApproval />;
  // Wait for the plan before showing the workspace, so a user who must activate never sees it flash.
  if (!isAdmin && !billing && loading && !error) return <BrandLoader label={t("Checking your plan")} />;
  // No plan chosen yet / key not activated on this device → the activation screen.
  if (!isAdmin && billing && billing.tier !== "admin" && ACTIVATION_REASONS.includes(billing.blocking_reason)) {
    return <Navigate to="/activate" replace />;
  }
  return <BackupRestoreWorkspace />;
}

function FlowEndpoint({ tone, label, name, host, note }) {
  const t = useT();
  const from = tone === "from";
  return (
    <div
      className={`relative min-w-0 flex-1 overflow-hidden rounded-2xl border p-4 transition-all duration-300 ${
        from ? "border-sky-500/25 bg-sky-500/[0.05]" : "border-fuchsia-500/25 bg-fuchsia-500/[0.05]"
      }`}
    >
      <div className="flex items-center gap-3">
        <span
          className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${
            from ? "bg-sky-500/15 text-sky-300 ring-sky-400/30" : "bg-fuchsia-500/15 text-fuchsia-300 ring-fuchsia-400/30"
          }`}
        >
          {from ? <UploadIcon size={18} /> : <DownloadIcon size={18} />}
        </span>
        <div className="min-w-0">
          <p className={`text-[10.5px] font-semibold uppercase tracking-[0.14em] ${from ? "text-sky-300" : "text-fuchsia-300"}`}>{label}</p>
          <p className={`truncate text-[15px] font-bold ${name ? "text-ink" : "text-faint"}`}>{name || t("Not set yet")}</p>
          <p className="truncate font-mono text-[11px] text-faint">{host || note}</p>
        </div>
      </div>
    </div>
  );
}

function FlowHero({ from, to, mode, selectedCount, running, percent, restoreTarget }) {
  const t = useT();
  const host = (form) => (form.DB_HOST.trim() ? `${form.DB_HOST.trim()}:${form.DB_PORT}` : "");
  return (
    <section className="panel relative mb-6 animate-fade-up overflow-hidden p-4 sm:p-5">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(600px_160px_at_50%_0%,rgb(139_92_246/0.12),transparent)]" />
      <div className="relative flex flex-col items-stretch gap-3 md:flex-row md:items-center">
        <FlowEndpoint tone="from" label={t("Backup FROM · read only")} name={from.DB_NAME.trim()} host={host(from)} note={t("Source database")} />

        <div className="flex shrink-0 flex-col items-center justify-center gap-1.5 px-2 md:w-52">
          <svg viewBox="0 0 200 16" className="hidden h-4 w-full md:block" preserveAspectRatio="none" aria-hidden>
            <defs>
              <linearGradient id="hero-flow" x1="0" x2="1">
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="50%" stopColor="#a78bfa" />
                <stop offset="100%" stopColor="#e879f9" />
              </linearGradient>
            </defs>
            <path d="M0 8 H200" stroke="var(--color-line)" strokeWidth="3" />
            <path
              d="M0 8 H200"
              stroke="url(#hero-flow)"
              strokeWidth="3"
              strokeDasharray="8 6"
              strokeLinecap="round"
              className={running ? "animate-flow" : ""}
              opacity={running ? 1 : 0.45}
            />
          </svg>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ring-1 ring-inset ${
              running ? "bg-violet-500/20 text-violet-100 ring-violet-400/40" : "bg-raised text-muted ring-line-strong"
            }`}
          >
            {running ? (
              <>
                <SpinnerIcon size={11} /> {t("Copying · {percent}%", { percent })}
              </>
            ) : mode === "SELECTED" ? (
              t(selectedCount === 1 ? "{count} selected table" : "{count} selected tables", { count: formatNumber(selectedCount) })
            ) : (
              t("Full copy")
            )}
          </span>
        </div>

        <FlowEndpoint
          tone="to"
          label={restoreTarget === "remote" ? t("Restore TO · deployed · gets replaced") : t("Restore TO · local · gets replaced")}
          name={to.DB_NAME.trim()}
          host={host(to)}
          note={restoreTarget === "remote" ? t("Deployed destination") : t("Local destination")}
        />
      </div>
    </section>
  );
}

function Checklist({ items }) {
  const t = useT();
  const doneCount = items.filter((item) => item.ok).length;
  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.14em] text-faint">
        <span>{t("Ready to run")}</span>
        <span className="tabular-nums text-accent-soft">
          {doneCount}/{items.length}
        </span>
      </div>
      <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-raised">
        <div
          className="h-full rounded-full bg-linear-to-r from-violet-500 to-fuchsia-500 transition-[width] duration-500 ease-out"
          style={{ width: `${(doneCount / items.length) * 100}%` }}
        />
      </div>
      <ul className="space-y-1.5">
        {items.map((item) => (
          <li key={item.label} className={`flex items-center gap-2.5 text-[12.5px] transition-colors ${item.ok ? "text-ink/90" : "text-faint"}`}>
            <span
              className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition-all duration-300 ${
                item.ok ? "scale-100 bg-emerald-500/20 text-emerald-300" : "scale-90 bg-raised ring-1 ring-line-strong"
              }`}
            >
              {item.ok && <CheckIcon size={11} />}
            </span>
            {t(item.label)}
          </li>
        ))}
      </ul>
    </div>
  );
}

function BackupRestoreWorkspace() {
  const t = useT();
  // Free plan / Premium (shown here; enforced by the server).
  const { data: plan, refresh: refreshPlan } = useBilling();
  const [upgradeReason, setUpgradeReason] = useState(null);
  const navigate = useNavigate();
  const outOfRuns = plan?.tier === "free" && plan.can_run === false && !ACTIVATION_REASONS.includes(plan.blocking_reason);
  const [from, setFrom] = useState({ ...EMPTY_FORM, DB_SSL: true });
  const [to, setTo] = useState({ ...EMPTY_FORM });
  const [overwrite, setOverwrite] = useState(false);
  const [confirmName, setConfirmName] = useState("");
  const [mode, setMode] = useState("FULL");
  const [tablesState, setTablesState] = useState({ loading: false, data: null, error: null });
  const [selected, setSelected] = useState(() => new Set());
  const [reviewing, setReviewing] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState(null);
  const [job, setJob] = useState(null);
  const [historyKey, setHistoryKey] = useState(0);
  const [busyBy, setBusyBy] = useState(null);
  const [connectionIssue, setConnectionIssue] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [notLocalMessage, setNotLocalMessage] = useState(DEFAULT_NOT_LOCAL);
  const [restoreUnavailable, setRestoreUnavailable] = useState(null);
  // Where Restore TO points: "local" (localhost) or "remote" (a deployed database such as staging / production).
  const [restoreTarget, setRestoreTarget] = useState("local");
  const [remoteAck, setRemoteAck] = useState(false);
  const pollRef = useRef(null);
  const statusRef = useRef(null);
  // The user's saved connections (shared by both panels) and the "remember" preference.
  const saved = useSavedConnections();

  const running = isActive(job);
  const locked = running || starting;
  const percent = job ? jobPercent(job) : 0;

  const refreshJobs = useCallback(() => setHistoryKey((key) => key + 1), []);

  useEffect(() => {
    fetchConfig()
      .then((config) => {
        setNotLocalMessage(config.restore_not_local_message);
        const local = config.restore_targets?.local ?? { available: config.restore_available !== false, message: config.restore_unavailable_message };
        setRestoreUnavailable(local.available === false ? local.message : null);
      })
      .catch(() => undefined);
    getActiveJob()
      .then((data) => {
        if (data.job) setJob(data.job);
        setBusyBy(data.busy && !data.job ? data.busy_by : null);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!running) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  useEffect(() => setRemoteAck(false), [restoreTarget, to.DB_HOST, to.DB_PORT, to.DB_NAME]);

  const changeTarget = (next) => {
    if (next === restoreTarget) return;
    setRestoreTarget(next);
    // Deployed databases almost always need SSL; a local one usually does not.
    setTo((current) => ({ ...current, DB_SSL: next === "remote" }));
  };

  // Show progress in the browser tab title while a copy runs.
  useEffect(() => {
    const base = t(BASE_TITLE);
    if (running) document.title = `${t("{percent}% · Copying…", { percent })} — ${base}`;
    else if (job?.status === "COMPLETED") document.title = `✓ ${t("Completed")} — ${base}`;
    else if (job?.status === "FAILED") document.title = `✕ ${t("Failed")} — ${base}`;
    else document.title = base;
  }, [running, percent, job?.status, t]);
  useEffect(() => () => void (document.title = translate(BASE_TITLE)), []);

  // Bring the live progress card into view when a run starts.
  useEffect(() => {
    if (job?.id && running) statusRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [job?.id]); // only when a new job appears, not on every poll

  useEffect(() => {
    if (!running || !job?.id) return undefined;
    let cancelled = false;
    const poll = async () => {
      try {
        const next = await getJob(job.id);
        if (cancelled) return;
        setConnectionIssue(false);
        setJob(next);
        if (!isActive(next)) {
          refreshJobs();
          if (next.status === "COMPLETED") {
            setFrom((prev) => ({ ...prev, DB_PASSWORD: "" }));
            setTo((prev) => ({ ...prev, DB_PASSWORD: "" }));
            setConfirmName("");
            setOverwrite(false);
            setRemoteAck(false);
          }
          return;
        }
      } catch (error) {
        if (cancelled) return;
        if (error.status === 401) return;
        setConnectionIssue(true);
      }
      pollRef.current = window.setTimeout(poll, POLL_INTERVAL_MS);
    };
    pollRef.current = window.setTimeout(poll, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(pollRef.current);
    };
  }, [running, job?.id, refreshJobs]);

  const changeFrom = (next) => {
    const sourceChanged = ["DB_HOST", "DB_PORT", "DB_NAME", "DB_USER", "DB_SSL"].some((key) => next[key] !== from[key]);
    setFrom(next);
    if (sourceChanged && tablesState.data) {
      setTablesState({ loading: false, data: null, error: null });
      setSelected(new Set());
    }
  };

  const sourceProblem = validateCredentials(from, "Backup FROM");

  const loadTables = async () => {
    if (sourceProblem) return;
    setTablesState((current) => ({ ...current, loading: true, error: null }));
    try {
      const data = await listTables(toPayload(from));
      setTablesState({ loading: false, data, error: null });
      const available = new Set(data.tables.map((table) => JSON.stringify([table.schema, table.name])));
      setSelected((current) => new Set([...current].filter((id) => available.has(id))));
    } catch (error) {
      setTablesState((current) => ({ ...current, loading: false, error: error.message }));
    }
  };

  const changeMode = (next) => {
    setMode(next);
    if (next === "SELECTED" && !tablesState.data && !tablesState.loading && !sourceProblem) void loadTables();
  };

  const required = useMemo(() => requiredParents(tablesState.data?.tables ?? [], selected), [tablesState.data, selected]);

  const destinationName = to.DB_NAME.trim();
  const REMOTE_IS_LOCAL = 'This host is this computer. Choose "Local database" for it, or enter the deployed server\'s host.';
  const hostWarning =
    to.DB_HOST.trim() === ""
      ? null
      : restoreTarget === "remote"
        ? isRestoreHostAllowed(to.DB_HOST)
          ? REMOTE_IS_LOCAL
          : null
        : isRestoreHostAllowed(to.DB_HOST)
          ? null
          : notLocalMessage;

  const problems = useMemo(() => {
    const sameHost = (a, b) => {
      const local = (value) => (["localhost", "127.0.0.1", "::1"].includes(value) ? "localhost" : value);
      return local(a.trim().toLowerCase()) === local(b.trim().toLowerCase());
    };
    const fromProblem = validateCredentials(from, "Backup FROM");
    const toProblem =
      validateCredentials(to, "Restore TO") ||
      (restoreTarget === "remote"
        ? isRestoreHostAllowed(to.DB_HOST)
          ? REMOTE_IS_LOCAL
          : null
        : !isRestoreHostAllowed(to.DB_HOST)
          ? notLocalMessage
          : restoreUnavailable);
    const sameProblem =
      sameHost(from.DB_HOST, to.DB_HOST) && Number(from.DB_PORT) === Number(to.DB_PORT) && from.DB_NAME.trim() === destinationName
        ? "Backup FROM and Restore TO are the same database — choose a different destination"
        : null;
    const tablesProblem =
      (mode === "SELECTED" && !tablesState.data ? "Load the table list and pick the tables to copy" : null) ||
      (mode === "SELECTED" && selected.size === 0 ? "Select at least one table, or choose All tables" : null);
    return { fromProblem, toProblem, sameProblem, tablesProblem };
  }, [from, to, destinationName, notLocalMessage, mode, tablesState.data, selected, restoreTarget, restoreUnavailable]);

  const formError = problems.fromProblem || problems.toProblem || problems.sameProblem || problems.tablesProblem;
  const confirmed = destinationName !== "" && confirmName.trim() === destinationName;
  const canStart = !formError && confirmed && (restoreTarget === "local" || remoteAck) && !locked && !busyBy && !outOfRuns;

  const checklist = [
    { label: "Source database details", ok: !problems.fromProblem },
    { label: restoreTarget === "remote" ? "Deployed destination details" : "Local destination details", ok: !problems.toProblem },
    { label: "Source and destination differ", ok: !problems.fromProblem && !problems.toProblem && !problems.sameProblem },
    { label: mode === "FULL" ? "Copy all tables" : "Tables selected", ok: !problems.tablesProblem },
    { label: "Destination name confirmed", ok: confirmed },
    ...(restoreTarget === "remote" ? [{ label: "Deployed restore confirmed", ok: remoteAck }] : []),
  ];

  const selectionSummary = `${t(selected.size === 1 ? "Data for {count} selected table" : "Data for {count} selected tables", {
    count: formatNumber(selected.size),
  })}${required.size > 0 ? ` + ${t("{count} required by relationships", { count: formatNumber(required.size) })}` : ""}. ${t(
    "Every other table is created empty.",
  )}`;

  const start = async () => {
    setReviewing(false);
    setStartError(null);
    setUpgradeReason(null);
    setStarting(true);
    try {
      const created = await startJob({
        from: toPayload(from),
        to: toPayload(to),
        overwrite_destination: overwrite,
        restore_target: restoreTarget,
        confirm_remote_restore: restoreTarget === "remote" && remoteAck,
        confirm_destination_name: confirmName.trim(),
        mode,
        selected_tables:
          mode === "SELECTED"
            ? [...selected].map((id) => {
                const [schema, name] = JSON.parse(id);
                return { schema, name };
              })
            : undefined,
      });
      setNow(Date.now());
      setJob(created);
      refreshJobs();
      // Remember both connections for next time (encrypted, only for this account) — never blocks or fails the run.
      void saved.rememberRun(from, to);
    } catch (error) {
      if (ACTIVATION_REASONS.includes(error.code)) {
        await Promise.resolve(refreshPlan?.()).catch(() => undefined);
        navigate("/activate", { replace: true });
        return;
      }
      setStartError(error.message);
      if (error.code === "FREE_LIMIT_REACHED" || error.code === "PREMIUM_FEATURE") {
        setUpgradeReason({ reason: error.code === "FREE_LIMIT_REACHED" ? "limit" : "feature", featureLabel: /^"(.+?)"/.exec(error.message)?.[1] });
        refreshPlan?.().catch(() => undefined);
      }
      if (error.status === 409) {
        getActiveJob()
          .then((data) => {
            if (data.job) setJob(data.job);
            setBusyBy(data.busy && !data.job ? data.busy_by : null);
          })
          .catch(() => undefined);
      }
    } finally {
      setStarting(false);
    }
  };

  // A finished operation changes the free-operations counter.
  const jobStatus = job?.status;
  useEffect(() => {
    if (jobStatus === "COMPLETED" || jobStatus === "FAILED") refreshPlan?.().catch(() => undefined);
  }, [jobStatus, refreshPlan]);

  const showStatus = Boolean(job) && (running || job.status === "FAILED" || (job.status === "COMPLETED" && Boolean(job.result?.steps)));
  const toLabel = destinationName || t("Restore TO");
  const warning = formError || (confirmName.trim() !== "" && !confirmed ? t('The name does not match "{name}"', { name: destinationName }) : null);

  return (
    <AppLayout
      title={t("Backup & Restore")}
      subtitle={
        <>
          {t(
            "Make a complete copy of one PostgreSQL database inside another — structure, tables, relationships, indexes, constraints, sequences and every record. It only runs when you press the button. Connection details are only saved to your account if you choose to remember them — passwords are stored encrypted.",
          )}
        </>
      }
      busy={starting}
    >
      {running && <TopProgress percent={percent} />}

      {restoreUnavailable && restoreTarget === "local" && (
        <Alert tone="warning" className="mb-6">
          <p className="font-semibold text-amber-100">{t("Restore TO your local database is not possible from this server")}</p>
          <p className="mt-1 text-amber-200/90">{t(restoreUnavailable)}</p>
          <p className="mt-2 text-amber-200/90">
            {withSlots(t("Use the {app} for local restores — the same app with the same account and history, running on your computer."), {
              app: <strong>{t("desktop app")}</strong>,
            })}
          </p>
          <DesktopDownloadButton variant="primary" label={t("Download desktop app")} className="mt-3" />
        </Alert>
      )}

      <FlowHero from={from} to={to} mode={mode} selectedCount={selected.size} running={running} percent={percent} restoreTarget={restoreTarget} />

      {showStatus && (
        <div ref={statusRef} className="mb-6 scroll-mt-24">
          {running && <JobProgress job={job} now={now} connectionIssue={connectionIssue} />}
          {job.status === "FAILED" && <JobFailed job={job} />}
          {job.status === "COMPLETED" && <JobCompleted job={job} />}
          {job.status === "COMPLETED" && plan?.tier === "free" && plan.free_uses?.left > 0 && plan.free_uses.left <= 1 && (
            <UpgradeCard reason="reminder" compact className="mt-4" />
          )}
        </div>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="@container min-w-0 space-y-6">
          <div className="grid items-stretch gap-6 @3xl:grid-cols-2">
            <CredentialsPanel side="from" form={from} onChange={changeFrom} disabled={locked} restoreNotLocalMessage={notLocalMessage} saved={saved} />
            <CredentialsPanel
              side="to"
              form={to}
              onChange={setTo}
              disabled={locked}
              hostWarning={hostWarning}
              restoreNotLocalMessage={notLocalMessage}
              target={restoreTarget}
              onTargetChange={changeTarget}
              localUnavailableMessage={restoreUnavailable}
              saved={saved}
            />
          </div>

          <TablePicker
            mode={mode}
            onModeChange={changeMode}
            tablesState={tablesState}
            onLoadTables={loadTables}
            selected={selected}
            onSelectedChange={setSelected}
            disabled={locked}
            sourceProblem={sourceProblem}
          />
        </div>

        <aside className="space-y-6 xl:sticky xl:top-24">
          <section className="panel animate-fade-up overflow-hidden ring-1 ring-rose-500/15" aria-label={t("Confirm and run")}>
            <div className="h-1 bg-linear-to-r from-rose-500 via-fuchsia-500 to-violet-500" />
            <div className="border-b border-line px-5 py-4">
              <h2 className="flex items-center gap-3 text-[15px] font-semibold">
                <StepBadge done={canStart}>4</StepBadge>
                {t("Confirm and run")}
              </h2>
              <p className="mt-2 text-[12px] leading-relaxed text-muted">
                {t(
                  "The copy runs in one transaction: if anything fails, Restore TO is left exactly as it was. An app using Restore TO may pause until the copy finishes.",
                )}
              </p>
            </div>

            <div className="space-y-4 p-5">
              <Checklist items={checklist} />

              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-[12.5px] transition-all ${
                  overwrite ? "border-rose-500/40 bg-rose-500/[0.07]" : "border-line bg-field/40 hover:border-line-strong"
                } ${locked ? "cursor-not-allowed opacity-60" : ""}`}
              >
                <input
                  type="checkbox"
                  checked={overwrite}
                  onChange={(e) => setOverwrite(e.target.checked)}
                  disabled={locked}
                  className="mt-0.5 h-4 w-4 accent-rose-500"
                />
                <span>
                  <span className={`block font-medium ${overwrite ? "text-rose-200" : "text-ink"}`}>
                    {t("Overwrite the destination")}
                  </span>
                  <span className="mt-0.5 block text-[11.5px] leading-relaxed text-faint">
                    {withSlots(
                      t(
                        "Delete everything already in {name} and replace it. Leave unticked for a new, empty database — if it is not empty, the run stops and nothing is changed.",
                      ),
                      { name: <strong className="text-muted">{toLabel}</strong> },
                    )}
                  </span>
                </span>
              </label>

              <Field
                label={destinationName ? t('Type "{name}" to confirm', { name: destinationName }) : t("Type the Restore TO name to confirm")}
                tech="confirm_destination_name"
              >
                <span className="relative block">
                  <LockIcon className={`pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 ${confirmed ? "text-emerald-400" : "text-faint"}`} />
                  <input
                    type="text"
                    value={confirmName}
                    onChange={(e) => setConfirmName(e.target.value)}
                    placeholder={destinationName || t("Enter the Restore TO database name first")}
                    autoComplete="off"
                    spellCheck={false}
                    className={`field ps-9 ${confirmed ? "border-emerald-500/50 focus:border-emerald-500 focus:ring-emerald-500/15" : ""}`}
                    disabled={locked || !destinationName}
                  />
                </span>
              </Field>

              {restoreTarget === "remote" && (
                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-[12.5px] transition-all ${
                    remoteAck ? "border-rose-500/50 bg-rose-500/[0.10]" : "border-rose-500/30 bg-rose-500/[0.05] hover:border-rose-500/45"
                  } ${locked ? "cursor-not-allowed opacity-60" : ""}`}
                >
                  <input
                    type="checkbox"
                    checked={remoteAck}
                    onChange={(e) => setRemoteAck(e.target.checked)}
                    disabled={locked || !destinationName}
                    className="mt-0.5 h-4 w-4 accent-rose-500"
                  />
                  <span>
                    <span className="block font-semibold text-rose-200">{t("This is a deployed database")}</span>
                    <span className="mt-0.5 block text-[11.5px] leading-relaxed text-rose-200/70">
                      {withSlots(
                        to.DB_HOST.trim()
                          ? t("I understand this replaces the data in {name} on {host} — everyone using it will see the copied data.")
                          : t("I understand this replaces the data in {name} — everyone using it will see the copied data."),
                        {
                          name: <strong className="text-rose-100">{toLabel}</strong>,
                          host: <strong className="text-rose-100">{to.DB_HOST.trim()}</strong>,
                        },
                      )}
                    </span>
                  </span>
                </label>
              )}

              {!saved.unavailable && saved.enabled && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-field/40 px-3 py-2.5">
                  <span className="flex min-w-0 items-start gap-2.5">
                    <BookmarkIcon size={14} className="mt-0.5 text-accent-soft" />
                    <span className="min-w-0">
                      <span className="block text-[12.5px] font-medium text-ink">{t("Remember these connections")}</span>
                      <span className="block text-[11px] leading-snug text-faint">
                        {t("Saved to your account (password encrypted) so you can pick them next time — on the website and in the desktop app.")}
                      </span>
                    </span>
                  </span>
                  <Toggle checked={saved.remember} onChange={saved.setRemember} disabled={locked} label={t("Remember these connections")} />
                </div>
              )}

              {warning && !running && (
                <p key={warning} className="flex animate-fade-in items-start gap-2 text-[12px] text-amber-300">
                  <AlertIcon size={13} className="mt-px shrink-0" /> {localizeProblem(t, warning)}
                </p>
              )}
              {busyBy && !running && (
                <Alert tone="warning">{t("A backup & restore started by {name} is running. Wait for it to finish.", { name: busyBy })}</Alert>
              )}
              {startError && !upgradeReason && <Alert tone="error">{startError}</Alert>}
              {!running && (outOfRuns ? <UpgradeCard reason="limit" /> : upgradeReason && <UpgradeCard reason={upgradeReason.reason} featureLabel={upgradeReason.featureLabel} />)}

              <button type="button" onClick={() => setReviewing(true)} disabled={!canStart} className="btn-accent h-12 w-full text-[14px]">
                {locked ? <SpinnerIcon size={16} /> : <DatabaseIcon size={16} />}
                {starting
                  ? t("Starting…")
                  : running
                    ? t("Running… {percent}%", { percent })
                    : restoreTarget === "remote"
                      ? t("Backup & Restore to deployed DB")
                      : t("Backup & Restore")}
              </button>
              {plan?.tier === "free" && !outOfRuns && (
                <p className="text-center text-[11.5px] text-faint">
                  <strong className="text-muted">
                    {t(plan.free_uses.total === 1 ? "{left} of {total} free operation left" : "{left} of {total} free operations left", {
                      left: plan.free_uses.left,
                      total: plan.free_uses.total,
                    })}
                  </strong>{" "}
                  · {t("failed operations don't count")} ·{" "}
                  <Link to="/billing" className="font-medium text-accent-soft hover:text-violet-200 hover:underline">
                    {t("See plans")}
                  </Link>
                </p>
              )}
            </div>
          </section>
        </aside>
      </div>

      <div className="mt-6">
        <HistoryPanel refreshKey={historyKey} />
      </div>

      {reviewing && (
        <ReviewModal
          from={from}
          to={to}
          overwrite={overwrite}
          restoreTarget={restoreTarget}
          mode={mode}
          selectionSummary={selectionSummary}
          onCancel={() => setReviewing(false)}
          onConfirm={() => void start()}
        />
      )}
    </AppLayout>
  );
}
