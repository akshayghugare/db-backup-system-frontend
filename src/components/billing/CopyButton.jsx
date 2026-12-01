import { useEffect, useState } from "react";

import { useT } from "../../i18n/I18nContext.jsx";
import { CheckIcon, CopyIcon } from "../Icons.jsx";

/** Copies text to the clipboard (with a fallback for older / non-secure contexts). */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(area);
      return ok;
    } catch {
      return false;
    }
  }
}

/** Small ghost "Copy" button that flips to "Copied" for two seconds. */
export default function CopyButton({ text, label: labelProp, srLabel, className = "", disabled = false }) {
  const t = useT();
  const label = labelProp ?? t("Copy");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  return (
    <button
      type="button"
      className={`btn-ghost btn-sm ${className}`}
      onClick={async () => setCopied(await copyText(text))}
      aria-label={copied ? t("Copied") : srLabel || label}
      disabled={disabled || !text}
    >
      {copied ? <CheckIcon size={13} className="text-emerald-400" /> : <CopyIcon size={13} />}
      <span aria-live="polite">{copied ? t("Copied") : label}</span>
    </button>
  );
}
