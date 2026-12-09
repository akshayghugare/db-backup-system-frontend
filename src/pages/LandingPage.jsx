import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { formatMoney, getPublicPlans } from "../api/billing.js";
import DesktopDownloadButton from "../components/DesktopDownload.jsx";
import {
  ActivityIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  BanIcon,
  BookmarkIcon,
  CheckIcon,
  ChevronDownIcon,
  ClipboardIcon,
  CloseIcon,
  CopyIcon,
  CreditCardIcon,
  DatabaseIcon,
  EyeOffIcon,
  FileTextIcon,
  GlobeIcon,
  HistoryIcon,
  KeyIcon,
  LayersIcon,
  LockIcon,
  MenuIcon,
  MonitorIcon,
  PlugIcon,
  RefreshIcon,
  SearchIcon,
  ServerIcon,
  ShieldIcon,
  SlidersIcon,
  SparklesIcon,
  TableIcon,
  UserIcon,
  UsersIcon,
  ZapIcon,
} from "../components/Icons.jsx";
import PreferencesMenu from "../components/PreferencesMenu.jsx";
import { BrandMark } from "../components/ui.jsx";
import { useI18n } from "../i18n/I18nContext.jsx";

/* ------------------------------------------------------------------ */
/* Content (English text = translation key, see src/i18n/locales).     */
/* ------------------------------------------------------------------ */

const NAV = [
  { href: "#databases", label: "Databases" },
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#web-desktop", label: "Web & desktop" },
  { href: "#pricing", label: "Pricing" },
  { href: "#faq", label: "FAQ" },
];

/** What happens to Restore TO if a run fails (matches the backend's ENGINE_SPECS safety values). */
const SAFETY = {
  transaction: {
    title: "All or nothing",
    short: "One transaction",
    text: "The copy runs in one transaction: if anything fails, Restore TO is left exactly as it was. An app using Restore TO may pause until the copy finishes.",
    tone: "emerald",
  },
  staged: {
    title: "Staged swap",
    short: "Built aside, swapped in",
    text: "The copy is built in temporary tables and swapped in at the end: if anything fails, the temporary copy is removed and Restore TO keeps its data.",
    tone: "sky",
  },
  none: {
    title: "Re-runnable",
    short: "Run again to repair",
    text: "This database cannot undo schema changes: if a run fails or is cancelled, Restore TO may be left partly restored — run it again with Overwrite.",
    tone: "amber",
  },
};

const TONES = {
  emerald: { chip: "bg-emerald-500/12 text-emerald-300 ring-emerald-400/30", dot: "bg-emerald-400", bar: "from-emerald-500 to-teal-400" },
  sky: { chip: "bg-sky-500/12 text-sky-300 ring-sky-400/30", dot: "bg-sky-400", bar: "from-sky-500 to-cyan-400" },
  amber: { chip: "bg-amber-500/12 text-amber-300 ring-amber-400/30", dot: "bg-amber-400", bar: "from-amber-500 to-orange-400" },
};

/**
 * The supported databases: the fields the app asks for (see CredentialsPanel), an example address,
 * what a copy contains (the adapters' summary) and where it runs. Text badges only — no logos.
 */
const ENGINES = [
  {
    id: "postgres",
    label: "PostgreSQL",
    mono: "Pg",
    hue: "from-sky-500 to-indigo-500",
    tagline: "Schemas, tables, every constraint, function and extension — in a single transaction.",
    fields: ["Host", "Port", "Database name", "User name", "Password", "Use SSL"],
    more: [],
    url: "postgresql://app:••••@db.example.com:5432/shop",
    copies: ["Schemas", "Tables", "Rows", "Relationships", "Indexes", "Sequences", "Views", "Functions", "Triggers", "Enums & types", "Extensions"],
    safety: "transaction",
    desktopOnly: false,
  },
  {
    id: "mysql",
    label: "MySQL",
    mono: "My",
    hue: "from-cyan-500 to-sky-600",
    tagline: "Tables, views, routines, triggers and events — built aside and swapped in at the end.",
    fields: ["Host", "Port", "Database name", "User name", "Password", "Use SSL/TLS"],
    more: [],
    url: "mysql://app:••••@mysql.example.com:3306/crm",
    copies: ["Tables", "Rows", "Relationships", "Indexes", "Views", "Procedures & functions", "Triggers", "Events"],
    safety: "staged",
    desktopOnly: false,
  },
  {
    id: "mariadb",
    label: "MariaDB",
    mono: "Ma",
    hue: "from-teal-500 to-cyan-600",
    tagline: "Everything MySQL gets, plus MariaDB sequences — with the same staged swap.",
    fields: ["Host", "Port", "Database name", "User name", "Password", "Use SSL/TLS"],
    more: [],
    url: "mariadb://app:••••@maria.example.com:3306/blog",
    copies: ["Tables", "Rows", "Relationships", "Indexes", "Sequences", "Views", "Procedures & functions", "Triggers", "Events"],
    safety: "staged",
    desktopOnly: false,
  },
  {
    id: "mssql",
    label: "SQL Server",
    mono: "Ms",
    hue: "from-rose-500 to-red-600",
    tagline: "Schemas, tables, procedures, synonyms and more — all in one transaction.",
    fields: ["Host", "Port", "Database name", "User name", "Password", "Encrypt connection"],
    more: ["Named instance"],
    url: "sqlserver://sql.example.com:1433;database=erp;user=app",
    copies: ["Schemas", "Tables", "Rows", "Relationships", "Indexes", "Sequences", "Views", "Procedures", "Functions", "Triggers", "Synonyms", "Types"],
    safety: "transaction",
    desktopOnly: false,
  },
  {
    id: "oracle",
    label: "Oracle",
    mono: "Or",
    hue: "from-red-500 to-orange-500",
    tagline: "A whole schema — tables, packages, types, synonyms — through a service name.",
    fields: ["Host", "Port", "Service name", "User name", "Password", "Use TCPS (TLS)"],
    more: ["Schema"],
    url: "oracle://app:••••@ora.example.com:1521/ORCLPDB1",
    copies: ["Tables", "Rows", "Relationships", "Indexes", "Sequences", "Views", "Procedures, functions, packages & types", "Triggers", "Synonyms"],
    safety: "none",
    desktopOnly: false,
  },
  {
    id: "cockroachdb",
    label: "CockroachDB",
    mono: "Cr",
    hue: "from-violet-500 to-indigo-600",
    tagline: "Distributed SQL copied table by table, with keys, views and sequences.",
    fields: ["Host", "Port", "Database name", "User name", "Password", "Use SSL"],
    more: [],
    url: "postgresql://app:••••@crdb.example.com:26257/ledger",
    copies: ["Schemas", "Tables", "Rows", "Relationships", "Sequences", "Views", "Functions", "Enums & types"],
    safety: "none",
    desktopOnly: false,
  },
  {
    id: "mongodb",
    label: "MongoDB",
    mono: "Mg",
    hue: "from-emerald-500 to-green-600",
    tagline: "Collections, documents, indexes and views — Atlas SRV addresses included.",
    fields: ["Host", "Database name", "User name (optional)", "Password", "Use DNS seed list (SRV)", "Use TLS"],
    more: ["Authentication database", "Replica set"],
    url: "mongodb+srv://app:••••@cluster0.example.net/app",
    copies: ["Collections", "Documents", "Indexes", "Views"],
    safety: "staged",
    desktopOnly: false,
  },
  {
    id: "redis",
    label: "Redis",
    mono: "Rd",
    hue: "from-red-500 to-rose-600",
    tagline: "Every key of a numbered database, with its type and time to live.",
    fields: ["Host", "Port", "Database number (optional — default 0)", "Password", "Use TLS"],
    more: ["ACL user name"],
    url: "rediss://:••••@cache.example.com:6379/0",
    copies: ["Keys", "Keys with expiry"],
    safety: "none",
    desktopOnly: false,
  },
  {
    id: "sqlite",
    label: "SQLite",
    mono: "Sq",
    hue: "from-slate-400 to-sky-600",
    tagline: "A database file on your computer — copied to another file in one transaction.",
    fields: ["SQLite database file"],
    more: [],
    url: "C:\\data\\app.db",
    copies: ["Tables", "Rows", "Indexes", "Views", "Triggers"],
    safety: "transaction",
    desktopOnly: true,
  },
];

/** Hero simulator data per database: endpoints and what is being copied. */
const SIM = {
  postgres: { from: "prod.db.cloud:5432", fromDb: "shop", to: "localhost:5432", toDb: "shop_local", unit: "rows", items: [["customers", 12480], ["orders", 86902], ["order_items", 241377], ["products", 3204]] },
  mysql: { from: "mysql.prod:3306", fromDb: "crm", to: "localhost:3306", toDb: "crm_dev", unit: "rows", items: [["accounts", 8120], ["contacts", 54210], ["deals", 19877], ["activities", 160340]] },
  mariadb: { from: "maria.staging:3306", fromDb: "blog", to: "localhost:3306", toDb: "blog_dev", unit: "rows", items: [["posts", 14250], ["post_meta", 98400], ["users", 1320], ["comments", 40210]] },
  mssql: { from: "sql.corp:1433", fromDb: "erp", to: "localhost:1433", toDb: "erp_test", unit: "rows", items: [["dbo.Invoices", 64012], ["dbo.Customers", 9870], ["dbo.Items", 4410], ["sales.Orders", 120554]] },
  oracle: { from: "ora.corp:1521/ORCLPDB1", fromDb: "HR", to: "localhost:1521/FREEPDB1", toDb: "HR_DEV", unit: "rows", items: [["EMPLOYEES", 10740], ["DEPARTMENTS", 270], ["JOBS", 190], ["JOB_HISTORY", 33010]] },
  cockroachdb: { from: "crdb.cloud:26257", fromDb: "ledger", to: "localhost:26257", toDb: "ledger_dev", unit: "rows", items: [["accounts", 50210], ["transfers", 412300], ["balances", 50210], ["audit_log", 98012]] },
  mongodb: { from: "cluster0.example.net", fromDb: "app", to: "localhost:27017", toDb: "app_dev", unit: "documents", items: [["users", 120400], ["sessions", 880120], ["events", 1204400], ["settings", 42]] },
  redis: { from: "cache.example.com:6379", fromDb: "db 0", to: "localhost:6379", toDb: "db 1", unit: "keys", items: [["strings", 48210], ["hashes", 12040], ["lists", 3020], ["sorted sets", 8800]] },
  sqlite: { from: "C:\\data", fromDb: "app.db", to: "D:\\backup", toDb: "app-copy.db", unit: "rows", items: [["notes", 2410], ["tags", 320], ["note_tags", 5120], ["attachments", 880]] },
};

const FEATURES = [
  {
    icon: LayersIcon,
    title: "Nine databases, one workflow",
    text: "PostgreSQL, MySQL, MariaDB, SQL Server, Oracle, CockroachDB, MongoDB, Redis and SQLite — the same simple steps for all of them.",
    wide: true,
    deco: "engines",
  },
  { icon: SearchIcon, title: "Finds your databases", text: "Enter the server once and pick from the list of databases on it, with their size and contents." },
  { icon: ClipboardIcon, title: "Paste anything", text: "Paste a connection string or a whole .env file — the right fields fill themselves, even the database type." },
  { icon: TableIcon, title: "Only what you need", text: "Copy everything or pick tables and collections. Related tables are added for you, so relationships stay valid." },
  {
    icon: ActivityIcon,
    title: "Live progress — and a Cancel button",
    text: "Follow every step, object and row in real time with speed and time left. Changed your mind? Cancel at any moment, safely.",
    wide: true,
    deco: "progress",
  },
  { icon: BookmarkIcon, title: "Saved connections", text: "Save connections encrypted and reuse them in one click — on the website and in the desktop app." },
  { icon: HistoryIcon, title: "History of every run", text: "What was copied, when, by whom and how long it took — filter it by database type.", wide: true },
  { icon: KeyIcon, title: "Licenses & admin console", text: "License keys for web and desktop, plus one place to approve users and manage plans and payments.", wide: true },
];

const STEPS = [
  { icon: UserIcon, title: "Create your account", text: "Sign up with your email. An administrator approves new accounts, then you can sign in on the website or the desktop app." },
  { icon: DatabaseIcon, title: "Choose the database type", text: "Pick PostgreSQL, MySQL, MongoDB or any of the nine supported databases. The form then shows only the fields that database needs." },
  { icon: PlugIcon, title: "Connect both sides", text: "Fill in Backup FROM and Restore TO — type the details, paste a URL or .env, or pick a saved connection — then press Test connection." },
  { icon: TableIcon, title: "Pick what to copy and review", text: "Copy everything or only selected tables. A review screen shows exactly what will change before anything does." },
  { icon: ZapIcon, title: "Run it and follow it live", text: "Watch every step in real time, cancel at any moment, and find the result in your history afterwards." },
];

const COMPARE = [
  { label: "PostgreSQL, MySQL, MariaDB, SQL Server, Oracle, CockroachDB, MongoDB and Redis", web: true, desktop: true },
  { label: "Restore into deployed (remote) databases", web: true, desktop: true },
  { label: "Restore into a database on your own computer (localhost)", web: false, desktop: true },
  { label: "SQLite database files", web: false, desktop: true },
  { label: "Same account, plan, license, saved connections and history", web: true, desktop: true },
  { label: "Live progress, cancel and table selection", web: true, desktop: true },
  { label: "Nothing to install", web: true, desktop: false },
];

const AUDIENCE = [
  { icon: DatabaseIcon, title: "Developers", text: "Pull a fresh copy of staging or production data into your local database in minutes." },
  { icon: SparklesIcon, title: "QA & testing teams", text: "Reset test databases to a known state before every test run." },
  { icon: GlobeIcon, title: "Agencies & freelancers", text: "Move client databases between servers without scripts or command-line tools." },
  { icon: ServerIcon, title: "Database administrators", text: "Controlled, logged copies with approvals, roles and a full history." },
];

const SECURITY = [
  { icon: LockIcon, text: "Saved connections are encrypted (AES-256-GCM), and you can turn saving off at any time." },
  { icon: EyeOffIcon, text: "Passwords are never shown in connection lists, logs or history." },
  { icon: ShieldIcon, text: "Every operation is checked by the server: plan, free operations, license and account status." },
  { icon: CreditCardIcon, text: "Payments run on Stripe — card details never touch our servers." },
  { icon: UsersIcon, text: "New accounts need admin approval; blocked users are signed out everywhere." },
];

const FAQ = [
  {
    q: "Which databases are supported?",
    a: "PostgreSQL, MySQL, MariaDB, SQL Server, Oracle, CockroachDB, MongoDB and Redis on the website and the desktop app, plus SQLite files in the desktop app.",
  },
  {
    q: "Can I copy from one database type to another?",
    a: "No — both sides use the same database type, for example MySQL to MySQL or MongoDB to MongoDB. The servers can be anywhere: a cloud server, your own server or your computer.",
  },
  {
    q: "What happens if a copy fails or I cancel it?",
    a: "PostgreSQL, SQL Server and SQLite roll everything back. MySQL, MariaDB and MongoDB build the copy aside and swap it in only at the end. Oracle, CockroachDB and Redis may be left partly restored — just run it again with Overwrite.",
  },
  { q: "Is there a free plan?", a: "Yes. Every new account gets free operations to try the full product. No card is needed." },
  {
    q: "Do I need the desktop app?",
    a: "Only to restore into a database on your own computer or to copy SQLite files. Everything else — including restoring into deployed databases — works on the website.",
  },
  {
    q: "Are my database passwords saved?",
    a: "Only when a connection is saved — then it is stored encrypted and never shown in lists or logs. You can switch saving off and delete saved connections at any time.",
  },
  { q: "Can I use one subscription on several computers?", a: "Yes. Your license key works on the website and can be activated on more than one computer (the admin sets the limit)." },
  { q: "How do I cancel?", a: "Open Plans & billing and manage your subscription. You keep Premium until the end of the period you paid for." },
];

/* ------------------------------------------------------------------ */
/* Motion: smooth section scrolling, scroll reveal, active section       */
/* ------------------------------------------------------------------ */

const HEADER_OFFSET = 72;
const prefersReducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

/** Glides to a section (eased, ~0.6–1.1 s depending on distance), then lets its title "arrive". */
function scrollToSection(hash) {
  const target = hash === "#top" ? document.body : document.querySelector(hash);
  if (!target) return;
  const startY = window.scrollY;
  const endY = hash === "#top" ? 0 : Math.max(0, target.getBoundingClientRect().top + startY - HEADER_OFFSET);
  window.history.replaceState(null, "", hash === "#top" ? window.location.pathname : hash);
  const arrive = () => {
    const title = target.querySelector?.("[data-arrive]");
    if (!title) return;
    title.classList.remove("section-arrive");
    void title.offsetWidth; // restart the animation
    title.classList.add("section-arrive");
  };
  if (prefersReducedMotion()) {
    window.scrollTo(0, endY);
    return;
  }
  const distance = endY - startY;
  const duration = Math.min(1100, Math.max(600, Math.abs(distance) * 0.45));
  const start = performance.now();
  const step = (now) => {
    const progress = Math.min(1, (now - start) / duration);
    window.scrollTo(0, startY + distance * easeInOutCubic(progress));
    if (progress < 1) window.requestAnimationFrame(step);
    else arrive();
  };
  window.requestAnimationFrame(step);
}

/** Reveals [data-reveal] elements as they scroll into view, tracks the section on screen and the scroll progress. */
function useLandingMotion(rootRef, progressRef) {
  const [active, setActive] = useState("");
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const items = [...root.querySelectorAll("[data-reveal]")];
    items.forEach((el) => el.classList.add("reveal"));
    if (prefersReducedMotion() || !("IntersectionObserver" in window)) {
      items.forEach((el) => el.classList.add("is-visible"));
      return undefined;
    }
    const reveal = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            reveal.unobserve(entry.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 }
    );
    items.forEach((el) => reveal.observe(el));
    return () => reveal.disconnect();
  }, [rootRef]);

  useEffect(() => {
    const sections = NAV.map((item) => document.querySelector(item.href)).filter(Boolean);
    const spy = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) setActive(`#${visible.target.id}`);
      },
      { rootMargin: "-40% 0px -55% 0px", threshold: [0, 0.25, 0.5, 1] }
    );
    sections.forEach((section) => spy.observe(section));
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const ratio = max > 0 ? Math.min(1, window.scrollY / max) : 0;
        if (progressRef.current) progressRef.current.style.transform = "scaleX(" + ratio + ")";
        setShowTop(ratio > 0.08);
        if (window.scrollY < 300) setActive("");
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      spy.disconnect();
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [progressRef]);

  // Opened with a #section link: glide there once the page has rendered.
  useEffect(() => {
    if (window.location.hash && NAV.some((item) => item.href === window.location.hash)) {
      const timer = setTimeout(() => scrollToSection(window.location.hash), 350);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, []);

  return { active, showTop };
}

/** true once the element has been on screen (for count-ups and similar one-time effects). */
function useSeen(ref) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return undefined;
    if (!("IntersectionObserver" in window)) {
      setSeen(true);
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setSeen(true), { threshold: 0.4 });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, seen]);
  return seen;
}

/** Pointer-following glow for cards with the .spotlight class. */
const spotlight = (event) => {
  const box = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty("--x", `${event.clientX - box.left}px`);
  event.currentTarget.style.setProperty("--y", `${event.clientY - box.top}px`);
};

/** In-page link that glides to its section instead of jumping. */
function SectionLink({ href, className = "", onNavigate, children, ...rest }) {
  const onClick = useCallback(
    (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
      event.preventDefault();
      onNavigate?.();
      scrollToSection(href);
    },
    [href, onNavigate]
  );
  return (
    <a href={href} onClick={onClick} className={className} {...rest}>
      {children}
    </a>
  );
}

/** Renders a translated sentence whose {slot} placeholders are replaced by React nodes. */
const withSlots = (text, slots) =>
  String(text)
    .split(/\{(\w+)\}/)
    .map((part, index) => (index % 2 === 1 ? <Fragment key={index}>{slots[part] ?? `{${part}}`}</Fragment> : part));

/* ------------------------------------------------------------------ */
/* Pieces                                                               */
/* ------------------------------------------------------------------ */

function SectionTitle({ eyebrow, title, text }) {
  return (
    <div className="mx-auto mb-12 max-w-2xl text-center" data-reveal>
      <p className="eyebrow mb-2">{eyebrow}</p>
      <h2 className="text-3xl font-light tracking-[-0.035em] sm:text-[42px] sm:leading-[1.08]" data-arrive>
        {title}
      </h2>
      {text && <p className="mt-3 text-[15px] leading-relaxed text-muted">{text}</p>}
    </div>
  );
}

/** Square text badge standing in for a database (no logos). */
function EngineMono({ engine, size = "md" }) {
  const box = size === "lg" ? "h-12 w-12 text-[15px] rounded-2xl" : size === "sm" ? "h-6 w-6 text-[9.5px] rounded-md" : "h-9 w-9 text-[12px] rounded-xl";
  return (
    <span className={`inline-flex shrink-0 items-center justify-center bg-linear-to-br font-mono font-bold text-white shadow-md shadow-black/20 ring-1 ring-inset ring-white/20 ${engine.hue} ${box}`} aria-hidden>
      {engine.mono}
    </span>
  );
}

/** Headline word that types out each database name in turn. */
function TypedEngine() {
  const [index, setIndex] = useState(0);
  const [text, setText] = useState(ENGINES[0].label);
  const [phase, setPhase] = useState("hold"); // type | hold | erase

  useEffect(() => {
    const word = ENGINES[index].label;
    if (prefersReducedMotion()) {
      const timer = setTimeout(() => {
        const next = (index + 1) % ENGINES.length;
        setIndex(next);
        setText(ENGINES[next].label);
      }, 2400);
      return () => clearTimeout(timer);
    }
    let timer;
    if (phase === "hold") timer = setTimeout(() => setPhase("erase"), 1900);
    else if (phase === "erase") {
      if (text.length === 0) {
        setIndex((index + 1) % ENGINES.length);
        setPhase("type");
      } else timer = setTimeout(() => setText(text.slice(0, -1)), 38);
    } else if (text.length < word.length) timer = setTimeout(() => setText(word.slice(0, text.length + 1)), 75);
    else setPhase("hold");
    return () => clearTimeout(timer);
  }, [index, phase, text]);

  return (
    // Its own line, so the headline does not reflow while the name is typed.
    <span className="block min-h-[1.12em] whitespace-nowrap" dir="ltr">
      <span className="type-caret gradient-text">{text}</span>
    </span>
  );
}

/**
 * Hero illustration: a small app window that really "runs" a copy for the selected database —
 * pick another database and it starts again. Cycles through all of them on its own until clicked.
 */
function CopySimulator() {
  const { t } = useI18n();
  const [engineId, setEngineId] = useState("postgres");
  const [auto, setAuto] = useState(true);
  const [progress, setProgress] = useState(0);
  const [run, setRun] = useState(0);
  const engine = ENGINES.find((item) => item.id === engineId);
  const sim = SIM[engineId];
  const safety = SAFETY[engine.safety];

  useEffect(() => {
    setProgress(0);
    if (prefersReducedMotion()) {
      setProgress(100);
      return undefined;
    }
    const started = performance.now();
    const duration = 5200;
    let frame = 0;
    const tick = (now) => {
      const value = Math.min(100, ((now - started) / duration) * 100);
      setProgress(value);
      if (value < 100) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [engineId, run]);

  // When a run is done: the next database (auto mode) or a replay a little later.
  useEffect(() => {
    if (progress < 100 || prefersReducedMotion()) return undefined;
    const timer = setTimeout(() => {
      if (auto) setEngineId(ENGINES[(ENGINES.findIndex((item) => item.id === engineId) + 1) % ENGINES.length].id);
      else setRun((value) => value + 1);
    }, auto ? 1700 : 4000);
    return () => clearTimeout(timer);
  }, [progress, auto, engineId]);

  const pick = (id) => {
    setAuto(false);
    if (id === engineId) setRun((value) => value + 1);
    else setEngineId(id);
  };

  const finish = { transaction: "Committing the transaction", staged: "Swapping in the new copy", none: "Recreating keys and indexes" }[engine.safety];
  const step =
    progress < 6 ? ["Connecting", 1] : progress < 14 ? ["Reading the structure", 2] : progress < 90 ? ["Copying data", 3] : progress < 100 ? [finish, 4] : ["Done", 5];
  const dataShare = Math.min(1, Math.max(0, (progress - 14) / 76));
  const unitLabel = { rows: "rows", documents: "documents", keys: "keys" }[sim.unit];
  const copied = sim.items.reduce((sum, [, count], index) => sum + Math.round(count * Math.min(1, Math.max(0, dataShare * sim.items.length - index))), 0);

  return (
    <div className="relative mx-auto w-full max-w-xl">
      <div className="pointer-events-none absolute -inset-6 rounded-[2rem] bg-linear-to-br from-violet-600/25 via-fuchsia-500/10 to-transparent blur-2xl" />
      <div className="panel relative overflow-hidden" dir="ltr">
        <div className="flex items-center gap-1.5 border-b border-line px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
          <span className="ml-3 truncate text-[11.5px] text-faint">DB Backup &amp; Restore</span>
          <span className={`ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${TONES[safety.tone].chip}`}>
            <ShieldIcon size={10} /> {t(safety.short)}
          </span>
        </div>

        {/* Database tabs */}
        <div className="flex gap-1 overflow-x-auto border-b border-line px-3 py-2 [scrollbar-width:none]" role="tablist" aria-label={t("Try a database")}>
          {ENGINES.map((item) => {
            const selected = item.id === engineId;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => pick(item.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium transition-all ${
                  selected ? "bg-accent/15 text-ink ring-1 ring-inset ring-accent/40" : "text-faint hover:bg-tint/[0.04] hover:text-ink"
                }`}
              >
                <EngineMono engine={item} size="sm" />
                {item.label}
              </button>
            );
          })}
        </div>

        <div key={`${engineId}-${run}`} className="animate-fade-in">
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-4 pt-5 sm:gap-3 sm:px-5">
            <div className="rounded-xl border border-line bg-raised/60 p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-mono font-medium uppercase tracking-wider text-sky-300">
                <ServerIcon size={12} /> {t("Backup FROM")}
              </p>
              <p className="mt-1 truncate font-mono text-[12px] text-ink">{sim.from}</p>
              <p className="truncate font-mono text-[11px] text-faint">{sim.fromDb || "\u00a0"}</p>
            </div>
            <svg className="h-6 w-8 sm:w-16" viewBox="0 0 64 24" aria-hidden>
              <path d="M0 12 H64" stroke="var(--color-line)" strokeWidth="2" />
              {progress < 100 && <path d="M0 12 H64" stroke="var(--color-accent)" strokeWidth="2.5" strokeDasharray="6 6" strokeLinecap="round" className="animate-flow" />}
            </svg>
            <div className="rounded-xl border border-line bg-raised/60 p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-mono font-medium uppercase tracking-wider text-fuchsia-300">
                <MonitorIcon size={12} /> {t("Restore TO")}
              </p>
              <p className="mt-1 truncate font-mono text-[12px] text-ink">{sim.to}</p>
              <p className="truncate font-mono text-[11px] text-faint">{sim.toDb || "\u00a0"}</p>
            </div>
          </div>
          <div className="space-y-2.5 p-5">
            {sim.items.map(([name, count], index) => {
              const pct = Math.round(Math.min(1, Math.max(0, dataShare * sim.items.length - index)) * 100);
              return (
                <div key={name} className="flex items-center gap-3">
                  <span className="w-24 shrink-0 truncate font-mono text-[11.5px] text-muted sm:w-28">{name}</span>
                  <span className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-track">
                    <span className="absolute inset-y-0 left-0 rounded-full bg-linear-to-r from-violet-500 to-fuchsia-500" style={{ width: `${pct}%` }} />
                  </span>
                  <span className="w-16 text-right font-mono text-[11px] tabular-nums text-faint">{Math.round((count * pct) / 100).toLocaleString("en-US")}</span>
                  <span className="w-4">{pct === 100 && <CheckIcon size={13} className="animate-pop-in text-emerald-400" />}</span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="relative border-t border-line bg-raised/40 px-5 py-3 text-[11.5px]">
          <span className="absolute inset-x-0 top-0 h-0.5 origin-left bg-linear-to-r from-violet-500 to-fuchsia-500" style={{ transform: `scaleX(${progress / 100})` }} />
          <div className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-1.5 text-muted">
              {progress >= 100 ? <CheckIcon size={13} className="text-emerald-400" /> : <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-accent" />}
              <span className="truncate">
                {t("Step")} {step[1]} / 5 · {t(step[0])}
              </span>
            </span>
            <span className="shrink-0 font-mono tabular-nums text-faint">
              {copied.toLocaleString("en-US")} {t(unitLabel)}
            </span>
            <span className="w-10 shrink-0 text-right font-semibold tabular-nums text-accent-soft">{Math.floor(progress)}%</span>
          </div>
        </div>
      </div>
      <p className="mt-3 text-center text-[12px] text-faint">
        {auto ? t("A simulated run — pick a database above to try it.") : (
          <button type="button" onClick={() => setAuto(true)} className="inline-flex items-center gap-1 font-medium text-accent-soft hover:text-ink">
            <RefreshIcon size={12} /> {t("Cycle through all databases")}
          </button>
        )}
      </p>
    </div>
  );
}

/** Endless strip of database names. */
function EngineMarquee() {
  const row = [...ENGINES, ...ENGINES];
  return (
    <div className="marquee overflow-hidden py-5" dir="ltr" aria-hidden>
      <div className="marquee-track gap-3">
        {row.map((engine, index) => (
          <span key={`${engine.id}-${index}`} className="inline-flex items-center gap-2 rounded-full border border-line bg-panel/70 py-1.5 pe-4 ps-1.5 text-[13px] font-medium text-muted">
            <EngineMono engine={engine} size="sm" />
            {engine.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** A number that counts up once it scrolls into view. */
function CountUp({ value, suffix = "" }) {
  const ref = useRef(null);
  const seen = useSeen(ref);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!seen) return undefined;
    if (prefersReducedMotion()) {
      setShown(value);
      return undefined;
    }
    const started = performance.now();
    let frame = 0;
    const tick = (now) => {
      const ratio = Math.min(1, (now - started) / 1100);
      setShown(Math.round(value * (1 - Math.pow(1 - ratio, 3))));
      if (ratio < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [seen, value]);
  return (
    <span ref={ref} className="tabular-nums">
      {shown}
      {suffix}
    </span>
  );
}

/** "Pick your database": the list of databases and, for the chosen one, exactly what the app asks for and copies. */
function DatabaseExplorer() {
  const { t } = useI18n();
  const [engineId, setEngineId] = useState("postgres");
  const [copied, setCopied] = useState(false);
  const engine = ENGINES.find((item) => item.id === engineId);
  const safety = SAFETY[engine.safety];
  const tone = TONES[safety.tone];

  useEffect(() => setCopied(false), [engineId]);

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(engine.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable */
    }
  };

  const onKeyDown = (event) => {
    const index = ENGINES.findIndex((item) => item.id === engineId);
    const rtl = document.documentElement.dir === "rtl";
    const step = { ArrowDown: 1, ArrowRight: rtl ? -1 : 1, ArrowUp: -1, ArrowLeft: rtl ? 1 : -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = ENGINES[(index + step + ENGINES.length) % ENGINES.length];
    setEngineId(next.id);
    document.getElementById(`engine-tab-${next.id}`)?.focus();
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)]" data-reveal>
      <div className="grid grid-cols-3 content-start gap-2 sm:gap-3" role="tablist" aria-label={t("Supported databases")} aria-orientation="vertical" onKeyDown={onKeyDown}>
        {ENGINES.map((item) => {
          const selected = item.id === engineId;
          return (
            <button
              key={item.id}
              id={`engine-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="engine-panel"
              tabIndex={selected ? 0 : -1}
              onClick={() => setEngineId(item.id)}
              onPointerMove={spotlight}
              className={`spotlight group flex flex-col items-center gap-2 rounded-2xl border p-3 text-center transition-all duration-300 sm:p-4 ${
                selected
                  ? "border-accent/60 bg-accent/10 shadow-[0_0_0_4px_rgb(139_92_246/0.10)]"
                  : "border-line bg-panel/70 hover:-translate-y-0.5 hover:border-line-strong"
              }`}
            >
              <span className={`transition-transform duration-300 ${selected ? "scale-110" : "group-hover:scale-105"}`}>
                <EngineMono engine={item} />
              </span>
              <span className={`text-[12px] font-semibold sm:text-[13px] ${selected ? "text-ink" : "text-muted"}`}>{item.label}</span>
              <span className={`h-1 w-1 rounded-full ${TONES[SAFETY[item.safety].tone].dot} ${selected ? "opacity-100" : "opacity-50"}`} aria-hidden />
            </button>
          );
        })}
      </div>

      <div id="engine-panel" role="tabpanel" aria-labelledby={`engine-tab-${engine.id}`} className="panel relative overflow-hidden">
        <div className={`hud-line bg-linear-to-r ${engine.hue}`} />
        <div key={engine.id} className="animate-fade-in space-y-5 p-5 sm:p-6">
          <div className="flex flex-wrap items-start gap-4">
            <EngineMono engine={engine} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xl font-bold">{engine.label}</h3>
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${tone.chip}`}>
                  <ShieldIcon size={11} /> {t(safety.title)}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-tint/[0.05] px-2 py-0.5 text-[11px] font-medium text-muted ring-1 ring-inset ring-line">
                  {engine.desktopOnly ? <MonitorIcon size={11} /> : <GlobeIcon size={11} />}
                  {engine.desktopOnly ? t("Desktop app") : t("Website & desktop app")}
                </span>
              </div>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{t(engine.tagline)}</p>
            </div>
          </div>

          <div>
            <p className="eyebrow mb-2">{t("What you enter")}</p>
            <div className="flex flex-wrap gap-1.5">
              {engine.fields.map((field, index) => (
                <span
                  key={field}
                  style={{ animationDelay: `${index * 45}ms` }}
                  className="animate-pop-in inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-field/70 px-2.5 py-1 text-[12px] text-ink"
                >
                  <CheckIcon size={11} className="text-emerald-400" /> {t(field)}
                </span>
              ))}
              {engine.more.map((field) => (
                <span key={field} className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-line-strong px-2.5 py-1 text-[12px] text-faint">
                  <SlidersIcon size={11} /> {t(field)}
                </span>
              ))}
            </div>
            <p className="mt-2 text-[11.5px] text-faint">
              {engine.more.length
                ? t("Only these fields are shown. Dashed ones wait under More options until you need them.")
                : t("Only these fields are shown — nothing else to fill in.")}
            </p>
          </div>

          <div>
            <p className="eyebrow mb-2">{engine.desktopOnly ? t("Or just paste the path") : t("Or just paste the address")}</p>
            <div className="flex items-center gap-2 rounded-xl border border-line bg-field/80 py-1.5 pe-1.5 ps-3" dir="ltr">
              <code className="min-w-0 flex-1 truncate font-mono text-[12px] text-accent-soft">{engine.url}</code>
              <button type="button" onClick={() => void copyUrl()} className="btn-ghost btn-sm shrink-0" aria-label={t("Copy example")}>
                {copied ? <CheckIcon size={12} className="text-emerald-400" /> : <CopyIcon size={12} />}
                {copied ? t("Copied") : t("Copy")}
              </button>
            </div>
          </div>

          <div>
            <p className="eyebrow mb-2">{t("What gets copied")}</p>
            <div className="flex flex-wrap gap-1.5">
              {engine.copies.map((item) => (
                <span key={item} className="rounded-md bg-accent/10 px-2 py-0.5 text-[12px] font-medium text-accent-soft ring-1 ring-inset ring-accent/20">
                  {t(item)}
                </span>
              ))}
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-line bg-raised/40 p-3.5">
            <span className={`mt-0.5 h-8 w-1 shrink-0 rounded-full bg-linear-to-b ${tone.bar}`} aria-hidden />
            <p className="text-[12.5px] leading-relaxed text-muted">
              <span className="font-semibold text-ink">{t("If a run fails:")}</span> {t(safety.text)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Bento grid of features with a glow that follows the pointer. */
function FeatureGrid() {
  const { t } = useI18n();
  return (
    <div className="grid grid-flow-row-dense gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {FEATURES.map(({ icon: Icon, title, text, wide, deco }, index) => (
        <div
          key={title}
          data-reveal
          onPointerMove={spotlight}
          style={{ transitionDelay: `${(index % 4) * 80}ms` }}
          className={`spotlight panel group relative overflow-hidden p-6 hover:-translate-y-1 hover:border-accent/40 ${wide ? "sm:col-span-2" : ""}`}
        >
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-accent/15 text-accent-soft ring-1 ring-inset ring-accent/30 transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110">
            <Icon size={19} />
          </span>
          <h3 className="mt-4 text-[16px] font-semibold">{t(title)}</h3>
          <p className="mt-1.5 max-w-md text-[13.5px] leading-relaxed text-muted">{t(text)}</p>
          {deco === "engines" && (
            <div className="mt-5 flex flex-wrap gap-1.5">
              {ENGINES.map((engine) => (
                <span key={engine.id} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-field/60 py-0.5 pe-2.5 ps-0.5 text-[11.5px] text-muted transition-colors group-hover:border-line-strong">
                  <EngineMono engine={engine} size="sm" /> {engine.label}
                </span>
              ))}
            </div>
          )}
          {deco === "progress" && (
            <div className="mt-5 flex items-center gap-3" dir="ltr" aria-hidden>
              <span className="relative h-2 flex-1 overflow-hidden rounded-full bg-track">
                <span className="landing-progress absolute inset-y-0 left-0 rounded-full bg-linear-to-r from-violet-500 to-fuchsia-500" />
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[11px] font-semibold text-rose-300">
                <BanIcon size={11} /> {t("Cancel")}
              </span>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/** Small picture of what each "How it works" step looks like in the app. */
function StepPreview({ index }) {
  const { t } = useI18n();
  const field = (label, value, mono = true) => (
    <div className="space-y-1">
      <p className="text-[10.5px] font-medium text-faint">{t(label)}</p>
      <p className={`rounded-lg border border-line-strong bg-field/80 px-2.5 py-1.5 text-[11.5px] text-ink ${mono ? "font-mono" : ""}`}>{value}</p>
    </div>
  );
  if (index === 0) {
    return (
      <div className="space-y-2.5">
        {field("Email", "you@example.com")}
        {field("Password", "••••••••••")}
        <p className="btn-accent pointer-events-none h-9 w-full">{t("Create account")}</p>
        <p className="flex items-center gap-1.5 text-[11px] text-emerald-300">
          <CheckIcon size={12} /> {t("An administrator approves your account")}
        </p>
      </div>
    );
  }
  if (index === 1) {
    return (
      <div className="grid grid-cols-3 gap-1.5">
        {ENGINES.map((engine, i) => (
          <span
            key={engine.id}
            className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-[10px] font-medium ${i === 6 ? "border-accent/60 bg-accent/10 text-ink" : "border-line text-faint"}`}
          >
            <EngineMono engine={engine} size="sm" />
            {engine.label}
          </span>
        ))}
      </div>
    );
  }
  if (index === 2) {
    return (
      <div className="space-y-2.5">
        <p className="flex items-center gap-2 rounded-lg border border-line bg-field/60 px-2.5 py-1.5 font-mono text-[11px] text-accent-soft" dir="ltr">
          <ClipboardIcon size={12} /> <span className="truncate">mongodb+srv://app:••••@cluster0…</span>
        </p>
        <div className="grid grid-cols-2 gap-2">
          {field("Host", "cluster0.example.net")}
          {field("Database name", "app")}
        </div>
        <p className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/[0.07] px-2.5 py-1.5 text-[11px] text-emerald-300">
          <CheckIcon size={12} /> {t("Connected — 14 collections")}
        </p>
      </div>
    );
  }
  if (index === 3) {
    return (
      <div className="space-y-1.5">
        {[
          ["users", true],
          ["sessions", false],
          ["events", true],
          ["settings", true],
        ].map(([name, on]) => (
          <p key={name} className="flex items-center gap-2 rounded-lg border border-line bg-field/50 px-2.5 py-1.5 font-mono text-[11.5px]">
            <span className={`inline-flex h-4 w-4 items-center justify-center rounded ${on ? "bg-accent text-white" : "border border-line-strong"}`}>{on && <CheckIcon size={10} />}</span>
            <span className={on ? "text-ink" : "text-faint"}>{name}</span>
          </p>
        ))}
        <p className="pt-1 text-[11px] text-faint">{t("3 of 4 collections selected")}</p>
      </div>
    );
  }
  return (
    <div className="space-y-2.5" dir="ltr">
      {[
        ["users", 100],
        ["events", 64],
        ["settings", 0],
      ].map(([name, pct]) => (
        <div key={name} className="flex items-center gap-2">
          <span className="w-16 font-mono text-[11px] text-muted">{name}</span>
          <span className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-track">
            <span className="absolute inset-y-0 left-0 rounded-full bg-linear-to-r from-violet-500 to-fuchsia-500" style={{ width: `${pct}%` }} />
          </span>
          <span className="w-4">{pct === 100 && <CheckIcon size={11} className="text-emerald-400" />}</span>
        </div>
      ))}
      <div className="flex items-center justify-between pt-1 text-[11px]">
        <span className="text-faint">{t("Copying data")} · 61%</span>
        <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 font-semibold text-rose-300">
          <BanIcon size={10} /> {t("Cancel")}
        </span>
      </div>
    </div>
  );
}

/** "How it works": clickable steps that also advance on their own, with a preview of each. */
function HowItWorks() {
  const { t } = useI18n();
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const ref = useRef(null);
  const seen = useSeen(ref);

  useEffect(() => {
    if (paused || !seen || prefersReducedMotion()) return undefined;
    const timer = setTimeout(() => setCurrent((value) => (value + 1) % STEPS.length), 5200);
    return () => clearTimeout(timer);
  }, [current, paused, seen]);

  const step = STEPS[current];
  const StepIcon = step.icon;
  return (
    <div ref={ref} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} data-reveal>
      <ol className="space-y-2">
        {STEPS.map(({ icon: Icon, title }, index) => {
          const active = index === current;
          return (
            <li key={title}>
              <button
                type="button"
                onClick={() => setCurrent(index)}
                aria-current={active ? "step" : undefined}
                className={`relative flex w-full items-center gap-4 overflow-hidden rounded-2xl border p-4 text-start transition-all duration-300 ${
                  active ? "border-accent/50 bg-accent/10" : "border-line bg-panel/60 hover:border-line-strong"
                }`}
              >
                <span
                  className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-all duration-300 ${
                    active ? "bg-linear-to-br from-violet-600 to-fuchsia-600 text-white shadow-lg shadow-violet-950/40" : "bg-raised text-faint"
                  }`}
                >
                  <Icon size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-mono font-medium uppercase tracking-wider text-accent-soft">
                    {t("Step")} {index + 1}
                  </span>
                  <span className={`block text-[15px] font-semibold ${active ? "text-ink" : "text-muted"}`}>{t(title)}</span>
                </span>
                {active && !paused && seen && (
                  <span key={`bar-${current}`} className="step-timer absolute inset-x-0 bottom-0 h-0.5 origin-left bg-linear-to-r from-violet-500 to-fuchsia-500 rtl:origin-right" aria-hidden />
                )}
              </button>
            </li>
          );
        })}
      </ol>
      <div className="panel sticky top-24 overflow-hidden">
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-accent/15 text-accent-soft">
            <StepIcon size={16} />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-mono font-medium uppercase tracking-wider text-accent-soft">
              {t("Step")} {current + 1} / {STEPS.length}
            </p>
            <h3 className="text-[16px] font-semibold">{t(step.title)}</h3>
          </div>
        </div>
        <div key={current} className="animate-fade-up space-y-5 p-5">
          <p className="text-[13.5px] leading-relaxed text-muted">{t(step.text)}</p>
          <div className="rounded-xl border border-line bg-raised/30 p-4">
            <StepPreview index={current} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Check({ ok }) {
  return ok ? (
    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-300 ring-1 ring-inset ring-emerald-400/30">
      <CheckIcon size={13} />
    </span>
  ) : (
    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-tint/[0.04] text-faint ring-1 ring-inset ring-line">
      <CloseIcon size={12} />
    </span>
  );
}

function Pricing() {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  useEffect(() => {
    getPublicPlans()
      .then(setData)
      .catch(() => setData({ plans: [] }));
  }, []);
  const freeUses = data?.free_uses_limit ?? 3;
  const plans = (data?.plans || []).filter((plan) => plan.is_active !== false);
  const intervalLabel = (plan) => {
    const unit = t(plan.interval || "month");
    return plan.interval_count > 1 ? `${plan.interval_count} ${unit}` : unit;
  };

  return (
    <div className="mx-auto grid max-w-4xl gap-5 md:grid-cols-2">
      <div className="panel flex flex-col p-7" data-reveal>
        <p className="text-[13px] font-mono font-medium uppercase tracking-wider text-muted">{t("Free")}</p>
        <p className="kpi-value mt-3 text-[44px]">{formatMoney(0, plans[0]?.currency || "INR")}</p>
        <p className="mt-1 text-[13px] text-faint">{t("{count} operations to try everything", { count: freeUses })}</p>
        <ul className="mt-6 flex-1 space-y-2.5 text-[13.5px]">
          {["All nine databases", "Full copies and table selection", "Live progress and history", "Website and desktop app", "No card needed"].map((item) => (
            <li key={item} className="flex items-start gap-2">
              <CheckIcon size={15} className="mt-0.5 text-emerald-400" /> {t(item)}
            </li>
          ))}
        </ul>
        <Link to="/register" className="btn-ghost mt-7 h-11 w-full">
          {t("Start free")}
        </Link>
      </div>

      {(plans.length ? plans : [null]).slice(0, 3).map((plan, index) => (
        <div key={plan?.id || index} data-reveal style={{ transitionDelay: `${(index + 1) * 100}ms` }} className="panel relative flex flex-col overflow-hidden p-7 ring-1 ring-accent/40">
          <div className="absolute inset-x-0 top-0 hud-line bg-linear-to-r from-violet-600 via-fuchsia-500 to-purple-500" />
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-mono font-medium uppercase tracking-wider text-accent-soft">{plan?.name ? t(plan.name) : t("Premium")}</p>
            <span className="rounded-full bg-accent/15 px-2.5 py-1 text-[11px] font-semibold text-accent-soft">{t("Most popular")}</span>
          </div>
          <p className="kpi-value mt-3 text-[44px]">
            {plan ? formatMoney(plan.amount, plan.currency) : "—"}
            {plan && <span className="text-[15px] font-medium text-faint"> / {intervalLabel(plan)}</span>}
          </p>
          <p className="mt-1 text-[13px] text-faint">{plan?.description ? t(plan.description) : t("Unlimited backups & restores")}</p>
          <ul className="mt-6 flex-1 space-y-2.5 text-[13.5px]">
            {(plan?.benefits?.length ? plan.benefits : ["Unlimited operations", "License key for website and desktop", "Restore into local databases (desktop)", "Cancel anytime"]).map((item) => (
              <li key={item} className="flex items-start gap-2">
                <CheckIcon size={15} className="mt-0.5 text-accent-soft" /> {t(item)}
              </li>
            ))}
          </ul>
          <Link to="/register" className="btn-accent mt-7 h-11 w-full">
            {t("Get Premium")} <ArrowRightIcon size={14} className="rtl:rotate-180" />
          </Link>
        </div>
      ))}
    </div>
  );
}

function FaqItem({ q, a, index = 0 }) {
  const { t } = useI18n();
  return (
    <details data-reveal style={{ transitionDelay: `${index * 60}ms` }} className="group panel px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[14.5px] font-semibold">
        {t(q)}
        <ChevronDownIcon size={16} className="shrink-0 text-faint transition-transform duration-200 group-open:rotate-180" />
      </summary>
      <p className="mt-3 text-[13.5px] leading-relaxed text-muted">{t(a)}</p>
    </details>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                 */
/* ------------------------------------------------------------------ */

export default function LandingPage() {
  const { t } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const rootRef = useRef(null);
  const progressRef = useRef(null);
  const heroRef = useRef(null);
  const { active, showTop } = useLandingMotion(rootRef, progressRef);
  const year = new Date().getFullYear();

  useEffect(() => {
    const previous = document.title;
    document.title = `${t("DB Backup & Restore")} — ${t("Back up & restore 9 types of databases in one click")}`;
    return () => {
      document.title = previous;
    };
  }, [t]);

  // The hero's grid lights up around the pointer.
  const onHeroMove = (event) => {
    const hero = heroRef.current;
    if (!hero) return;
    const box = hero.getBoundingClientRect();
    hero.style.setProperty("--x", `${event.clientX - box.left}px`);
    hero.style.setProperty("--y", `${event.clientY - box.top}px`);
  };

  return (
    <div ref={rootRef} className="min-h-screen overflow-x-clip">
      {/* Navigation */}
      <header className="topbar-fade sticky top-0 z-40">
        <div className="mx-auto flex h-[76px] max-w-[1320px] items-center justify-between gap-3 px-4 sm:px-6">
          <SectionLink href="#top" className="capsule pe-4">
            <BrandMark size="sm" />
            <span className="text-[13px] font-semibold uppercase tracking-[0.16em]">{t("DB Backup & Restore")}</span>
          </SectionLink>
          <nav className="capsule hidden lg:flex" aria-label={t("Main")}>
            {NAV.map((item) => (
              <SectionLink
                key={item.href}
                href={item.href}
                aria-current={active === item.href ? "true" : undefined}
                className={`nav-pill rounded-full px-3.5 py-2 text-[13px] font-medium transition-colors hover:bg-tint/[0.06] hover:text-ink ${active === item.href ? "bg-tint/[0.1] text-ink" : "text-muted"}`}
              >
                {t(item.label)}
              </SectionLink>
            ))}
          </nav>
          <div className="capsule">
            <PreferencesMenu />
            <Link to="/admin/login" className="btn-ghost btn-sm hidden h-9 border-transparent bg-transparent md:inline-flex">
              <ShieldIcon size={13} /> {t("Admin login")}
            </Link>
            <Link to="/login" className="btn-accent btn-sm hidden h-9 sm:inline-flex">
              <LockIcon size={13} /> {t("User login")}
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen((value) => !value)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-tint/10 hover:text-ink lg:hidden"
              aria-label={t("Menu")}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <CloseIcon size={16} /> : <MenuIcon size={16} />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <div className="glass-menu mx-4 animate-scale-in rounded-[24px] px-3 py-3 lg:hidden">
            {NAV.map((item) => (
              <SectionLink
                key={item.href}
                href={item.href}
                onNavigate={() => setMenuOpen(false)}
                aria-current={active === item.href ? "true" : undefined}
                className={`block rounded-lg px-3 py-2.5 text-[14px] hover:bg-tint/[0.04] hover:text-ink ${active === item.href ? "bg-accent/10 text-ink" : "text-muted"}`}
              >
                {t(item.label)}
              </SectionLink>
            ))}
            <div className="mt-2 grid grid-cols-2 gap-2 border-t border-line pt-3">
              <Link to="/login" className="btn-accent h-10">
                <LockIcon size={13} /> {t("User login")}
              </Link>
              <Link to="/admin/login" className="btn-ghost h-10">
                <ShieldIcon size={13} /> {t("Admin login")}
              </Link>
            </div>
          </div>
        )}
        {/* Scroll progress */}
        <div className="absolute inset-x-0 -bottom-px h-[2px] origin-left rtl:origin-right" ref={progressRef} style={{ transform: "scaleX(0)" }} aria-hidden>
          <div className="h-full w-full bg-linear-to-r from-violet-500 via-fuchsia-500 to-purple-400" />
        </div>
      </header>

      {/* Back to top */}
      <button
        type="button"
        onClick={() => scrollToSection("#top")}
        aria-label={t("Back to top")}
        title={t("Back to top")}
        className={`fixed bottom-6 end-6 z-40 inline-flex h-11 w-11 items-center justify-center rounded-full bg-linear-to-br from-violet-600 to-fuchsia-600 text-white shadow-lg shadow-violet-950/40 ring-1 ring-white/20 transition-all duration-300 hover:-translate-y-0.5 hover:brightness-110 ${showTop ? "opacity-100" : "pointer-events-none translate-y-3 opacity-0"}`}
      >
        <ArrowUpIcon size={16} />
      </button>

      <main id="top">
        {/* Hero */}
        <section ref={heroRef} onPointerMove={onHeroMove} className="hero-spot relative">
          <div className="hero-grid pointer-events-none absolute inset-0" aria-hidden />
          <div className="pointer-events-none absolute -top-40 left-1/2 h-[36rem] w-[36rem] -translate-x-1/2 animate-float rounded-full bg-violet-600/20 blur-3xl" />
          <div className="relative mx-auto grid max-w-[1200px] grid-cols-1 items-center gap-14 px-4 pb-12 pt-16 sm:px-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:pt-24">
            <div className="stagger min-w-0">
              <p className="inline-flex items-center gap-2 rounded-full border border-glow/35 bg-glow/10 px-3 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-glow">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping-slow rounded-full bg-accent-soft/70" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-accent-soft" />
                </span>
                {t("New: 9 database types · Web & Windows desktop")}
              </p>
              <h1 className="mt-5 text-4xl font-extralight leading-[1.04] tracking-[-0.045em] sm:text-5xl lg:text-[62px]">
                {withSlots(t("Back up & restore {engine} databases in one click."), { engine: <TypedEngine /> })}
              </h1>
              <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-muted">
                {t("Copy a whole database or just the parts you need — PostgreSQL, MySQL, MongoDB, Redis and more — from any server to a deployed database or to your own computer, with live progress, full history and safety checks built in.")}
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link to="/register" className="btn-accent h-12 px-6 text-[14px]">
                  {t("Start free")} <ArrowRightIcon size={15} className="rtl:rotate-180" />
                </Link>
                <Link to="/login" className="btn-ghost h-12 px-5 text-[14px]">
                  <LockIcon size={14} /> {t("User login")}
                </Link>
                <DesktopDownloadButton className="h-12" />
              </div>
              <SectionLink href="#databases" className="group mt-5 inline-flex items-center gap-1.5 text-[13px] font-medium text-accent-soft hover:text-ink">
                {t("Find your database")}
                <ChevronDownIcon size={14} className="transition-transform duration-300 group-hover:translate-y-0.5" />
              </SectionLink>
              <ul className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-muted">
                {["No card needed to start", "Encrypted saved connections", "English · العربية · हिन्दी"].map((item) => (
                  <li key={item} className="flex items-center gap-1.5">
                    <CheckIcon size={14} className="text-emerald-400" /> {t(item)}
                  </li>
                ))}
              </ul>
            </div>
            <div className="min-w-0 animate-fade-up [animation-delay:200ms]">
              <CopySimulator />
            </div>
          </div>
          <div className="relative">
            <EngineMarquee />
          </div>
        </section>

        {/* Numbers */}
        <section className="border-y border-line/70 bg-panel/40">
          <div className="mx-auto grid max-w-[1200px] grid-cols-2 gap-6 px-4 py-9 sm:px-6 md:grid-cols-4">
            {[
              { value: 9, label: t("Database types") },
              { value: 3, label: t("Safety models, chosen per database") },
              { value: 2, label: t("Apps — website and desktop") },
              { value: 100, suffix: "%", label: t("Of runs checked by the server") },
            ].map((item) => (
              <div key={item.label} data-reveal className="text-center">
                <p className="gradient-text kpi-value text-3xl sm:text-[44px]">
                  <CountUp value={item.value} suffix={item.suffix} />
                </p>
                <p className="mt-1 text-[12.5px] text-faint">{item.label}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Databases */}
        <section id="databases" className="mx-auto max-w-[1200px] scroll-mt-20 px-4 py-24 sm:px-6">
          <SectionTitle
            eyebrow={t("Databases")}
            title={t("Pick your database — see exactly what it takes")}
            text={t("Each database asks only for what its own documentation requires. Choose one to see the fields, an example address, what gets copied and how a failed run is handled.")}
          />
          <DatabaseExplorer />
        </section>

        {/* Features */}
        <section id="features" className="scroll-mt-20 border-y border-line/70 bg-panel/30">
          <div className="mx-auto max-w-[1200px] px-4 py-24 sm:px-6">
            <SectionTitle
              eyebrow={t("Features")}
              title={t("Everything you need to move databases safely")}
              text={t("Built for teams who copy data between environments every day — without scripts, dumps or guesswork.")}
            />
            <FeatureGrid />
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="mx-auto max-w-[1200px] scroll-mt-20 px-4 py-24 sm:px-6">
          <SectionTitle eyebrow={t("How it works")} title={t("From sign-up to your first restore in five steps")} text={t("A short guide to using DB Backup & Restore on the website or the desktop app.")} />
          <HowItWorks />
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link to="/register" className="btn-accent h-11 px-5">
              {t("Create your free account")} <ArrowRightIcon size={14} className="rtl:rotate-180" />
            </Link>
          </div>
        </section>

        {/* Safety & security */}
        <section className="border-y border-line/70 bg-panel/30">
          <div className="mx-auto max-w-[1200px] px-4 py-24 sm:px-6">
            <SectionTitle
              eyebrow={t("Safety")}
              title={t("Your data stays under your control")}
              text={t("Every database gets the strongest protection it supports — and security is checked on the server for every single operation, not just in the app.")}
            />
            <div className="grid gap-4 md:grid-cols-3">
              {Object.entries(SAFETY).map(([key, model], index) => {
                const tone = TONES[model.tone];
                return (
                  <div key={key} data-reveal onPointerMove={spotlight} style={{ transitionDelay: `${index * 90}ms` }} className="spotlight panel relative overflow-hidden p-6">
                    <div className={`absolute inset-x-0 top-0 hud-line bg-linear-to-r ${tone.bar}`} />
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ring-1 ring-inset ${tone.chip}`}>
                      <ShieldIcon size={12} /> {t(model.short)}
                    </span>
                    <h3 className="mt-4 text-[18px] font-bold">{t(model.title)}</h3>
                    <p className="mt-2 text-[13px] leading-relaxed text-muted">{t(model.text)}</p>
                    <div className="mt-5 flex flex-wrap gap-1.5">
                      {ENGINES.filter((engine) => engine.safety === key).map((engine) => (
                        <span key={engine.id} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-field/60 py-0.5 pe-2.5 ps-0.5 text-[11.5px] font-medium text-muted">
                          <EngineMono engine={engine} size="sm" /> {engine.label}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {SECURITY.map(({ icon: Icon, text }, index) => (
                <li key={text} data-reveal style={{ transitionDelay: `${index * 70}ms` }} className="panel flex flex-col gap-3 p-4 text-[13px] leading-relaxed">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300">
                    <Icon size={15} />
                  </span>
                  {t(text)}
                </li>
              ))}
            </ul>
            <p className="mt-6 text-center text-[12.5px] text-faint" data-reveal>
              <FileTextIcon size={12} className="me-1 inline" />
              {t("Before any run starts, you type the name of the Restore TO database to confirm it.")}
            </p>
          </div>
        </section>

        {/* Web vs desktop */}
        <section id="web-desktop" className="mx-auto max-w-[1200px] scroll-mt-20 px-4 py-24 sm:px-6">
          <SectionTitle
            eyebrow={t("Web & desktop")}
            title={t("Use it in your browser or on your computer")}
            text={t("Both apps share the same account, plan, license, saved connections and history. The desktop app adds restoring into databases on your own computer and SQLite files.")}
          />
          <div className="mx-auto grid max-w-4xl gap-4 md:grid-cols-2">
            {[
              { icon: GlobeIcon, title: "Website", text: "Open it in any browser and copy between servers you can reach — nothing to install.", key: "web" },
              { icon: MonitorIcon, title: "Desktop app", text: "Everything the website does, plus restores into localhost and SQLite files on your Windows computer.", key: "desktop" },
            ].map(({ icon: Icon, title, text, key }, index) => (
              <div key={key} data-reveal onPointerMove={spotlight} style={{ transitionDelay: `${index * 90}ms` }} className="spotlight panel p-6">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-linear-to-br from-violet-600 to-fuchsia-600 text-white shadow-lg shadow-violet-950/40">
                    <Icon size={19} />
                  </span>
                  <h3 className="text-[18px] font-bold">{t(title)}</h3>
                </div>
                <p className="mt-3 text-[13.5px] leading-relaxed text-muted">{t(text)}</p>
                <ul className="mt-4 space-y-2">
                  {COMPARE.map((row) => (
                    <li key={row.label} className={`flex items-start gap-2.5 text-[13px] ${row[key] ? "text-ink" : "text-faint line-through decoration-faint/40"}`}>
                      <span className="mt-px">
                        <Check ok={row[key]} />
                      </span>
                      <span className="pt-0.5">{t(row.label)}</span>
                    </li>
                  ))}
                </ul>
                {key === "desktop" && (
                  <div className="mt-5">
                    <DesktopDownloadButton variant="primary" className="w-full" />
                  </div>
                )}
                {key === "web" && (
                  <Link to="/register" className="btn-ghost mt-5 w-full">
                    {t("Start free")} <ArrowRightIcon size={14} className="rtl:rotate-180" />
                  </Link>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Who it is for */}
        <section className="border-y border-line/70 bg-panel/30">
          <div className="mx-auto max-w-[1200px] px-4 py-24 sm:px-6">
            <SectionTitle eyebrow={t("Who it's for")} title={t("Made for teams around the world")} />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {AUDIENCE.map(({ icon: Icon, title, text }, index) => (
                <div key={title} data-reveal onPointerMove={spotlight} style={{ transitionDelay: `${index * 80}ms` }} className="spotlight panel group p-5 hover:-translate-y-1">
                  <Icon size={20} className="text-accent-soft transition-transform duration-300 group-hover:scale-110" />
                  <h3 className="mt-3 text-[15px] font-semibold">{t(title)}</h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{t(text)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="mx-auto max-w-[1200px] scroll-mt-20 px-4 py-24 sm:px-6">
          <SectionTitle eyebrow={t("Pricing")} title={t("Start free. Upgrade when you need more.")} text={t("Simple pricing with no setup fees. Cancel anytime.")} />
          <Pricing />
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-4 pb-24 sm:px-6">
          <SectionTitle eyebrow={t("FAQ")} title={t("Frequently asked questions")} />
          <div className="space-y-3">
            {FAQ.map((item, index) => (
              <FaqItem key={item.q} index={index} {...item} />
            ))}
          </div>
        </section>

        {/* Final call to action */}
        <section className="px-4 pb-24 sm:px-6">
          <div data-reveal className="reveal-zoom relative mx-auto max-w-[1100px] overflow-hidden rounded-3xl bg-linear-to-br from-violet-700 via-purple-700 to-fuchsia-700 px-6 py-14 text-center text-white shadow-2xl shadow-violet-950/40 sm:px-12">
            <div className="pointer-events-none absolute -end-20 -top-20 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -start-16 h-72 w-72 rounded-full bg-fuchsia-300/10 blur-3xl" />
            <div className="relative mx-auto mb-6 flex max-w-md flex-wrap justify-center gap-1.5" dir="ltr" aria-hidden>
              {ENGINES.map((engine, index) => (
                <span key={engine.id} className="cta-bob" style={{ animationDelay: `${index * 120}ms` }}>
                  <EngineMono engine={engine} />
                </span>
              ))}
            </div>
            <h2 className="relative text-3xl font-light tracking-[-0.035em] sm:text-[42px] sm:leading-[1.08]">{t("Ready for your first backup & restore?")}</h2>
            <p className="relative mx-auto mt-3 max-w-xl text-[15px] text-white/80">{t("Create an account in a minute and try it free — with any of the nine databases.")}</p>
            <div className="relative mt-8 flex flex-wrap justify-center gap-3">
              <Link to="/register" className="inline-flex h-12 items-center gap-2 rounded-xl bg-white px-6 text-[14px] font-semibold text-violet-700 shadow-lg transition hover:-translate-y-px">
                {t("Start free")} <ArrowRightIcon size={15} className="rtl:rotate-180" />
              </Link>
              <Link to="/login" className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/40 px-5 text-[14px] font-semibold text-white transition hover:bg-white/10">
                <LockIcon size={14} /> {t("User login")}
              </Link>
              <Link to="/admin/login" className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/40 px-5 text-[14px] font-semibold text-white transition hover:bg-white/10">
                <ShieldIcon size={14} /> {t("Admin login")}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line/70">
        <div className="mx-auto flex max-w-[1200px] flex-col items-center justify-between gap-4 px-4 py-8 text-[12.5px] text-faint sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <BrandMark size="sm" />
            <span>
              © {year} {t("DB Backup & Restore")}
            </span>
          </div>
          <nav className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2" aria-label={t("Footer")}>
            <SectionLink href="#databases" className="hover:text-ink">
              {t("Databases")}
            </SectionLink>
            <SectionLink href="#features" className="hover:text-ink">
              {t("Features")}
            </SectionLink>
            <SectionLink href="#pricing" className="hover:text-ink">
              {t("Pricing")}
            </SectionLink>
            <Link to="/register" className="hover:text-ink">
              {t("Create account")}
            </Link>
            <Link to="/login" className="hover:text-ink">
              {t("User login")}
            </Link>
            <Link to="/admin/login" className="hover:text-ink">
              {t("Admin login")}
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
