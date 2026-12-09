import { useEffect, useRef, useState } from "react";

import { LANGUAGES, useI18n } from "../i18n/I18nContext.jsx";
import { THEMES, useTheme } from "../theme/ThemeContext.jsx";
import { CheckIcon, ChevronDownIcon, GlobeIcon, PaletteIcon } from "./Icons.jsx";

/** Language + colour theme picker (saved in this browser / desktop app). Used on every page header. */
export default function PreferencesMenu({ className = "", compact = false }) {
  const { language, setLanguage, t } = useI18n();
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const current = LANGUAGES.find((lang) => lang.code === language) || LANGUAGES[0];

  useEffect(() => {
    if (!open) return undefined;
    const onClick = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => event.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={t("Language and theme")}
        title={t("Language and theme")}
        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-transparent px-3 text-[12.5px] font-medium text-muted transition-all hover:bg-tint/10 hover:text-ink aria-expanded:bg-tint/10 aria-expanded:text-ink"
      >
        <GlobeIcon size={15} />
        {!compact && <span className="hidden sm:inline">{current.native}</span>}
        <ChevronDownIcon size={12} className={`text-faint transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t("Language and theme")}
          className="absolute end-0 z-50 mt-3 w-64 origin-top-right animate-scale-in overflow-hidden rounded-[22px] glass-menu p-2"
        >
          <p className="flex items-center gap-1.5 px-2.5 pb-1.5 pt-1 text-[10.5px] font-mono font-medium uppercase tracking-[0.14em] text-faint">
            <GlobeIcon size={11} /> {t("Language")}
          </p>
          <div className="space-y-0.5">
            {LANGUAGES.map((lang) => (
              <button
                key={lang.code}
                type="button"
                onClick={() => setLanguage(lang.code)}
                aria-pressed={lang.code === language}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] transition-colors ${
                  lang.code === language ? "bg-accent/15 text-ink" : "text-muted hover:bg-tint/[0.05] hover:text-ink"
                }`}
              >
                <span className="flex items-baseline gap-2">
                  <span className="font-medium" dir={lang.dir}>
                    {lang.native}
                  </span>
                  {lang.native !== lang.label && <span className="text-[11px] text-faint">{lang.label}</span>}
                </span>
                {lang.code === language && <CheckIcon size={13} className="text-accent-soft" />}
              </button>
            ))}
          </div>

          <div className="my-2 border-t border-line" />
          <p className="flex items-center gap-1.5 px-2.5 pb-1.5 text-[10.5px] font-mono font-medium uppercase tracking-[0.14em] text-faint">
            <PaletteIcon size={11} /> {t("Theme")}
          </p>
          <div className="grid grid-cols-3 gap-1.5 px-1 pb-1">
            {THEMES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTheme(item.id)}
                aria-pressed={item.id === theme}
                className={`flex flex-col items-center gap-1.5 rounded-xl border p-2 text-[11.5px] font-medium transition-all ${
                  item.id === theme ? "border-accent bg-accent/10 text-ink" : "border-line text-muted hover:border-line-strong hover:text-ink"
                }`}
              >
                <span className="relative h-8 w-full overflow-hidden rounded-lg ring-1 ring-inset ring-tint/10" style={{ background: item.swatch[0] }} aria-hidden>
                  <span className="absolute inset-x-1.5 bottom-1.5 h-2 rounded-full" style={{ background: `linear-gradient(90deg, ${item.swatch[1]}, ${item.swatch[2]})` }} />
                </span>
                {t(item.label)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
