import { useEffect, useMemo, useState } from "react";

import { getAdminSettings, updateAdminSettings } from "../../api/admin.js";
import { CheckCircleIcon, CrownIcon, KeyIcon, LockIcon, ShieldIcon, SlidersIcon, SparklesIcon, SpinnerIcon, ZapIcon } from "../Icons.jsx";
import { Alert, Field, Toggle } from "../ui.jsx";
import { TabPanel, useAdminData } from "./shared.jsx";
import { translate, useT } from "../../i18n/I18nContext.jsx";

const toForm = (settings) => ({
  free_uses_limit: String(settings.free_uses_limit ?? 3),
  license_device_limit: String(settings.license_device_limit ?? 2),
  features: { ...(settings.features ?? {}) },
  auto_approve_new_users: Boolean(settings.auto_approve_new_users),
  upgrade_headline: settings.upgrade_headline ?? "",
  upgrade_message: settings.upgrade_message ?? "",
});

const validate = (form) => {
  const limit = Number(form.free_uses_limit);
  if (!Number.isInteger(limit) || limit < 0 || limit > 100) return translate("Free operations must be a whole number from 0 to 100.");
  const devices = Number(form.license_device_limit);
  if (!Number.isInteger(devices) || devices < 1 || devices > 20) return translate("Computers per license key must be a whole number from 1 to 20.");
  const headline = form.upgrade_headline.trim();
  if (headline.length < 3 || headline.length > 120) return translate("The upgrade headline must be 3 to 120 characters long.");
  const message = form.upgrade_message.trim();
  if (message.length < 3 || message.length > 400) return translate("The upgrade message must be 3 to 400 characters long.");
  return null;
};

/** What a free user sees when the free operations are used up (approximation of the user billing card). */
function UpgradePreview({ headline, message, limit, paidFeatures }) {
  const t = useT();
  return (
    <div className="relative overflow-hidden rounded-2xl border border-fuchsia-500/30 bg-linear-to-br from-violet-600/20 via-panel to-fuchsia-600/10 p-5 shadow-[0_0_40px_-18px_rgb(72_229_255/0.7)]">
      <div className="pointer-events-none absolute -end-10 -top-10 h-32 w-32 rounded-full bg-fuchsia-500/20 blur-2xl" />
      <div className="relative">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-fuchsia-500/15 px-2.5 py-1 text-[10.5px] font-mono font-medium uppercase tracking-wider text-fuchsia-200 ring-1 ring-inset ring-fuchsia-400/35">
          <CrownIcon size={11} /> {t("Premium")}
        </span>
        <h4 className="mt-3 text-[17px] font-bold tracking-tight text-ink">{headline.trim() || t("Your headline")}</h4>
        <p className="mt-1.5 whitespace-pre-line text-[13px] leading-relaxed text-muted">{message.trim() || t("Your message to free users.")}</p>
        <p className="mt-3 text-[12px] text-faint">
          {Number(limit) === 1
            ? t("You have used {limit} of {limit} free operation.", { limit })
            : t("You have used {limit} of {limit} free operations.", { limit })}
        </p>
        {paidFeatures.length > 0 && (
          <ul className="mt-3 space-y-1 text-[12.5px] text-muted">
            {paidFeatures.map((feature) => (
              <li key={feature.key} className="flex items-center gap-2">
                <CheckCircleIcon className="text-emerald-400" /> {feature.label}
              </li>
            ))}
          </ul>
        )}
        <span className="btn-accent mt-4 pointer-events-none">
          <SparklesIcon /> {t("Upgrade to premium")}
        </span>
      </div>
    </div>
  );
}

export default function FreePlanTab() {
  const t = useT();
  const { data, loading, error, reload } = useAdminData(getAdminSettings);
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const [saveError, setSaveError] = useState(null);

  useEffect(() => {
    if (data?.settings) {
      const next = toForm(data.settings);
      setForm(next);
      setSaved(next);
    }
  }, [data]);

  const features = useMemo(() => data?.features ?? [], [data]);
  const dirty = form && saved && JSON.stringify(form) !== JSON.stringify(saved);

  if (!form) {
    return (
      <TabPanel icon={<SlidersIcon size={16} />} title={t("Free plan & features")} subtitle={t("Loading settings…")}>
        <div className="space-y-3 p-5">
          {error ? (
            <Alert tone="error">
              {error}{" "}
              <button type="button" className="underline underline-offset-2" onClick={() => void reload()}>
                {t("Try again")}
              </button>
            </Alert>
          ) : (
            loading && [0, 1, 2, 3].map((row) => <div key={row} className="skeleton h-12" />)
          )}
        </div>
      </TabPanel>
    );
  }

  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const setFeature = (key, tier) => setForm((current) => ({ ...current, features: { ...current.features, [key]: tier } }));

  const save = async (event) => {
    event.preventDefault();
    const problem = validate(form);
    setNotice(null);
    if (problem) {
      setSaveError(problem);
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const result = await updateAdminSettings({
        free_uses_limit: Number(form.free_uses_limit),
        license_device_limit: Number(form.license_device_limit),
        features: form.features,
        auto_approve_new_users: form.auto_approve_new_users,
        upgrade_headline: form.upgrade_headline.trim(),
        upgrade_message: form.upgrade_message.trim(),
      });
      const next = toForm(result.settings ?? result);
      setForm(next);
      setSaved(next);
      setNotice(t("Settings saved. Changes apply to every user right away."));
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const paidFeatures = features.filter((feature) => form.features[feature.key] === "paid");

  return (
    <form onSubmit={save} className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="space-y-6">
          <TabPanel icon={<ZapIcon size={16} />} title={t("Free operations")} subtitle={t("One operation = one successful backup & restore")}>
            <div className="flex flex-wrap items-end gap-4 p-5">
              <div className="w-40">
                <Field label={t("Free operations per user")} hint={t("0 to 100")}>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    className="field"
                    value={form.free_uses_limit}
                    onChange={(event) => set("free_uses_limit", event.target.value)}
                  />
                </Field>
              </div>
              <p className="max-w-md pb-5 text-[12.5px] leading-relaxed text-muted">
                {t(
                  "Every free user gets this many operations, plus any bonus operations you give them on the Users page. Lowering it does not take back operations already used."
                )}
              </p>
            </div>
          </TabPanel>

          <TabPanel icon={<KeyIcon size={16} />} title={t("License keys")} subtitle={t("Every subscriber gets one key for the website and the desktop app")}>
            <div className="flex flex-wrap items-end gap-4 p-5">
              <div className="w-40">
                <Field label={t("Computers per license key")} hint={t("1 to 20")}>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    step={1}
                    className="field"
                    value={form.license_device_limit}
                    onChange={(event) => set("license_device_limit", event.target.value)}
                  />
                </Field>
              </div>
              <p className="max-w-md pb-5 text-[12.5px] leading-relaxed text-muted">
                {t(
                  "How many desktop computers can use one key at the same time. The website doesn't count. Users free a slot by removing a computer in Plans & billing; lowering the number doesn't sign out computers that are already activated."
                )}
              </p>
            </div>
          </TabPanel>

          <TabPanel icon={<LockIcon size={16} />} title={t("Features")} subtitle={t("Paid features are unavailable on the free plan. Premium and admins get everything.")}>
            <ul className="divide-y divide-line">
              {features.map((feature) => {
                const tier = form.features[feature.key] ?? "free";
                return (
                  <li key={feature.key} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                    <div className="min-w-0 max-w-lg">
                      <p className="flex items-center gap-2 text-[13.5px] font-semibold text-ink">
                        {feature.label}
                        <code className="tech" dir="ltr">{feature.key}</code>
                      </p>
                      {feature.description && <p className="mt-0.5 text-[12px] leading-relaxed text-faint">{feature.description}</p>}
                    </div>
                    <div className="segmented" role="group" aria-label={t("{feature}: free or paid", { feature: feature.label })}>
                      <button type="button" aria-pressed={tier === "free"} onClick={() => setFeature(feature.key, "free")}>
                        {t("Free")}
                      </button>
                      <button type="button" aria-pressed={tier === "paid"} onClick={() => setFeature(feature.key, "paid")}>
                        <span className="inline-flex items-center gap-1">
                          <CrownIcon size={11} /> {t("Paid")}
                        </span>
                      </button>
                    </div>
                  </li>
                );
              })}
              {features.length === 0 && <li className="px-5 py-4 text-[13px] text-faint">{t("No configurable features.")}</li>}
            </ul>
          </TabPanel>

          <TabPanel icon={<ShieldIcon size={16} />} title={t("New accounts")}>
            <div className="flex flex-wrap items-start justify-between gap-4 p-5">
              <div className="max-w-lg">
                <p className="text-[13.5px] font-semibold text-ink">{t("Auto-approve new users")}</p>
                <p className="mt-1 text-[12px] leading-relaxed text-faint">
                  {t(
                    "On: new accounts can start their free operations right away. Off: an admin approves every new account on the Users page — slower for people signing up, but it also helps stop free-operation abuse (people opening many accounts to get more free operations)."
                  )}
                </p>
              </div>
              <Toggle checked={form.auto_approve_new_users} onChange={(value) => set("auto_approve_new_users", value)} label={t("Auto-approve new users")} />
            </div>
          </TabPanel>
        </div>

        <TabPanel
          icon={<SparklesIcon size={16} />}
          title={t("Upgrade message")}
          subtitle={t("Shown to free users when they run out of free operations or pick a paid feature")}
          className="self-start"
        >
          <div className="space-y-4 p-5">
            <Field label={t("Headline")} hint={`${form.upgrade_headline.trim().length} / 120`}>
              <input className="field" maxLength={120} value={form.upgrade_headline} onChange={(event) => set("upgrade_headline", event.target.value)} />
            </Field>
            <Field label={t("Message")} hint={`${form.upgrade_message.trim().length} / 400`}>
              <textarea
                className="field h-auto min-h-[96px] py-2 leading-relaxed"
                maxLength={400}
                value={form.upgrade_message}
                onChange={(event) => set("upgrade_message", event.target.value)}
              />
            </Field>
            <div>
              <p className="eyebrow mb-2">{t("Live preview")}</p>
              <UpgradePreview headline={form.upgrade_headline} message={form.upgrade_message} limit={form.free_uses_limit || 0} paidFeatures={paidFeatures} />
            </div>
          </div>
        </TabPanel>
      </div>

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-end gap-3 rounded-2xl border border-line bg-panel/95 px-5 py-3 shadow-2xl shadow-black/50 backdrop-blur">
        <div className="me-auto min-w-0 flex-1">
          {saveError ? (
            <Alert tone="error">{saveError}</Alert>
          ) : notice && !dirty ? (
            <Alert tone="success">{notice}</Alert>
          ) : (
            <p className="text-[12.5px] text-faint">{dirty ? t("You have unsaved changes.") : t("All changes saved.")}</p>
          )}
        </div>
        <button type="button" className="btn-ghost" onClick={() => saved && setForm(saved)} disabled={!dirty || saving}>
          {t("Discard")}
        </button>
        <button type="submit" className="btn-accent" disabled={!dirty || saving}>
          {saving && <SpinnerIcon />} {t("Save settings")}
        </button>
      </div>
    </form>
  );
}
