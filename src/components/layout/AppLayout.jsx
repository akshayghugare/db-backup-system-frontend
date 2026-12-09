import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";

import { listUsers } from "../../api/admin.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useI18n, useT } from "../../i18n/I18nContext.jsx";
import { CloseIcon, CreditCardIcon, DatabaseIcon, LogOutIcon, MenuIcon, ShieldIcon, UsersIcon } from "../Icons.jsx";
import FreeUsesPill from "../billing/FreeUsesPill.jsx";
import { Avatar } from "../ui.jsx";
import UserMenu from "../UserMenu.jsx";
import PreferencesMenu from "../PreferencesMenu.jsx";
import DesktopDownloadButton from "../DesktopDownload.jsx";

export const USERS_CHANGED_EVENT = "db-backup-local:users-changed";

/** Picks the admin console or the user workspace layout from the signed-in role. */
export default function AppLayout(props) {
  const { isAdmin } = useAuth();
  return isAdmin ? <AdminLayout {...props} /> : <UserLayout {...props} />;
}

/* ------------------------------------------------------------------ */
/* Navigation per role (same destinations as before).                  */
/* ------------------------------------------------------------------ */

const USER_NAV = [
  {
    title: null,
    items: [
      { to: "/", end: true, label: "Workspace", Icon: DatabaseIcon },
      { to: "/billing", label: "Plans & billing", Icon: CreditCardIcon },
    ],
  },
];

const ADMIN_NAV = [
  { title: "Operations", items: [{ to: "/", end: true, label: "Backup & Restore", Icon: DatabaseIcon }] },
  {
    title: "Management",
    items: [
      { to: "/admin/users", label: "Users & access", Icon: UsersIcon, badge: "pending" },
      { to: "/admin/billing", label: "Subscriptions & revenue", Icon: CreditCardIcon },
    ],
  },
];

function usePendingCount() {
  const [pending, setPending] = useState(null);
  useEffect(() => {
    listUsers("PENDING")
      .then((data) => setPending(data.counts?.PENDING ?? 0))
      .catch(() => undefined);
    const onChanged = (event) => setPending(event.detail?.PENDING ?? 0);
    window.addEventListener(USERS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(USERS_CHANGED_EVENT, onChanged);
  }, []);
  return pending;
}

/** The current nav item for the path (for the top bar's "room" capsule). */
const findSection = (groups, pathname) => {
  const items = groups.flatMap((group) => group.items);
  const index = items.findIndex((item) => (item.end ? pathname === item.to : pathname.startsWith(item.to)));
  return index >= 0 ? { item: items[index], index } : null;
};

/* ------------------------------------------------------------------ */
/* Pieces                                                              */
/* ------------------------------------------------------------------ */

function Clock() {
  const { language } = useI18n();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);
  let text;
  try {
    text = new Intl.DateTimeFormat(language, { hour: "2-digit", minute: "2-digit" }).format(now);
  } catch {
    text = now.toTimeString().slice(0, 5);
  }
  return <span className="font-mono text-[11px] tabular-nums tracking-[0.08em] text-muted">{text}</span>;
}

function todayLabel(language) {
  try {
    return new Intl.DateTimeFormat(language, { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  } catch {
    return "";
  }
}

function PageHeader({ eyebrow, title, subtitle, actions }) {
  const { t, language } = useI18n();
  if (!title) return null;
  return (
    <header className="mb-7 flex animate-fade-up flex-wrap items-end justify-between gap-5">
      <div className="min-w-0 max-w-4xl">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          {eyebrow && <span className="chip-live">{t(eyebrow)}</span>}
          <span className="label-mono">{todayLabel(language)}</span>
        </div>
        <h1 className="text-[30px] font-light leading-[1.05] tracking-[-0.035em] sm:text-[36px] 2xl:text-[42px]">
          <span className="gradient-text">{title}</span>
        </h1>
        {subtitle && <p className="mt-3 max-w-[80ch] text-[13.5px] leading-relaxed text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

function NavItem({ item, pending, onNavigate }) {
  const t = useT();
  const { Icon } = item;
  const label = t(item.label);
  const badge = item.badge === "pending" && pending > 0 ? pending : null;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      title={label}
      className="nav-item group justify-center p-1.5 2xl:justify-start 2xl:pe-3 data-[drawer=true]:justify-start data-[drawer=true]:pe-3"
      data-drawer={onNavigate ? "true" : undefined}
    >
      <span className="nav-orb">
        <Icon size={16} />
        {badge && (
          <span className={`absolute -end-1 -top-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-bold leading-[18px] text-[#1b1203] shadow-[0_0_12px_rgb(251_191_36/0.6)] 2xl:hidden ${onNavigate ? "hidden" : ""}`}>
            {badge}
          </span>
        )}
      </span>
      <span className={`line-clamp-2 min-w-0 flex-1 leading-snug ${onNavigate ? "" : "hidden 2xl:block"}`}>{label}</span>
      {badge && (
        <span className={`items-center justify-center rounded-full bg-amber-500/20 px-2 py-0.5 font-mono text-[10.5px] font-bold text-amber-300 ring-1 ring-inset ring-amber-400/40 ${onNavigate ? "inline-flex" : "hidden 2xl:inline-flex"}`}>
          {badge}
        </span>
      )}
      {/* Rail tooltip (compact sidebar only) */}
      {!onNavigate && (
        <span className="glass-menu pointer-events-none absolute start-[calc(100%+14px)] top-1/2 z-50 hidden -translate-y-1/2 translate-x-1 whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-medium text-ink opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 lg:block 2xl:hidden rtl:-translate-x-1">
          {label}
        </span>
      )}
    </NavLink>
  );
}

function SidebarContent({ groups, consoleLabel, pending, busy, onNavigate }) {
  const { user, logout } = useAuth();
  const t = useT();
  const drawer = Boolean(onNavigate);
  const wide = drawer ? "" : "hidden 2xl:block";
  return (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className={`flex items-center gap-3 pb-5 pt-5 ${drawer ? "px-5" : "justify-center px-3 2xl:justify-start 2xl:px-5"}`}>
        <span className="brand-orb h-10 w-10" aria-hidden />
        <div className={`min-w-0 leading-tight ${wide}`}>
          <p className="text-[13px] font-semibold tracking-[0.18em]">{t("DB Backup")}</p>
          <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
            {consoleLabel === "Admin console" && <ShieldIcon size={10} />} {t(consoleLabel)}
          </p>
        </div>
      </div>
      <div className="mx-4 h-px bg-linear-to-r from-transparent via-tint/15 to-transparent" />

      <nav className={`flex-1 space-y-5 py-5 ${drawer ? "overflow-y-auto px-4" : "px-3 2xl:px-4"}`} aria-label={t(consoleLabel === "Admin console" ? "Admin navigation" : "Workspace")}>
        {groups.map((group, index) => (
          <div key={group.title ?? index}>
            {group.title && (
              <>
                <p className={`label-mono mb-2.5 px-2 ${wide}`}>{t(group.title)}</p>
                {index > 0 && !drawer && <div className="mx-auto mb-3 h-px w-8 bg-tint/10 2xl:hidden" />}
              </>
            )}
            <div className="space-y-1.5">
              {group.items.map((item) => (
                <NavItem key={item.to} item={item} pending={pending} onNavigate={onNavigate} />
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* Account */}
      <div className={`m-3 rounded-[20px] border border-line/70 bg-field/40 p-2.5 ${drawer ? "" : "2xl:p-3"}`}>
        <div className={`flex items-center gap-3 ${drawer ? "" : "flex-col 2xl:flex-row"}`}>
          <Avatar name={user?.name} />
          <div className={`min-w-0 flex-1 ${wide}`}>
            <p className="truncate text-[13px] font-semibold">{user?.name}</p>
            <p className="truncate text-[11px] text-faint">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={logout}
            disabled={busy}
            title={t("Sign out")}
            aria-label={t("Sign out")}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-faint transition-colors hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-50"
          >
            <LogOutIcon />
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * The shell shared by the user workspace and the admin console: a floating glass sidebar (icon rail on
 * 1024–1535px, full labels from 1536px), a top bar of glass capsules and the page header.
 */
function Shell({ groups, consoleLabel, title, subtitle, actions, busy, children, pending = null, isAdminShell = false }) {
  const t = useT();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const found = findSection(groups, location.pathname);
  const sectionLabel = found ? t(found.item.label) : title || t(consoleLabel);
  const SectionIcon = found?.item.Icon ?? DatabaseIcon;
  const roomNo = String((found?.index ?? 0) + 1).padStart(2, "0");

  return (
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <aside className="panel fixed inset-y-4 start-4 z-30 hidden w-[84px] rounded-[28px] lg:block 2xl:w-[252px]">
        <SidebarContent groups={groups} consoleLabel={consoleLabel} pending={pending} busy={busy} />
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-overlay/70 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="glass-menu absolute inset-y-3 start-3 w-[280px] animate-slide-in-left rounded-[28px]">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute end-3 top-5 inline-flex h-9 w-9 items-center justify-center rounded-full text-faint hover:bg-tint/10 hover:text-ink"
              aria-label={t("Close menu")}
            >
              <CloseIcon size={16} />
            </button>
            <SidebarContent groups={groups} consoleLabel={consoleLabel} pending={pending} busy={busy} onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      <div className="lg:ps-[100px] 2xl:ps-[268px]">
        {/* Top bar: floating capsules */}
        <div className="topbar-fade sticky top-0 z-20">
          <div className="mx-auto flex h-[76px] max-w-[1640px] items-center gap-3 px-4 sm:px-8">
            <div className="capsule min-w-0 pe-4">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-tint/10 hover:text-ink lg:hidden"
                aria-label={t("Open menu")}
              >
                <MenuIcon size={16} />
              </button>
              <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/15 text-glow ring-1 ring-inset ring-glow/25 lg:inline-flex">
                <SectionIcon size={15} />
              </span>
              <div className="flex min-w-0 flex-col leading-tight">
                <span className="truncate font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
                  {t(consoleLabel)} · {roomNo}
                </span>
                <span className="truncate text-[14px] font-medium">{sectionLabel}</span>
              </div>
            </div>

            <div className="flex-1" />

            <div className="capsule shrink-0">
              {isAdminShell && (
                <span className="chip-live chip-ok mx-1 hidden sm:inline-flex">{t("Local only")}</span>
              )}
              <span className="hidden px-2 xl:inline">
                <Clock />
              </span>
              {!isAdminShell && <FreeUsesPill />}
              <DesktopDownloadButton className="hidden sm:inline-flex" />
              <PreferencesMenu compact />
              <UserMenu disabled={busy} />
            </div>
          </div>
        </div>

        <main className="mx-auto max-w-[1640px] px-4 pb-14 pt-3 sm:px-8">
          <PageHeader eyebrow={consoleLabel} title={title} subtitle={subtitle} actions={actions} />
          {children}
        </main>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* User workspace                                                       */
/* ------------------------------------------------------------------ */

export function UserLayout({ title, subtitle, actions, busy = false, children }) {
  return (
    <Shell groups={USER_NAV} consoleLabel="Workspace" title={title} subtitle={subtitle} actions={actions} busy={busy}>
      {children}
    </Shell>
  );
}

/* ------------------------------------------------------------------ */
/* Admin console                                                        */
/* ------------------------------------------------------------------ */

export function AdminLayout({ title, subtitle, actions, busy = false, children }) {
  const pending = usePendingCount();
  return (
    <Shell groups={ADMIN_NAV} consoleLabel="Admin console" title={title} subtitle={subtitle} actions={actions} busy={busy} pending={pending} isAdminShell>
      {children}
    </Shell>
  );
}
