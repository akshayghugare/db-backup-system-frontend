import { useState } from "react";

import { createPromotion, listPromotions, updatePromotion } from "../../api/admin.js";
import { BanIcon, PlusIcon, RefreshIcon, SpinnerIcon, StarIcon, TagIcon } from "../Icons.jsx";
import { Alert, EmptyState, Field, SkeletonRows, StatusPill, Toggle } from "../ui.jsx";
import { AdminModal, ConfirmDialog } from "./AdminModal.jsx";
import { formatDate, formatMoney } from "./format.js";
import { Notices, TabPanel, useAdminData } from "./shared.jsx";
import { translate, useT } from "../../i18n/I18nContext.jsx";

/** Translated versions of discountLabel() / durationLabel() from format.js. */
const discountText = (promo) =>
  promo.percent_off !== null && promo.percent_off !== undefined
    ? translate("{percent}% off", { percent: Number(promo.percent_off).toLocaleString("en-US", { maximumFractionDigits: 2 }) })
    : translate("{amount} off", { amount: formatMoney(promo.amount_off, promo.currency) });

const durationText = (promo) =>
  promo.duration === "forever"
    ? translate("Forever")
    : promo.duration === "repeating"
      ? promo.duration_in_months === 1
        ? translate("1 month")
        : translate("{count} months", { count: promo.duration_in_months })
      : translate("First payment");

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
  if (!/^[A-Z0-9_-]{3,40}$/.test(form.code)) return translate("The code must be 3 to 40 characters: A–Z, 0–9, - or _.");
  if (form.kind === "percent") {
    const value = Number(form.percent_off);
    if (!(value > 0 && value <= 100)) return translate("The percentage must be above 0 and at most 100.");
  } else {
    const value = Number(form.amount_off);
    if (!(value >= 1 && value <= 1_000_000)) return translate("The amount off must be at least ₹1.");
  }
  if (form.duration === "repeating") {
    const months = Number(form.duration_in_months);
    if (!Number.isInteger(months) || months < 1 || months > 36) return translate("Repeat for 1 to 36 months.");
  }
  if (form.max_redemptions !== "") {
    const max = Number(form.max_redemptions);
    if (!Number.isInteger(max) || max < 1) return translate("Max uses must be a whole number of at least 1 (or empty for unlimited).");
  }
  if (form.expires_at) {
    const date = new Date(`${form.expires_at}T23:59:59`);
    if (Number.isNaN(date.getTime()) || date.getTime() < Date.now() + 60_000) return translate("The expiry date must be in the future.");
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
  const t = useT();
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
      title={t("New promotion code")}
      subtitle={t("Creates a Stripe coupon + promotion code. Users enter the code at checkout.")}
      icon={<TagIcon size={18} />}
      onClose={onClose}
      busy={saving}
      width="max-w-[600px]"
    >
      <form id="promo-form" className="space-y-4" onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("Code")} hint={t("A–Z, 0–9, - or _ (3 to 40)")}>
            <input
              className="field font-mono uppercase tracking-wider"
              dir="ltr"
              value={form.code}
              maxLength={40}
              onChange={(event) => setForm((current) => ({ ...current, code: event.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "") }))}
              placeholder="LAUNCH20"
              required
            />
          </Field>
          <Field label={t("Description (optional)")}>
            <input className="field" value={form.description} maxLength={200} onChange={set("description")} placeholder={t("Launch offer")} />
          </Field>
        </div>

        <div>
          <p className="mb-1.5 text-[12.5px] font-medium text-muted">{t("Discount")}</p>
          <div className="flex flex-wrap items-center gap-3">
            <div className="segmented" role="group" aria-label={t("Discount type")}>
              <button type="button" aria-pressed={form.kind === "percent"} onClick={() => setForm((c) => ({ ...c, kind: "percent" }))}>
                {t("Percent")}
              </button>
              <button type="button" aria-pressed={form.kind === "amount"} onClick={() => setForm((c) => ({ ...c, kind: "amount" }))}>
                {t("Fixed amount")}
              </button>
            </div>
            {form.kind === "percent" ? (
              <label className="relative block w-32">
                <span className="sr-only">{t("Percent off")}</span>
                <input className="field pe-8" type="number" min={1} max={100} step="0.01" value={form.percent_off} onChange={set("percent_off")} placeholder="20" />
                <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-faint">%</span>
              </label>
            ) : (
              <label className="relative block w-36">
                <span className="sr-only">{t("Amount off in rupees")}</span>
                <span className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint">₹</span>
                <input className="field ps-7" type="number" min={1} step="0.01" value={form.amount_off} onChange={set("amount_off")} placeholder="50" />
              </label>
            )}
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-[12.5px] font-medium text-muted">{t("Applies to")}</p>
          <div className="flex flex-wrap items-center gap-3">
            <div className="segmented" role="group" aria-label={t("Duration")}>
              {[
                ["once", "First payment"],
                ["repeating", "Several months"],
                ["forever", "Forever"],
              ].map(([value, label]) => (
                <button key={value} type="button" aria-pressed={form.duration === value} onClick={() => setForm((c) => ({ ...c, duration: value }))}>
                  {t(label)}
                </button>
              ))}
            </div>
            {form.duration === "repeating" && (
              <label className="flex items-center gap-2 text-[12.5px] text-muted">
                <input className="field w-20" type="number" min={1} max={36} step={1} value={form.duration_in_months} onChange={set("duration_in_months")} />
                {t("months")}
              </label>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("Max uses (optional)")} hint={t("Empty = unlimited")}>
            <input className="field" type="number" min={1} step={1} value={form.max_redemptions} onChange={set("max_redemptions")} placeholder="100" />
          </Field>
          <Field label={t("Expires (optional)")} hint={t("Valid until the end of this day")}>
            <input className="field" type="date" min={todayInput()} value={form.expires_at} onChange={set("expires_at")} />
          </Field>
        </div>

        <div className="flex items-start justify-between gap-4 rounded-xl border border-line bg-raised/30 px-4 py-3">
          <div>
            <p className="text-[12.5px] font-medium text-ink">{t("Highlight on the billing page")}</p>
            <p className="mt-0.5 text-[11.5px] text-faint">{t("Free users see this code on their billing page. Only one code is highlighted at a time.")}</p>
          </div>
          <Toggle checked={form.is_highlighted} onChange={set("is_highlighted")} label={t("Highlight this code")} />
        </div>
        {error && <Alert tone="error">{error}</Alert>}
      </form>
      <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-line pt-4">
        <button type="button" className="btn-ghost" onClick={onClose} disabled={saving}>
          {t("Cancel")}
        </button>
        <button type="submit" form="promo-form" className="btn-accent" disabled={saving}>
          {saving && <SpinnerIcon />} {t("Create code")}
        </button>
      </div>
    </AdminModal>
  );
}

export default function PromotionsTab() {
  const t = useT();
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
      title={t("Promotions")}
      subtitle={t("Discount codes for Stripe Checkout. The highlighted code is shown to users on their billing page.")}
      right={
        <div className="flex gap-2">
          <button type="button" className="btn-ghost btn-sm" onClick={() => void reload()} disabled={loading}>
            {loading ? <SpinnerIcon /> : <RefreshIcon />} {t("Refresh")}
          </button>
          <button type="button" className="btn-accent h-8 rounded-lg px-3 text-xs" onClick={() => setCreating(true)}>
            <PlusIcon /> {t("New code")}
          </button>
        </div>
      }
    >
      <Notices notice={notice} error={actionError ?? error} />
      <div className="overflow-x-auto">
        <table className="data-table w-full min-w-[900px] text-[13px]">
          <thead>
            <tr>
              <th>{t("Code")}</th>
              <th>{t("Discount")}</th>
              <th>{t("Duration")}</th>
              <th className="text-end">{t("Uses")}</th>
              <th>{t("Expires")}</th>
              <th>{t("Status")}</th>
              <th className="text-end">{t("Actions")}</th>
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
                      <code dir="ltr" className="rounded-md bg-raised px-2 py-0.5 font-mono text-[12.5px] font-semibold tracking-wider text-ink ring-1 ring-inset ring-line-strong">
                        {promo.code}
                      </code>
                      {promo.is_highlighted && (
                        <span title={t("Highlighted on the billing page")} className="text-amber-300">
                          <StarIcon size={14} className="fill-amber-300" />
                          <span className="sr-only">{t("Highlighted")}</span>
                        </span>
                      )}
                    </span>
                    {promo.description && <span className="mt-0.5 block max-w-[240px] truncate text-[11.5px] text-faint">{promo.description}</span>}
                  </td>
                  <td className="whitespace-nowrap font-semibold text-ink">{discountText(promo)}</td>
                  <td className="whitespace-nowrap text-muted">{durationText(promo)}</td>
                  <td className="whitespace-nowrap text-end tabular-nums text-muted" dir="ltr">
                    {promo.times_redeemed ?? "—"}
                    <span className="text-faint"> / {promo.max_redemptions ?? "∞"}</span>
                  </td>
                  <td className="whitespace-nowrap text-muted">{promo.expires_at ? formatDate(promo.expires_at) : t("Never")}</td>
                  <td>
                    <StatusPill status={status.pill} label={t(status.label)} />
                  </td>
                  <td className="text-end">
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
                              promo.is_highlighted
                                ? t("{code} is no longer highlighted.", { code: promo.code })
                                : t("{code} is now shown to users on the billing page.", { code: promo.code }),
                              "highlight"
                            )
                          }
                        >
                          {rowBusy && busy.key === "highlight" ? <SpinnerIcon /> : <StarIcon />} {promo.is_highlighted ? t("Unhighlight") : t("Highlight")}
                        </button>
                        <button
                          type="button"
                          className="btn-ghost btn-sm border-rose-500/30 text-rose-300 enabled:hover:border-rose-400/60 enabled:hover:bg-rose-500/15 enabled:hover:text-rose-200"
                          disabled={rowBusy}
                          onClick={() => setDeactivating(promo)}
                        >
                          <BanIcon /> {t("Deactivate")}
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
                  <EmptyState icon={<TagIcon size={20} />} title={t("No promotion codes yet")}>
                    {t("Create a code like {code} to give new subscribers a discount.", { code: "LAUNCH20" })}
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
            setNotice({ tone: "success", text: t("Promotion {code} created ({discount}).", { code: saved.code, discount: discountText(saved) }) });
            void reload();
          }}
        />
      )}
      {deactivating && (
        <ConfirmDialog
          title={t("Deactivate {code}?", { code: deactivating.code })}
          confirmLabel={t("Deactivate permanently")}
          icon={<BanIcon size={18} />}
          busy={busy?.id === deactivating.id}
          onCancel={() => setDeactivating(null)}
          onConfirm={() => change(deactivating, { is_active: false }, t("{code} is deactivated.", { code: deactivating.code }), "deactivate")}
        >
          {t(
            "This is permanent: the code stops working at checkout and cannot be switched back on (create a new code instead). Subscribers who already used it keep their discount."
          )}
        </ConfirmDialog>
      )}
    </TabPanel>
  );
}
