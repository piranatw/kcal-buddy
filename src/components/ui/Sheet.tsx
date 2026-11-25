import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import { t, useLang } from './useLang';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Sticky action row rendered under the body (buttons). */
  footer?: ReactNode;
  /** "sheet" = bottom sheet (default), "modal" = centered dialog */
  variant?: 'sheet' | 'modal';
  /** Use "alertdialog" for confirmations. */
  role?: 'dialog' | 'alertdialog';
  /** hide the visible title (still used as the accessible name) */
  hideTitle?: boolean;
  /** Disable backdrop-click / Esc close (e.g. while saving). */
  dismissible?: boolean;
  className?: string;
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Accessible bottom sheet / modal: portal, aria-modal, focus trap, Esc to close,
 * focus restored on close, page scroll locked while open.
 */
export function Sheet({ open, onClose, title, children, footer, variant = 'sheet', role = 'dialog', hideTitle, dismissible = true, className }: SheetProps) {
  const lang = useLang();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const dismissibleRef = useRef(dismissible);
  dismissibleRef.current = dismissible;

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    document.body.classList.add('has-modal');
    const panel = panelRef.current!;
    // Focus the first form control / button inside the body; fall back to the panel itself.
    const first = panel.querySelector<HTMLElement>('.sheet-body input, .sheet-body select, .sheet-body textarea') ?? panel.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel).focus({ preventScroll: true });

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && dismissibleRef.current) {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const nodes = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((n) => n.offsetParent !== null || n === document.activeElement);
      if (nodes.length === 0) { e.preventDefault(); panel.focus(); return; }
      const firstN = nodes[0];
      const lastN = nodes[nodes.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === firstN || active === panel)) { e.preventDefault(); lastN.focus(); }
      else if (!e.shiftKey && active === lastN) { e.preventDefault(); firstN.focus(); }
      else if (!panel.contains(active)) { e.preventDefault(); firstN.focus(); }
    }
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.classList.remove('has-modal');
      previouslyFocused?.focus?.({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;
  const isModal = variant === 'modal';
  return createPortal(
    <div
      className={`backdrop${isModal ? ' backdrop-center' : ''}`}
      onMouseDown={(e) => { if (e.target === e.currentTarget && dismissible) onClose(); }}
    >
      <div
        ref={panelRef}
        className={`${isModal ? 'modal' : 'sheet'}${className ? ` ${className}` : ''}`}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        {!isModal && <div className="sheet-handle" aria-hidden="true" />}
        <div className={hideTitle ? 'sr-only' : 'sheet-header'}>
          <h2 id={titleId} className="sheet-title">{title}</h2>
          {!hideTitle && dismissible && !isModal && (
            <button type="button" className="icon-btn" onClick={onClose} aria-label={t(lang, 'Close', 'ปิด')}>
              <Icon name="x" />
            </button>
          )}
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
