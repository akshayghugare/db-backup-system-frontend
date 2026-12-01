import { useState } from "react";

import { createPromotion, listPromotions, updatePromotion } from "../../api/admin.js";
import { BanIcon, PlusIcon, RefreshIcon, SpinnerIcon, StarIcon, TagIcon } from "../Icons.jsx";
import { Alert, EmptyState, Field, SkeletonRows, StatusPill, Toggle } from "../ui.jsx";
import { AdminModal, ConfirmDialog } from "./AdminModal.jsx";
import { discountLabel, durationLabel, formatDate } from "./format.js";
import { Notices, TabPanel, useAdminData } from "./shared.jsx";

const EMPTY = {
  code: "",
  description: "",
  kind: "percent",
  percent_off: "",
  amount_off: "",
  duration: "once",
  duration_in_months: "3",
  max_redemptions: "",
  expires_at: "",
  is_highlighted: false,
};

const promoStatus = (promo) =>
  !promo.is_active ? { pill: "ENDED", label: "Inactive" } : promo.is_expired ? { pill: "FAILED", label: "Expired" } : { pill: "COMPLETED", label: "Active" };

const todayInput = () => {
  const date = new Date(Date.now() + 86_400_000);
  return date.toISOString().slice(0, 10);
};

const validate = (form) => {
  if (!/^[A-Z0-9_-]{3,40}$/.test(form.code)) return "The code must be 3 to 40 characters: A–Z, 0–9, - or _.";
  if (form.kind === "percent") {
    const value = Number(form.percent_off);
    if (!(value > 0 && value <= 100)) return "The percentage must be above 0 and at most 100.";
  } else {
    const value = Number(form.amount_off);
    if (!(value >= 1 && value <= 1_000_000)) return "The amount off must be at least ₹1.";
  }
  if (form.duration === "repeating") {
    const months = Number(form.duration_in_months);
    if (!Number.isInteger(months) || months < 1 || months > 36) return "Repeat for 1 to 36 months.";
  }
  if (form.max_redemptions !== "") {
    const max = Number(form.max_redemptions);
    if (!Number.isInteger(max) || max < 1) return "Max uses must be a whole number of at least 1 (or empty for unlimited).";
  }
  if (form.expires_at) {
    const date = new Date(`${form.expires_at}T23:59:59`);
    if (Number.isNaN(date.getTime()) || date.getTime() < Date.now() + 60_000) return "The expiry date must be in the future.";
  }
  return null;
};

const toPayload = (form) => ({
  code: form.code,
  ...(form.description.trim() ? { description: form.description.trim() } : {}),
  ...(form.kind === "percent" ? { percent_off: Number(form.percent_off) } : { amount_off: Number(form.amount_off) }),
  duration: form.duration,
  ...(form.duration === "repeating" ? { duration_in_months: Number(form.duration_in_months) } : {}),
  ...(form.max_redemptions !== "" ? { max_redemptions: Number(form.max_redemptions) } : {}),
  // End of the chosen day in the admin's local time.
  ...(form.expires_at ? { expires_at: new Date(`${form.expires_at}T23:59:59`).toISOString() } : {}),
  is_highlighted: form.is_highlighted,
});

function PromotionForm({ onClose, onSaved }) {
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event?.target ? event.target.value : event }));

  const submit = async (event) => {
    event.preventDefault();
    const problem = validate(form);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = await createPromotion(toPayload(form));
      onSaved(saved);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <AdminModal
      title="New promotion code"
      subtitle="Creates a Stripe coupon + promotion code. Users enter the code at checkout."
      icon={<TagIcon size={18} />}
      onClose={onClose}
      busy={saving}
      width="max-w-[600px]"
    >
      <form id="promo-form" className="space-y-4" onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Code" hint="A–Z, 0–9, - or _ (3 to 40)">
            <input
              className="field font-mono uppercase tracking-wider"
              value={form.code}
              maxLength={40}
              onChange={(event) => setForm((current) => ({ ...current, code: event.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "") }))}
              placeholder="LAUNCH20"
              required
            />
          </Field>
          <Field label="Description (optional)">
            <input className="field" value={form.description} maxLength={200} onChange={set("description")} placeholder="Launch offer" />
          </Field>
        </div>

        <div>
          <p className="mb-1.5 text-[12.5px] font-medium text-muted">Discount</p>
          <div className="flex flex-wrap items-center gap-3">
            <div className="segmented" role="group" aria-label="Discount type">
              <button type="button" aria-pressed={form.kind === "percent"} onClick={() => setForm((c) => ({ ...c, kind: "percent" }))}>
                Percent
              </button>
              <button type="button" aria-pressed={form.kind === "amount"} onClick={() => setForm((c) => ({ ...c, kind: "amount" }))}>
                Fixed amount
              </button>
            </div>
            {form.kind === "percent" ? (
              <label className="relative block w-32">
                <span className="sr-only">Percent off</span>
                <input className="field pr-8" type="number" min={1} max={100} step="0.01" value={form.percent_off} onChange={set("percent_off")} placeholder="20" />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-faint">%</span>
              </label>
            ) : (
              <label className="relative block w-36">
                <span className="sr-only">Amount off in rupees</span>
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint">₹</span>
                <input className="field pl-7" type="number" min={1} step="0.01" value={form.amount_off} onChange={set("amount_off")} placeholder="50" />
              </label>
            )}
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-[12.5px] font-medium text-muted">Applies to</p>
          <div className="flex flex-wrap items-center gap-3">
            <div className="segmented" role="group" aria-label="Duration">
              {[
                ["once", "First payment"],
                ["repeating", "Several months"],
                ["forever", "Forever"],
              ].map(([value, label]) => (
                <button key={value} type="button" aria-pressed={form.duration === value} onClick={() => setForm((c) => ({ ...c, duration: value }))}>
                  {label}
                </button>
              ))}
            </div>
            {form.duration === "repeating" && (
              <label className="flex items-center gap-2 text-[12.5px] text-muted">
                <input className="field w-20" type="number" min={1} max={36} step={1} value={form.duration_in_months} onChange={set("duration_in_months")} />
                months
              </label>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Max uses (optional)" hint="Empty = unlimited">
            <input className="field" type="number" min={1} step={1} value={form.max_redemptions} onChange={set("max_redemptions")} placeholder="100" />
          </Field>
          <Field label="Expires (optional)" hint="Valid until the end of this day">
            <input className="field" type="date" min={todayInput()} value={form.expires_at} onChange={set("expires_at")} />
          </Field>
        </div>

        <div className="flex items-start justify-between gap-4 rounded-xl border border-line bg-raised/30 px-4 py-3">
          <div>
            <p className="text-[12.5px] font-medium text-ink">Highlight on the billing page</p>
            <p className="mt-0.5 text-[11.5px] text-faint">Free users see this code on their billing page. Only one code is highlighted at a time.</p>
          </div>
          <Toggle checked={form.is_highlighted} onChange={set("is_highlighted")} label="Highlight this code" />
        </div>
        {error && <Alert tone="error">{error}</Alert>}
      </form>
      <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-line pt-4">
        <button type="button" className="btn-ghost" onClick={onClose} disabled={saving}>
          Cancel
        </button>
        <button type="submit" form="promo-form" className="btn-accent" disabled={saving}>
          {saving && <SpinnerIcon />} Create code
        </button>
      </div>
    </AdminModal>
  );
}

export default function PromotionsTab() {
  const { data, loading, error, reload } = useAdminData(listPromotions);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [deactivating, setDeactivating] = useState(null);

  const change = async (promo, changes, text, key) => {
    setBusy({ id: promo.id, key });
    setNotice(null);
    setActionError(null);
    try {
      await updatePromotion(promo.id, changes);
      setNotice({ tone: "success", text });
      setDeactivating(null);
      await reload();
    } catch (err) {
      setActionError(err.message);
      setDeactivating(null);
    } finally {
      setBusy(null);
    }
  };

  const promos = data ?? [];

  return (
    <TabPanel
      icon={<TagIcon size={16} />}
      title="Promotions"
      subtitle="Discount codes for Stripe Checkout. The highlighted code is shown to users on their billing page."
      right={
        <div className="flex gap-2">
          <button type="button" className="btn-ghost btn-sm" onClick={() => void reload()} disabled={loading}>
            {loading ? <SpinnerIcon /> : <RefreshIcon />} Refresh
          </button>
          <button type="button" className="btn-accent h-8 rounded-lg px-3 text-xs" onClick={() => setCreating(true)}>
            <PlusIcon /> New code
          </button>
        </div>
      }
    >
      <Notices notice={notice} error={actionError ?? error} />
      <div className="overflow-x-auto">
        <table className="data-table w-full min-w-[900px] text-[13px]">
          <thead>
            <tr>
              <th>Code</th>
              <th>Discount</th>
              <th>Duration</th>
              <th className="text-right">Uses</th>
              <th>Expires</th>
              <th>Status</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {!data && loading && <SkeletonRows rows={3} cols={7} />}
            {promos.map((promo, index) => {
              const status = promoStatus(promo);
              const usable = promo.is_active && !promo.is_expired;
              const rowBusy = busy?.id === promo.id;
              return (
                <tr key={promo.id} className={`animate-fade-in hover:bg-raised/40 ${usable ? "" : "opacity-60"}`} style={{ animationDelay: `${index * 35}ms` }}>
                  <td>
                    <span className="flex items-center gap-2">
                      <code className="rounded-md bg-raised px-2 py-0.5 font-mono text-[12.5px] font-semibold tracking-wider text-ink ring-1 ring-inset ring-line-strong">{promo.code}</code>
                      {promo.is_highlighted && (
                        <span title="Highlighted on the billing page" className="text-amber-300">
                          <StarIcon size={14} className="fill-amber-300" />
                          <span className="sr-only">Highlighted</span>
                        </span>
                      )}
                    </span>
                    {promo.description && <span className="mt-0.5 block max-w-[240px] truncate text-[11.5px] text-faint">{promo.description}</span>}
                  </td>
                  <td className="whitespace-nowrap font-semibold text-ink">{discountLabel(promo)}</td>
                  <td className="whitespace-nowrap text-muted">{durationLabel(promo)}</td>
                  <td className="whitespace-nowrap text-right tabular-nums text-muted">
                    {promo.times_redeemed ?? "—"}
                    <span className="text-faint"> / {promo.max_redemptions ?? "∞"}</span>
                  </td>
                  <td className="whitespace-nowrap text-muted">{promo.expires_at ? formatDate(promo.expires_at) : "Never"}</td>
                  <td>
                    <StatusPill status={status.pill} label={status.label} />
                  </td>
                  <td className="text-right">
                    {promo.is_active ? (
                      <span className="inline-flex gap-2">
                        <button
                          type="button"
                          className="btn-ghost btn-sm"
                          disabled={rowBusy || (!promo.is_highlighted && promo.is_expired)}
                          onClick={() =>
                            change(
                              promo,
                              { is_highlighted: !promo.is_highlighted },
                              promo.is_highlighted ? `${promo.code} is no longer highlighted.` : `${promo.code} is now shown to users on the billing page.`,
                              "highlight"
                            )
                          }
                        >
                          {rowBusy && busy.key === "highlight" ? <SpinnerIcon /> : <StarIcon />} {promo.is_highlighted ? "Unhighlight" : "Highlight"}
                        </button>
                        <button
                          type="button"
                          className="btn-ghost btn-sm border-rose-500/30 text-rose-300 enabled:hover:border-rose-400/60 enabled:hover:bg-rose-500/15 enabled:hover:text-rose-200"
                          disabled={rowBusy}
                          onClick={() => setDeactivating(promo)}
                        >
                          <BanIcon /> Deactivate
                        </button>
                      </span>
                    ) : (
                      <span className="text-xs text-faint">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
            {data && promos.length === 0 && (
              <tr>
                <td colSpan={7} className="p-0">
                  <EmptyState icon={<TagIcon size={20} />} title="No promotion codes yet">
                    Create a code like LAUNCH20 to give new subscribers a discount.
                  </EmptyState>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {creating && (
        <PromotionForm
          onClose={() => setCreating(false)}
          onSaved={(saved) => {
            setCreating(false);
            setActionError(null);
            setNotice({ tone: "success", text: `Promotion ${saved.code} created (${discountLabel(saved)}).` });
            void reload();
          }}
        />
      )}
      {deactivating && (
        <ConfirmDialog
          title={`Deactivate ${deactivating.code}?`}
          confirmLabel="Deactivate permanently"
          icon={<BanIcon size={18} />}
          busy={busy?.id === deactivating.id}
          onCancel={() => setDeactivating(null)}
          onConfirm={() => change(deactivating, { is_active: false }, `${deactivating.code} is deactivated.`, "deactivate")}
        >
          This is permanent: the code stops working at checkout and cannot be switched back on (create a new code instead). Subscribers who already
          used it keep their discount.
        </ConfirmDialog>
      )}
    </TabPanel>
  );
}
