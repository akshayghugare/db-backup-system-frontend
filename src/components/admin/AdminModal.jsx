import { useEffect, useRef } from "react";

import { AlertIcon, CloseIcon, SpinnerIcon } from "../Icons.jsx";
import Portal from "../Portal.jsx";
import { useT } from "../../i18n/I18nContext.jsx";

/** Centered dialog in the same style as the Backup & Restore review modal. Escape / backdrop click closes it. */
export function AdminModal({ title, subtitle, icon, tone = "accent", onClose, children, footer, width = "max-w-[520px]", busy = false }) {
  const t = useT();
  const panelRef = useRef(null);

  useEffect(() => {
    const first = panelRef.current?.querySelector("input, textarea, select, button[data-autofocus]");
    first?.focus();
    const onKey = (event) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  const iconBox =
    tone === "danger"
      ? "from-rose-600 to-pink-600"
      : tone === "warning"
        ? "from-amber-500 to-orange-500"
        : "from-violet-600 to-fuchsia-600";
  const bar = tone === "danger" ? "from-rose-600 via-pink-500 to-rose-500" : "from-violet-600 via-fuchsia-500 to-purple-500";

  return (
    <Portal>
    <div
      className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center bg-overlay/75 p-4 backdrop-blur-md"
      onMouseDown={(event) => event.target === event.currentTarget && !busy && onClose()}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === "string" ? title : undefined}
        className={`max-h-[92vh] w-full ${width} animate-scale-in overflow-y-auto rounded-3xl border border-line-strong bg-panel shadow-2xl shadow-violet-950/60`}
      >
        <div className={`h-1 bg-linear-to-r ${bar}`} />
        <div className="flex items-start gap-3 px-6 pb-2 pt-5">
          <span className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br text-white shadow-lg shadow-violet-950/50 ${iconBox}`}>
            {icon ?? <AlertIcon size={18} />}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-[16px] font-bold tracking-tight">{title}</h3>
            {subtitle && <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label={t("Close")}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-faint transition-colors hover:bg-raised hover:text-ink disabled:opacity-50"
          >
            <CloseIcon size={15} />
          </button>
        </div>
        <div className="px-6 py-3">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-raised/30 px-6 py-4">{footer}</div>}
      </div>
    </div>
    </Portal>
  );
}

/** Yes/no confirmation. `confirmTone="danger"` makes the confirm button red. */
export function ConfirmDialog({ title, children, confirmLabel, confirmTone = "danger", icon, busy = false, onConfirm, onCancel }) {
  const t = useT();
  const confirmClass =
    confirmTone === "danger"
      ? "btn-accent from-rose-600 via-rose-600 to-pink-600 shadow-rose-950/50"
      : "btn-accent";
  return (
    <AdminModal
      title={title}
      icon={icon}
      tone={confirmTone === "danger" ? "danger" : "accent"}
      onClose={onCancel}
      busy={busy}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onCancel} disabled={busy} data-autofocus>
            {t("Cancel")}
          </button>
          <button type="button" className={confirmClass} onClick={onConfirm} disabled={busy}>
            {busy && <SpinnerIcon />} {confirmLabel ?? t("Confirm")}
          </button>
        </>
      }
    >
      <div className="text-[13px] leading-relaxed text-muted">{children}</div>
    </AdminModal>
  );
}
