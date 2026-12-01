import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { formatMoney, getPublicPlans } from "../api/billing.js";
import DesktopDownloadButton from "../components/DesktopDownload.jsx";
import {
  ActivityIcon,
  ArrowRightIcon,
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  CreditCardIcon,
  DatabaseIcon,
  GlobeIcon,
  HistoryIcon,
  KeyIcon,
  LayersIcon,
  LockIcon,
  MenuIcon,
  MonitorIcon,
  ArrowUpIcon,
  PlugIcon,
  ServerIcon,
  ShieldIcon,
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
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#web-desktop", label: "Web & desktop" },
  { href: "#pricing", label: "Pricing" },
  { href: "#faq", label: "FAQ" },
];

const FEATURES = [
  { icon: LayersIcon, title: "Complete copies", text: "Schemas, tables, primary and foreign keys, indexes, sequences and every row — copied exactly." },
  { icon: TableIcon, title: "Pick only the tables you need", text: "Choose tables one by one. Related tables are added for you, so relationships always stay valid." },
  { icon: ActivityIcon, title: "Live progress", text: "Follow every step and every table in real time — rows copied, speed and time left." },
  { icon: ServerIcon, title: "Restore anywhere", text: "Restore into a deployed database from the website, or into a database on your own computer with the desktop app." },
  { icon: ShieldIcon, title: "Safe by design", text: "Each restore runs in a single transaction. Overwriting a database needs you to type its name first." },
  { icon: HistoryIcon, title: "History of every run", text: "See what was copied, when, by whom and how long it took. Your history follows you on web and desktop." },
  { icon: KeyIcon, title: "License keys", text: "Premium comes with a license key you can activate on the website and on your computers." },
  { icon: UsersIcon, title: "Admin console", text: "Approve or block users, manage plans and prices, promotions, payments and licenses from one place." },
];

const STEPS = [
  { icon: UserIcon, title: "Create your account", text: "Sign up with your email. An administrator approves new accounts, then you can sign in on the website or the desktop app." },
  { icon: CreditCardIcon, title: "Choose a plan", text: "Start with free operations, or subscribe to Premium for unlimited runs. Payments are handled securely by Stripe." },
  { icon: PlugIcon, title: "Connect your databases", text: "Enter the source and destination connection details and press Test connection. Credentials are used for that run only." },
  { icon: TableIcon, title: "Pick tables and review", text: "Copy the whole database or only selected tables. A review screen shows exactly what will happen before anything changes." },
  { icon: ZapIcon, title: "Run and follow it live", text: "Start the backup & restore and watch every step. When it is done, the result and history are saved for your team." },
];

const COMPARE = [
  { label: "Restore into deployed (remote) databases", web: true, desktop: true },
  { label: "Restore into a database on your own computer (localhost)", web: false, desktop: true },
  { label: "Same account, plan, license and history", web: true, desktop: true },
  { label: "Live progress and table selection", web: true, desktop: true },
  { label: "Payments and plan changes", web: true, desktop: true },
  { label: "Nothing to install", web: true, desktop: false },
];

const AUDIENCE = [
  { icon: DatabaseIcon, title: "Developers", text: "Pull a fresh copy of staging or production data into your local database in minutes." },
  { icon: SparklesIcon, title: "QA & testing teams", text: "Reset test databases to a known state before every test run." },
  { icon: GlobeIcon, title: "Agencies & freelancers", text: "Move client databases between servers without scripts or command-line tools." },
  { icon: ServerIcon, title: "Database administrators", text: "Controlled, logged copies with approvals, roles and a full history." },
];

const SECURITY = [
  "Database passwords you type are used for one run and never stored.",
  "Every operation is checked by the server: plan, free operations, license and account status.",
  "Payments run on Stripe — card details never touch our servers.",
  "License keys are stored hashed and encrypted, and can be revoked at any time.",
  "New accounts need admin approval; blocked users are signed out everywhere.",
];

const FAQ = [
  { q: "Which databases are supported?", a: "PostgreSQL. You can copy between any PostgreSQL servers you can reach — cloud providers, your own servers or a database on your computer." },
  { q: "Is there a free plan?", a: "Yes. Every new account gets free operations to try the full product. No card is needed." },
  { q: "Do I need the desktop app?", a: "Only to restore into a database on your own computer. Everything else — including restoring into deployed databases — works on the website." },
  { q: "Are my database passwords saved?", a: "No. Connection details are used for the run you start and are not stored on the server." },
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

/* ------------------------------------------------------------------ */
/* Pieces                                                               */
/* ------------------------------------------------------------------ */

function SectionTitle({ eyebrow, title, text }) {
  return (
    <div className="mx-auto mb-12 max-w-2xl text-center" data-reveal>
      <p className="eyebrow mb-2">{eyebrow}</p>
      <h2 className="text-3xl font-bold tracking-tight sm:text-4xl" data-arrive>
        {title}
      </h2>
      {text && <p className="mt-3 text-[15px] leading-relaxed text-muted">{text}</p>}
    </div>
  );
}

/** Hero illustration: a small app window copying tables from a server to a local database. */
function HeroVisual() {
  const { t } = useI18n();
  const rows = [
    { name: "customers", rows: "12,480", pct: 100 },
    { name: "orders", rows: "86,902", pct: 100 },
    { name: "order_items", rows: "241,377", pct: 68 },
    { name: "products", rows: "3,204", pct: 0 },
  ];
  return (
    <div className="relative mx-auto w-full max-w-xl">
      <div className="pointer-events-none absolute -inset-6 rounded-[2rem] bg-linear-to-br from-violet-600/25 via-fuchsia-500/10 to-transparent blur-2xl" />
      <div className="panel relative overflow-hidden" dir="ltr">
        <div className="flex items-center gap-1.5 border-b border-line px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
          <span className="ml-3 truncate text-[11.5px] text-faint">DB Backup &amp; Restore</span>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-4 pt-5 sm:gap-3 sm:px-5">
          <div className="rounded-xl border border-line bg-raised/60 p-3">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-300">
              <ServerIcon size={12} /> {t("Source")}
            </p>
            <p className="mt-1 truncate font-mono text-[12px] text-ink">prod.db.cloud:5432</p>
            <p className="truncate font-mono text-[11px] text-faint">shop_production</p>
          </div>
          <svg className="h-6 w-8 sm:w-16" viewBox="0 0 64 24" aria-hidden>
            <path d="M0 12 H64" stroke="var(--color-line)" strokeWidth="2" />
            <path d="M0 12 H64" stroke="var(--color-accent)" strokeWidth="2.5" strokeDasharray="6 6" strokeLinecap="round" className="animate-flow" />
          </svg>
          <div className="rounded-xl border border-line bg-raised/60 p-3">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-fuchsia-300">
              <MonitorIcon size={12} /> {t("Destination")}
            </p>
            <p className="mt-1 truncate font-mono text-[12px] text-ink">localhost:5432</p>
            <p className="truncate font-mono text-[11px] text-faint">shop_local</p>
          </div>
        </div>
        <div className="space-y-2.5 p-5">
          {rows.map((row) => (
            <div key={row.name} className="flex items-center gap-3">
              <span className="w-20 shrink-0 truncate font-mono text-[11.5px] text-muted sm:w-24">{row.name}</span>
              <span className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-track">
                <span
                  className={`absolute inset-y-0 left-0 rounded-full bg-linear-to-r from-violet-500 to-fuchsia-500 ${row.pct > 0 && row.pct < 100 ? "animate-pulse" : ""}`}
                  style={{ width: `${row.pct}%` }}
                />
              </span>
              <span className="w-16 text-right font-mono text-[11px] text-faint">{row.rows}</span>
              <span className="w-4">{row.pct === 100 && <CheckIcon size={13} className="text-emerald-400" />}</span>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between border-t border-line bg-raised/40 px-5 py-3 text-[11.5px]">
          <span className="text-muted">
            {t("Step")} 4 / 6 · {t("Copying data")}
          </span>
          <span className="font-semibold text-accent-soft">73%</span>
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
        <p className="text-[13px] font-semibold uppercase tracking-wider text-muted">{t("Free")}</p>
        <p className="mt-3 text-4xl font-bold">{formatMoney(0, plans[0]?.currency || "INR")}</p>
        <p className="mt-1 text-[13px] text-faint">{t("{count} operations to try everything", { count: freeUses })}</p>
        <ul className="mt-6 flex-1 space-y-2.5 text-[13.5px]">
          {["Full copies and table selection", "Live progress and history", "Website and desktop app", "No card needed"].map((item) => (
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
          <div className="absolute inset-x-0 top-0 h-1 bg-linear-to-r from-violet-600 via-fuchsia-500 to-purple-500" />
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-semibold uppercase tracking-wider text-accent-soft">{plan?.name ? t(plan.name) : t("Premium")}</p>
            <span className="rounded-full bg-accent/15 px-2.5 py-1 text-[11px] font-semibold text-accent-soft">{t("Most popular")}</span>
          </div>
          <p className="mt-3 text-4xl font-bold">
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
  const { active, showTop } = useLandingMotion(rootRef, progressRef);
  const year = new Date().getFullYear();

  useEffect(() => {
    const previous = document.title;
    document.title = `${t("DB Backup & Restore")} — ${t("PostgreSQL backup & restore in one click")}`;
    return () => {
      document.title = previous;
    };
  }, [t]);

  return (
    <div ref={rootRef} className="min-h-screen overflow-x-clip">
      {/* Navigation */}
      <header className="sticky top-0 z-40 border-b border-line/70 bg-page/75 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6">
          <SectionLink href="#top" className="flex items-center gap-2.5">
            <BrandMark size="sm" />
            <span className="text-[15px] font-bold tracking-tight">{t("DB Backup & Restore")}</span>
          </SectionLink>
          <nav className="hidden items-center gap-1 lg:flex" aria-label={t("Main")}>
            {NAV.map((item) => (
              <SectionLink
                key={item.href}
                href={item.href}
                aria-current={active === item.href ? "true" : undefined}
                className={`nav-pill rounded-lg px-3 py-2 text-[13px] font-medium transition-colors hover:bg-tint/[0.04] hover:text-ink ${active === item.href ? "text-ink" : "text-muted"}`}
              >
                {t(item.label)}
              </SectionLink>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <PreferencesMenu />
            <Link to="/admin/login" className="btn-ghost btn-sm hidden h-9 md:inline-flex">
              <ShieldIcon size={13} /> {t("Admin login")}
            </Link>
            <Link to="/login" className="btn-accent btn-sm hidden h-9 sm:inline-flex">
              <LockIcon size={13} /> {t("User login")}
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen((value) => !value)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line text-muted hover:text-ink lg:hidden"
              aria-label={t("Menu")}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <CloseIcon size={16} /> : <MenuIcon size={16} />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <div className="animate-fade-in border-t border-line bg-panel px-4 py-3 lg:hidden">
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
        <section className="relative">
          <div className="pointer-events-none absolute -top-40 left-1/2 h-[36rem] w-[36rem] -translate-x-1/2 animate-float rounded-full bg-violet-600/20 blur-3xl" />
          <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-center gap-14 px-4 pb-20 pt-16 sm:px-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:pt-24">
            <div className="stagger min-w-0">
              <p className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-[12px] font-semibold text-accent-soft">
                <SparklesIcon size={12} /> {t("For PostgreSQL · Web & Windows desktop")}
              </p>
              <h1 className="mt-5 text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl lg:text-[56px]">
                {t("Back up & restore PostgreSQL databases")} <span className="gradient-text">{t("in one click.")}</span>
              </h1>
              <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-muted">
                {t("Copy a whole database or just the tables you need — from any server to a deployed database or to your own computer — with live progress, full history and safety checks built in.")}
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
              <SectionLink href="#how-it-works" className="group mt-5 inline-flex items-center gap-1.5 text-[13px] font-medium text-accent-soft hover:text-ink">
                {t("See how it works")}
                <ChevronDownIcon size={14} className="transition-transform duration-300 group-hover:translate-y-0.5" />
              </SectionLink>
              <ul className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-muted">
                {["No card needed to start", "Passwords never stored", "English · العربية · हिन्दी"].map((item) => (
                  <li key={item} className="flex items-center gap-1.5">
                    <CheckIcon size={14} className="text-emerald-400" /> {t(item)}
                  </li>
                ))}
              </ul>
            </div>
            <div className="min-w-0 animate-fade-up [animation-delay:200ms]">
              <HeroVisual />
            </div>
          </div>
        </section>

        {/* Highlights strip */}
        <section className="border-y border-line/70 bg-panel/40">
          <div className="mx-auto grid max-w-[1200px] grid-cols-2 gap-6 px-4 py-8 sm:px-6 md:grid-cols-4">
            {[
              { value: t("Schema + data"), label: t("Exact copies") },
              { value: t("Any table"), label: t("Selective restore") },
              { value: t("Real time"), label: t("Progress for every step") },
              { value: t("Web + Desktop"), label: t("One account everywhere") },
            ].map((item) => (
              <div key={item.label} data-reveal className="text-center">
                <p className="gradient-text text-xl font-bold sm:text-2xl">{item.value}</p>
                <p className="mt-1 text-[12.5px] text-faint">{item.label}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Features */}
        <section id="features" className="mx-auto max-w-[1200px] scroll-mt-20 px-4 py-24 sm:px-6">
          <SectionTitle
            eyebrow={t("Features")}
            title={t("Everything you need to move databases safely")}
            text={t("Built for teams who copy data between environments every day — without scripts, dumps or guesswork.")}
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ icon: Icon, title, text }, index) => (
              <div key={title} data-reveal style={{ transitionDelay: `${(index % 4) * 80}ms` }} className="panel group p-5 hover:-translate-y-1 hover:border-accent/40">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent-soft ring-1 ring-inset ring-accent/30 transition-transform group-hover:scale-110">
                  <Icon size={18} />
                </span>
                <h3 className="mt-4 text-[15px] font-semibold">{t(title)}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{t(text)}</p>
              </div>
            ))}
          </div>
        </section>

        {/* How it works — guide */}
        <section id="how-it-works" className="scroll-mt-20 border-y border-line/70 bg-panel/30">
          <div className="mx-auto max-w-[1200px] px-4 py-24 sm:px-6">
            <SectionTitle eyebrow={t("How it works")} title={t("From sign-up to your first restore in five steps")} text={t("A short guide to using DB Backup & Restore on the website or the desktop app.")} />
            <ol className="relative mx-auto max-w-3xl space-y-5">
              <span className="absolute bottom-6 start-[23px] top-6 w-px bg-linear-to-b from-violet-500/60 via-fuchsia-500/40 to-transparent" aria-hidden />
              {STEPS.map(({ icon: Icon, title, text }, index) => (
                <li key={title} data-reveal style={{ transitionDelay: `${index * 90}ms` }} className="relative flex gap-5">
                  <span className="relative z-10 inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-violet-600 to-fuchsia-600 text-white shadow-lg shadow-violet-950/40">
                    <Icon size={18} />
                  </span>
                  <div className="panel flex-1 p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-accent-soft">
                      {t("Step")} {index + 1}
                    </p>
                    <h3 className="mt-1 text-[16px] font-semibold">{t(title)}</h3>
                    <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{t(text)}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-10 flex flex-wrap justify-center gap-3">
              <Link to="/register" className="btn-accent h-11 px-5">
                {t("Create your free account")} <ArrowRightIcon size={14} className="rtl:rotate-180" />
              </Link>
            </div>
          </div>
        </section>

        {/* Web vs desktop */}
        <section id="web-desktop" className="mx-auto max-w-[1200px] scroll-mt-20 px-4 py-24 sm:px-6">
          <SectionTitle
            eyebrow={t("Web & desktop")}
            title={t("Use it in your browser or on your computer")}
            text={t("Both apps share the same account, plan, license and history. The desktop app adds one thing: restoring into databases on your own computer.")}
          />
          <div className="panel mx-auto max-w-3xl overflow-hidden" data-reveal>
            <table className="w-full text-[13.5px]">
              <thead className="bg-raised/60 text-[12px] uppercase tracking-wider text-faint">
                <tr>
                  <th className="px-5 py-3 text-start font-semibold">{t("Feature")}</th>
                  <th className="px-5 py-3 text-center font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <GlobeIcon size={13} /> {t("Website")}
                    </span>
                  </th>
                  <th className="px-5 py-3 text-center font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <MonitorIcon size={13} /> {t("Desktop app")}
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {COMPARE.map((row) => (
                  <tr key={row.label} className="border-t border-line">
                    <td className="px-5 py-3.5">{t(row.label)}</td>
                    <td className="px-5 py-3.5 text-center">
                      <Check ok={row.web} />
                    </td>
                    <td className="px-5 py-3.5 text-center">
                      <Check ok={row.desktop} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-8 flex justify-center">
            <DesktopDownloadButton />
          </div>
        </section>

        {/* Who it is for */}
        <section className="border-y border-line/70 bg-panel/30">
          <div className="mx-auto max-w-[1200px] px-4 py-24 sm:px-6">
            <SectionTitle eyebrow={t("Who it's for")} title={t("Made for teams around the world")} />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {AUDIENCE.map(({ icon: Icon, title, text }, index) => (
                <div key={title} data-reveal style={{ transitionDelay: `${index * 80}ms` }} className="panel p-5">
                  <Icon size={20} className="text-accent-soft" />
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

        {/* Security */}
        <section className="border-y border-line/70 bg-panel/30">
          <div className="mx-auto grid max-w-[1200px] items-center gap-12 px-4 py-24 sm:px-6 lg:grid-cols-2">
            <div data-reveal>
              <p className="eyebrow mb-2">{t("Security")}</p>
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl" data-arrive>
                {t("Your data stays under your control")}
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-muted">{t("Security is checked on the server for every single operation — not just in the app.")}</p>
            </div>
            <ul className="space-y-3">
              {SECURITY.map((item, index) => (
                <li key={item} data-reveal style={{ transitionDelay: `${index * 70}ms` }} className="panel flex items-start gap-3 p-4 text-[13.5px]">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300">
                    <ShieldIcon size={14} />
                  </span>
                  {t(item)}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-4 py-24 sm:px-6">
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
            <h2 className="relative text-3xl font-bold tracking-tight sm:text-4xl">{t("Ready for your first backup & restore?")}</h2>
            <p className="relative mx-auto mt-3 max-w-xl text-[15px] text-white/80">{t("Create an account in a minute and try it free.")}</p>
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
