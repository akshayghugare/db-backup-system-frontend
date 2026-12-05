import { translate } from "../i18n/I18nContext.jsx";
import { DEFAULT_ENGINE } from "./engines.js";
import { parseConnectionUrl } from "./connectionString.js";

export { parseConnectionUrl };

export const RESTORE_HOSTS = ["localhost", "127.0.0.1"];
const HOST_PATTERN = /^[A-Za-z0-9._:-]+$/;
const NAME_PATTERN = /^[A-Za-z0-9_$-]+$/;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
const SQLITE_EXTENSIONS = /\.(db|sqlite|sqlite3|db3|s3db|sl3)$/i;

/**
 * What each engine accepts — the same rules as the server (db-backup-system-bakcend/src/engines/specs.js and
 * validation.js), so problems show up while typing instead of after pressing a button. The server checks again.
 */
export const ENGINE_RULES = {
  postgres: { port: 5432, user: "required", name: { pattern: NAME_PATTERN, max: 63, required: true } },
  mysql: { port: 3306, user: "required", name: { pattern: NAME_PATTERN, max: 64, required: true } },
  mariadb: { port: 3306, user: "required", name: { pattern: NAME_PATTERN, max: 64, required: true } },
  mongodb: { port: 27017, user: "optional", name: { pattern: /^[A-Za-z0-9_-]+$/, max: 63, required: true } },
  mssql: { port: 1433, user: "required", name: { pattern: NAME_PATTERN, max: 128, required: true } },
  sqlite: { port: 0, user: "none", name: { pattern: null, max: 128, required: false } },
  oracle: { port: 1521, user: "required", name: { pattern: /^[A-Za-z0-9_$#]+$/, max: 128, required: false } },
  cockroachdb: { port: 26257, user: "required", name: { pattern: NAME_PATTERN, max: 63, required: true } },
  redis: { port: 6379, user: "optional", name: { pattern: /^\d{1,5}$/, max: 5, required: false, fallback: "0" } },
};

const rulesOf = (engine) => ENGINE_RULES[engine] ?? ENGINE_RULES.postgres;
export const engineOf = (form) => form?.DB_ENGINE || DEFAULT_ENGINE;

export const EMPTY_FORM = {
  DB_ENGINE: DEFAULT_ENGINE,
  DB_HOST: "",
  DB_PORT: "5432",
  DB_USER: "",
  DB_PASSWORD: "",
  DB_NAME: "",
  DB_SSL: false,
  // Engine options (only sent for the engine that uses them)
  DB_FILE: "",
  DB_SERVICE: "",
  DB_INSTANCE: "",
  DB_AUTH_SOURCE: "",
  DB_REPLICA_SET: "",
  DB_SRV: false,
};

/** An empty form for an engine, with its default port. */
export const emptyForm = (engine = DEFAULT_ENGINE, overrides = {}) => {
  const port = rulesOf(engine).port;
  return { ...EMPTY_FORM, DB_ENGINE: engine, DB_PORT: port ? String(port) : "", ...overrides };
};

export const isRestoreHostAllowed = (host) => RESTORE_HOSTS.includes(String(host ?? "").trim().toLowerCase());

/** The host a form points at (a SQLite file is always on this computer). */
export const hostOf = (form) => (engineOf(form) === "sqlite" ? "localhost" : String(form.DB_HOST ?? "").trim());

const fileBase = (file) => String(file ?? "").trim().split(/[\\/]/).pop() ?? "";

/**
 * The name the server uses for the database being copied — what "Type … to confirm" must match:
 * SQLite: the file name · Oracle: the schema in upper case (default: the user's own) · Redis: the number (default 0).
 */
export const effectiveName = (form) => {
  const engine = engineOf(form);
  const name = String(form.DB_NAME ?? "").trim();
  if (engine === "sqlite") return fileBase(form.DB_FILE).slice(0, ENGINE_RULES.sqlite.name.max);
  if (engine === "oracle") return (name || String(form.DB_USER ?? "").trim()).toUpperCase();
  if (engine === "redis") return name || "0";
  return name;
};

/** "host:port", or the file for SQLite — for summaries. */
export const endpointOf = (form) => {
  const engine = engineOf(form);
  if (engine === "sqlite") return String(form.DB_FILE ?? "").trim();
  const host = String(form.DB_HOST ?? "").trim();
  if (!host) return "";
  if (engine === "mongodb" && form.DB_SRV) return `${host} (SRV)`;
  return `${host}:${form.DB_PORT}`;
};

const validateSqliteFile = (value, label) => {
  const file = String(value ?? "").trim();
  if (!file) return translate("{label}: choose the SQLite database file", { label });
  if (file.length > 1024 || CONTROL_CHARS.test(file)) return translate("{label}: the file path is not valid", { label });
  const windows = /^[A-Za-z]:[\\/]/.test(file);
  const posix = file.startsWith("/") && !file.startsWith("//");
  if (!windows && !posix) return translate("{label}: enter the full file path, e.g. C:\\data\\app.db or /home/me/app.db", { label });
  if (file.split(/[\\/]+/).some((segment) => segment === "..")) return translate("{label}: the file path cannot contain \"..\"", { label });
  if (!SQLITE_EXTENSIONS.test(file)) return translate("{label}: the file must end in .db, .sqlite, .sqlite3, .db3, .s3db or .sl3", { label });
  return null;
};

/**
 * null when the form can be sent, otherwise the (translated) problem.
 * options.requireName: false for database discovery, where the database is what is being picked.
 */
export const validateCredentials = (form, label, { requireName = true } = {}) => {
  const engine = engineOf(form);
  const rules = rulesOf(engine);
  if (engine === "sqlite") return validateSqliteFile(form.DB_FILE, label);

  const host = String(form.DB_HOST ?? "").trim();
  if (!host) return translate("{label}: enter the host", { label });
  if (host.length > 255 || !HOST_PATTERN.test(host)) {
    return engine === "postgres"
      ? translate("{label}: host must be a host name or IP only — no postgres://, port or path", { label })
      : translate("{label}: host must be a host name or IP only — no ://, port or path", { label });
  }
  const srv = engine === "mongodb" && form.DB_SRV === true;
  if (srv && !/^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+){2,}$/.test(host)) {
    return translate("{label}: with SRV the host must be the cluster's DNS name, e.g. cluster0.abcde.mongodb.net", { label });
  }
  // A named SQL Server instance is found through SQL Server Browser: the port is not used (and not shown).
  const namedInstance = engine === "mssql" && String(form.DB_INSTANCE ?? "").trim() !== "";
  if (!srv && !namedInstance) {
    const port = Number(form.DB_PORT);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return translate("{label}: port must be a number from 1 to 65535", { label });
  }

  if (engine === "oracle") {
    const service = String(form.DB_SERVICE ?? "").trim();
    if (!service) return translate("{label}: enter the Oracle service name (e.g. ORCLPDB1)", { label });
    if (!/^[A-Za-z0-9_.$#-]{1,128}$/.test(service)) return translate("{label}: the service name can only contain letters, digits, _, ., $, # and -", { label });
  }
  if (engine === "mssql" && String(form.DB_INSTANCE ?? "").trim() && !/^[A-Za-z0-9_$-]{1,16}$/.test(String(form.DB_INSTANCE).trim())) {
    return translate("{label}: the instance must be a name such as SQLEXPRESS", { label });
  }
  if (engine === "mongodb") {
    const authSource = String(form.DB_AUTH_SOURCE ?? "").trim();
    if (authSource && !/^[A-Za-z0-9_$-]{1,63}$/.test(authSource)) return translate("{label}: the authentication database must be a database name", { label });
    const replicaSet = String(form.DB_REPLICA_SET ?? "").trim();
    if (replicaSet && !/^[A-Za-z0-9_.-]{1,128}$/.test(replicaSet)) return translate("{label}: the replica set name is not valid", { label });
  }

  const name = String(form.DB_NAME ?? "").trim();
  if (!name && requireName && rules.name.required) return translate("{label}: enter the database name", { label });
  const effective = engine === "oracle" ? name.toUpperCase() : name;
  if (effective && (effective.length > rules.name.max || !rules.name.pattern.test(effective))) {
    if (engine === "redis") return translate("{label}: the database number must be 0, 1, 2 …", { label });
    if (engine === "oracle") return translate("{label}: the schema can only contain letters, digits, _, $ and #", { label });
    if (engine === "mongodb") return translate("{label}: database name can only contain letters, digits, _ and -", { label });
    return translate("{label}: database name can only contain letters, digits, _, $ and -", { label });
  }

  const user = String(form.DB_USER ?? "").trim();
  if (!user && rules.user === "required") return translate("{label}: enter the user name", { label });
  if (user.length > 128 || CONTROL_CHARS.test(user)) return translate("{label}: the user name is not valid", { label });
  return null;
};

/** The request body for a form: only the keys its engine uses (passwords are never stored by the browser). */
export const toPayload = (form) => {
  const engine = engineOf(form);
  if (engine === "sqlite") return { DB_ENGINE: engine, DB_FILE: String(form.DB_FILE ?? "").trim() };
  const payload = {
    DB_ENGINE: engine,
    DB_HOST: String(form.DB_HOST ?? "").trim(),
    DB_PORT: Number(form.DB_PORT) || rulesOf(engine).port,
    DB_USER: String(form.DB_USER ?? "").trim(),
    DB_PASSWORD: form.DB_PASSWORD ?? "",
    DB_NAME: String(form.DB_NAME ?? "").trim(),
    DB_SSL: form.DB_SSL === true,
  };
  if (engine === "mongodb") {
    payload.DB_SRV = form.DB_SRV === true;
    payload.DB_AUTH_SOURCE = String(form.DB_AUTH_SOURCE ?? "").trim();
    payload.DB_REPLICA_SET = String(form.DB_REPLICA_SET ?? "").trim();
  }
  if (engine === "mssql") payload.DB_INSTANCE = String(form.DB_INSTANCE ?? "").trim();
  if (engine === "oracle") payload.DB_SERVICE = String(form.DB_SERVICE ?? "").trim();
  return payload;
};

/** Saved / pasted values → form values (strings for inputs, booleans for toggles), keeping the engine. */
export const toFormValues = (values, fallbackEngine = DEFAULT_ENGINE) => {
  const engine = values.DB_ENGINE || fallbackEngine;
  const form = emptyForm(engine);
  for (const key of Object.keys(EMPTY_FORM)) {
    if (values[key] === undefined || values[key] === null) continue;
    form[key] = typeof EMPTY_FORM[key] === "boolean" ? values[key] === true : String(values[key]);
  }
  form.DB_ENGINE = engine;
  if (engine === "sqlite") form.DB_PORT = "";
  return form;
};

/** Whether two forms point at the same database (Backup FROM and Restore TO must differ). */
export const sameDatabase = (a, b) => {
  if (engineOf(a) !== engineOf(b)) return false;
  if (engineOf(a) === "sqlite") {
    const normal = (file) => String(file ?? "").trim().replace(/\\/g, "/").toLowerCase();
    return normal(a.DB_FILE) !== "" && normal(a.DB_FILE) === normal(b.DB_FILE);
  }
  const local = (value) => {
    const host = String(value ?? "").trim().toLowerCase();
    return ["localhost", "127.0.0.1", "::1"].includes(host) ? "localhost" : host;
  };
  const sameService = engineOf(a) !== "oracle" || String(a.DB_SERVICE ?? "").trim().toUpperCase() === String(b.DB_SERVICE ?? "").trim().toUpperCase();
  const sameInstance = engineOf(a) !== "mssql" || String(a.DB_INSTANCE ?? "").trim().toUpperCase() === String(b.DB_INSTANCE ?? "").trim().toUpperCase();
  return (
    local(a.DB_HOST) === local(b.DB_HOST) &&
    (engineOf(a) === "mongodb" && a.DB_SRV && b.DB_SRV ? true : Number(a.DB_PORT) === Number(b.DB_PORT)) &&
    sameService &&
    sameInstance &&
    effectiveName(a) !== "" &&
    effectiveName(a) === effectiveName(b)
  );
};

export const formatDuration = (ms) => {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  if (seconds < 60) return translate("{seconds}s", { seconds });
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return translate("{minutes}m {seconds}s", { minutes, seconds: String(seconds % 60).padStart(2, "0") });
  return translate("{hours}h {minutes}m", { hours: Math.floor(minutes / 60), minutes: String(minutes % 60).padStart(2, "0") });
};

export const formatBytes = (bytes) => {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let size = value / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size.toFixed(size >= 100 ? 0 : 1)} ${units[unit]}`;
};

export const formatNumber = (value) => Number(value || 0).toLocaleString("en-US");

export const tableId = (table) => JSON.stringify([table.schema, table.name]);
