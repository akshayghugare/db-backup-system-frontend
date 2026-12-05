/**
 * The database engines the UI knows how to show. What each one needs (port, user, options, availability) comes from
 * GET /api/config "engines" — the server is the source of truth; FALLBACK_ENGINES is only used until it answers
 * (or with an older server that predates multi-engine support, which only does PostgreSQL).
 *
 * The UI-only details (placeholders, URL schemes, the .env example) live here in UI_DETAILS.
 */

export const DEFAULT_ENGINE = "postgres";

const spec = (id, label, default_port, extra = {}) => ({
  id,
  label,
  default_port,
  user: "required",
  name_label: "database",
  name_required: true,
  options: [],
  objects: "tables",
  select: true,
  safety: "transaction",
  available: true,
  message: null,
  desktop_only: false,
  ...extra,
});

/** Only PostgreSQL until the server says otherwise (an older server only supports it). */
export const FALLBACK_ENGINES = [spec("postgres", "PostgreSQL", 5432)];

/** Placeholders and parsing hints per engine. */
export const UI_DETAILS = {
  postgres: { userExample: "postgres", urlExample: "postgresql://user:pass@host:5432/db", schemes: ["postgres", "postgresql"] },
  mysql: { userExample: "root", urlExample: "mysql://user:pass@host:3306/db", schemes: ["mysql", "mysql2"] },
  mariadb: { userExample: "root", urlExample: "mariadb://user:pass@host:3306/db", schemes: ["mariadb"] },
  mongodb: { userExample: "admin", urlExample: "mongodb+srv://user:pass@cluster0.abcde.mongodb.net/db", schemes: ["mongodb", "mongodb+srv"] },
  mssql: { userExample: "sa", urlExample: "sqlserver://user:pass@host:1433;databaseName=db", schemes: ["sqlserver", "mssql"] },
  sqlite: { userExample: "", urlExample: "sqlite:///C:/data/app.db", schemes: ["sqlite", "file"] },
  oracle: { userExample: "system", urlExample: "oracle://user:pass@host:1521/ORCLPDB1", schemes: ["oracle"] },
  cockroachdb: { userExample: "root", urlExample: "cockroachdb://user:pass@host:26257/db", schemes: ["cockroachdb", "cockroach"] },
  redis: { userExample: "default", urlExample: "redis://:pass@host:6379/0", schemes: ["redis", "rediss"] },
};

export const uiDetails = (id) => UI_DETAILS[id] ?? UI_DETAILS.postgres;

/** Finds an engine in the list (falls back to a PostgreSQL-like definition so the UI never breaks). */
export const findEngine = (engines, id) => engines.find((engine) => engine.id === id) ?? FALLBACK_ENGINES[0];

/** The singular / plural word for what is copied ("table" / "collection" / "key"). */
export const objectNoun = (engine, count = 2) => {
  const plural = engine?.objects || "tables";
  if (count === 1) return { tables: "table", collections: "collection", keys: "key" }[plural] ?? "table";
  return plural;
};

/** What happens to Restore TO if a run fails, shown above "Backup & Restore". */
export const SAFETY_TEXT = {
  transaction:
    "The copy runs in one transaction: if anything fails, Restore TO is left exactly as it was. An app using Restore TO may pause until the copy finishes.",
  staged:
    "The copy is built in temporary tables and swapped in at the end: if anything fails, the temporary copy is removed and Restore TO keeps its data.",
  none: "This database cannot undo schema changes: if a run fails or is cancelled, Restore TO may be left partly restored — run it again with Overwrite.",
};

/** The .env keys shown in the paste dialog for this engine (besides the common ones). */
export const envKeysFor = (engine) => {
  if (!engine) return ["DB_HOST", "DB_PORT", "DB_NAME", "DB_USER", "DB_PASSWORD", "DB_SSL"];
  if (engine.id === "sqlite") return ["DB_FILE"];
  const keys = ["DB_HOST", "DB_PORT", "DB_NAME"];
  if (engine.user !== "none") keys.push("DB_USER");
  keys.push("DB_PASSWORD", "DB_SSL", ...engine.options);
  return keys;
};

/** What a copy unit is called for an engine id (for jobs and history, which only carry the id). */
export const objectsOf = (id) => ({ mongodb: "collections", redis: "keys" })[id] ?? "tables";
