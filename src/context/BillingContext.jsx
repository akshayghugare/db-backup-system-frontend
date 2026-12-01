import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import { getBillingMe } from "../api/billing.js";
import { useAuth } from "./AuthContext.jsx";

const BillingContext = createContext(null);

const FALLBACK = { data: null, loading: false, error: null, refresh: async () => null };

/** Loads GET /api/billing/me for signed-in, approved users; data is null otherwise. */
export function BillingProvider({ children }) {
  const { user, isAuthenticated, isApproved } = useAuth();
  const userId = user?.id ?? null;
  const enabled = Boolean(isAuthenticated && isApproved && userId != null);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState(null);
  // Every request gets a ticket; only the newest one may write state (sign-out / user switch / overlapping refreshes).
  const ticketRef = useRef(0);

  const refresh = useCallback(async () => {
    const ticket = ++ticketRef.current;
    if (!enabled) {
      setData(null);
      setError(null);
      setLoading(false);
      return null;
    }
    setLoading(true);
    try {
      const next = await getBillingMe();
      if (ticket === ticketRef.current) {
        setData(next);
        setError(null);
      }
      return next;
    } catch (err) {
      if (ticket === ticketRef.current) setError(err);
      throw err;
    } finally {
      if (ticket === ticketRef.current) setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    // New user (or signed out / no longer approved): drop the previous user's data before loading.
    setData(null);
    setError(null);
    refresh().catch(() => undefined);
    return () => {
      ticketRef.current += 1; // ignore any response still in flight for the previous user
    };
  }, [refresh, userId]);

  // Website and desktop app share one account: re-check when the window comes back into focus, so a purchase,
  // plan change or admin change made on the other side shows up here without reloading.
  useEffect(() => {
    if (!enabled) return undefined;
    let last = Date.now();
    const onFocus = () => {
      if (document.visibilityState === "hidden" || Date.now() - last < 5_000) return;
      last = Date.now();
      refresh().catch(() => undefined);
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [enabled, refresh]);

  const value = useMemo(() => ({ data, loading, error, refresh }), [data, loading, error, refresh]);
  return <BillingContext.Provider value={value}>{children}</BillingContext.Provider>;
}

/** `{ data, loading, error, refresh }` — safe to call outside the provider (returns empty values). */
export const useBilling = () => useContext(BillingContext) ?? FALLBACK;
