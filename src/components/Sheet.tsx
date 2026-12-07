import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

type Props = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  /** "drawer" = right-hand panel on desktop; "dialog" = centered on desktop. Both are bottom sheets on phones. */
  variant?: "drawer" | "dialog";
  actions?: ReactNode;
  /** Fixed strip between the header and the scrolling body (tabs, search). */
  toolbar?: ReactNode;
  bodyClassName?: string;
  children: ReactNode;
};

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])';

/**
 * Accessible modal panel. Escape and the backdrop close it, Tab stays inside,
 * the page behind does not scroll, and focus returns to whatever opened it.
 * Sheets can be stacked: Escape only closes the one that has focus.
 */
export default function Sheet({
  open, onClose, title, subtitle, variant = "drawer", actions, toolbar, bodyClassName, children,
}: Props) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);

  // Remember what had focus before the sheet appeared (before any child steals it).
  if (open && !wasOpen.current) {
    trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }
  wasOpen.current = open;

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      trigger.current?.focus();
    };
  }, [open]);

  if (!open) return null;

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const dialog = dialogRef.current;
    // Stacked sheets are React children of each other; ignore events from the one on top.
    if (!dialog || !dialog.contains(event.target as Node)) return;
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = dialog.querySelectorAll<HTMLElement>(FOCUSABLE);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === dialog)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return createPortal(
    <div className={`sheet-root sheet-${variant}`}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div
        aria-labelledby={titleId}
        aria-modal="true"
        className="sheet"
        onKeyDown={handleKeyDown}
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
      >
        <div aria-hidden="true" className="sheet-grabber" />
        <header className="sheet-header">
          <div className="sheet-heading">
            <h2 id={titleId}>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          {actions && <div className="sheet-header-actions">{actions}</div>}
          <button aria-label="Close" className="sheet-icon-button" onClick={onClose} type="button">✕</button>
        </header>
        {toolbar && <div className="sheet-toolbar">{toolbar}</div>}
        <div className={`sheet-body${bodyClassName ? ` ${bodyClassName}` : ""}`}>{children}</div>
      </div>
    </div>,
    document.body,
  );
}
