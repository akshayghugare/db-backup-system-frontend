import { useState } from "react";

import { createPlan, listPlans, updatePlan } from "../../api/admin.js";
import { CrownIcon, LayersIcon, PencilIcon, PlusIcon, RefreshIcon, SpinnerIcon, StarIcon } from "../Icons.jsx";
import { Alert, EmptyState, Field, SkeletonRows, Toggle } from "../ui.jsx";
import { AdminModal } from "./AdminModal.jsx";
import { formatMoney, intervalLabel } from "./format.js";
import { Notices, TabPanel, useAdminData } from "./shared.jsx";

const PRICE_NOTE = "Changing the price applies to new subscribers; existing subscribers keep their current price.";

const EMPTY_PLAN = {
  name: "",
  description: "",
  amount: "",
  interval: "month",
  interval_count: "1",
  benefits: "",
  is_featured: false,
  is_active: true,
  sort_order: "0",
  stripe_price_id: "",
};

const toForm = (plan) => ({
  name: plan.name ?? "",
  description: plan.description ?? "",
  amount: String(plan.amount ?? ""),
  interval: plan.interval ?? "month",
  interval_count: String(plan.interval_count ?? 1),
  benefits: (plan.benefits ?? []).join("\n"),
  is_featured: Boolean(plan.is_featured),
  is_active: plan.is_active !== false,
  sort_order: String(plan.sort_order ?? 0),
  stripe_price_id: plan.stripe_price_id ?? "",
});

const validate = (form) => {
  const name = form.name.trim();
  if (name.length < 2 || name.length > 80) return "The plan name must be 2 to 80 characters long.";
  if (form.description.trim().length > 300) return "The description can be at most 300 characters long.";
  const amount = Number(form.amount);
  if (!Number.isFinite(amount) || amount < 1 || amount > 1_000_000) return "The price must be from ₹1 to ₹10,00,000.";
  if (Math.abs(Math.round(amount * 100) - amount * 100) > 1e-6) return "The price can have at most 2 decimals.";
  const count = Number(form.interval_count);
  if (!Number.isInteger(count) || count < 1 || count > 12) return "Bill every 1 to 12 intervals.";
  const benefits = form.benefits.split("\n").map((line) => line.trim()).filter(Boolean);
  if (benefits.length > 10) return "Use at most 10 benefit lines.";
  const order = Number(form.sort_order);
  if (!Number.isInteger(order) || order < 0 || order > 1000) return "Sort order must be 0 to 1000.";
  const priceId = form.stripe_price_id.trim();
  if (priceId && !/^price_[A-Za-z0-9]+$/.test(priceId)) return "A Stripe price id looks like price_… — copy it from the price row in Stripe, not the product id (prod_…).";
  return null;
};

const toPayload = (form) => ({
  name: form.name.trim(),
  description: form.description.trim(),
  currency: "INR",
  amount: Number(form.amount),
  interval: form.interval,
  interval_count: Number(form.interval_count),
  benefits: form.benefits.split("\n").map((line) => line.trim()).filter(Boolean),
  is_featured: form.is_featured,
  is_active: form.is_active,
  sort_order: Number(form.sort_order),
  stripe_price_id: form.stripe_price_id.trim(),
});

function PlanForm({ plan, onClose, onSaved }) {
  const [form, setForm] = useState(() => (plan ? toForm(plan) : EMPTY_PLAN));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event?.target ? event.target.value : event }));

  const priceChanged = plan && (Number(form.amount) !== plan.amount || form.interval !== plan.interval || Number(form.interval_count) !== (plan.interval_count ?? 1));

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
      const saved = plan ? await updatePlan(plan.id, toPayload(form)) : await createPlan(toPayload(form));
      onSaved(saved, plan ? `Plan “${saved.name}” saved.` : `Plan “${saved.name}” created.`);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  const count = Number(form.interval_count) || 1;
  const preview = Number(form.amount) > 0 ? `${formatMoney(Number(form.amount), "INR")} / ${intervalLabel(form.interval, count)}` : "—";

  return (
    <AdminModal
      title={plan ? `Edit “${plan.name}”` : "New plan"}
      subtitle={PRICE_NOTE}
      icon={<LayersIcon size={18} />}
      onClose={onClose}
      busy={saving}
      width="max-w-[620px]"
    >
      <form id="plan-form" className="space-y-4" onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name">
            <input className="field" value={form.name} onChange={set("name")} maxLength={80} placeholder="Premium monthly" required />
          </Field>
          <Field label="Sort order" hint="Lower numbers are shown first.">
            <input className="field" type="number" min={0} max={1000} step={1} value={form.sort_order} onChange={set("sort_order")} />
          </Field>
        </div>
        <Field label="Description (optional)">
          <input className="field" value={form.description} onChange={set("description")} maxLength={300} placeholder="Unlimited operations and every feature" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Price (₹)" tech="INR">
            <input className="field" type="number" min={1} max={1000000} step="0.01" value={form.amount} onChange={set("amount")} placeholder="199" required />
          </Field>
          <Field label="Billed every">
            <input className="field" type="number" min={1} max={12} step={1} value={form.interval_count} onChange={set("interval_count")} />
          </Field>
          <Field label="Interval">
            <select className="field" value={form.interval} onChange={set("interval")}>
              <option value="week">{count === 1 ? "week" : "weeks"}</option>
              <option value="month">{count === 1 ? "month" : "months"}</option>
              <option value="year">{count === 1 ? "year" : "years"}</option>
            </select>
          </Field>
        </div>
        <p className="text-[12px] text-faint">
          Users will see <span className="font-semibold text-ink">{preview}</span>
        </p>
        <Field
          label="Stripe price ID (optional)"
          tech="price_…"
          hint="Paste an existing recurring price from Stripe → Product catalog → your product → Pricing. Its amount and interval are then taken from Stripe. Leave empty and a Stripe product + price is created automatically."
        >
          <input className="field font-mono" value={form.stripe_price_id} onChange={set("stripe_price_id")} placeholder="price_1Abc…" spellCheck={false} />
        </Field>
        {priceChanged && (
          <Alert tone="warning">
            <span className="font-semibold">Price change:</span> {PRICE_NOTE}
          </Alert>
        )}
        <Field label="Benefits" hint="One per line, up to 10. Shown as a checklist on the plan card.">
          <textarea
            className="field h-auto min-h-[110px] py-2 leading-relaxed"
            value={form.benefits}
            onChange={set("benefits")}
            placeholder={"Unlimited backup & restore operations\nCopy selected tables\nDesktop app"}
          />
        </Field>
        <div className="flex flex-wrap gap-6 rounded-xl border border-line bg-raised/30 px-4 py-3">
          <div>
            <p className="mb-1 text-[12.5px] font-medium text-muted">Featured</p>
            <Toggle checked={form.is_featured} onChange={set("is_featured")} label="Featured plan" />
            <p className="mt-1 text-[11px] text-faint">Highlighted as recommended. Only one plan can be featured.</p>
          </div>
          <div>
            <p className="mb-1 text-[12.5px] font-medium text-muted">Active</p>
            <Toggle checked={form.is_active} onChange={set("is_active")} label="Plan is active" />
            <p className="mt-1 text-[11px] text-faint">Inactive plans are hidden from new subscribers.</p>
          </div>
        </div>
        {error && <Alert tone="error">{error}</Alert>}
      </form>
      <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-line pt-4">
        <button type="button" className="btn-ghost" onClick={onClose} disabled={saving}>
          Cancel
        </button>
        <button type="submit" form="plan-form" className="btn-accent" disabled={saving}>
          {saving && <SpinnerIcon />} {plan ? "Save plan" : "Create plan"}
        </button>
      </div>
    </AdminModal>
  );
}

export default function PlansTab() {
  const { data, setData, loading, error, reload } = useAdminData(listPlans);
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const onSaved = (saved, text) => {
    setEditing(null);
    setNotice({ tone: "success", text });
    setActionError(null);
    void reload();
  };

  const toggleActive = async (plan) => {
    setBusyId(plan.id);
    setNotice(null);
    setActionError(null);
    try {
      const saved = await updatePlan(plan.id, { is_active: !plan.is_active });
      setData((current) => current?.map((item) => (item.id === saved.id ? saved : item)) ?? current);
      setNotice({ tone: saved.is_active ? "success" : "warning", text: `Plan “${saved.name}” ${saved.is_active ? "activated" : "deactivated — new users can no longer pick it; existing subscribers are not affected"}.` });
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const plans = data ?? [];

  return (
    <TabPanel
      icon={<LayersIcon size={16} />}
      title="Plans & pricing"
      subtitle={PRICE_NOTE}
      right={
        <div className="flex gap-2">
          <button type="button" className="btn-ghost btn-sm" onClick={() => void reload()} disabled={loading}>
            {loading ? <SpinnerIcon /> : <RefreshIcon />} Refresh
          </button>
          <button type="button" className="btn-accent h-8 rounded-lg px-3 text-xs" onClick={() => setEditing("new")}>
            <PlusIcon /> New plan
          </button>
        </div>
      }
    >
      <Notices notice={notice} error={actionError ?? error} />
      <div className="overflow-x-auto">
        <table className="data-table w-full min-w-[820px] text-[13px]">
          <thead>
            <tr>
              <th>Plan</th>
              <th className="text-right">Price</th>
              <th>Billed every</th>
              <th>Stripe price</th>
              <th>Benefits</th>
              <th className="text-right">Order</th>
              <th>Active</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {!data && loading && <SkeletonRows rows={3} cols={7} />}
            {plans.map((plan, index) => (
              <tr key={plan.id} className={`animate-fade-in hover:bg-raised/40 ${plan.is_active ? "" : "opacity-60"}`} style={{ animationDelay: `${index * 35}ms` }}>
                <td>
                  <span className="flex flex-wrap items-center gap-2 font-medium text-ink">
                    {plan.name}
                    {plan.is_featured && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-fuchsia-500/15 px-1.5 py-0.5 text-[10.5px] font-semibold text-fuchsia-200 ring-1 ring-inset ring-fuchsia-400/35">
                        <StarIcon size={10} /> Featured
                      </span>
                    )}
                    {!plan.is_active && <span className="rounded-md bg-raised px-1.5 py-0.5 text-[10.5px] font-semibold text-faint">Inactive</span>}
                  </span>
                  {plan.description && <span className="mt-0.5 block max-w-[280px] truncate text-[11.5px] text-faint">{plan.description}</span>}
                </td>
                <td className="whitespace-nowrap text-right text-[14px] font-semibold tabular-nums">{formatMoney(plan.amount, plan.currency)}</td>
                <td className="whitespace-nowrap capitalize text-muted">{intervalLabel(plan.interval, plan.interval_count)}</td>
                <td className="whitespace-nowrap">
                  {plan.stripe_price_id ? (
                    <code className="tech" title={plan.stripe_product_id ? `Product ${plan.stripe_product_id}` : undefined}>{plan.stripe_price_id}</code>
                  ) : (
                    <span className="text-[11.5px] text-faint">created at first checkout</span>
                  )}
                </td>
                <td className="text-muted">
                  {plan.benefits?.length ? (
                    <span title={plan.benefits.join("\n")}>
                      {plan.benefits.length} benefit{plan.benefits.length === 1 ? "" : "s"}
                      <span className="block max-w-[220px] truncate text-[11px] text-faint">{plan.benefits[0]}</span>
                    </span>
                  ) : (
                    <span className="text-faint">—</span>
                  )}
                </td>
                <td className="text-right tabular-nums text-muted">{plan.sort_order ?? 0}</td>
                <td>
                  <span className="inline-flex items-center gap-2">
                    <Toggle checked={plan.is_active} onChange={() => toggleActive(plan)} disabled={busyId === plan.id} label={`${plan.is_active ? "Deactivate" : "Activate"} ${plan.name}`} />
                    {busyId === plan.id && <SpinnerIcon className="text-accent-soft" />}
                  </span>
                </td>
                <td className="text-right">
                  <button type="button" className="btn-ghost btn-sm" onClick={() => setEditing(plan)}>
                    <PencilIcon /> Edit
                  </button>
                </td>
              </tr>
            ))}
            {data && plans.length === 0 && (
              <tr>
                <td colSpan={7} className="p-0">
                  <EmptyState icon={<CrownIcon size={20} />} title="No plans yet">
                    Create a plan so free users can upgrade to premium.
                  </EmptyState>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {data && plans.length > 0 && !plans.some((plan) => plan.is_active) && (
        <div className="border-t border-line px-5 py-3">
          <Alert tone="warning">
            No plan is active — users cannot subscribe.
          </Alert>
        </div>
      )}
      {editing && <PlanForm plan={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={onSaved} />}
    </TabPanel>
  );
}
