import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

/** Colour themes. "purple" is the default (the original look). Colours themselves live in index.css ([data-theme]). */
export const THEMES = [
  { id: "purple", label: "Purple", swatch: ["#0b0814", "#8b5cf6", "#d946ef"], scheme: "dark", meta: "#0b0814" },
  { id: "midnight", label: "Midnight", swatch: ["#070b14", "#3b82f6", "#22d3ee"], scheme: "dark", meta: "#070b14" },
  { id: "white", label: "White", swatch: ["#f7f7fb", "#7c3aed", "#c026d3"], scheme: "light", meta: "#f7f7fb" },
];

const STORAGE_KEY = "db-backup-local:theme";

const initialTheme = () => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (THEMES.some((theme) => theme.id === saved)) return saved;
  } catch {
    /* storage unavailable */
  }
  return "purple";
};

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(initialTheme);

  useEffect(() => {
    const meta = THEMES.find((item) => item.id === theme) || THEMES[0];
    const root = document.documentElement;
    root.dataset.theme = meta.id;
    root.classList.toggle("dark", meta.scheme === "dark");
    root.style.colorScheme = meta.scheme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", meta.meta);
    try {
      localStorage.setItem(STORAGE_KEY, meta.id);
    } catch {
      /* storage unavailable */
    }
  }, [theme]);

  const setTheme = useCallback((id) => {
    if (THEMES.some((item) => item.id === id)) setThemeState(id);
  }, []);

  const value = useMemo(() => ({ theme, setTheme, isLight: theme === "white" }), [theme, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeProvider");
  return context;
};
