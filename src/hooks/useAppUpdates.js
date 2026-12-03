import { useCallback, useEffect, useRef, useState } from "react";

/* global __APP_BUILD_ID__ */
const CURRENT_BUILD = typeof __APP_BUILD_ID__ === "string" ? __APP_BUILD_ID__ : "dev";
const WEBSITE_CHECK_MS = 5 * 60_000;

const desktopApi = () => (typeof window !== "undefined" ? window.desktopUpdates : undefined);

/**
 * One source of truth for "is there a newer version?":
 *   - Desktop app: the app's updater (GitHub Releases) via window.desktopUpdates — "Update Now" downloads, installs and
 *     restarts the app.
 *   - Website: compares this page's build id with /version.json of the deployed site — "Update Now" reloads the page.
 *
 * Returns { kind: "desktop" | "website" | null, status, update(), check() }, where status.state is one of
 * idle | checking | up-to-date | available | downloading | downloaded | installing | error | unsupported.
 */
export default function useAppUpdates() {
  const api = desktopApi();
  const kind = api ? "desktop" : import.meta.env.PROD ? "website" : null;
  const [status, setStatus] = useState({ state: "idle" });
  const latestBuild = useRef(null);

  // Desktop: follow the updater in the main process.
  useEffect(() => {
    if (!api) return undefined;
    let alive = true;
    api
      .getStatus()
      .then((next) => alive && setStatus(next))
      .catch(() => undefined);
    const off = api.onStatus((next) => alive && setStatus(next));
    return () => {
      alive = false;
      off?.();
    };
  }, [api]);

  // Website: look for a newer deployment now and then, and whenever the tab comes back into view.
  const checkWebsite = useCallback(async () => {
    if (kind !== "website") return;
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json();
      if (!data?.build) return;
      latestBuild.current = data.build;
      setStatus(
        data.build !== CURRENT_BUILD
          ? { state: "available", version: null, build: data.build, currentBuild: CURRENT_BUILD, releaseDate: data.built_at }
          : { state: "up-to-date" }
      );
    } catch {
      /* offline — try again later */
    }
  }, [kind]);

  useEffect(() => {
    if (kind !== "website") return undefined;
    const first = window.setTimeout(() => void checkWebsite(), 15_000);
    const timer = window.setInterval(() => void checkWebsite(), WEBSITE_CHECK_MS);
    let last = Date.now();
    const onVisible = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 60_000) return;
      last = Date.now();
      void checkWebsite();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [kind, checkWebsite]);

  const update = useCallback(async () => {
    if (kind === "desktop") {
      setStatus((current) => ({ ...current, state: "downloading", percent: current.percent || 0, error: null }));
      const next = await api.download().catch((error) => ({ ...status, state: "available", error: error.message }));
      if (next) setStatus(next);
      return;
    }
    if (kind === "website") {
      setStatus((current) => ({ ...current, state: "installing" }));
      // A full reload fetches the new index.html (served with no-cache) and the new assets.
      window.location.reload();
    }
  }, [api, kind, status]);

  const check = useCallback(async () => {
    if (kind === "desktop") setStatus(await api.check());
    else await checkWebsite();
  }, [api, kind, checkWebsite]);

  return { kind, status, update, check };
}
