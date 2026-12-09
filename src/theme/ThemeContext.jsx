import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

/** Colour themes. "aurora" (JARVIS Aurora Orbital) is the default. Colours themselves live in index.css ([data-theme]). */
export const THEMES = [
  { id: "aurora", label: "Aurora", swatch: ["#070912", "#9b7bff", "#48e5ff"], scheme: "dark", meta: "#070912" },
  { id: "midnight", label: "Midnight", swatch: ["#070b14", "#3b82f6", "#22d3ee"], scheme: "dark", meta: "#070b14" },
  { id: "white", label: "White", swatch: ["#f3f5fb", "#6d4ff0", "#0b8fb3"], scheme: "light", meta: "#f3f5fb" },
];

const STORAGE_KEY = "db-backup-local:theme";

const initialTheme = () => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    // "purple" was the previous default look; it is now Aurora.
    if (saved === "purple") return "aurora";
    if (THEMES.some((theme) => theme.id === saved)) return saved;
  } catch {
    /* storage unavailable */
  }
  return "aurora";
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
