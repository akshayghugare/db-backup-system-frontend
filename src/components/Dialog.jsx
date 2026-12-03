import { useEffect, useRef } from "react";

import { CloseIcon } from "./Icons.jsx";
import Portal from "./Portal.jsx";
import { useT } from "../i18n/I18nContext.jsx";

const FOCUSABLE = 'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const SIZES = { sm: "sm:max-w-[440px]", md: "sm:max-w-[600px]", lg: "sm:max-w-[760px]" };

/**
 * Accessible modal shell: centred card on tablet/desktop, bottom sheet on phones.
 * Escape and a click on the backdrop close it; Tab stays inside; focus returns to the opener on close.
 */
export default function Dialog({ onClose, labelledBy, describedBy, size = "md", icon, title, subtitle, accent = "from-violet-600 via-fuchsia-500 to-purple-500", footer, children, initialFocusRef }) {
  const t = useT();
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const opener = document.activeElement;
    const panel = panelRef.current;
    const first = initialFocusRef?.current ?? panel?.querySelector(FOCUSABLE);
    // Focus after the entry animation has started, without scrolling the page.
    const frame = requestAnimationFrame(() => first?.focus({ preventScroll: true }));
    const onKey = (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !panel) return;
      const items = [...panel.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (items.length === 0) return;
      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      if (event.shiftKey && document.activeElement === firstItem) {
        event.preventDefault();
        lastItem.focus();
      } else if (!event.shiftKey && document.activeElement === lastItem) {
        event.preventDefault();
        firstItem.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKey);
      if (opener && typeof opener.focus === "function") opener.focus({ preventScroll: true });
    };
  }, [initialFocusRef]);

  return (
    <Portal>
      <div
        className="fixed inset-0 z-50 flex animate-fade-in items-end justify-center bg-overlay/75 backdrop-blur-sm sm:items-center sm:p-4"
        onMouseDown={(event) => event.target === event.currentTarget && onClose()}
      >
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={labelledBy}
          aria-describedby={describedBy}
          className={`flex max-h-[92dvh] w-full animate-sheet-in flex-col overflow-hidden rounded-t-3xl border border-line-strong bg-panel shadow-2xl shadow-violet-950/60 sm:animate-scale-in sm:rounded-3xl ${SIZES[size] ?? SIZES.md}`}
        >
          <div className={`h-1 shrink-0 bg-linear-to-r ${accent}`} />
          {/* Grab handle on phones */}
          <span className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line-strong sm:hidden" aria-hidden />
          <div className="flex shrink-0 items-start gap-3 px-5 pb-3 pt-4 sm:px-6 sm:pt-5">
            {icon && (
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-violet-600 to-fuchsia-600 text-white shadow-lg shadow-violet-950/50">
                {icon}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <h3 id={labelledBy} className="text-[16.5px] font-bold tracking-tight text-ink">
                {title}
              </h3>
              {subtitle && (
                <p id={describedBy} className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
                  {subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="-me-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-faint transition-colors hover:bg-accent/15 hover:text-ink"
              aria-label={t("Close")}
            >
              <CloseIcon size={16} />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 sm:px-6">{children}</div>
          {footer && (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line bg-raised/30 px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
              {footer}
            </div>
          )}
        </div>
      </div>
    </Portal>
  );
}
