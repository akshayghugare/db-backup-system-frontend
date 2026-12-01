import { useState } from "react";

import { createPlan, listPlans, updatePlan } from "../../api/admin.js";
import { CrownIcon, LayersIcon, PencilIcon, PlusIcon, RefreshIcon, SpinnerIcon, StarIcon } from "../Icons.jsx";
import { Alert, EmptyState, Field, SkeletonRows, Toggle } from "../ui.jsx";
import { AdminModal } from "./AdminModal.jsx";
import { formatMoney, intervalLabel } from "./format.js";
import { Notices, TabPanel, useAdminData } from "./shared.jsx";
import { translate, useT } from "../../i18n/I18nContext.jsx";

const PRICE_NOTE = "Changing the price applies to new subscribers; existing subscribers keep their current price.";

/** Translated version of intervalLabel() from format.js ("month", "3 months", …). */
const intervalText = (interval, count = 1) => {
  const n = Number(count) || 1;
  if (interval === "week") return n === 1 ? translate("week") : translate("{count} weeks", { count: n });
  if (interval === "month") return n === 1 ? translate("month") : translate("{count} months", { count: n });
  if (interval === "year") return n === 1 ? translate("year") : translate("{count} years", { count: n });
  return intervalLabel(interval, count);
};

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
  if (name.length < 2 || name.length > 80) return translate("The plan name must be 2 to 80 characters long.");
  if (form.description.trim().length > 300) return translate("The description can be at most 300 characters long.");
  const amount = Number(form.amount);
  if (!Number.isFinite(amount) || amount < 1 || amount > 1_000_000) return translate("The price must be from ₹1 to ₹10,00,000.");
  if (Math.abs(Math.round(amount * 100) - amount * 100) > 1e-6) return translate("The price can have at most 2 decimals.");
  const count = Number(form.interval_count);
  if (!Number.isInteger(count) || count < 1 || count > 12) return translate("Bill every 1 to 12 intervals.");
  const benefits = form.benefits.split("\n").map((line) => line.trim()).filter(Boolean);
  if (benefits.length > 10) return translate("Use at most 10 benefit lines.");
  const order = Number(form.sort_order);
  if (!Number.isInteger(order) || order < 0 || order > 1000) return translate("Sort order must be 0 to 1000.");
  const priceId = form.stripe_price_id.trim();
  if (priceId && !/^price_[A-Za-z0-9]+$/.test(priceId))
    return translate("A Stripe price id looks like price_… — copy it from the price row in Stripe, not the product id (prod_…).");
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
  const t = useT();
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
      onSaved(saved, plan ? t("Plan “{name}” saved.", { name: saved.name }) : t("Plan “{name}” created.", { name: saved.name }));
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  const count = Number(form.interval_count) || 1;
  const preview = Number(form.amount) > 0 ? `${formatMoney(Number(form.amount), "INR")} / ${intervalText(form.interval, count)}` : "—";

  return (
    <AdminModal
      title={plan ? t("Edit “{name}”", { name: plan.name }) : t("New plan")}
      subtitle={t(PRICE_NOTE)}
      icon={<LayersIcon size={18} />}
      onClose={onClose}
      busy={saving}
      width="max-w-[620px]"
    >
      <form id="plan-form" className="space-y-4" onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("Name")}>
            <input className="field" value={form.name} onChange={set("name")} maxLength={80} placeholder={t("Premium monthly")} required />
          </Field>
          <Field label={t("Sort order")} hint={t("Lower numbers are shown first.")}>
            <input className="field" type="number" min={0} max={1000} step={1} value={form.sort_order} onChange={set("sort_order")} />
          </Field>
        </div>
        <Field label={t("Description (optional)")}>
          <input className="field" value={form.description} onChange={set("description")} maxLength={300} placeholder={t("Unlimited operations and every feature")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t("Price (₹)")} tech="INR">
            <input className="field" type="number" min={1} max={1000000} step="0.01" value={form.amount} onChange={set("amount")} placeholder="199" required />
          </Field>
          <Field label={t("Billed every")}>
            <input className="field" type="number" min={1} max={12} step={1} value={form.interval_count} onChange={set("interval_count")} />
          </Field>
          <Field label={t("Interval")}>
            <select className="field" value={form.interval} onChange={set("interval")}>
              <option value="week">{count === 1 ? t("week") : t("weeks")}</option>
              <option value="month">{count === 1 ? t("month") : t("months")}</option>
              <option value="year">{count === 1 ? t("year") : t("years")}</option>
            </select>
          </Field>
        </div>
        <p className="text-[12px] text-faint">
          {t("Users will see")} <span className="font-semibold text-ink">{preview}</span>
        </p>
        <Field
          label={t("Stripe price ID (optional)")}
          tech="price_…"
          hint={t(
            "Paste an existing recurring price from Stripe → Product catalog → your product → Pricing. Its amount and interval are then taken from Stripe. Leave empty and a Stripe product + price is created automatically."
          )}
        >
          <input className="field font-mono" dir="ltr" value={form.stripe_price_id} onChange={set("stripe_price_id")} placeholder="price_1Abc…" spellCheck={false} />
        </Field>
        {priceChanged && (
          <Alert tone="warning">
            <span className="font-semibold">{t("Price change:")}</span> {t(PRICE_NOTE)}
          </Alert>
        )}
        <Field label={t("Benefits")} hint={t("One per line, up to 10. Shown as a checklist on the plan card.")}>
          <textarea
            className="field h-auto min-h-[110px] py-2 leading-relaxed"
            value={form.benefits}
            onChange={set("benefits")}
            placeholder={[t("Unlimited backup & restore operations"), t("Copy selected tables"), t("Desktop app")].join("\n")}
          />
        </Field>
        <div className="flex flex-wrap gap-6 rounded-xl border border-line bg-raised/30 px-4 py-3">
          <div>
            <p className="mb-1 text-[12.5px] font-medium text-muted">{t("Featured")}</p>
            <Toggle checked={form.is_featured} onChange={set("is_featured")} label={t("Featured plan")} />
            <p className="mt-1 text-[11px] text-faint">{t("Highlighted as recommended. Only one plan can be featured.")}</p>
          </div>
          <div>
            <p className="mb-1 text-[12.5px] font-medium text-muted">{t("Active")}</p>
            <Toggle checked={form.is_active} onChange={set("is_active")} label={t("Plan is active")} />
            <p className="mt-1 text-[11px] text-faint">{t("Inactive plans are hidden from new subscribers.")}</p>
          </div>
        </div>
        {error && <Alert tone="error">{error}</Alert>}
      </form>
      <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-line pt-4">
        <button type="button" className="btn-ghost" onClick={onClose} disabled={saving}>
          {t("Cancel")}
        </button>
        <button type="submit" form="plan-form" className="btn-accent" disabled={saving}>
          {saving && <SpinnerIcon />} {plan ? t("Save plan") : t("Create plan")}
        </button>
      </div>
    </AdminModal>
  );
}

export default function PlansTab() {
  const t = useT();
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
      setNotice({
        tone: saved.is_active ? "success" : "warning",
        text: saved.is_active
          ? t("Plan “{name}” activated.", { name: saved.name })
          : t("Plan “{name}” deactivated — new users can no longer pick it; existing subscribers are not affected.", { name: saved.name }),
      });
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
      title={t("Plans & pricing")}
      subtitle={t(PRICE_NOTE)}
      right={
        <div className="flex gap-2">
          <button type="button" className="btn-ghost btn-sm" onClick={() => void reload()} disabled={loading}>
            {loading ? <SpinnerIcon /> : <RefreshIcon />} {t("Refresh")}
          </button>
          <button type="button" className="btn-accent h-8 rounded-lg px-3 text-xs" onClick={() => setEditing("new")}>
            <PlusIcon /> {t("New plan")}
          </button>
        </div>
      }
    >
      <Notices notice={notice} error={actionError ?? error} />
      <div className="overflow-x-auto">
        <table className="data-table w-full min-w-[820px] text-[13px]">
          <thead>
            <tr>
              <th>{t("Plan")}</th>
              <th className="text-end">{t("Price")}</th>
              <th>{t("Billed every")}</th>
              <th>{t("Stripe price")}</th>
              <th>{t("Benefits")}</th>
              <th className="text-end">{t("Order")}</th>
              <th>{t("Active")}</th>
              <th className="text-end">{t("Actions")}</th>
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
                        <StarIcon size={10} /> {t("Featured")}
                      </span>
                    )}
                    {!plan.is_active && <span className="rounded-md bg-raised px-1.5 py-0.5 text-[10.5px] font-semibold text-faint">{t("Inactive")}</span>}
                  </span>
                  {plan.description && <span className="mt-0.5 block max-w-[280px] truncate text-[11.5px] text-faint">{plan.description}</span>}
                </td>
                <td className="whitespace-nowrap text-end text-[14px] font-semibold tabular-nums">{formatMoney(plan.amount, plan.currency)}</td>
                <td className="whitespace-nowrap capitalize text-muted">{intervalText(plan.interval, plan.interval_count)}</td>
                <td className="whitespace-nowrap">
                  {plan.stripe_price_id ? (
                    <code className="tech" dir="ltr" title={plan.stripe_product_id ? t("Product {id}", { id: plan.stripe_product_id }) : undefined}>
                      {plan.stripe_price_id}
                    </code>
                  ) : (
                    <span className="text-[11.5px] text-faint">{t("created at first checkout")}</span>
                  )}
                </td>
                <td className="text-muted">
                  {plan.benefits?.length ? (
                    <span title={plan.benefits.join("\n")}>
                      {plan.benefits.length === 1 ? t("{count} benefit", { count: plan.benefits.length }) : t("{count} benefits", { count: plan.benefits.length })}
                      <span className="block max-w-[220px] truncate text-[11px] text-faint">{plan.benefits[0]}</span>
                    </span>
                  ) : (
                    <span className="text-faint">—</span>
                  )}
                </td>
                <td className="text-end tabular-nums text-muted">{plan.sort_order ?? 0}</td>
                <td>
                  <span className="inline-flex items-center gap-2">
                    <Toggle
                      checked={plan.is_active}
                      onChange={() => toggleActive(plan)}
                      disabled={busyId === plan.id}
                      label={plan.is_active ? t("Deactivate {name}", { name: plan.name }) : t("Activate {name}", { name: plan.name })}
                    />
                    {busyId === plan.id && <SpinnerIcon className="text-accent-soft" />}
                  </span>
                </td>
                <td className="text-end">
                  <button type="button" className="btn-ghost btn-sm" onClick={() => setEditing(plan)}>
                    <PencilIcon /> {t("Edit")}
                  </button>
                </td>
              </tr>
            ))}
            {data && plans.length === 0 && (
              <tr>
                <td colSpan={7} className="p-0">
                  <EmptyState icon={<CrownIcon size={20} />} title={t("No plans yet")}>
                    {t("Create a plan so free users can upgrade to premium.")}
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
            {t("No plan is active — users cannot subscribe.")}
          </Alert>
        </div>
      )}
      {editing && <PlanForm plan={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={onSaved} />}
    </TabPanel>
  );
}
