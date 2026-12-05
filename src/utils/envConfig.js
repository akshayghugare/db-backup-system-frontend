/**
 * Parses pasted database settings (".env" style, like Render's "Add from .env") into the credential form.
 *
 *   DB_HOST=staging-db.example.com
 *   DB_PORT=5432
 *   DB_NAME=mydb
 *   DB_USER=postgres
 *   DB_PASSWORD="p@ss # not a comment"
 *   DB_SSL=true
 *
 * Also understood: `export KEY=…`, quotes ('…', "…" with \n escapes, `…`), # comments, blank lines, Windows line
 * endings, a JSON object, connection strings for every supported database (DATABASE_URL=…, MONGODB_URI=…,
 * REDIS_URL=…, a bare mysql:// line, an ADO.NET "Server=…;Database=…" line…), and the usual aliases (PGHOST,
 * MYSQL_USER, MONGO_INITDB_ROOT_PASSWORD, DB_CONNECTION=pgsql …). The database type is detected from them.
 * Everything runs in the browser; nothing is sent anywhere.
 */

import { looksLikeConnectionString, parseConnectionString } from "./connectionString.js";
import { DEFAULT_ENGINE } from "./engines.js";
import { ENGINE_RULES } from "./format.js";

/** The keys the form has (DB_ENGINE is detected, not a field). */
export const ENV_KEYS = ["DB_HOST", "DB_PORT", "DB_NAME", "DB_USER", "DB_PASSWORD", "DB_SSL"];
export const OPTION_KEYS = ["DB_FILE", "DB_SERVICE", "DB_INSTANCE", "DB_AUTH_SOURCE", "DB_REPLICA_SET", "DB_SRV"];
const BOOLEAN_KEYS = new Set(["DB_SSL", "DB_SRV"]);

// Most specific first: when several aliases are present, the earlier one wins.
const ALIASES = {
  DB_ENGINE: ["DB_ENGINE", "DB_TYPE", "DB_CONNECTION", "DB_DIALECT", "DB_CLIENT", "DB_DRIVER", "DATABASE_TYPE", "DATABASE_ENGINE", "TYPEORM_CONNECTION"],
  DB_HOST: [
    "DB_HOST", "DB_HOSTNAME", "DB_SERVER", "PGHOST", "POSTGRES_HOST", "POSTGRESQL_HOST", "MYSQL_HOST", "MARIADB_HOST", "MONGO_HOST",
    "MONGODB_HOST", "MSSQL_HOST", "MSSQL_SERVER", "SQLSERVER_HOST", "ORACLE_HOST", "COCKROACH_HOST", "REDIS_HOST", "DATABASE_HOST",
  ],
  DB_PORT: [
    "DB_PORT", "PGPORT", "POSTGRES_PORT", "POSTGRESQL_PORT", "MYSQL_PORT", "MARIADB_PORT", "MONGO_PORT", "MONGODB_PORT", "MSSQL_PORT",
    "SQLSERVER_PORT", "ORACLE_PORT", "COCKROACH_PORT", "REDIS_PORT", "DATABASE_PORT",
  ],
  DB_NAME: [
    "DB_NAME", "DB_DATABASE", "DB_SCHEMA", "PGDATABASE", "POSTGRES_DB", "POSTGRES_DATABASE", "POSTGRESQL_DATABASE", "MYSQL_DATABASE",
    "MARIADB_DATABASE", "MONGO_DATABASE", "MONGODB_DATABASE", "MONGO_INITDB_DATABASE", "MONGO_DB", "MSSQL_DATABASE", "SQLSERVER_DATABASE",
    "ORACLE_SCHEMA", "COCKROACH_DATABASE", "REDIS_DB", "REDIS_DATABASE", "DATABASE_NAME",
  ],
  DB_USER: [
    "DB_USER", "DB_USERNAME", "PGUSER", "POSTGRES_USER", "POSTGRESQL_USER", "MYSQL_USER", "MARIADB_USER", "MONGO_USER", "MONGODB_USER",
    "MONGO_USERNAME", "MONGO_INITDB_ROOT_USERNAME", "MSSQL_USER", "SQLSERVER_USER", "ORACLE_USER", "COCKROACH_USER", "REDIS_USER",
    "REDIS_USERNAME", "DATABASE_USER", "DATABASE_USERNAME",
  ],
  DB_PASSWORD: [
    "DB_PASSWORD", "DB_PASS", "PGPASSWORD", "POSTGRES_PASSWORD", "POSTGRESQL_PASSWORD", "MYSQL_PASSWORD", "MARIADB_PASSWORD", "MONGO_PASSWORD",
    "MONGODB_PASSWORD", "MONGO_INITDB_ROOT_PASSWORD", "MSSQL_PASSWORD", "MSSQL_SA_PASSWORD", "SA_PASSWORD", "SQLSERVER_PASSWORD",
    "ORACLE_PASSWORD", "COCKROACH_PASSWORD", "REDIS_PASSWORD", "DATABASE_PASSWORD",
  ],
  DB_SSL: [
    "DB_SSL", "DB_SSLMODE", "DB_SSL_MODE", "DB_TLS", "DB_ENCRYPT", "PGSSLMODE", "POSTGRES_SSL", "POSTGRES_SSLMODE", "MYSQL_SSL", "MONGO_TLS",
    "MONGODB_TLS", "MSSQL_ENCRYPT", "REDIS_TLS", "DATABASE_SSL", "SSLMODE",
  ],
  DB_FILE: ["DB_FILE", "DB_PATH", "SQLITE_FILE", "SQLITE_PATH", "SQLITE_DATABASE", "DATABASE_FILE", "DATABASE_PATH"],
  DB_SERVICE: ["DB_SERVICE", "DB_SERVICE_NAME", "ORACLE_SERVICE", "ORACLE_SERVICE_NAME", "ORACLE_PDB", "ORACLE_SID", "DB_SID"],
  DB_INSTANCE: ["DB_INSTANCE", "DB_INSTANCE_NAME", "MSSQL_INSTANCE", "SQLSERVER_INSTANCE"],
  DB_AUTH_SOURCE: ["DB_AUTH_SOURCE", "DB_AUTHSOURCE", "MONGO_AUTH_SOURCE", "MONGODB_AUTH_SOURCE", "MONGO_AUTHSOURCE"],
  DB_REPLICA_SET: ["DB_REPLICA_SET", "MONGO_REPLICA_SET", "MONGODB_REPLICA_SET"],
  DB_SRV: ["DB_SRV", "MONGO_SRV", "MONGODB_SRV"],
};
const URL_KEYS = [
  "DATABASE_URL", "DATABASE_URI", "DB_URL", "DB_URI", "DB_CONNECTION_STRING", "CONNECTION_STRING", "POSTGRES_URL", "POSTGRESQL_URL",
  "PG_URL", "PGURL", "MYSQL_URL", "MARIADB_URL", "MONGODB_URI", "MONGODB_URL", "MONGO_URI", "MONGO_URL", "MSSQL_URL", "SQLSERVER_URL",
  "SQLSERVER_CONNECTION_STRING", "ORACLE_URL", "COCKROACH_URL", "COCKROACHDB_URL", "REDIS_URL", "REDIS_URI", "SQLITE_URL",
];

const ALIAS_TO_KEY = new Map(Object.entries(ALIASES).flatMap(([key, names]) => names.map((name, rank) => [name, { key, rank }])));

/** DB_ENGINE / DB_CONNECTION values (Laravel, TypeORM, Sequelize, Prisma …) → engine id. */
const ENGINE_NAMES = {
  postgres: "postgres", postgresql: "postgres", pgsql: "postgres", pg: "postgres",
  mysql: "mysql", mysql2: "mysql", mariadb: "mariadb",
  mongodb: "mongodb", mongo: "mongodb", mongoose: "mongodb",
  mssql: "mssql", sqlserver: "mssql", sqlsrv: "mssql", tedious: "mssql",
  oracle: "oracle", oracledb: "oracle", oci: "oracle",
  cockroachdb: "cockroachdb", cockroach: "cockroachdb", crdb: "cockroachdb",
  redis: "redis",
  sqlite: "sqlite", sqlite3: "sqlite", "better-sqlite3": "sqlite",
};

/** An alias prefix that says which database it is for (MYSQL_HOST → MySQL). */
const PREFIX_ENGINES = [
  [/^(PG|POSTGRES|POSTGRESQL)/, "postgres"],
  [/^MYSQL/, "mysql"],
  [/^MARIADB/, "mariadb"],
  [/^MONGO/, "mongodb"],
  [/^(MSSQL|SQLSERVER|SA_PASSWORD)/, "mssql"],
  [/^ORACLE/, "oracle"],
  [/^COCKROACH/, "cockroachdb"],
  [/^REDIS/, "redis"],
  [/^SQLITE/, "sqlite"],
];

const TRUE_VALUES = new Set(["true", "1", "yes", "on", "require", "required", "verify-ca", "verify-full", "prefer", "allow", "strict", "mandatory"]);
const FALSE_VALUES = new Set(["false", "0", "no", "off", "disable", "disabled", "none", "optional", ""]);

export const MAX_ENV_TEXT = 64 * 1024;

/** Example shown in the modal, with values that make sense for the side being filled and the database type. */
export const exampleConfig = (side, target = "local", engine = DEFAULT_ENGINE) => {
  const local = side === "to" && target === "local";
  if (engine === "sqlite") return `DB_ENGINE=sqlite\nDB_FILE=${side === "to" ? "C:\\data\\copy.db" : "C:\\data\\app.db"}`;
  const port = ENGINE_RULES[engine]?.port ?? 5432;
  const host = local ? "localhost" : side === "to" ? "staging-db.example.com" : "source-db.example.com";
  const user = { postgres: "postgres", mysql: "root", mariadb: "root", mongodb: "admin", mssql: "sa", oracle: "system", cockroachdb: "root", redis: "default" }[engine] ?? "postgres";
  const name = engine === "redis" ? "0" : engine === "oracle" ? "APP" : local ? "my_local_db" : "my_database";
  const lines = [`DB_ENGINE=${engine}`, `DB_HOST=${host}`, `DB_PORT=${port}`, `DB_NAME=${name}`, `DB_USER=${user}`, `DB_PASSWORD=your-password`, `DB_SSL=${local ? "false" : "true"}`];
  if (engine === "oracle") lines.push("DB_SERVICE=ORCLPDB1");
  if (engine === "mssql") lines.push("# DB_INSTANCE=SQLEXPRESS");
  if (engine === "mongodb") lines.push("DB_AUTH_SOURCE=admin", "# DB_REPLICA_SET=rs0", "# or: MONGODB_URI=mongodb+srv://user:pass@cluster0.abcde.mongodb.net/my_database");
  return lines.join("\n");
};

/** Reads one value: quoted (until the matching quote) or bare (until an inline " #" comment). */
const readValue = (raw) => {
  const text = raw.trim();
  const quote = text[0];
  if (quote === '"' || quote === "'" || quote === "`") {
    let out = "";
    for (let i = 1; i < text.length; i += 1) {
      const char = text[i];
      if (char === "\\" && quote === '"' && i + 1 < text.length) {
        const next = text[i + 1];
        out += next === "n" ? "\n" : next === "r" ? "\r" : next === "t" ? "\t" : next;
        i += 1;
        continue;
      }
      if (char === quote) return { value: out, closed: true };
      out += char;
    }
    return { value: out, closed: false };
  }
  const comment = text.search(/\s#/);
  return { value: (comment >= 0 ? text.slice(0, comment) : text).trim(), closed: true };
};

const parseBool = (value) => {
  const lower = String(value).trim().toLowerCase();
  if (TRUE_VALUES.has(lower)) return { ok: true, value: true };
  if (FALSE_VALUES.has(lower)) return { ok: true, value: false };
  return { ok: false, value: null };
};

const ADO_NET = /^\s*(server|data source|address|addr)\s*=.+;/i;

/** Turns pasted text into a list of { name, value, line } pairs. */
const readPairs = (text) => {
  const pairs = [];
  const problems = [];
  const trimmed = text.trim();

  // A JSON object: { "DB_HOST": "…", … }
  if (trimmed.startsWith("{")) {
    try {
      const object = JSON.parse(trimmed);
      if (object && typeof object === "object" && !Array.isArray(object)) {
        for (const [name, value] of Object.entries(object)) {
          if (value === null || typeof value === "object") continue;
          pairs.push({ name: name.trim().toUpperCase(), value: String(value), line: null });
        }
        return { pairs, problems };
      }
    } catch {
      /* not JSON — read it as lines */
    }
  }

  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    const lineNo = index + 1;
    if (!line || line.startsWith("#") || line.startsWith("//")) return;
    // A bare connection string on its own line (URL, JDBC, ADO.NET, or a SQLite file path).
    if (looksLikeConnectionString(line) || ADO_NET.test(line) || /^jdbc:oracle:thin:/i.test(line) || /^([A-Za-z]:[\\/]|\/).+\.(db|sqlite|sqlite3|db3|s3db|sl3)$/i.test(line)) {
      pairs.push({ name: "DATABASE_URL", value: line, line: lineNo });
      return;
    }
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_.-]*)\s*[=:]\s?(.*)$/.exec(line);
    if (!match) {
      problems.push({ kind: "error", line: lineNo, text: "Line {line} is not KEY=VALUE", vars: { line: lineNo } });
      return;
    }
    const { value, closed } = readValue(match[2]);
    if (!closed) problems.push({ kind: "warning", line: lineNo, text: "Line {line}: the closing quote is missing", vars: { line: lineNo } });
    pairs.push({ name: match[1].toUpperCase(), value, line: lineNo });
  });
  return { pairs, problems };
};

const engineFromPrefix = (name) => PREFIX_ENGINES.find(([pattern]) => pattern.test(name))?.[1] ?? null;

/**
 * options.engine: the database type currently selected (used when the text does not say which one it is).
 * Returns:
 *   engine    – the database type of the pasted settings; engineSource – where that came from (null = the selected one)
 *   values    – form values found (DB_PORT as string, DB_SSL / DB_SRV as booleans); keys that were not found are absent
 *   sources   – where each value came from: { DB_HOST: "PGHOST" | "DATABASE_URL" | … }
 *   defaults  – keys filled with a default (DB_PORT, DB_SSL from the host, empty password)
 *   ignored   – names that are not database settings (e.g. JWT_SECRET from a whole .env)
 *   problems  – [{ kind: "error" | "warning", text, vars }]
 */
export const parseEnvConfig = (text, { side = "from", target = "local", engine: selected = DEFAULT_ENGINE } = {}) => {
  const result = { engine: selected, engineSource: null, values: {}, sources: {}, defaults: [], ignored: [], problems: [], empty: true };
  if (typeof text !== "string" || !text.trim()) return result;
  result.empty = false;
  if (text.length > MAX_ENV_TEXT) {
    result.problems.push({ kind: "error", text: "The text is too long (at most 64 KB)." });
    return result;
  }

  const { pairs, problems } = readPairs(text);
  result.problems.push(...problems);

  // 0) Which database: an explicit DB_ENGINE / DB_CONNECTION …, else the connection string, else a prefix (MYSQL_HOST …).
  const enginePair = pairs.filter((pair) => ALIAS_TO_KEY.get(pair.name)?.key === "DB_ENGINE").pop();
  let engine = null;
  if (enginePair) {
    engine = ENGINE_NAMES[String(enginePair.value).trim().toLowerCase()] ?? null;
    if (engine) result.engineSource = enginePair.name;
    else result.problems.push({ kind: "warning", text: "{name}: \"{value}\" is not a supported database type", vars: { name: enginePair.name, value: enginePair.value } });
  }

  // 1) A connection string gives a base for every field.
  const urlPair = [...pairs].reverse().find((pair) => URL_KEYS.includes(pair.name) && pair.value.trim());
  if (urlPair) {
    const parsed = parseConnectionString(urlPair.value, engine ?? selected);
    if (parsed) {
      if (!engine || (engine === "postgres" && parsed.values.DB_ENGINE === "cockroachdb") || (engine === "mysql" && parsed.values.DB_ENGINE === "mariadb")) {
        engine = parsed.values.DB_ENGINE;
        result.engineSource = urlPair.name;
      } else if (engine !== parsed.values.DB_ENGINE && !(engine === "cockroachdb" && parsed.values.DB_ENGINE === "postgres") && !(engine === "mariadb" && parsed.values.DB_ENGINE === "mysql")) {
        result.problems.push({ kind: "warning", text: "{name} is for a different database type than {engine}", vars: { name: urlPair.name, engine: enginePair.name } });
      }
      for (const [key, value] of Object.entries(parsed.values)) {
        if (key === "DB_ENGINE") continue;
        if ((key === "DB_SSL" || key === "DB_PORT") && !parsed.explicit[key]) continue;
        if (value === "" || value === false) {
          if (key !== "DB_SSL") continue;
        }
        result.values[key] = value;
        result.sources[key] = urlPair.name;
      }
    } else {
      result.problems.push({ kind: "error", text: "{name} is not a connection string this app can read", vars: { name: urlPair.name } });
    }
  }

  // 2) Explicit keys override the connection string; a more specific alias beats a generic one; the last duplicate wins.
  const best = {};
  const seen = new Map();
  let prefixEngine = null;
  for (const pair of pairs) {
    if (URL_KEYS.includes(pair.name)) continue;
    const alias = ALIAS_TO_KEY.get(pair.name);
    if (!alias) {
      if (!result.ignored.includes(pair.name)) result.ignored.push(pair.name);
      continue;
    }
    if (alias.key === "DB_ENGINE") continue;
    if (seen.has(pair.name)) {
      result.problems.push({ kind: "warning", text: "{name} appears more than once — the last value is used", vars: { name: pair.name } });
    }
    seen.set(pair.name, true);
    prefixEngine ??= engineFromPrefix(pair.name);
    const current = best[alias.key];
    if (!current || alias.rank <= current.rank) best[alias.key] = { ...pair, rank: alias.rank };
  }
  if (!engine && best.DB_FILE && !best.DB_HOST) engine = "sqlite";
  if (!engine && prefixEngine) {
    engine = prefixEngine;
    result.engineSource = "prefix";
  }
  result.engine = engine ?? selected;

  for (const [key, pair] of Object.entries(best)) {
    let value = pair.value;
    if (BOOLEAN_KEYS.has(key)) {
      const parsed = parseBool(value);
      if (!parsed.ok) {
        result.problems.push({ kind: "error", text: "{name} must be true or false (got \"{value}\")", vars: { name: pair.name, value } });
        continue;
      }
      value = parsed.value;
    } else if (key !== "DB_PASSWORD") {
      value = String(value).trim();
    }
    // A host pasted with a port ("db.example.com:5432") is split for convenience.
    if (key === "DB_HOST") {
      const hostPort = /^([A-Za-z0-9._-]+):(\d{1,5})$/.exec(value);
      if (hostPort) {
        value = hostPort[1];
        if (!best.DB_PORT) {
          result.values.DB_PORT = hostPort[2];
          result.sources.DB_PORT = pair.name;
        }
      }
    }
    result.values[key] = value;
    result.sources[key] = pair.name;
  }

  // 3) Sensible defaults for what is commonly left out.
  const found = Object.keys(result.values).length > 0;
  if (result.engine !== "sqlite") {
    if (!result.values.DB_PORT && found) {
      result.values.DB_PORT = String(ENGINE_RULES[result.engine]?.port ?? 5432);
      result.defaults.push("DB_PORT");
    }
    if (result.values.DB_SSL === undefined && result.values.DB_HOST) {
      const localHost = ["localhost", "127.0.0.1", "::1"].includes(result.values.DB_HOST.toLowerCase());
      result.values.DB_SSL = side === "to" && target === "local" ? false : !localHost;
      result.defaults.push("DB_SSL");
    }
    if (result.values.DB_PASSWORD === undefined && found) {
      result.values.DB_PASSWORD = "";
      result.defaults.push("DB_PASSWORD");
    }
  }

  if (!found && !result.problems.some((p) => p.kind === "error")) {
    result.problems.push({ kind: "error", text: "No database settings found. Use keys like DB_HOST, DB_NAME, DB_USER and DB_PASSWORD." });
  }
  return result;
};
