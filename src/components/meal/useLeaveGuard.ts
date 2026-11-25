import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * Simple "unsaved changes" guard that works with <BrowserRouter> (no data router / useBlocker needed):
 *  - in-app links (tab bar etc.) are intercepted while `active`, and `pending` holds the target so the screen
 *    can show a confirm dialog;
 *  - reloads / tab closes get the browser's own beforeunload prompt;
 *  - `requestLeave()` is for the screen's own Back / Cancel buttons.
 */
export function useLeaveGuard(active: boolean) {
  const navigate = useNavigate();
  const [pending, setPending] = useState<string | -1 | null>(null);

  useEffect(() => {
    if (!active) return;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      let url: URL;
      try { url = new URL(a.href, window.location.href); } catch { return; }
      if (url.origin !== window.location.origin) return;
      const to = url.pathname + url.search + url.hash;
      if (to === window.location.pathname + window.location.search + window.location.hash) return;
      e.preventDefault();
      e.stopPropagation();
      setPending(to);
    };
    const onUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    document.addEventListener('click', onClick, true);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [active]);

  const requestLeave = useCallback((to: string | -1) => {
    if (active) setPending(to);
    else if (to === -1) navigate(-1); else navigate(to);
  }, [active, navigate]);

  const stay = useCallback(() => setPending(null), []);
  const leave = useCallback(() => {
    const to = pending;
    setPending(null);
    if (to === null) return;
    if (to === -1) navigate(-1); else navigate(to);
  }, [pending, navigate]);

  return { leaveOpen: pending !== null, requestLeave, stay, leave };
}
