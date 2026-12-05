import { requestJson } from "./client.js";

export const fetchConfig = async () => (await requestJson("/api/config", { auth: false })).data;

/** target ("local" | "remote") only matters for side "to" — where Restore TO points. */
export const testConnection = async (side, credentials, target = "local") =>
  (await requestJson("/api/test-connection", { method: "POST", body: { side, credentials, restore_target: target } })).data;

/** The databases on a server (Oracle: schemas, Redis: numbered databases) — DB_NAME is not needed. */
export const listDatabases = async (side, credentials, target = "local") =>
  (await requestJson("/api/databases", { method: "POST", body: { side, credentials, restore_target: target } })).data;

export const listTables = async (credentials) =>
  (await requestJson("/api/tables", { method: "POST", body: { credentials } })).data;

export const startJob = async (body) => (await requestJson("/api/jobs", { method: "POST", body })).data;

export const getJob = async (id) => (await requestJson(`/api/jobs/${encodeURIComponent(id)}`)).data;

/** Stops a running copy at the next safe point (what that leaves in Restore TO depends on the database type). */
export const cancelJob = async (id) => (await requestJson(`/api/jobs/${encodeURIComponent(id)}/cancel`, { method: "POST" })).data;

export const getActiveJob = async () => (await requestJson("/api/jobs/active")).data;

/**
 * Regular users always get only their own runs (enforced by the server, whatever scope is sent).
 * Admins: scope "all" (everyone) or "mine", and optionally userId to see one user's runs.
 */
export const listHistory = async ({ scope, status = "", engine = "", search = "", userId = "", limit = 10, offset = 0 } = {}) => {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (scope) params.set("scope", scope);
  if (status) params.set("status", status);
  if (userId) params.set("user_id", userId);
  if (engine) params.set("engine", engine);
  if (search.trim()) params.set("search", search.trim());
  return (await requestJson(`/api/history?${params}`)).data;
};

// Saved connections (connection history). Stored on the server for the signed-in user only; passwords are encrypted
// there and only returned by getConnectionCredentials, when the user picks a connection.
export const listConnections = async () => (await requestJson("/api/connections")).data;

/** body: { credentials, side?: "from" | "to", label?, save_password? } */
export const saveConnection = async (body) => (await requestJson("/api/connections", { method: "POST", body })).data;

export const getConnectionCredentials = async (id) => (await requestJson(`/api/connections/${encodeURIComponent(id)}/credentials`)).data;

export const renameConnection = async (id, label) =>
  (await requestJson(`/api/connections/${encodeURIComponent(id)}`, { method: "PUT", body: { label } })).data;

/** Edits a saved connection. keep_password (default true): keep the saved password when credentials has none. */
export const updateConnection = async (id, { credentials, label, keepPassword = true }) =>
  (await requestJson(`/api/connections/${encodeURIComponent(id)}`, { method: "PUT", body: { credentials, label, keep_password: keepPassword } })).data;

export const deleteConnection = async (id) => requestJson(`/api/connections/${encodeURIComponent(id)}`, { method: "DELETE" });
