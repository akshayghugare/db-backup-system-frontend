import { useCallback, useEffect, useRef, useState } from "react";

import { Alert } from "../ui.jsx";

/** Loads data with `loader()` whenever `key` changes; ignores stale responses. */
export function useAdminData(loader, key = "") {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const requestRef = useRef(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const reload = useCallback(async () => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const next = await loaderRef.current();
      if (requestId === requestRef.current) setData(next);
    } catch (err) {
      if (requestId === requestRef.current) setError(err.message);
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload, key]);

  return { data, setData, loading, error, reload };
}

/** Panel with an icon header, used by every billing tab. */
export function TabPanel({ icon, title, subtitle, right, children, className = "" }) {
  return (
    <section className={`panel animate-fade-up overflow-hidden ${className}`}>
      <div className="panel-header items-center">
        <div className="flex min-w-0 items-center gap-3">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent-soft ring-1 ring-inset ring-accent/30">{icon}</span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold">{title}</h2>
            {subtitle && <p className="text-[12px] text-muted">{subtitle}</p>}
          </div>
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

/** Segmented filter in the existing `.segmented` style. */
export function Segmented({ options, value, onChange, label }) {
  return (
    <div className="segmented flex-wrap" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Notices({ notice, error }) {
  if (!notice && !error) return null;
  return (
    <div className="space-y-2 border-b border-line px-5 py-3">
      {notice && (
        <Alert key={notice.text} tone={notice.tone ?? "success"}>
          {notice.text}
        </Alert>
      )}
      {error && <Alert tone="error">{error}</Alert>}
    </div>
  );
}
