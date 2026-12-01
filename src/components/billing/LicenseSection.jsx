import { useCallback, useEffect, useState } from "react";

import { activateLicense, deactivateLicenseDevice, formatDate, getLicense, maskLicenseKey, regenerateLicense } from "../../api/billing.js";
import { isDesktopApp } from "../../config/desktop.js";
import {
  AlertIcon,
  CheckIcon,
  CrownIcon,
  ExternalLinkIcon,
  EyeIcon,
  EyeOffIcon,
  KeyIcon,
  LinkIcon,
  MonitorIcon,
  RefreshIcon,
  ShieldIcon,
  SpinnerIcon,
} from "../Icons.jsx";
import { Alert, ProgressBar, SectionHeader, StatusPill } from "../ui.jsx";
import CopyButton from "./CopyButton.jsx";

const STATE_PILL = {
  active: { pill: "APPROVED", label: "Active" },
  expired: { pill: "WAITING", label: "Expired" },
  revoked: { pill: "REJECTED", label: "Revoked" },
};

const EMPTY_LICENSE = { state: "none", last4: null, device_limit: 2, activated_here: false, activations: [] };

const activationErrorHint = (code) => {
  if (code === "LICENSE_EXPIRED") return "Renew your subscription and the key works again.";
  if (code === "LICENSE_DEVICE_LIMIT") return "Remove a computer below to free a slot, then try again.";
  if (code === "LICENSE_DEVICE_UNKNOWN") return "Please update the desktop app to the newest version.";
  return null;
};

function DeviceRow({ activation, confirming, busy, onAskRemove, onCancel, onRemove }) {
  const desktop = activation.platform === "desktop";
  const name = activation.device_name || (desktop ? "Computer" : "Website");
  return (
    <li className="flex flex-wrap items-center gap-3 px-3.5 py-3">
      <span
        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${
          desktop ? "bg-accent/15 text-accent-soft ring-accent/25" : "bg-sky-500/10 text-sky-300 ring-sky-400/25"
        }`}
      >
        {desktop ? <MonitorIcon size={14} /> : <LinkIcon size={14} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-ink">
          <span className="truncate">{name}</span>
          <span className="rounded-full bg-raised px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-faint ring-1 ring-inset ring-line-strong">
            {desktop ? "Desktop" : "Web"}
          </span>
          {activation.this_device && (
            <span className="rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300 ring-1 ring-inset ring-emerald-400/30">
              This device
            </span>
          )}
        </span>
        <span className="mt-0.5 block text-[11.5px] text-faint">
          {activation.activated_at ? `Activated ${formatDate(activation.activated_at)}` : "Activated"}
          {activation.last_seen_at && ` · last seen ${formatDate(activation.last_seen_at)}`}
        </span>
      </span>
      {desktop &&
        (confirming ? (
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] text-amber-200">Remove this computer?</span>
            <button type="button" className="btn-accent btn-sm" onClick={onRemove} disabled={busy}>
              {busy ? <SpinnerIcon size={13} /> : <CheckIcon size={13} />} Remove
            </button>
            <button type="button" className="btn-ghost btn-sm" onClick={onCancel} disabled={busy}>
              Cancel
            </button>
          </span>
        ) : (
          <button type="button" className="btn-ghost btn-sm" onClick={onAskRemove} aria-label={`Remove ${name}`}>
            Remove
          </button>
        ))}
    </li>
  );
}

/**
 * Plans & billing → "License key" (id="license", so /billing#license scrolls here).
 * onGetPremium: subscribe / renew (scrolls to plans, or opens the website inside the desktop app).
 */
export default function LicenseSection({ data, mode, refresh, onGetPremium }) {
  const summary = data.license ?? EMPTY_LICENSE;
  const [details, setDetails] = useState(null); // GET /api/license (has the full key)
  const [loadError, setLoadError] = useState(null);
  const [reveal, setReveal] = useState(false);
  const [freshKey, setFreshKey] = useState(false);
  const [confirm, setConfirm] = useState(null); // "regenerate" | activation id
  const [busy, setBusy] = useState(null); // "regenerate" | "activate" | activation id
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const signature = `${summary.state}|${summary.last4}|${summary.activated_here}|${(summary.activations ?? []).map((item) => item.id).join(",")}`;
  const loadDetails = useCallback(async () => {
    try {
      const next = await getLicense();
      setDetails(next);
      setLoadError(null);
      return next;
    } catch (err) {
      setLoadError(err.message);
      return null;
    }
  }, []);

  useEffect(() => {
    if (summary.state === "none") {
      setDetails(null);
      return;
    }
    loadDetails();
  }, [signature, summary.state, loadDetails]);

  const license = details ? { ...summary, ...details } : summary;
  const key = license.key ?? null;
  const activations = license.activations ?? [];
  const desktops = activations.filter((item) => item.platform === "desktop").length;
  const limit = Math.max(1, Number(license.device_limit) || 1);
  const pill = STATE_PILL[license.state];
  const isAdmin = data.tier === "admin";
  const subscribed = Boolean(data.subscription?.is_premium);
  const external = mode === "external";

  const run = async (name, task) => {
    setBusy(name);
    setError(null);
    setNotice(null);
    try {
      await task();
    } catch (err) {
      const hint = activationErrorHint(err.code);
      setError(hint ? `${err.message} ${hint}` : err.message);
    } finally {
      setBusy(null);
    }
  };

  const regenerate = () =>
    run("regenerate", async () => {
      const result = await regenerateLicense();
      setConfirm(null);
      setDetails((current) => ({ ...(current ?? summary), key: result.key, last4: result.last4, state: "active" }));
      setReveal(true);
      setFreshKey(true);
      await Promise.resolve(refresh()).catch(() => undefined);
      await loadDetails();
    });

  const activateHere = () =>
    run("activate", async () => {
      await activateLicense(key);
      await Promise.resolve(refresh()).catch(() => undefined);
      await loadDetails();
      setNotice(isDesktopApp() ? "Your key is now active on this computer." : "Your key is now active on this website.");
    });

  const removeDevice = (activationId) =>
    run(activationId, async () => {
      const next = await deactivateLicenseDevice(activationId);
      setConfirm(null);
      if (next) setDetails(next);
      await Promise.resolve(refresh()).catch(() => undefined);
      setNotice("Computer removed — that slot is free again.");
    });

  let body;
  if (license.state === "none") {
    body = isAdmin ? (
      <p className="text-[13px] leading-relaxed text-muted">Admins have every feature on every device — no license key needed.</p>
    ) : (
      <div className="space-y-3">
        <p className="text-[13px] leading-relaxed text-muted">
          Your license key comes with <strong className="text-ink">Premium</strong>. Subscribe and it appears right here — this website is activated
          automatically, and you enter the key in the desktop app on up to {limit} computer{limit === 1 ? "" : "s"}.
        </p>
        {data.is_premium && data.premium_source === "complimentary" && (
          <p className="text-[12.5px] text-faint">Your complimentary Premium works without a key. A key comes with a paid subscription.</p>
        )}
        {mode !== "disabled" && (
          <button type="button" className="btn-accent btn-sm" onClick={onGetPremium}>
            {external ? <ExternalLinkIcon size={13} /> : <CrownIcon size={13} />} Get Premium
          </button>
        )}
      </div>
    );
  } else {
    body = (
      <div className="space-y-4">
        <div>
          <p className="mb-1.5 text-[12.5px] font-medium text-muted">{freshKey ? "Your new license key" : "Your license key"}</p>
          <div className="flex flex-wrap items-center gap-2">
            <code
              className={`min-w-0 flex-1 select-all break-all rounded-lg border px-3 py-2.5 font-mono text-[14px] font-semibold tracking-wider ${
                license.state === "revoked" ? "border-line bg-field/60 text-faint line-through" : freshKey ? "border-emerald-500/40 bg-field text-ink" : "border-line-strong bg-field text-ink"
              }`}
              aria-label="License key"
            >
              {key && reveal ? key : maskLicenseKey(key, license.last4) || "DBR-•••••-•••••-•••••-•••••"}
            </code>
            {key && (
              <>
                <button type="button" className="btn-ghost btn-sm" onClick={() => setReveal((value) => !value)} aria-pressed={reveal}>
                  {reveal ? <EyeOffIcon size={13} /> : <EyeIcon size={13} />}
                  {reveal ? "Hide" : "Show"}
                </button>
                <CopyButton text={key} label="Copy" srLabel="Copy license key" />
              </>
            )}
          </div>
          {freshKey && (
            <p className="mt-2 text-[12px] text-emerald-200">New key created. The old key and every computer that used it have been signed out.</p>
          )}
          {loadError && !details && <p className="mt-2 text-[12px] text-rose-300">Couldn't load the full key: {loadError}</p>}
        </div>

        {license.state === "active" && (
          <p className="text-[13px] text-muted">
            {license.valid_until ? (
              <>
                Valid until <strong className="text-ink">{formatDate(license.valid_until)}</strong>
                <span className="text-faint"> · renews with your subscription</span>
              </>
            ) : (
              "Valid while your subscription is active."
            )}
          </p>
        )}

        {license.state === "expired" && (
          <Alert tone="warning" animation="">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>
                <strong className="block font-semibold">Your subscription isn't active</strong>
                Your key works again as soon as you renew{license.valid_until ? ` (it was valid until ${formatDate(license.valid_until)})` : ""}.
              </span>
              {mode !== "disabled" && (
                <button type="button" className="btn-accent btn-sm" onClick={onGetPremium}>
                  {external ? <ExternalLinkIcon size={13} /> : <RefreshIcon size={13} />} Renew subscription
                </button>
              )}
            </div>
          </Alert>
        )}

        {license.state === "revoked" && (
          <Alert tone="error" animation="">
            <strong className="block font-semibold">This key was revoked{license.revoked_at ? ` on ${formatDate(license.revoked_at)}` : ""}</strong>
            {license.revoked_reason ? `Reason: ${license.revoked_reason}. ` : ""}
            It no longer works on any device.{" "}
            {subscribed
              ? "Your subscription is still active — generate a new key below."
              : "Contact support if you think this is a mistake, or subscribe to get a new key."}
            {!subscribed && mode !== "disabled" && (
              <div className="mt-2.5">
                <button type="button" className="btn-accent btn-sm" onClick={onGetPremium}>
                  {external ? <ExternalLinkIcon size={13} /> : <CrownIcon size={13} />} Get Premium
                </button>
              </div>
            )}
          </Alert>
        )}

        {license.state !== "revoked" && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-[13px] font-semibold text-ink">Activated devices</p>
              <p className={`text-[12px] font-medium ${desktops >= limit ? "text-amber-300" : "text-faint"}`}>
                <span className="tabular-nums">{desktops}</span> of <span className="tabular-nums">{limit}</span> computer{limit === 1 ? "" : "s"} used
              </p>
            </div>
            <ProgressBar percent={(Math.min(desktops, limit) / limit) * 100} tone="accent" animated={false} size="sm" />
            {activations.length === 0 ? (
              <p className="rounded-xl border border-line bg-field/40 px-3.5 py-3 text-[12.5px] text-faint">
                Not activated anywhere yet. Sign in on the desktop app and enter this key.
              </p>
            ) : (
              <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-field/40">
                {activations.map((activation) => (
                  <DeviceRow
                    key={activation.id}
                    activation={activation}
                    confirming={confirm === activation.id}
                    busy={busy === activation.id}
                    onAskRemove={() => setConfirm(activation.id)}
                    onCancel={() => setConfirm(null)}
                    onRemove={() => removeDevice(activation.id)}
                  />
                ))}
              </ul>
            )}
            <p className="text-[11.5px] text-faint">
              Removing a computer signs the key out there and frees its slot. The website doesn't count towards the limit.
            </p>
          </div>
        )}

        {confirm === "regenerate" && (
          <Alert tone="warning">
            <p>
              <strong className="font-semibold">Generate a new key?</strong> Your current key stops working immediately and every computer using it is
              signed out. You'll enter the new key on the computers you keep using.
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button type="button" className="btn-accent btn-sm" onClick={regenerate} disabled={busy === "regenerate"}>
                {busy === "regenerate" ? <SpinnerIcon size={13} /> : <RefreshIcon size={13} />}
                Yes, generate a new key
              </button>
              <button type="button" className="btn-ghost btn-sm" onClick={() => setConfirm(null)} disabled={busy === "regenerate"}>
                Cancel
              </button>
            </div>
          </Alert>
        )}

        {notice && (
          <Alert tone="success" role="status">
            {notice}
          </Alert>
        )}
        {error && <Alert tone="error">{error}</Alert>}

        {confirm !== "regenerate" && (license.state === "active" || (license.state === "revoked" && subscribed) || license.state === "expired") && (
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            {license.state === "active" && !license.activated_here && key && (
              <button type="button" className="btn-accent btn-sm" onClick={activateHere} disabled={Boolean(busy)}>
                {busy === "activate" ? <SpinnerIcon size={13} /> : <KeyIcon size={13} />}
                Activate on this device
              </button>
            )}
            {(license.state !== "revoked" || subscribed) && (
              <button
                type="button"
                className={license.state === "revoked" ? "btn-accent btn-sm" : "btn-ghost btn-sm"}
                onClick={() => (license.state === "revoked" ? regenerate() : setConfirm("regenerate"))}
                disabled={Boolean(busy)}
              >
                {busy === "regenerate" ? <SpinnerIcon size={13} /> : <RefreshIcon size={13} />}
                Generate a new key
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <section id="license" className="panel animate-fade-up scroll-mt-24 overflow-hidden" aria-labelledby="license-title">
      <SectionHeader
        icon={
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent-soft ring-1 ring-inset ring-accent/25">
            <KeyIcon size={16} />
          </span>
        }
        title={<span id="license-title">License key</span>}
        subtitle="Unlocks Premium on this website and in the desktop app."
        right={
          pill ? (
            <span className="flex flex-wrap items-center gap-2">
              <StatusPill status={pill.pill} label={pill.label} />
              {license.state === "active" && license.activated_here && (
                <span className="inline-flex items-center gap-1 text-[11.5px] text-emerald-300">
                  <ShieldIcon size={11} /> Active here
                </span>
              )}
              {license.state === "active" && !license.activated_here && (
                <span className="inline-flex items-center gap-1 text-[11.5px] text-amber-300">
                  <AlertIcon size={11} /> Not active on this device
                </span>
              )}
            </span>
          ) : null
        }
      />
      <div className="px-5 py-5">{body}</div>
    </section>
  );
}
