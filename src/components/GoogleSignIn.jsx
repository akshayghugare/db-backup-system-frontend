import { useCallback, useEffect, useRef, useState } from "react";

import { fetchConfig } from "../api/backup.js";
import { requestJson } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useI18n } from "../i18n/I18nContext.jsx";
import { useTheme } from "../theme/ThemeContext.jsx";
import { ExternalLinkIcon, SpinnerIcon } from "./Icons.jsx";
import { Alert } from "./ui.jsx";

const GIS_SRC = "https://accounts.google.com/gsi/client";
const DESKTOP_POLL_MS = 2000;
const DESKTOP_TIMEOUT_MS = 5 * 60_000;

/* ------------------------------------------------------------------ */
/* Shared helpers                                                       */
/* ------------------------------------------------------------------ */

let configPromise = null;
/** Google settings from /api/config: { enabled, client_id, desktop_signin_url? } (+ whether this is the desktop app). */
export const loadGoogleConfig = () => {
  configPromise ??= fetchConfig()
    .then((config) => ({ ...(config.google || { enabled: false }), desktop: Boolean(config.desktop_agent) }))
    .catch((error) => {
      configPromise = null;
      throw error;
    });
  return configPromise;
};

let scriptPromise = null;
const loadGis = () => {
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = GIS_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => (window.google?.accounts?.id ? resolve(window.google) : reject(new Error("Google sign-in did not load.")));
    script.onerror = () => {
      scriptPromise = null;
      script.remove();
      reject(new Error("Could not load Google sign-in. Check your connection or ad blocker, then reload."));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
};

// Google Identity Services is initialised once per page; the button currently on screen receives the result.
let initializedFor = null;
let activeHandler = null;
const initGis = (google, clientId) => {
  if (initializedFor === clientId) return;
  google.accounts.id.initialize({
    client_id: clientId,
    callback: (response) => activeHandler?.(response),
    ux_mode: "popup",
    auto_select: false,
    cancel_on_tap_outside: true,
    itp_support: true,
  });
  initializedFor = clientId;
};

const STATE_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;
export const isValidDesktopState = (state) => STATE_PATTERN.test(String(state || ""));

/** Short code shown both in the desktop app and in the browser, so the user can tell the two belong together. */
export const desktopCode = (state) => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < state.length; i += 1) {
    hash ^= state.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i += 1) code += alphabet[(hash >>> (i * 5)) & 31];
  return `${code.slice(0, 3)}-${code.slice(3)}`;
};

const randomState = () => {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

function GoogleLogo({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Website: Google's own button                                         */
/* ------------------------------------------------------------------ */

/** Google's official button. onCredential receives the ID token (verified on the server). */
export function GoogleButton({ clientId, text = "continue_with", onCredential, disabled = false }) {
  const { language } = useI18n();
  const { isLight } = useTheme();
  const holderRef = useRef(null);
  const handlerRef = useRef(onCredential);
  handlerRef.current = onCredential;
  const [state, setState] = useState({ loading: true, error: null });

  useEffect(() => {
    let cancelled = false;
    const handler = (response) => handlerRef.current?.(response.credential);
    activeHandler = handler;
    loadGis()
      .then((google) => {
        if (cancelled || !holderRef.current) return;
        initGis(google, clientId);
        holderRef.current.innerHTML = "";
        const width = Math.max(200, Math.min(400, Math.floor(holderRef.current.parentElement?.clientWidth || 320)));
        google.accounts.id.renderButton(holderRef.current, {
          type: "standard",
          theme: isLight ? "outline" : "filled_black",
          size: "large",
          shape: "pill",
          text,
          logo_alignment: "left",
          width,
          locale: language,
        });
        setState({ loading: false, error: null });
      })
      .catch((error) => !cancelled && setState({ loading: false, error: error.message }));
    return () => {
      cancelled = true;
      if (activeHandler === handler) activeHandler = null;
    };
  }, [clientId, text, isLight, language]);

  return (
    <div className="space-y-2">
      <div className={`relative flex min-h-[44px] justify-center transition-opacity ${disabled ? "pointer-events-none opacity-50" : ""}`}>
        <div ref={holderRef} className="flex justify-center" />
        {state.loading && <div className="skeleton absolute inset-0 rounded-full" aria-hidden />}
      </div>
      {state.error && <Alert tone="warning">{state.error}</Alert>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Desktop app: sign in in the browser, the app picks the session up    */
/* ------------------------------------------------------------------ */

function DesktopGoogleSignIn({ signinUrl, label, requireAdmin, onSignedIn }) {
  const { t } = useI18n();
  const { acceptSession } = useAuth();
  const [flow, setFlow] = useState(null); // { state, code, url, startedAt }
  const [error, setError] = useState(null);

  const start = () => {
    const state = randomState();
    const url = `${signinUrl}?state=${encodeURIComponent(state)}`;
    setError(null);
    setFlow({ state, code: desktopCode(state), url, startedAt: Date.now() });
    window.open(url, "_blank", "noopener"); // the desktop app opens this in the default browser
  };

  useEffect(() => {
    if (!flow) return undefined;
    let cancelled = false;
    let timer;
    const poll = async () => {
      if (Date.now() - flow.startedAt > DESKTOP_TIMEOUT_MS) {
        setFlow(null);
        setError(t("The Google sign-in timed out. Try again."));
        return;
      }
      try {
        const { data } = await requestJson("/api/auth/google/desktop/poll", { method: "POST", body: { state: flow.state }, auth: false });
        if (cancelled) return;
        if (data && !data.pending && data.token) {
          const user = acceptSession(data, { requireAdmin });
          onSignedIn?.(user, Boolean(data.created));
          return;
        }
      } catch (err) {
        if (cancelled) return;
        if (err.status !== 0 && err.status !== 503) {
          setFlow(null);
          setError(t(err.message));
          return;
        }
      }
      timer = window.setTimeout(poll, DESKTOP_POLL_MS);
    };
    timer = window.setTimeout(poll, DESKTOP_POLL_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [flow, acceptSession, requireAdmin, onSignedIn, t]);

  if (flow) {
    return (
      <div className="animate-scale-in space-y-3 rounded-2xl border border-violet-500/30 bg-violet-500/[0.06] p-4 text-center">
        <p className="flex items-center justify-center gap-2 text-[13px] font-semibold text-ink">
          <SpinnerIcon className="text-accent-soft" /> {t("Finish signing in with Google in your browser")}
        </p>
        <p className="text-[12px] text-muted">{t("The browser page must show this code:")}</p>
        <p className="font-mono text-[22px] font-bold tracking-[0.2em] text-accent-soft" dir="ltr">
          {flow.code}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" className="btn-ghost btn-sm" onClick={() => window.open(flow.url, "_blank", "noopener")}>
            <ExternalLinkIcon size={12} /> {t("Open the browser again")}
          </button>
          <button type="button" className="btn-ghost btn-sm" onClick={() => setFlow(null)}>
            {t("Cancel")}
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={start}
        className="inline-flex h-11 w-full items-center justify-center gap-3 rounded-full border border-line-strong bg-field px-4 text-[13.5px] font-semibold text-ink transition-all duration-200 hover:-translate-y-px hover:border-accent/50 hover:bg-accent/[0.06] active:translate-y-0"
      >
        <GoogleLogo /> {label}
        <ExternalLinkIcon size={12} className="text-faint" />
      </button>
      <p className="text-center text-[11px] text-faint">{t("Opens your browser to sign in with Google, then returns here.")}</p>
      {error && <Alert tone="error">{error}</Alert>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Section for the sign-in / sign-up pages                              */
/* ------------------------------------------------------------------ */

/**
 * "Continue with Google" + an "or" divider. Renders nothing when GOOGLE_CLIENT_ID is not set on the server.
 * mode: "login" | "register". onSignedIn(user, created) runs after the session is kept.
 */
export default function GoogleSignInSection({ mode = "login", requireAdmin = false, disabled = false, onSignedIn, onError }) {
  const { t } = useI18n();
  const { loginWithGoogle } = useAuth();
  const [google, setGoogle] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadGoogleConfig()
      .then((config) => !cancelled && setGoogle(config))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCredential = useCallback(
    async (credential) => {
      setBusy(true);
      onError?.(null);
      try {
        const { user, created } = await loginWithGoogle(credential, { requireAdmin });
        onSignedIn?.(user, created);
      } catch (error) {
        onError?.(t(error.message));
        setBusy(false);
      }
    },
    [loginWithGoogle, requireAdmin, onSignedIn, onError, t],
  );

  if (!google?.enabled || !google.client_id) return null;
  const label = mode === "register" ? t("Sign up with Google") : t("Continue with Google");

  return (
    <div className="animate-fade-in space-y-4">
      {google.desktop ? (
        google.desktop_signin_url ? (
          <DesktopGoogleSignIn signinUrl={google.desktop_signin_url} label={label} requireAdmin={requireAdmin} onSignedIn={onSignedIn} />
        ) : null
      ) : (
        <div className="relative">
          <GoogleButton clientId={google.client_id} text={mode === "register" ? "signup_with" : "continue_with"} onCredential={handleCredential} disabled={busy || disabled} />
          {busy && (
            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-panel/70 text-[12.5px] text-muted backdrop-blur-[1px]">
              <SpinnerIcon className="me-2 text-accent-soft" /> {t("Signing in…")}
            </span>
          )}
        </div>
      )}
      <div className="flex items-center gap-3 text-[10.5px] font-mono font-medium uppercase tracking-[0.14em] text-faint">
        <span className="h-px flex-1 bg-line" /> {mode === "register" ? t("or sign up with email") : t("or use your email")} <span className="h-px flex-1 bg-line" />
      </div>
    </div>
  );
}
