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
 * endings, a JSON object, a DATABASE_URL=postgres://… line (or a bare postgres:// URL), and the usual aliases
 * (PGHOST, POSTGRES_USER, DB_USERNAME, PGSSLMODE…). Everything runs in the browser; nothing is sent anywhere.
 */

import { parseConnectionUrl } from "./format.js";

export const ENV_KEYS = ["DB_HOST", "DB_PORT", "DB_NAME", "DB_USER", "DB_PASSWORD", "DB_SSL"];

// Most specific first: when several aliases are present, the earlier one wins.
const ALIASES = {
  DB_HOST: ["DB_HOST", "DB_HOSTNAME", "PGHOST", "POSTGRES_HOST", "POSTGRESQL_HOST", "DATABASE_HOST"],
  DB_PORT: ["DB_PORT", "PGPORT", "POSTGRES_PORT", "POSTGRESQL_PORT", "DATABASE_PORT"],
  DB_NAME: ["DB_NAME", "DB_DATABASE", "PGDATABASE", "POSTGRES_DB", "POSTGRES_DATABASE", "POSTGRESQL_DATABASE", "DATABASE_NAME"],
  DB_USER: ["DB_USER", "DB_USERNAME", "PGUSER", "POSTGRES_USER", "POSTGRESQL_USER", "DATABASE_USER", "DATABASE_USERNAME"],
  DB_PASSWORD: ["DB_PASSWORD", "DB_PASS", "PGPASSWORD", "POSTGRES_PASSWORD", "POSTGRESQL_PASSWORD", "DATABASE_PASSWORD"],
  DB_SSL: ["DB_SSL", "DB_SSLMODE", "DB_SSL_MODE", "PGSSLMODE", "POSTGRES_SSL", "POSTGRES_SSLMODE", "DATABASE_SSL", "SSLMODE"],
};
const URL_KEYS = ["DATABASE_URL", "DB_URL", "POSTGRES_URL", "POSTGRESQL_URL", "PG_URL", "PGURL", "DB_CONNECTION_STRING", "CONNECTION_STRING"];

const ALIAS_TO_KEY = new Map(Object.entries(ALIASES).flatMap(([key, names]) => names.map((name, rank) => [name, { key, rank }])));

const TRUE_VALUES = new Set(["true", "1", "yes", "on", "require", "required", "verify-ca", "verify-full", "prefer", "allow"]);
const FALSE_VALUES = new Set(["false", "0", "no", "off", "disable", "disabled", "none", ""]);

export const MAX_ENV_TEXT = 64 * 1024;

/** Example shown in the modal, with values that make sense for the side being filled. */
export const exampleConfig = (side, target = "local") => {
  const local = side === "to" && target === "local";
  return [
    `DB_HOST=${local ? "localhost" : side === "to" ? "staging-db.example.com" : "source-db.example.com"}`,
    `DB_PORT=5432`,
    `DB_NAME=${local ? "my_local_db" : "my_database"}`,
    `DB_USER=postgres`,
    `DB_PASSWORD=your-password`,
    `DB_SSL=${local ? "false" : "true"}`,
  ].join("\n");
};

/** The current form as .env text (password left out unless asked), e.g. to copy a filled side. */
export const toEnvText = (form, { includePassword = false } = {}) =>
  [
    `DB_HOST=${form.DB_HOST}`,
    `DB_PORT=${form.DB_PORT}`,
    `DB_NAME=${form.DB_NAME}`,
    `DB_USER=${form.DB_USER}`,
    `DB_PASSWORD=${includePassword ? quoteIfNeeded(form.DB_PASSWORD) : ""}`,
    `DB_SSL=${form.DB_SSL ? "true" : "false"}`,
  ].join("\n");

const quoteIfNeeded = (value) => (/[\s#"'`\\]/.test(value) ? `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"` : value);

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

const parseSsl = (value) => {
  const lower = String(value).trim().toLowerCase();
  if (TRUE_VALUES.has(lower)) return { ok: true, value: true };
  if (FALSE_VALUES.has(lower)) return { ok: true, value: false };
  return { ok: false, value: null };
};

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
    // A bare connection URL on its own line.
    if (/^postgres(ql)?:\/\//i.test(line)) {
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

/**
 * Returns:
 *   values    – form values found (DB_PORT as string, DB_SSL as boolean); keys that were not found are absent
 *   sources   – where each value came from: { DB_HOST: "PGHOST" | "DATABASE_URL" | … }
 *   defaults  – keys filled with a default (DB_PORT 5432, DB_SSL from the host)
 *   ignored   – names that are not database settings (e.g. JWT_SECRET from a whole .env)
 *   problems  – [{ kind: "error" | "warning", text, vars }]
 */
export const parseEnvConfig = (text, { side = "from", target = "local" } = {}) => {
  const result = { values: {}, sources: {}, defaults: [], ignored: [], problems: [], empty: true };
  if (typeof text !== "string" || !text.trim()) return result;
  result.empty = false;
  if (text.length > MAX_ENV_TEXT) {
    result.problems.push({ kind: "error", text: "The text is too long (at most 64 KB)." });
    return result;
  }

  const { pairs, problems } = readPairs(text);
  result.problems.push(...problems);

  // 1) A connection URL gives a base for every field.
  const urlPair = [...pairs].reverse().find((pair) => URL_KEYS.includes(pair.name) && pair.value.trim());
  if (urlPair) {
    const parsed = parseConnectionUrl(urlPair.value);
    if (parsed) {
      const url = new URL(urlPair.value.trim());
      const explicit = { DB_PORT: url.port !== "", DB_SSL: url.searchParams.has("sslmode") || url.searchParams.has("ssl") };
      // ?ssl=true (common in Node apps) when there is no ?sslmode=…
      if (url.searchParams.has("ssl") && !url.searchParams.has("sslmode")) {
        const ssl = parseSsl(url.searchParams.get("ssl"));
        if (ssl.ok) parsed.DB_SSL = ssl.value;
      }
      for (const key of ENV_KEYS) {
        if (key === "DB_PASSWORD" && !parsed.DB_PASSWORD) continue;
        if ((key === "DB_SSL" || key === "DB_PORT") && !explicit[key]) continue;
        if (parsed[key] === "" && key !== "DB_SSL") continue;
        result.values[key] = parsed[key];
        result.sources[key] = urlPair.name;
      }
    } else {
      result.problems.push({ kind: "error", text: "{name} is not a valid postgres:// connection URL", vars: { name: urlPair.name } });
    }
  }

  // 2) Explicit keys override the URL; a more specific alias beats a generic one; the last duplicate wins.
  const best = {};
  const seen = new Map();
  for (const pair of pairs) {
    if (URL_KEYS.includes(pair.name)) continue;
    const alias = ALIAS_TO_KEY.get(pair.name);
    if (!alias) {
      if (!result.ignored.includes(pair.name)) result.ignored.push(pair.name);
      continue;
    }
    if (seen.has(pair.name)) {
      result.problems.push({ kind: "warning", text: "{name} appears more than once — the last value is used", vars: { name: pair.name } });
    }
    seen.set(pair.name, true);
    const current = best[alias.key];
    if (!current || alias.rank <= current.rank) best[alias.key] = { ...pair, rank: alias.rank };
  }

  for (const [key, pair] of Object.entries(best)) {
    let value = pair.value;
    if (key === "DB_SSL") {
      const ssl = parseSsl(value);
      if (!ssl.ok) {
        result.problems.push({ kind: "error", text: "{name} must be true or false (got \"{value}\")", vars: { name: pair.name, value } });
        continue;
      }
      value = ssl.value;
    } else if (key === "DB_PORT") {
      value = String(value).trim();
    } else if (key !== "DB_PASSWORD") {
      value = String(value).trim();
    }
    // A host pasted with a scheme or port ("db.example.com:5432") is split for convenience.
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
  if (!result.values.DB_PORT && (result.values.DB_HOST || Object.keys(result.values).length > 0)) {
    result.values.DB_PORT = "5432";
    result.defaults.push("DB_PORT");
  }
  if (result.values.DB_SSL === undefined && result.values.DB_HOST) {
    const localHost = ["localhost", "127.0.0.1", "::1"].includes(result.values.DB_HOST.toLowerCase());
    result.values.DB_SSL = side === "to" && target === "local" ? false : !localHost;
    result.defaults.push("DB_SSL");
  }
  if (result.values.DB_PASSWORD === undefined && Object.keys(result.values).length > 0) {
    result.values.DB_PASSWORD = "";
    result.defaults.push("DB_PASSWORD");
  }

  if (Object.keys(best).length === 0 && !urlPair && !result.problems.some((p) => p.kind === "error")) {
    result.problems.push({ kind: "error", text: "No database settings found. Use keys like DB_HOST, DB_NAME, DB_USER and DB_PASSWORD." });
  }
  return result;
};
