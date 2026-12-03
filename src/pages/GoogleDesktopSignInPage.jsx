import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { requestJson } from "../api/client.js";
import AuthLayout from "../components/AuthLayout.jsx";
import { GoogleButton, desktopCode, isValidDesktopState, loadGoogleConfig } from "../components/GoogleSignIn.jsx";
import { AlertIcon, CheckCircleIcon, MonitorIcon, SpinnerIcon } from "../components/Icons.jsx";
import { Alert } from "../components/ui.jsx";
import { useT } from "../i18n/I18nContext.jsx";

/**
 * Opened in the normal browser by the desktop app's "Continue with Google" (Google blocks its sign-in inside app
 * windows). Signs in with Google here and hands the session to the app; this browser does not get signed in.
 */
export default function GoogleDesktopSignInPage() {
  const t = useT();
  const [params] = useSearchParams();
  const state = params.get("state") || "";
  const valid = isValidDesktopState(state);
  const [google, setGoogle] = useState(null);
  const [configError, setConfigError] = useState(null);
  const [phase, setPhase] = useState({ kind: "idle" }); // idle | busy | done | error

  useEffect(() => {
    loadGoogleConfig()
      .then(setGoogle)
      .catch((error) => setConfigError(error.message));
  }, []);

  const complete = async (credential) => {
    setPhase({ kind: "busy" });
    try {
      const { data } = await requestJson("/api/auth/google/desktop/complete", { method: "POST", body: { state, credential }, auth: false });
      setPhase({ kind: "done", user: data.user, created: data.created });
    } catch (error) {
      setPhase({ kind: "error", message: t(error.message) });
    }
  };

  return (
    <AuthLayout title={t("Sign in to the desktop app")} subtitle={t("Sign in with Google here — the DB Backup & Restore desktop app on this computer then signs you in.")}>
      <div className="space-y-4">
        {!valid ? (
          <Alert tone="error">{t("This sign-in link is not valid. Start again from the desktop app.")}</Alert>
        ) : phase.kind === "done" ? (
          <div className="animate-scale-in space-y-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.07] p-5 text-center">
            <CheckCircleIcon size={28} className="mx-auto text-emerald-400" />
            <p className="text-[15px] font-semibold text-ink">{t("You're signed in to the desktop app")}</p>
            <p className="text-[12.5px] text-muted">
              {phase.user.email}
              {phase.created ? ` · ${t("new account created")}` : ""}
            </p>
            <p className="text-[12.5px] text-muted">{t("You can close this tab and go back to the app.")}</p>
          </div>
        ) : (
          <>
            <div className="rounded-2xl border border-violet-500/30 bg-violet-500/[0.06] p-4 text-center">
              <p className="flex items-center justify-center gap-1.5 text-[12px] text-muted">
                <MonitorIcon size={13} /> {t("Code shown in your desktop app")}
              </p>
              <p className="mt-1 font-mono text-[24px] font-bold tracking-[0.2em] text-accent-soft" dir="ltr">
                {desktopCode(state)}
              </p>
            </div>
            <p className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] px-3 py-2.5 text-[12px] leading-relaxed text-amber-200">
              <AlertIcon className="mt-0.5 shrink-0 text-amber-400" />
              {t("Only continue if the desktop app on your computer shows this same code. If you did not just press \"Continue with Google\" in the app, close this page.")}
            </p>
            {configError && <Alert tone="error">{configError}</Alert>}
            {google && !google.enabled && <Alert tone="warning">{t("Google sign-in is not set up on this server.")}</Alert>}
            {google?.enabled && google.client_id && (
              <div className="relative">
                <GoogleButton clientId={google.client_id} onCredential={complete} disabled={phase.kind === "busy"} />
                {phase.kind === "busy" && (
                  <span className="absolute inset-0 flex items-center justify-center rounded-full bg-panel/70 text-[12.5px] text-muted">
                    <SpinnerIcon className="me-2 text-accent-soft" /> {t("Signing in…")}
                  </span>
                )}
              </div>
            )}
            {phase.kind === "error" && <Alert tone="error">{phase.message}</Alert>}
          </>
        )}
      </div>
    </AuthLayout>
  );
}
