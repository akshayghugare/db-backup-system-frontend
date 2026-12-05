/**
 * Reads a pasted connection string into form values, in the browser only. Understood:
 *
 *   postgres://…  postgresql://…  cockroachdb://…      mysql://…  mariadb://…
 *   mongodb://h1:27017,h2:27017/db?replicaSet=rs0&authSource=admin   mongodb+srv://cluster0.x.mongodb.net/db
 *   sqlserver://host:1433;databaseName=db;user=sa;password=…   jdbc:sqlserver://…   mssql://user:pass@host/db
 *   Server=tcp:host,1433;Database=db;User Id=sa;Password=…;Encrypt=True        (ADO.NET)
 *   oracle://user:pass@host:1521/SERVICE   jdbc:oracle:thin:@//host:1521/SERVICE   user/pass@host:1521/SERVICE
 *   redis://:pass@host:6379/0   rediss://…
 *   sqlite:///C:/data/app.db   file:///home/me/app.db   C:\data\app.db   /home/me/app.db
 *
 * parseConnectionString(text, hint) → { values, explicit: { DB_PORT, DB_SSL } } or null.
 * hint is the engine currently selected: it decides between look-alikes (postgres:// for CockroachDB, mysql:// for MariaDB).
 */

const DEFAULT_PORTS = { postgres: 5432, mysql: 3306, mariadb: 3306, mongodb: 27017, mssql: 1433, oracle: 1521, cockroachdb: 26257, redis: 6379 };

const SCHEMES = {
  postgres: "postgres",
  postgresql: "postgres",
  pg: "postgres",
  cockroachdb: "cockroachdb",
  cockroach: "cockroachdb",
  crdb: "cockroachdb",
  mysql: "mysql",
  mysql2: "mysql",
  mariadb: "mariadb",
  mongodb: "mongodb",
  "mongodb+srv": "mongodb",
  sqlserver: "mssql",
  mssql: "mssql",
  oracle: "oracle",
  redis: "redis",
  rediss: "redis",
  sqlite: "sqlite",
  sqlite3: "sqlite",
  file: "sqlite",
};

const TRUE = new Set(["true", "1", "yes", "on", "require", "required", "verify-ca", "verify-full", "prefer", "allow", "strict", "mandatory"]);
const FALSE = new Set(["false", "0", "no", "off", "disable", "disabled", "none", "optional"]);

const sslValue = (value) => {
  const lower = String(value ?? "").trim().toLowerCase();
  if (TRUE.has(lower)) return true;
  if (FALSE.has(lower)) return false;
  return null;
};

const decode = (value) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

const SQLITE_FILE = /\.(db|sqlite|sqlite3|db3|s3db|sl3)$/i;

/** Picks the engine for a scheme, using the selected engine to choose between look-alikes. */
const engineFor = (scheme, hint) => {
  const engine = SCHEMES[scheme];
  if (!engine) return null;
  if (engine === "postgres" && hint === "cockroachdb") return "cockroachdb";
  if (engine === "mysql" && hint === "mariadb") return "mariadb";
  return engine;
};

/** "host:port" / "[::1]:port" → { host, port } */
const splitHostPort = (text) => {
  const value = text.trim();
  const ipv6 = /^\[([^\]]+)\](?::(\d+))?$/.exec(value);
  if (ipv6) return { host: ipv6[1], port: ipv6[2] ?? "" };
  const match = /^([^:]*)(?::(\d*))?$/.exec(value);
  return match ? { host: match[1], port: match[2] ?? "" } : { host: value, port: "" };
};

const queryOf = (text) => {
  const params = new Map();
  for (const part of String(text ?? "").split("&")) {
    if (!part) continue;
    const index = part.indexOf("=");
    const key = decode(index >= 0 ? part.slice(0, index) : part).toLowerCase();
    params.set(key, decode(index >= 0 ? part.slice(index + 1) : ""));
  }
  return params;
};

/** ";key=value;key=value" (JDBC / ADO.NET) → Map with lower-case keys without spaces. */
const keyValues = (text) => {
  const params = new Map();
  for (const part of String(text ?? "").split(";")) {
    const index = part.indexOf("=");
    if (index <= 0) continue;
    params.set(part.slice(0, index).trim().toLowerCase().replace(/\s+/g, ""), part.slice(index + 1).trim().replace(/^\{(.*)\}$/, "$1"));
  }
  return params;
};

const result = (engine, values, explicit) => ({ values: { DB_ENGINE: engine, ...values }, explicit });

const parseSqlite = (rest) => {
  // sqlite:///C:/x.db → "/C:/x.db"; sqlite:////home/x.db → "//home/x.db"; file:///home/x.db → "/home/x.db"
  let file = decode(rest.replace(/[?#].*$/, ""));
  if (/^\/[A-Za-z]:[\\/]/.test(file)) file = file.slice(1);
  else if (file.startsWith("//")) file = file.slice(1);
  if (!file) return null;
  return result("sqlite", { DB_FILE: file }, { DB_PORT: false, DB_SSL: false });
};

const parseSqlServerJdbc = (rest) => {
  // host[\instance][:port][;key=value…]
  const [address, ...pairs] = rest.split(";");
  const params = keyValues(pairs.join(";"));
  const { host: hostWithInstance, port } = splitHostPort(address.replace(/\/$/, ""));
  const [host, instance = ""] = hostWithInstance.split("\\");
  const ssl = sslValue(params.get("encrypt"));
  return result(
    "mssql",
    {
      DB_HOST: host || params.get("servername") || "",
      DB_PORT: port || params.get("portnumber") || "",
      DB_NAME: params.get("databasename") || params.get("database") || "",
      DB_USER: params.get("user") || params.get("username") || "",
      DB_PASSWORD: params.get("password") || "",
      DB_INSTANCE: instance || params.get("instancename") || "",
      DB_SSL: ssl === true,
    },
    { DB_PORT: Boolean(port || params.get("portnumber")), DB_SSL: ssl !== null },
  );
};

/** ADO.NET: Server=tcp:host\instance,1433;Database=db;User Id=sa;Password=…;Encrypt=True */
const parseAdoNet = (text) => {
  const params = keyValues(text);
  const server = params.get("server") || params.get("datasource") || params.get("address") || params.get("addr") || "";
  if (!server) return null;
  const [address, port = ""] = server.replace(/^tcp:/i, "").split(",");
  const [host, instance = ""] = address.trim().split("\\");
  const ssl = sslValue(params.get("encrypt"));
  return result(
    "mssql",
    {
      DB_HOST: host === "." || host.toLowerCase() === "(local)" ? "localhost" : host,
      DB_PORT: port.trim(),
      DB_NAME: params.get("database") || params.get("initialcatalog") || "",
      DB_USER: params.get("userid") || params.get("uid") || params.get("user") || params.get("username") || "",
      DB_PASSWORD: params.get("password") || params.get("pwd") || "",
      DB_INSTANCE: instance,
      DB_SSL: ssl === true,
    },
    { DB_PORT: Boolean(port.trim()), DB_SSL: ssl !== null },
  );
};

/** Oracle: [user/pass]@[//]host[:port]/SERVICE (EZConnect / JDBC thin), or host:port:SID. */
const parseOracleThin = (text) => {
  const at = text.lastIndexOf("@");
  const credentials = at >= 0 ? text.slice(0, at) : "";
  const address = (at >= 0 ? text.slice(at + 1) : text).replace(/^\/\//, "").replace(/\?.*$/, "");
  const [user = "", password = ""] = credentials ? credentials.split("/") : [];
  const tcps = /^tcps:/i.test(address);
  const clean = address.replace(/^tcps?:/i, "").replace(/^\/\//, "");
  let match = /^([^:/]+)(?::(\d+))?\/([^/:?]+)$/.exec(clean);
  if (!match) match = /^([^:/]+):(\d+):([^/:?]+)$/.exec(clean); // host:port:SID
  if (!match) return null;
  return result(
    "oracle",
    { DB_HOST: match[1], DB_PORT: match[2] ?? "", DB_USER: decode(user), DB_PASSWORD: decode(password), DB_SERVICE: match[3], DB_NAME: "", DB_SSL: tcps },
    { DB_PORT: Boolean(match[2]), DB_SSL: tcps },
  );
};

/** scheme://[user[:pass]@]hosts[/path][?query] */
const parseUri = (scheme, rest, hint) => {
  const engine = engineFor(scheme, hint);
  if (!engine) return null;
  if (engine === "sqlite") return parseSqlite(rest);
  if (engine === "mssql" && (rest.includes(";") || !rest.includes("@"))) return parseSqlServerJdbc(rest);

  const queryAt = rest.indexOf("?");
  const query = queryOf(queryAt >= 0 ? rest.slice(queryAt + 1) : "");
  const beforeQuery = queryAt >= 0 ? rest.slice(0, queryAt) : rest;
  // The password may contain "/" or "@" when not encoded: the last "@" ends the user info.
  const at = beforeQuery.lastIndexOf("@");
  const userInfo = at >= 0 ? beforeQuery.slice(0, at) : "";
  const afterUser = at >= 0 ? beforeQuery.slice(at + 1) : beforeQuery;
  const slash = afterUser.indexOf("/");
  const hosts = slash >= 0 ? afterUser.slice(0, slash) : afterUser;
  const path = decode(slash >= 0 ? afterUser.slice(slash + 1) : "").replace(/\/+$/, "");
  const colon = userInfo.indexOf(":");
  const user = decode(colon >= 0 ? userInfo.slice(0, colon) : userInfo);
  const password = decode(colon >= 0 ? userInfo.slice(colon + 1) : "");

  const first = splitHostPort(hosts.split(",")[0] ?? "");
  if (!first.host) return null;
  const sslParam = ["sslmode", "ssl", "tls", "encrypt", "useSSL".toLowerCase()].map((key) => query.get(key)).find((value) => value !== undefined);
  let ssl = sslParam === undefined ? null : sslValue(sslParam);
  const values = { DB_HOST: first.host, DB_PORT: first.port, DB_USER: user, DB_PASSWORD: password, DB_NAME: path };

  if (engine === "mongodb") {
    values.DB_SRV = scheme === "mongodb+srv";
    if (values.DB_SRV && ssl === null) ssl = true; // SRV connections use TLS unless turned off
    values.DB_AUTH_SOURCE = query.get("authsource") ?? "";
    values.DB_REPLICA_SET = query.get("replicaset") ?? "";
  }
  if (engine === "redis") {
    if (scheme === "rediss") ssl = true;
    values.DB_NAME = /^\d+$/.test(path) ? path : query.get("db") ?? "";
  }
  if (engine === "oracle") {
    values.DB_SERVICE = path;
    values.DB_NAME = query.get("schema") ?? "";
  }
  if (engine === "mssql") {
    const [host, instance = ""] = first.host.split("\\");
    values.DB_HOST = host;
    values.DB_INSTANCE = instance || query.get("instance") || "";
  }
  values.DB_SSL = ssl === true;
  return result(engine, values, { DB_PORT: first.port !== "", DB_SSL: ssl !== null });
};

export const parseConnectionString = (text, hint) => {
  let value = String(text ?? "").trim().replace(/^["']|["']$/g, "");
  if (!value) return null;
  value = value.replace(/^jdbc:/i, "");

  // Oracle JDBC thin: oracle:thin:@//host:1521/SERVICE or oracle:thin:user/pass@host:1521/SERVICE
  const thin = /^oracle:thin:(.*)$/i.exec(value);
  if (thin) return parseOracleThin(thin[1]);

  const scheme = /^([a-z][a-z0-9+.-]*):\/\/(.*)$/is.exec(value);
  if (scheme) return parseUri(scheme[1].toLowerCase(), scheme[2], hint);

  // A file path → SQLite
  if ((/^[A-Za-z]:[\\/]/.test(value) || value.startsWith("/")) && SQLITE_FILE.test(value)) {
    return result("sqlite", { DB_FILE: value }, { DB_PORT: false, DB_SSL: false });
  }
  // ADO.NET (SQL Server)
  if (/(^|;)\s*(server|data source|address|addr)\s*=/i.test(value)) return parseAdoNet(value);
  // Oracle EZConnect: user/pass@host:1521/SERVICE
  if (hint === "oracle" || /^[^/\s]+\/[^@\s]*@[^/\s]+(:\d+)?\/\S+$/.test(value)) return parseOracleThin(value);
  return null;
};

/** Form values from a connection string (port filled with the engine's default when missing), or null. */
export const parseConnectionUrl = (text, hint) => {
  const parsed = parseConnectionString(text, hint);
  if (!parsed) return null;
  const values = { ...parsed.values };
  if (values.DB_ENGINE !== "sqlite" && !values.DB_PORT) values.DB_PORT = String(DEFAULT_PORTS[values.DB_ENGINE] ?? "");
  return values;
};

/** Whether a line looks like a connection string (for the .env reader). */
export const looksLikeConnectionString = (line) =>
  /^(jdbc:)?[a-z][a-z0-9+.-]*:\/\//i.test(line) && Boolean(SCHEMES[/^(?:jdbc:)?([a-z][a-z0-9+.-]*):/i.exec(line)?.[1]?.toLowerCase()]);
