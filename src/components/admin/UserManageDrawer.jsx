import { useEffect, useState } from "react";

import {
  addBonusFreeUses,
  blockUser,
  cancelSubscription,
  issueLicense,
  resetFreeUses,
  resetLicenseDevices,
  revokeLicense,
  setComplimentaryPremium,
  unblockUser,
} from "../../api/admin.js";
import { BanIcon, CloseIcon, CreditCardIcon, GiftIcon, KeyIcon, MonitorIcon, PlusIcon, RefreshIcon, SpinnerIcon, UnlockIcon, ZapIcon } from "../Icons.jsx";
import { Alert, Avatar, Field } from "../ui.jsx";
import { ConfirmDialog } from "./AdminModal.jsx";
import { BlockedPill, FreeRunsMeter, LicenseStatePill, PlanCell, isLiveSubscription } from "./BillingBadges.jsx";
import { formatDate, formatDateTime, formatMoney } from "./format.js";
import Portal from "../Portal.jsx";
import { useT } from "../../i18n/I18nContext.jsx";

function Section({ icon, title, hint, children }) {
  return (
    <section className="rounded-2xl border border-line bg-raised/30 p-4">
      <h4 className="flex items-center gap-2 text-[13px] font-semibold text-ink">
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-accent/15 text-accent-soft">{icon}</span>
        {title}
      </h4>
      {hint && <p className="mt-1.5 text-[12px] leading-relaxed text-faint">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-xl border border-line bg-field/60 px-3 py-2">
      <p className="text-[10.5px] font-mono font-medium uppercase tracking-wider text-faint">{label}</p>
      <p className="mt-0.5 text-[13.5px] font-semibold text-ink">{value}</p>
    </div>
  );
}

/**
 * Side drawer with every per-user action (block, free operations, license, complimentary premium, subscription).
 * Calls the admin API itself; `onChanged(text, tone)` lets the page show a notice and reload the table.
 */
export default function UserManageDrawer({ user: initialUser, onClose, onChanged }) {
  const t = useT();
  const [user, setUser] = useState(initialUser);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [blockReason, setBlockReason] = useState("");
  const [bonus, setBonus] = useState("1");
  const [days, setDays] = useState("30");
  const [revokeReason, setRevokeReason] = useState("");

  useEffect(() => setUser(initialUser), [initialUser]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape" && !confirm && !busy) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, confirm, busy]);

  const run = async (key, action, describe) => {
    setBusy(key);
    setError(null);
    setSuccess(null);
    try {
      const result = await action();
      const text = describe(result);
      setSuccess(text);
      setConfirm(null);
      onChanged?.(text);
      return result;
    } catch (err) {
      setError(err.message);
      setConfirm(null);
      return null;
    } finally {
      setBusy(null);
    }
  };

  const doBlock = () =>
    run(
      "block",
      async () => {
        const next = await blockUser(user.id, blockReason.trim() || undefined);
        setUser(next);
        setBlockReason("");
        return next;
      },
      (next) => t("{email} is blocked. They can no longer sign in or use the app.", { email: next.email })
    );

  const doUnblock = () =>
    run(
      "unblock",
      async () => {
        const next = await unblockUser(user.id);
        setUser(next);
        return next;
      },
      (next) => t("{email} is unblocked.", { email: next.email })
    );

  const doReset = () =>
    run(
      "reset",
      async () => {
        const next = await resetFreeUses(user.id);
        setUser(next);
        return next;
      },
      (next) => t("Free operations of {email} were reset — {left} of {total} left.", { email: next.email, left: next.free_uses.left, total: next.free_uses.total })
    );

  const bonusValue = Number(bonus);
  const bonusValid = Number.isInteger(bonusValue) && bonusValue !== 0 && bonusValue >= -100 && bonusValue <= 100;
  const doBonus = () =>
    run(
      "bonus",
      async () => {
        const next = await addBonusFreeUses(user.id, bonusValue);
        setUser(next);
        return next;
      },
      (next) =>
        t(
          bonusValue > 0
            ? Math.abs(bonusValue) === 1
              ? "Added {count} bonus operation for {email} — {left} of {total} left."
              : "Added {count} bonus operations for {email} — {left} of {total} left."
            : Math.abs(bonusValue) === 1
              ? "Removed {count} bonus operation for {email} — {left} of {total} left."
              : "Removed {count} bonus operations for {email} — {left} of {total} left.",
          { count: Math.abs(bonusValue), email: next.email, left: next.free_uses.left, total: next.free_uses.total }
        )
    );

  const daysValue = Number(days);
  const daysValid = Number.isInteger(daysValue) && daysValue >= 0 && daysValue <= 3650;
  const doPremium = () =>
    run(
      "premium",
      async () => {
        const next = await setComplimentaryPremium(user.id, daysValue);
        setUser(next);
        return next;
      },
      (next) =>
        daysValue === 0
          ? t("Complimentary premium removed from {email}.", { email: next.email })
          : t("{email} has complimentary premium until {date}.", { email: next.email, date: formatDate(next.plan?.comp_premium_until) })
    );

  const sub = user.plan?.subscription;
  const liveSub = isLiveSubscription(sub);
  const doCancel = (atPeriodEnd) =>
    run(
      atPeriodEnd ? "cancel-end" : "cancel-now",
      async () => {
        const updated = await cancelSubscription(sub.id, atPeriodEnd);
        setUser((current) => ({
          ...current,
          plan: { ...current.plan, subscription: { ...current.plan.subscription, ...pickSubscription(updated) } },
        }));
        return updated;
      },
      () =>
        atPeriodEnd
          ? t("The subscription of {email} will end on {date}.", { email: user.email, date: formatDate(sub.current_period_end) })
          : t("The subscription of {email} was cancelled immediately.", { email: user.email })
    );

  const license = user.license ?? null;
  const doRevoke = () =>
    run(
      "revoke",
      async () => {
        const reason = revokeReason.trim() || undefined;
        await revokeLicense(license.id, reason);
        setUser((current) => ({
          ...current,
          license: { ...current.license, state: "revoked", revoked_reason: reason ?? null, desktops: 0 },
        }));
        setRevokeReason("");
        return true;
      },
      () => t("The license key ••{last4} of {email} was revoked. It no longer works anywhere.", { last4: license.last4, email: user.email })
    );

  const doResetDevices = () =>
    run(
      "reset-devices",
      async () => {
        const result = await resetLicenseDevices(license.id);
        setUser((current) => ({ ...current, license: { ...current.license, desktops: 0 } }));
        return result;
      },
      (result) => {
        const n = Number(result?.reset) || 0;
        return t(n === 1 ? "Signed the key of {email} out of {count} computer." : "Signed the key of {email} out of {count} computers.", { email: user.email, count: n });
      }
    );

  const doIssue = () =>
    run(
      "issue",
      async () => {
        const result = await issueLicense(user.id);
        if (result?.user) setUser(result.user);
        return result;
      },
      (result) =>
        result?.user?.license?.last4
          ? t("Issued a new license key for {email} (ending in {last4}). They can copy it from Plans & billing.", { email: user.email, last4: result.user.license.last4 })
          : t("Issued a new license key for {email}. They can copy it from Plans & billing.", { email: user.email })
    );

  const locked = user.role === "admin";
  const freeUses = user.free_uses ?? { used: 0, total: 0, left: 0, bonus: 0 };
  const compActive = user.plan?.source === "complimentary" || Boolean(user.plan?.comp_premium_until);

  return (
    <Portal>
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 animate-fade-in bg-overlay/60 backdrop-blur-sm" onClick={() => !busy && !confirm && onClose()} />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={t("Manage {email}", { email: user.email })}
        className="drawer-in absolute inset-y-3 end-3 flex w-[calc(100%-1.5rem)] max-w-[460px] flex-col overflow-hidden rounded-[30px] glass-menu"
      >
        <div className="hud-line bg-linear-to-r from-violet-600 via-fuchsia-500 to-purple-500" />
        <div className="flex items-start gap-3 border-b border-line px-5 py-4">
          <Avatar name={user.name} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 truncate text-[15px] font-semibold">
              {user.name}
              {user.blocked && <BlockedPill reason={user.blocked_reason} />}
            </p>
            <p className="truncate text-[12px] text-faint">
              <span dir="ltr">{user.email}</span>
            </p>
            <div className="mt-2">
              <PlanCell plan={user.plan} license={user.license} />
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(busy)}
            aria-label={t("Close")}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-faint transition-colors hover:bg-raised hover:text-ink"
          >
            <CloseIcon size={16} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          <div className="grid grid-cols-2 gap-2.5">
            <Stat label={t("Operations completed")} value={(user.runs_total ?? 0).toLocaleString("en-IN")} />
            <Stat label={t("Paid total")} value={formatMoney(user.total_paid ?? 0, "INR")} />
            <Stat label={t("Free operations left")} value={t("{left} of {total}", { left: freeUses.left, total: freeUses.total })} />
            <Stat label={t("Hit free limit")} value={user.free_limit_reached_at ? formatDate(user.free_limit_reached_at) : t("Never")} />
          </div>

          {success && (
            <Alert key={success} tone="success">
              {success}
            </Alert>
          )}
          {error && <Alert tone="error">{error}</Alert>}

          {locked ? (
            <Alert tone="info">{t("Admin accounts cannot be blocked or changed here.")}</Alert>
          ) : (
            <>
              <Section
                icon={user.blocked ? <UnlockIcon size={14} /> : <BanIcon size={14} />}
                title={t("Access")}
                hint={
                  user.blocked
                    ? user.blocked_reason
                      ? t("Blocked {date} — “{reason}”.", { date: formatDateTime(user.blocked_at), reason: user.blocked_reason })
                      : t("Blocked {date}.", { date: formatDateTime(user.blocked_at) })
                    : t("A blocked user cannot sign in or use the website, the desktop app or the API.")
                }
              >
                {user.blocked ? (
                  <button type="button" className="btn-ghost btn-sm border-emerald-500/30 text-emerald-300" onClick={doUnblock} disabled={Boolean(busy)}>
                    {busy === "unblock" ? <SpinnerIcon /> : <UnlockIcon />} {t("Unblock")}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-ghost btn-sm border-rose-500/30 text-rose-300 enabled:hover:border-rose-400/60 enabled:hover:bg-rose-500/15 enabled:hover:text-rose-200"
                    onClick={() => setConfirm("block")}
                    disabled={Boolean(busy)}
                  >
                    <BanIcon /> {t("Block user…")}
                  </button>
                )}
              </Section>

              <Section
                icon={<ZapIcon size={14} />}
                title={t("Free operations")}
                hint={t("Reset starts the free-operations counter again from now. The date they first hit the limit is kept for conversion analytics.")}
              >
                <div className="mb-3">
                  <FreeRunsMeter freeUses={freeUses} tier={user.plan?.tier} freePlanActive={user.free_plan_active} />
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <button type="button" className="btn-ghost btn-sm" onClick={() => setConfirm("reset")} disabled={Boolean(busy) || freeUses.used === 0}>
                    {busy === "reset" ? <SpinnerIcon /> : <RefreshIcon />} {t("Reset free operations")}
                  </button>
                  <form
                    className="flex items-end gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (bonusValid) void doBonus();
                    }}
                  >
                    <label className="block">
                      <span className="sr-only">{t("Bonus operations")}</span>
                      <input
                        type="number"
                        min={-100}
                        max={100}
                        step={1}
                        value={bonus}
                        onChange={(event) => setBonus(event.target.value)}
                        className="field h-8 w-20 rounded-lg px-2 text-[12px]"
                        aria-label={t("Bonus operations to add (negative removes)")}
                      />
                    </label>
                    <button type="submit" className="btn-ghost btn-sm" disabled={Boolean(busy) || !bonusValid}>
                      {busy === "bonus" ? <SpinnerIcon /> : <PlusIcon />} {t("Add bonus operations")}
                    </button>
                  </form>
                </div>
                {!bonusValid && bonus !== "" && <p className="mt-1.5 text-[11px] text-amber-300">{t("Use a whole number from -100 to 100 (not 0).")}</p>}
              </Section>

              <Section
                icon={<KeyIcon size={14} />}
                title={t("License")}
                hint={
                  license
                    ? license.state === "revoked"
                      ? license.revoked_reason
                        ? t("Revoked — “{reason}”. Issue a new key if they should keep using Premium.", { reason: license.revoked_reason })
                        : t("Revoked. Issue a new key if they should keep using Premium.")
                      : t("One key per subscriber. It unlocks Premium on the website and on a limited number of desktop computers.")
                    : t("A key is created when they subscribe — or issue one here (linked to their latest subscription).")
                }
              >
                {license ? (
                  <div className="mb-3 flex flex-wrap items-center gap-2 text-[12.5px]">
                    <code dir="ltr" className="rounded-md border border-line bg-field/70 px-2 py-1 font-mono text-[12px] text-ink">
                      {t("Key ••{last4}", { last4: license.last4 })}
                    </code>
                    <LicenseStatePill state={license.state} />
                    {license.state !== "revoked" && (
                      <span className="inline-flex items-center gap-1 text-[11.5px] text-faint">
                        <MonitorIcon size={11} /> {t(license.desktops === 1 ? "{count} computer" : "{count} computers", { count: license.desktops ?? 0 })}
                      </span>
                    )}
                  </div>
                ) : (
                  <p className="mb-3 text-[12.5px] font-medium text-muted">{t("No license")}</p>
                )}
                <div className="flex flex-wrap gap-2">
                  {license && license.state !== "revoked" && (
                    <>
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        onClick={() => setConfirm("reset-devices")}
                        disabled={Boolean(busy) || !(license.desktops > 0)}
                        title={license.desktops > 0 ? undefined : t("No computers are signed in with this key")}
                      >
                        {busy === "reset-devices" ? <SpinnerIcon /> : <MonitorIcon />} {t("Sign out all computers")}
                      </button>
                      <button
                        type="button"
                        className="btn-ghost btn-sm border-rose-500/30 text-rose-300 enabled:hover:border-rose-400/60 enabled:hover:bg-rose-500/15 enabled:hover:text-rose-200"
                        onClick={() => setConfirm("revoke")}
                        disabled={Boolean(busy)}
                      >
                        <BanIcon /> {t("Revoke…")}
                      </button>
                    </>
                  )}
                  {(!license || license.state === "revoked") && (
                    <button type="button" className="btn-ghost btn-sm" onClick={() => setConfirm("issue")} disabled={Boolean(busy)}>
                      {busy === "issue" ? <SpinnerIcon /> : <KeyIcon />} {t("Issue new key")}
                    </button>
                  )}
                </div>
              </Section>

              <Section
                icon={<GiftIcon size={14} />}
                title={t("Complimentary premium")}
                hint={
                  compActive
                    ? t("Active until {date}. Setting new days starts from today; 0 removes it.", { date: formatDate(user.plan?.comp_premium_until) })
                    : t("Give premium without payment for a number of days (counted from today). 0 removes it.")
                }
              >
                <form
                  className="flex flex-wrap items-end gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (daysValid) void doPremium();
                  }}
                >
                  <div className="w-28">
                    <Field label={t("Days")}>
                      <input
                        type="number"
                        min={0}
                        max={3650}
                        step={1}
                        value={days}
                        onChange={(event) => setDays(event.target.value)}
                        className="field h-8 rounded-lg px-2 text-[12px]"
                      />
                    </Field>
                  </div>
                  <button type="submit" className="btn-ghost btn-sm" disabled={Boolean(busy) || !daysValid}>
                    {busy === "premium" ? <SpinnerIcon /> : <GiftIcon />} {daysValue === 0 ? t("Remove") : t("Grant")}
                  </button>
                  {[7, 30, 365].map((preset) => (
                    <button key={preset} type="button" className="btn-ghost btn-sm px-2 text-[11px]" onClick={() => setDays(String(preset))} disabled={Boolean(busy)}>
                      {t("{count}d", { count: preset })}
                    </button>
                  ))}
                </form>
                {!daysValid && <p className="mt-1.5 text-[11px] text-amber-300">{t("Use a whole number from 0 to 3650.")}</p>}
              </Section>

              {sub && (
                <Section
                  icon={<CreditCardIcon size={14} />}
                  title={t("Subscription")}
                  hint={
                    liveSub
                      ? `${sub.plan_name ?? t("Plan")} · ${t(sub.cancel_at_period_end ? "ends {date}" : "renews {date}", { date: formatDate(sub.current_period_end) })}`
                      : `${sub.plan_name ?? t("Plan")} · ${t("no longer active")}`
                  }
                >
                  {liveSub ? (
                    <div className="flex flex-wrap gap-2">
                      {!sub.cancel_at_period_end && (
                        <button type="button" className="btn-ghost btn-sm" onClick={() => setConfirm("cancel-end")} disabled={Boolean(busy)}>
                          {busy === "cancel-end" && <SpinnerIcon />} {t("Cancel at period end")}
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-ghost btn-sm border-rose-500/30 text-rose-300 enabled:hover:border-rose-400/60 enabled:hover:bg-rose-500/15 enabled:hover:text-rose-200"
                        onClick={() => setConfirm("cancel-now")}
                        disabled={Boolean(busy)}
                      >
                        {busy === "cancel-now" && <SpinnerIcon />} {t("Cancel immediately")}
                      </button>
                    </div>
                  ) : (
                    <p className="text-[12px] text-faint">{t("Nothing to cancel.")}</p>
                  )}
                </Section>
              )}
            </>
          )}
        </div>
      </aside>

      {confirm === "block" && (
        <ConfirmDialog
          title={t("Block {email}?", { email: user.email })}
          confirmLabel={t("Block user")}
          icon={<BanIcon size={18} />}
          busy={busy === "block"}
          onCancel={() => setConfirm(null)}
          onConfirm={doBlock}
        >
          <p>{t("They are signed out everywhere and cannot use the website, the desktop app or the API until you unblock them. An active subscription is not cancelled.")}</p>
          <div className="mt-3">
            <Field label={t("Reason (optional, shown to admins)")}>
              <textarea
                value={blockReason}
                maxLength={500}
                rows={3}
                onChange={(event) => setBlockReason(event.target.value)}
                className="field h-auto py-2"
                placeholder={t("e.g. Multiple accounts to get more free operations")}
              />
            </Field>
          </div>
        </ConfirmDialog>
      )}
      {confirm === "reset" && (
        <ConfirmDialog
          title={t("Reset free operations?")}
          confirmLabel={t("Reset")}
          confirmTone="accent"
          icon={<RefreshIcon size={18} />}
          busy={busy === "reset"}
          onCancel={() => setConfirm(null)}
          onConfirm={doReset}
        >
          {t("{email} gets all {total} free operations again ({used} used so far).", { email: user.email, total: freeUses.total, used: freeUses.used })}
        </ConfirmDialog>
      )}
      {confirm === "revoke" && license && (
        <ConfirmDialog
          title={t("Revoke key ••{last4}?", { last4: license.last4 })}
          confirmLabel={t("Revoke key")}
          icon={<BanIcon size={18} />}
          busy={busy === "revoke"}
          onCancel={() => setConfirm(null)}
          onConfirm={doRevoke}
        >
          <p>
            {t(
              "This is permanent. The key stops working on the website and every computer right away. {email} can only get a new key if you issue one, or by generating a new key while their subscription is active. The subscription itself is not cancelled.",
              { email: user.email }
            )}
          </p>
          <div className="mt-3">
            <Field label={t("Reason (optional, shown to the user)")}>
              <textarea
                value={revokeReason}
                maxLength={300}
                rows={2}
                onChange={(event) => setRevokeReason(event.target.value)}
                className="field h-auto py-2"
                placeholder={t("e.g. Key shared publicly")}
              />
            </Field>
          </div>
        </ConfirmDialog>
      )}
      {confirm === "reset-devices" && license && (
        <ConfirmDialog
          title={t("Sign out all computers?")}
          confirmLabel={t("Sign out all")}
          confirmTone="accent"
          icon={<MonitorIcon size={18} />}
          busy={busy === "reset-devices"}
          onCancel={() => setConfirm(null)}
          onConfirm={doResetDevices}
        >
          {t(
            "The key ••{last4} is signed out of every desktop computer ({count}). The key itself keeps working — {email} can enter it again on the computers they use.",
            { last4: license.last4, count: license.desktops ?? 0, email: user.email }
          )}
        </ConfirmDialog>
      )}
      {confirm === "issue" && (
        <ConfirmDialog
          title={t("Issue a new license key for {email}?", { email: user.email })}
          confirmLabel={t("Issue key")}
          confirmTone="accent"
          icon={<KeyIcon size={18} />}
          busy={busy === "issue"}
          onCancel={() => setConfirm(null)}
          onConfirm={doIssue}
        >
          {t("A new key is created and linked to their latest subscription. It only unlocks Premium while that subscription is active. They can copy it from Plans & billing.")}
        </ConfirmDialog>
      )}
      {(confirm === "cancel-end" || confirm === "cancel-now") && (
        <ConfirmDialog
          title={confirm === "cancel-end" ? t("Cancel at the end of the period?") : t("Cancel the subscription now?")}
          confirmLabel={confirm === "cancel-end" ? t("Cancel at period end") : t("Cancel immediately")}
          confirmTone={confirm === "cancel-end" ? "accent" : "danger"}
          icon={<CreditCardIcon size={18} />}
          busy={busy === confirm}
          onCancel={() => setConfirm(null)}
          onConfirm={() => doCancel(confirm === "cancel-end")}
        >
          {confirm === "cancel-end"
            ? t("{email} keeps premium until {date} and is not charged again.", { email: user.email, date: formatDate(sub?.current_period_end) })
            : t("{email} loses premium right away. Stripe does not refund the current period automatically.", { email: user.email })}
        </ConfirmDialog>
      )}
    </div>
    </Portal>
  );
}

const pickSubscription = (sub) =>
  sub
    ? {
        status: sub.status,
        cancel_at_period_end: sub.cancel_at_period_end,
        current_period_end: sub.current_period_end ?? null,
        plan_name: sub.plan_name,
      }
    : {};
