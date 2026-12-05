import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { deleteConnection, getConnectionCredentials, listConnections, renameConnection, saveConnection, updateConnection } from "../api/backup.js";
import { toPayload } from "../utils/format.js";

const REMEMBER_KEY = "db-backup-local:remember-connections";

const readRemember = () => {
  try {
    return localStorage.getItem(REMEMBER_KEY) !== "false";
  } catch {
    return true;
  }
};

const byRecent = (a, b) => String(b.last_used_at || b.created_at).localeCompare(String(a.last_used_at || a.created_at));

/**
 * One shared list of the user's saved connections for both panels (Backup FROM and Restore TO).
 * The list never contains passwords; reveal(id) asks the server for the full details when one is picked.
 */
export default function useSavedConnections() {
  const [state, setState] = useState({ items: [], loading: true, error: null, enabled: true, unavailable: false });
  const [remember, setRememberState] = useState(readRemember);
  const mounted = useRef(true);
  // Set on every mount: React StrictMode (development) mounts, unmounts and mounts again.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    setState((current) => ({ ...current, loading: true, error: null }));
    try {
      const data = await listConnections();
      if (mounted.current) setState({ items: data.items, loading: false, error: null, enabled: data.enabled !== false, unavailable: false });
    } catch (error) {
      if (!mounted.current) return;
      // An older server without this feature answers 404: hide it instead of showing an error.
      const unavailable = error.status === 404;
      setState((current) => ({ ...current, loading: false, error: unavailable ? null : error.message, unavailable }));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const upsert = (entry) =>
    setState((current) => ({ ...current, items: [entry, ...current.items.filter((item) => item.id !== entry.id)].sort(byRecent) }));

  const save = useCallback(async (form, side, label) => {
    const entry = await saveConnection({ credentials: toPayload(form), side, ...(label ? { label } : {}) });
    if (mounted.current) upsert(entry);
    return entry;
  }, []);

  const reveal = useCallback(async (id) => {
    const data = await getConnectionCredentials(id);
    if (mounted.current) {
      setState((current) => ({
        ...current,
        items: current.items
          .map((item) => (item.id === id ? { ...item, last_used_at: new Date().toISOString(), use_count: item.use_count + 1 } : item))
          .sort(byRecent),
      }));
    }
    return data;
  }, []);

  const rename = useCallback(async (id, label) => {
    const entry = await renameConnection(id, label);
    if (mounted.current) setState((current) => ({ ...current, items: current.items.map((item) => (item.id === id ? entry : item)) }));
    return entry;
  }, []);

  /** Edits the connection itself (an empty password keeps the saved one unless keepPassword is false). */
  const update = useCallback(async (id, form, { label, keepPassword = true } = {}) => {
    const entry = await updateConnection(id, { credentials: toPayload(form), label, keepPassword });
    if (mounted.current) setState((current) => ({ ...current, items: current.items.map((item) => (item.id === id ? entry : item)) }));
    return entry;
  }, []);

  const remove = useCallback(async (id) => {
    await deleteConnection(id);
    if (mounted.current) setState((current) => ({ ...current, items: current.items.filter((item) => item.id !== id) }));
  }, []);

  const setRemember = useCallback((value) => {
    setRememberState(value);
    try {
      localStorage.setItem(REMEMBER_KEY, value ? "true" : "false");
    } catch {
      /* storage unavailable */
    }
  }, []);

  /** After a run starts: remember both sides (quietly — a failure here must never affect the run). */
  const rememberRun = useCallback(
    async (from, to) => {
      if (!remember || state.unavailable || !state.enabled) return;
      await Promise.allSettled([save(from, "from"), save(to, "to")]);
    },
    [remember, save, state.enabled, state.unavailable],
  );

  return useMemo(
    () => ({ ...state, remember, setRemember, refresh, save, reveal, rename, update, remove, rememberRun }),
    [state, remember, setRemember, refresh, save, reveal, rename, update, remove, rememberRun],
  );
}
