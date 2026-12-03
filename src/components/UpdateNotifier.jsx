import { useEffect, useState } from "react";

import useAppUpdates from "../hooks/useAppUpdates.js";
import { useI18n } from "../i18n/I18nContext.jsx";
import { formatBytes } from "../utils/format.js";
import { AlertIcon, DownloadIcon, RefreshIcon, SparklesIcon, SpinnerIcon } from "./Icons.jsx";
import { ProgressBar } from "./ui.jsx";

const SNOOZE_KEY = "db-backup-local:update-snooze";
// After "Later", the full prompt comes back after this long (and on every start); a small reminder stays meanwhile.
const REMIND_AFTER_MS = 20 * 60_000;

const readSnooze = () => {
  try {
    return JSON.parse(localStorage.getItem(SNOOZE_KEY) || "null");
  } catch {
    return null;
  }
};

/**
 * "Update available" for both the desktop app (download → install → restart) and the website (reload).
 * Shown on every page, including sign-in. Choosing "Later" keeps a reminder on screen until the user updates.
 */
export default function UpdateNotifier() {
  const { t } = useI18n();
  const { kind, status, update } = useAppUpdates();
  const [snoozedUntil, setSnoozedUntil] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [notesOpen, setNotesOpen] = useState(false);

  const key = status.version || status.build || "";
  const busy = ["downloading", "downloaded", "installing"].includes(status.state);
  const visible = kind && key && (status.state === "available" || busy);

  // A snooze applies to one version only, and never survives an app restart (desktop: sessionless reminder).
  useEffect(() => {
    if (!key) return;
    const saved = readSnooze();
    setSnoozedUntil(saved?.key === key && saved.until > Date.now() && kind === "website" ? saved.until : 0);
  }, [key, kind]);

  // Re-check the snooze every half minute so the full prompt reappears on time.
  useEffect(() => {
    if (!visible || !snoozedUntil) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [visible, snoozedUntil]);

  if (!visible) return null;

  const snoozed = !busy && snoozedUntil > now;
  const later = () => {
    const until = Date.now() + REMIND_AFTER_MS;
    setSnoozedUntil(until);
    setNow(Date.now());
    try {
      localStorage.setItem(SNOOZE_KEY, JSON.stringify({ key, until }));
    } catch {
      /* storage unavailable */
    }
  };
  const updateNow = () => {
    setSnoozedUntil(0);
    void update();
  };

  // Small persistent reminder while snoozed.
  if (snoozed) {
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-3 z-40 flex justify-center px-3 sm:bottom-4">
        <div
          role="status"
          className="pointer-events-auto flex max-w-full animate-fade-up items-center gap-2.5 rounded-full border border-amber-500/35 bg-panel/95 py-1.5 pe-1.5 ps-3.5 text-[12.5px] text-amber-100 shadow-xl shadow-black/30 backdrop-blur"
        >
          <AlertIcon size={14} className="shrink-0 text-amber-400" />
          <span className="min-w-0 truncate">{t("Please update your app to continue using the latest features.")}</span>
          <button type="button" onClick={updateNow} className="btn-accent h-7 shrink-0 rounded-full px-3 text-[12px]">
            <RefreshIcon size={12} /> {t("Update Now")}
          </button>
        </div>
      </div>
    );
  }

  const desktop = kind === "desktop";
  const title =
    status.state === "installing"
      ? desktop
        ? t("Installing the update…")
        : t("Updating…")
      : status.state === "downloading" || status.state === "downloaded"
        ? t("Downloading the update…")
        : t("Update available");
  const description = desktop
    ? status.state === "installing"
      ? t("The app will restart by itself in a moment with version {version}.", { version: status.version })
      : status.currentVersion
        ? t("Version {version} is ready — you have {current}. It installs by itself and the app restarts; you stay signed in.", {
            version: status.version,
            current: status.currentVersion,
          })
        : t("Version {version} is ready. It installs by itself and the app restarts; you stay signed in.", { version: status.version })
    : t("A new version of the website has been released. Update to get the latest features and fixes.");

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center p-3 sm:inset-x-auto sm:end-4 sm:bottom-4 sm:justify-end sm:p-0">
      <section
        role="alertdialog"
        aria-live="polite"
        aria-label={title}
        className="pointer-events-auto w-full max-w-[400px] animate-sheet-in overflow-hidden rounded-2xl border border-line-strong bg-panel/95 shadow-2xl shadow-violet-950/50 backdrop-blur"
      >
        <div className="h-1 bg-linear-to-r from-violet-600 via-fuchsia-500 to-purple-500" />
        <div className="flex items-start gap-3 p-4">
          <span className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-violet-600 to-fuchsia-600 text-white shadow-lg shadow-violet-950/50">
            {busy ? <SpinnerIcon size={17} /> : <SparklesIcon size={17} />}
            {!busy && <span className="absolute -end-0.5 -top-0.5 h-2.5 w-2.5 animate-ping-slow rounded-full bg-fuchsia-400" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-semibold text-ink">{title}</p>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{description}</p>

            {(status.state === "downloading" || status.state === "downloaded") && (
              <div className="mt-3 space-y-1">
                <ProgressBar percent={status.percent || 0} size="sm" indeterminate={!status.percent} />
                <p className="flex justify-between text-[11px] tabular-nums text-faint">
                  <span>{status.percent || 0}%</span>
                  {status.total > 0 && (
                    <span>
                      {formatBytes(status.transferred)} / {formatBytes(status.total)}
                      {status.bytesPerSecond > 0 && ` · ${formatBytes(status.bytesPerSecond)}/s`}
                    </span>
                  )}
                </p>
              </div>
            )}

            {status.releaseNotes && !busy && (
              <div className="mt-2">
                <button type="button" onClick={() => setNotesOpen((open) => !open)} className="text-[11.5px] font-medium text-accent-soft hover:underline">
                  {notesOpen ? t("Hide what's new") : t("What's new")}
                </button>
                {notesOpen && (
                  <p className="mt-1 max-h-32 animate-fade-in overflow-y-auto whitespace-pre-line rounded-lg border border-line bg-field/60 p-2 text-[11.5px] text-muted">
                    {status.releaseNotes}
                  </p>
                )}
              </div>
            )}

            {status.error && (
              <p className="mt-2 flex items-start gap-1.5 text-[12px] text-rose-300">
                <AlertIcon size={12} className="mt-0.5 shrink-0" /> {t(status.error)}
              </p>
            )}

            {!busy && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={updateNow} className="btn-accent h-9 px-3.5 text-[12.5px]">
                  {desktop ? <DownloadIcon size={13} /> : <RefreshIcon size={13} />} {t("Update Now")}
                </button>
                <button type="button" onClick={later} className="btn-ghost h-9 px-3 text-[12.5px]">
                  {t("Later")}
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
