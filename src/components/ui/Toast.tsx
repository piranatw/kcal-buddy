import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icon';
import { t, useLang } from './useLang';

export type ToastKind = 'info' | 'success' | 'error';

export interface ToastOptions {
  kind?: ToastKind;
  /** ms before auto-dismiss (default 3500; errors 6000). 0 = stay until dismissed. */
  duration?: number;
  action?: { label: string; onClick: () => void };
}

export interface ToastApi {
  /** Show a toast; returns its id. */
  show: (message: string, options?: ToastOptions) => number;
  dismiss: (id: number) => void;
}

interface ToastItem extends ToastOptions { id: number; message: string }

const Ctx = createContext<ToastApi>({ show: () => 0, dismiss: () => {} });

/** Hook: `const toast = useToast(); toast.show('Saved', { kind: 'success' })`. Safe no-op outside the provider. */
export const useToast = () => useContext(Ctx);

function ToastView({ item, onDismiss }: { item: ToastItem; onDismiss: (id: number) => void }) {
  const lang = useLang();
  useEffect(() => {
    const ms = item.duration ?? (item.kind === 'error' ? 6000 : 3500);
    if (ms === 0) return;
    const id = window.setTimeout(() => onDismiss(item.id), ms);
    return () => window.clearTimeout(id);
  }, [item, onDismiss]);
  return (
    <div className={`toast${item.kind && item.kind !== 'info' ? ` toast-${item.kind}` : ''}`}>
      <span className="toast-message">{item.message}</span>
      {item.action && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { item.action!.onClick(); onDismiss(item.id); }}>{item.action.label}</button>
      )}
      <button type="button" className="icon-btn" onClick={() => onDismiss(item.id)} aria-label={t(lang, 'Dismiss', 'ปิด')}>
        <Icon name="x" size={20} />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const dismiss = useCallback((id: number) => setItems((xs) => xs.filter((x) => x.id !== id)), []);
  const show = useCallback((message: string, options: ToastOptions = {}) => {
    const id = nextId.current++;
    setItems((xs) => [...xs.slice(-2), { id, message, ...options }]);
    return id;
  }, []);
  const api = useMemo<ToastApi>(() => ({ show, dismiss }), [show, dismiss]);
  return (
    <Ctx.Provider value={api}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {items.map((it) => <ToastView key={it.id} item={it} onDismiss={dismiss} />)}
      </div>
    </Ctx.Provider>
  );
}
