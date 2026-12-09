import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { fetchConfig } from "../api/backup.js";
import { isDesktopApp } from "../config/desktop.js";
import { useT } from "../i18n/I18nContext.jsx";
import { ArrowRightIcon, DownloadIcon, LayersIcon, LockIcon, RefreshIcon, ShieldIcon, UploadIcon, ZapIcon } from "./Icons.jsx";
import OrbitalCore from "./OrbitalCore.jsx";
import TypedEngine from "./TypedEngine.jsx";
import PreferencesMenu from "./PreferencesMenu.jsx";
import { Alert, BrandMark } from "./ui.jsx";
import DesktopDownloadButton from "./DesktopDownload.jsx";

const FEATURES = [
  { icon: <LayersIcon size={16} />, title: "Complete copies", text: "Schemas, tables, keys, indexes, sequences and every row." },
  { icon: <ZapIcon size={16} />, title: "Selective restore", text: "Copy only the tables you need — relationships stay valid." },
  { icon: <ShieldIcon size={16} />, title: "Local-only safety", text: "Restores only go to localhost, in a single transaction." },
];

/** Source → local copy, drawn as the orbital core with two HUD tags. */
function FlowIllustration() {
  const t = useT();
  return (
    <OrbitalCore
      active
      height={230}
      left={{ icon: <UploadIcon size={15} />, title: t("Source"), tone: "violet" }}
      right={{ icon: <DownloadIcon size={15} />, title: t("Local copy"), tone: "ice" }}
    />
  );
}

/** Desktop app: tells the user when the DB Backup & Restore server cannot be reached (sign-in needs it). */
function ServerStatus() {
  const t = useT();
  const [status, setStatus] = useState(null);
  const [checking, setChecking] = useState(false);
  const check = () => {
    setChecking(true);
    fetchConfig()
      .then((config) => setStatus(config))
      .catch(() => setStatus({ server_reachable: false, server_message: t("The app's local service is not answering. Restart the app.") }))
      .finally(() => setChecking(false));
  };
  useEffect(() => {
    if (isDesktopApp()) check();
  }, []);
  if (!status || status.server_reachable !== false) return null;
  return (
    <Alert tone="warning" className="mb-4">
      <p className="font-semibold text-amber-100">{t("Can't reach the DB Backup & Restore server")}</p>
      <p className="mt-1 text-amber-200/90">{status.server_message}</p>
      {status.server_url && <p className="mt-1 break-all font-mono text-[11.5px] text-amber-200/70">{status.server_url}</p>}
      <button type="button" onClick={check} disabled={checking} className="btn-ghost btn-sm mt-2">
        <RefreshIcon size={13} /> {checking ? t("Checking…") : t("Try again")}
      </button>
    </Alert>
  );
}

export default function AuthLayout({ title, subtitle, children, footer }) {
  const t = useT();
  return (
    <div className="relative grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      {/* Top bar: back to the landing page (website only) + language & theme */}
      <div className="capsule absolute end-4 top-4 z-20 sm:end-6">
        {!isDesktopApp() && (
          <Link to="/" className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium text-muted transition-colors hover:bg-tint/10 hover:text-ink">
            <ArrowRightIcon size={13} className="rotate-180 rtl:rotate-0" /> {t("Home")}
          </Link>
        )}
        <PreferencesMenu />
      </div>
      {/* Brand panel: the orbital core */}
      <aside className="relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:p-12 2xl:p-16">
        <div className="relative flex animate-fade-up items-center gap-3">
          <BrandMark />
          <div className="leading-tight">
            <p className="text-[14px] font-mono font-medium uppercase tracking-[0.18em]">DB Backup &amp; Restore</p>
            <p className="mt-0.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-faint">{t("Local development tool")}</p>
          </div>
        </div>

        <div className="relative space-y-8">
          <div className="animate-fade-up [animation-delay:80ms]">
            <h2 className="text-[44px] font-extralight leading-[1.02] tracking-[-0.045em] 2xl:text-[56px]">
              {/* The database name types itself, cycling through every type the app copies (same as the landing page). */}
              {t("Copy any {engine} database")
                .split(/({engine})/)
                .map((part, index) => (part === "{engine}" ? <TypedEngine key={index} /> : <span key={index}>{part}</span>))}
              <br />
              <span className="gradient-text font-light">{t("to your machine, safely.")}</span>
            </h2>
            <p className="mt-4 max-w-lg text-[14.5px] leading-relaxed text-muted">
              {t("One click to mirror staging into your local database — with live progress for every step.")}
            </p>
          </div>
          <div className="max-w-xl animate-fade-up [animation-delay:160ms]">
            <FlowIllustration />
          </div>
          <ul className="stagger grid max-w-2xl grid-cols-3 gap-3">
            {FEATURES.map((feature) => (
              <li key={feature.title} className="panel p-4">
                <span className="win-ico mb-3">{feature.icon}</span>
                <span className="block text-[13.5px] font-medium">{t(feature.title)}</span>
                <span className="mt-1 block text-[12px] leading-relaxed text-faint">{t(feature.text)}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative flex items-center gap-1.5 font-mono text-[11px] text-faint">
          <LockIcon size={12} /> {t("Credentials you type are used for one run and never stored.")}
        </p>
      </aside>

      {/* Form */}
      <main className="flex items-center justify-center px-4 pb-10 pt-20 sm:px-8 lg:py-10">
        <div className="w-full max-w-[440px]">
          <div className="mb-8 flex flex-col items-center text-center lg:hidden">
            <BrandMark size="lg" />
            <h1 className="mt-4 text-lg font-semibold tracking-[0.12em]">DB Backup &amp; Restore</h1>
            <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-faint">{t("Local development tool")}</p>
          </div>
          <ServerStatus />
          <section className="panel panel-hi animate-scale-in overflow-hidden rounded-[28px]">
            <div className="hud-line bg-linear-to-r from-violet-600 via-fuchsia-500 to-purple-500" />
            <div className="px-8 pb-2 pt-8">
              <h2 className="text-[26px] font-light tracking-[-0.03em]">{title}</h2>
              {subtitle && <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{subtitle}</p>}
            </div>
            <div className="px-8 pb-8 pt-5">{children}</div>
          </section>
          {footer && <p className="mt-6 animate-fade-in text-center text-[13px] text-muted">{footer}</p>}
          <p className="mt-3 flex animate-fade-in items-center justify-center gap-1.5 text-[12.5px] text-faint">
            {t("Restoring into a local database?")} <DesktopDownloadButton variant="link" label={t("Get the desktop app")} />
          </p>
        </div>
      </main>
    </div>
  );
}

export function FormError({ message }) {
  if (!message) return null;
  return (
    <Alert key={message} tone="error" animation="animate-shake">
      {message}
    </Alert>
  );
}
