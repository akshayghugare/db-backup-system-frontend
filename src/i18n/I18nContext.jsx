import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

/**
 * Tiny i18n: the English text IS the key.
 *
 *   const { t } = useI18n();
 *   t("Sign in")                                → "تسجيل الدخول" (ar) / "साइन इन करें" (hi) / "Sign in" (en)
 *   t("{count} tables selected", { count }) → placeholders in {braces} are filled in after translating
 *
 * Translations live in src/i18n/locales/*.js, each exporting { ar: { "English": "…" }, hi: { … } }.
 * A missing translation falls back to the English text, so nothing ever shows a raw key.
 * Same English word, different meaning? Add a context after "|": t("Registered|count") shows "Registered" in English.
 */

export const LANGUAGES = [
  { code: "en", label: "English", native: "English", dir: "ltr" },
  { code: "ar", label: "Arabic", native: "العربية", dir: "rtl" },
  { code: "hi", label: "Hindi", native: "हिन्दी", dir: "ltr" },
];

const STORAGE_KEY = "db-backup-local:language";
const modules = import.meta.glob("./locales/*.js", { eager: true });

const DICTIONARIES = { en: {}, ar: {}, hi: {} };
for (const mod of Object.values(modules)) {
  const table = mod.default || {};
  for (const code of ["ar", "hi"]) Object.assign(DICTIONARIES[code], table[code] || {});
}

const fill = (text, vars) =>
  vars ? String(text).replace(/\{(\w+)\}/g, (match, name) => (vars[name] === undefined || vars[name] === null ? match : String(vars[name]))) : text;

/** "Copied|history" → a context-specific key; the English shown is the part before "|". */
const english = (text) => {
  const value = String(text);
  const bar = value.indexOf("|");
  return bar > 0 ? value.slice(0, bar) : value;
};
const lookup = (language, text) => DICTIONARIES[language]?.[text] ?? english(text);

const initialLanguage = () => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (LANGUAGES.some((lang) => lang.code === saved)) return saved;
  } catch {
    /* storage unavailable */
  }
  return "en";
};

/** Translate outside React (e.g. in plain helper functions). Prefer useI18n() inside components. */
let currentLanguage = initialLanguage();
export const translate = (text, vars) => fill(lookup(currentLanguage, text), vars);

const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [language, setLanguageState] = useState(currentLanguage);

  useEffect(() => {
    currentLanguage = language;
    const meta = LANGUAGES.find((lang) => lang.code === language) || LANGUAGES[0];
    document.documentElement.lang = meta.code;
    document.documentElement.dir = meta.dir;
    try {
      localStorage.setItem(STORAGE_KEY, language);
    } catch {
      /* storage unavailable */
    }
  }, [language]);

  const setLanguage = useCallback((code) => {
    if (LANGUAGES.some((lang) => lang.code === code)) {
      currentLanguage = code;
      setLanguageState(code);
    }
  }, []);

  const t = useCallback((text, vars) => fill(lookup(language, text), vars), [language]);

  const value = useMemo(() => {
    const meta = LANGUAGES.find((lang) => lang.code === language) || LANGUAGES[0];
    // Numbers and dates follow the language (Arabic keeps Western digits for readability of sizes/ids).
    const locale = language === "ar" ? "ar-u-nu-latn" : language === "hi" ? "hi-IN" : "en-US";
    return { language, setLanguage, t, dir: meta.dir, isRtl: meta.dir === "rtl", locale };
  }, [language, setLanguage, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useI18n = () => {
  const context = useContext(I18nContext);
  if (!context) throw new Error("useI18n must be used inside I18nProvider");
  return context;
};

/** Shortcut when a component only needs t(). */
export const useT = () => useI18n().t;
