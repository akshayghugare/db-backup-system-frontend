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
      <p className="text-[10.5px] font-semibold uppercase tracking-wider text-faint">{label}</p>
      <p className="mt-0.5 text-[13.5px] font-semibold text-ink">{value}</p>
    </div>
  );
}

/**
 * Side drawer with every per-user action (block, free operations, license, complimentary premium, subscription).
 * Calls the admin API itself; `onChanged(text, tone)` lets the page show a notice and reload the table.
 */
export default function UserManageDrawer({ user: initialUser, onClose, onChanged }) {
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
      (next) => `${next.email} is blocked. They can no longer sign in or use the app.`
    );

  const doUnblock = () =>
    run(
      "unblock",
      async () => {
        const next = await unblockUser(user.id);
        setUser(next);
        return next;
      },
      (next) => `${next.email} is unblocked.`
    );

  const doReset = () =>
    run(
      "reset",
      async () => {
        const next = await resetFreeUses(user.id);
        setUser(next);
        return next;
      },
      (next) => `Free operations of ${next.email} were reset — ${next.free_uses.left} of ${next.free_uses.total} left.`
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
        `${bonusValue > 0 ? `Added ${bonusValue}` : `Removed ${-bonusValue}`} bonus operation${Math.abs(bonusValue) === 1 ? "" : "s"} for ${next.email} — ${next.free_uses.left} of ${next.free_uses.total} left.`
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
          ? `Complimentary premium removed from ${next.email}.`
          : `${next.email} has complimentary premium until ${formatDate(next.plan?.comp_premium_until)}.`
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
          ? `The subscription of ${user.email} will end on ${formatDate(sub.current_period_end)}.`
          : `The subscription of ${user.email} was cancelled immediately.`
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
      () => `The license key ••${license.last4} of ${user.email} was revoked. It no longer works anywhere.`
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
        return `Signed the key of ${user.email} out of ${n} computer${n === 1 ? "" : "s"}.`;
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
        `Issued a new license key for ${user.email}${result?.user?.license?.last4 ? ` (ending in ${result.user.license.last4})` : ""}. They can copy it from Plans & billing.`
    );

  const locked = user.role === "admin";
  const freeUses = user.free_uses ?? { used: 0, total: 0, left: 0, bonus: 0 };
  const compActive = user.plan?.source === "complimentary" || Boolean(user.plan?.comp_premium_until);

  return (
    <Portal>
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 animate-fade-in bg-black/60 backdrop-blur-sm" onClick={() => !busy && !confirm && onClose()} />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Manage ${user.email}`}
        className="absolute inset-y-0 right-0 flex w-full max-w-[440px] animate-fade-in flex-col border-l border-line bg-[#0e0a1b] shadow-2xl shadow-black/70"
      >
        <div className="h-1 bg-linear-to-r from-violet-600 via-fuchsia-500 to-purple-500" />
        <div className="flex items-start gap-3 border-b border-line px-5 py-4">
          <Avatar name={user.name} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 truncate text-[15px] font-semibold">
              {user.name}
              {user.blocked && <BlockedPill reason={user.blocked_reason} />}
            </p>
            <p className="truncate text-[12px] text-faint">{user.email}</p>
            <div className="mt-2">
              <PlanCell plan={user.plan} license={user.license} />
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(busy)}
            aria-label="Close"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-faint transition-colors hover:bg-raised hover:text-ink"
          >
            <CloseIcon size={16} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          <div className="grid grid-cols-2 gap-2.5">
            <Stat label="Operations completed" value={(user.runs_total ?? 0).toLocaleString("en-IN")} />
            <Stat label="Paid total" value={formatMoney(user.total_paid ?? 0, "INR")} />
            <Stat label="Free operations left" value={`${freeUses.left} of ${freeUses.total}`} />
            <Stat label="Hit free limit" value={user.free_limit_reached_at ? formatDate(user.free_limit_reached_at) : "Never"} />
          </div>

          {success && (
            <Alert key={success} tone="success">
              {success}
            </Alert>
          )}
          {error && <Alert tone="error">{error}</Alert>}

          {locked ? (
            <Alert tone="info">Admin accounts cannot be blocked or changed here.</Alert>
          ) : (
            <>
              <Section
                icon={user.blocked ? <UnlockIcon size={14} /> : <BanIcon size={14} />}
                title="Access"
                hint={
                  user.blocked
                    ? `Blocked ${formatDateTime(user.blocked_at)}${user.blocked_reason ? ` — “${user.blocked_reason}”` : ""}.`
                    : "A blocked user cannot sign in or use the website, the desktop app or the API."
                }
              >
                {user.blocked ? (
                  <button type="button" className="btn-ghost btn-sm border-emerald-500/30 text-emerald-300" onClick={doUnblock} disabled={Boolean(busy)}>
                    {busy === "unblock" ? <SpinnerIcon /> : <UnlockIcon />} Unblock
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-ghost btn-sm border-rose-500/30 text-rose-300 enabled:hover:border-rose-400/60 enabled:hover:bg-rose-500/15 enabled:hover:text-rose-200"
                    onClick={() => setConfirm("block")}
                    disabled={Boolean(busy)}
                  >
                    <BanIcon /> Block user…
                  </button>
                )}
              </Section>

              <Section
                icon={<ZapIcon size={14} />}
                title="Free operations"
                hint="Reset starts the free-operations counter again from now. The date they first hit the limit is kept for conversion analytics."
              >
                <div className="mb-3">
                  <FreeRunsMeter freeUses={freeUses} tier={user.plan?.tier} freePlanActive={user.free_plan_active} />
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <button type="button" className="btn-ghost btn-sm" onClick={() => setConfirm("reset")} disabled={Boolean(busy) || freeUses.used === 0}>
                    {busy === "reset" ? <SpinnerIcon /> : <RefreshIcon />} Reset free operations
                  </button>
                  <form
                    className="flex items-end gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (bonusValid) void doBonus();
                    }}
                  >
                    <label className="block">
                      <span className="sr-only">Bonus operations</span>
                      <input
                        type="number"
                        min={-100}
                        max={100}
                        step={1}
                        value={bonus}
                        onChange={(event) => setBonus(event.target.value)}
                        className="field h-8 w-20 rounded-lg px-2 text-[12px]"
                        aria-label="Bonus operations to add (negative removes)"
                      />
                    </label>
                    <button type="submit" className="btn-ghost btn-sm" disabled={Boolean(busy) || !bonusValid}>
                      {busy === "bonus" ? <SpinnerIcon /> : <PlusIcon />} Add bonus operations
                    </button>
                  </form>
                </div>
                {!bonusValid && bonus !== "" && <p className="mt-1.5 text-[11px] text-amber-300">Use a whole number from -100 to 100 (not 0).</p>}
              </Section>

              <Section
                icon={<KeyIcon size={14} />}
                title="License"
                hint={
                  license
                    ? license.state === "revoked"
                      ? `Revoked${license.revoked_reason ? ` — “${license.revoked_reason}”` : ""}. Issue a new key if they should keep using Premium.`
                      : "One key per subscriber. It unlocks Premium on the website and on a limited number of desktop computers."
                    : "A key is created when they subscribe — or issue one here (linked to their latest subscription)."
                }
              >
                {license ? (
                  <div className="mb-3 flex flex-wrap items-center gap-2 text-[12.5px]">
                    <code className="rounded-md border border-line bg-field/70 px-2 py-1 font-mono text-[12px] text-ink">Key ••{license.last4}</code>
                    <LicenseStatePill state={license.state} />
                    {license.state !== "revoked" && (
                      <span className="inline-flex items-center gap-1 text-[11.5px] text-faint">
                        <MonitorIcon size={11} /> {license.desktops ?? 0} computer{license.desktops === 1 ? "" : "s"}
                      </span>
                    )}
                  </div>
                ) : (
                  <p className="mb-3 text-[12.5px] font-medium text-muted">No license</p>
                )}
                <div className="flex flex-wrap gap-2">
                  {license && license.state !== "revoked" && (
                    <>
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        onClick={() => setConfirm("reset-devices")}
                        disabled={Boolean(busy) || !(license.desktops > 0)}
                        title={license.desktops > 0 ? undefined : "No computers are signed in with this key"}
                      >
                        {busy === "reset-devices" ? <SpinnerIcon /> : <MonitorIcon />} Sign out all computers
                      </button>
                      <button
                        type="button"
                        className="btn-ghost btn-sm border-rose-500/30 text-rose-300 enabled:hover:border-rose-400/60 enabled:hover:bg-rose-500/15 enabled:hover:text-rose-200"
                        onClick={() => setConfirm("revoke")}
                        disabled={Boolean(busy)}
                      >
                        <BanIcon /> Revoke…
                      </button>
                    </>
                  )}
                  {(!license || license.state === "revoked") && (
                    <button type="button" className="btn-ghost btn-sm" onClick={() => setConfirm("issue")} disabled={Boolean(busy)}>
                      {busy === "issue" ? <SpinnerIcon /> : <KeyIcon />} Issue new key
                    </button>
                  )}
                </div>
              </Section>

              <Section
                icon={<GiftIcon size={14} />}
                title="Complimentary premium"
                hint={
                  compActive
                    ? `Active until ${formatDate(user.plan?.comp_premium_until)}. Setting new days starts from today; 0 removes it.`
                    : "Give premium without payment for a number of days (counted from today). 0 removes it."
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
                    <Field label="Days">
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
                    {busy === "premium" ? <SpinnerIcon /> : <GiftIcon />} {daysValue === 0 ? "Remove" : "Grant"}
                  </button>
                  {[7, 30, 365].map((preset) => (
                    <button key={preset} type="button" className="btn-ghost btn-sm px-2 text-[11px]" onClick={() => setDays(String(preset))} disabled={Boolean(busy)}>
                      {preset}d
                    </button>
                  ))}
                </form>
                {!daysValid && <p className="mt-1.5 text-[11px] text-amber-300">Use a whole number from 0 to 3650.</p>}
              </Section>

              {sub && (
                <Section
                  icon={<CreditCardIcon size={14} />}
                  title="Subscription"
                  hint={
                    liveSub
                      ? `${sub.plan_name ?? "Plan"} · ${sub.cancel_at_period_end ? "ends" : "renews"} ${formatDate(sub.current_period_end)}`
                      : `${sub.plan_name ?? "Plan"} · no longer active`
                  }
                >
                  {liveSub ? (
                    <div className="flex flex-wrap gap-2">
                      {!sub.cancel_at_period_end && (
                        <button type="button" className="btn-ghost btn-sm" onClick={() => setConfirm("cancel-end")} disabled={Boolean(busy)}>
                          {busy === "cancel-end" && <SpinnerIcon />} Cancel at period end
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-ghost btn-sm border-rose-500/30 text-rose-300 enabled:hover:border-rose-400/60 enabled:hover:bg-rose-500/15 enabled:hover:text-rose-200"
                        onClick={() => setConfirm("cancel-now")}
                        disabled={Boolean(busy)}
                      >
                        {busy === "cancel-now" && <SpinnerIcon />} Cancel immediately
                      </button>
                    </div>
                  ) : (
                    <p className="text-[12px] text-faint">Nothing to cancel.</p>
                  )}
                </Section>
              )}
            </>
          )}
        </div>
      </aside>

      {confirm === "block" && (
        <ConfirmDialog
          title={`Block ${user.email}?`}
          confirmLabel="Block user"
          icon={<BanIcon size={18} />}
          busy={busy === "block"}
          onCancel={() => setConfirm(null)}
          onConfirm={doBlock}
        >
          <p>They are signed out everywhere and cannot use the website, the desktop app or the API until you unblock them. An active subscription is not cancelled.</p>
          <div className="mt-3">
            <Field label="Reason (optional, shown to admins)">
              <textarea
                value={blockReason}
                maxLength={500}
                rows={3}
                onChange={(event) => setBlockReason(event.target.value)}
                className="field h-auto py-2"
                placeholder="e.g. Multiple accounts to get more free operations"
              />
            </Field>
          </div>
        </ConfirmDialog>
      )}
      {confirm === "reset" && (
        <ConfirmDialog
          title="Reset free operations?"
          confirmLabel="Reset"
          confirmTone="accent"
          icon={<RefreshIcon size={18} />}
          busy={busy === "reset"}
          onCancel={() => setConfirm(null)}
          onConfirm={doReset}
        >
          {user.email} gets all {freeUses.total} free operations again ({freeUses.used} used so far).
        </ConfirmDialog>
      )}
      {confirm === "revoke" && license && (
        <ConfirmDialog
          title={`Revoke key ••${license.last4}?`}
          confirmLabel="Revoke key"
          icon={<BanIcon size={18} />}
          busy={busy === "revoke"}
          onCancel={() => setConfirm(null)}
          onConfirm={doRevoke}
        >
          <p>
            This is permanent. The key stops working on the website and every computer right away. {user.email} can only get a new key if you issue
            one, or by generating a new key while their subscription is active. The subscription itself is not cancelled.
          </p>
          <div className="mt-3">
            <Field label="Reason (optional, shown to the user)">
              <textarea
                value={revokeReason}
                maxLength={300}
                rows={2}
                onChange={(event) => setRevokeReason(event.target.value)}
                className="field h-auto py-2"
                placeholder="e.g. Key shared publicly"
              />
            </Field>
          </div>
        </ConfirmDialog>
      )}
      {confirm === "reset-devices" && license && (
        <ConfirmDialog
          title="Sign out all computers?"
          confirmLabel="Sign out all"
          confirmTone="accent"
          icon={<MonitorIcon size={18} />}
          busy={busy === "reset-devices"}
          onCancel={() => setConfirm(null)}
          onConfirm={doResetDevices}
        >
          The key ••{license.last4} is signed out of every desktop computer ({license.desktops ?? 0}). The key itself keeps working — {user.email} can
          enter it again on the computers they use.
        </ConfirmDialog>
      )}
      {confirm === "issue" && (
        <ConfirmDialog
          title={`Issue a new license key for ${user.email}?`}
          confirmLabel="Issue key"
          confirmTone="accent"
          icon={<KeyIcon size={18} />}
          busy={busy === "issue"}
          onCancel={() => setConfirm(null)}
          onConfirm={doIssue}
        >
          A new key is created and linked to their latest subscription. It only unlocks Premium while that subscription is active. They can copy it from
          Plans &amp; billing.
        </ConfirmDialog>
      )}
      {(confirm === "cancel-end" || confirm === "cancel-now") && (
        <ConfirmDialog
          title={confirm === "cancel-end" ? "Cancel at the end of the period?" : "Cancel the subscription now?"}
          confirmLabel={confirm === "cancel-end" ? "Cancel at period end" : "Cancel immediately"}
          confirmTone={confirm === "cancel-end" ? "accent" : "danger"}
          icon={<CreditCardIcon size={18} />}
          busy={busy === confirm}
          onCancel={() => setConfirm(null)}
          onConfirm={() => doCancel(confirm === "cancel-end")}
        >
          {confirm === "cancel-end"
            ? `${user.email} keeps premium until ${formatDate(sub?.current_period_end)} and is not charged again.`
            : `${user.email} loses premium right away. Stripe does not refund the current period automatically.`}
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
