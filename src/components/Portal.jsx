import { useEffect } from "react";
import { createPortal } from "react-dom";

/**
 * Renders modals, drawers and dialogs directly under <body>, so they always cover the whole window (an ancestor with
 * a CSS transform — e.g. a finished slide-in animation — would otherwise trap a position:fixed overlay inside it),
 * and stops the page behind from scrolling while open.
 */
export default function Portal({ children, lockScroll = true }) {
  useEffect(() => {
    if (!lockScroll) return undefined;
    const body = document.body;
    const count = Number(body.dataset.modalCount || 0) + 1;
    body.dataset.modalCount = String(count);
    if (count === 1) {
      const scrollbar = window.innerWidth - document.documentElement.clientWidth;
      body.style.overflow = "hidden";
      if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`; // no layout jump when the scrollbar disappears
    }
    return () => {
      const left = Number(body.dataset.modalCount || 1) - 1;
      body.dataset.modalCount = String(left);
      if (left === 0) {
        body.style.overflow = "";
        body.style.paddingRight = "";
      }
    };
  }, [lockScroll]);
  return createPortal(children, document.body);
}
