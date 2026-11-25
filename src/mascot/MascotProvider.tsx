import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useApp } from '../store/store';
import { Mascot } from './Mascot';
import { preloadArtwork } from './assets';
import { pickReaction } from './lines';
import type { MascotEvent, MascotExpression } from './types';

/** Minimum ms between two reactions of the same event (rate limit). */
const MIN_GAP: Record<MascotEvent, number> = {
  greeting: 0,
  meal_logged: 2500,
  weight_logged: 2500,
  goal_hit_streak: 30_000,
  welcome_back: 60_000,
  analyzing: 1500,
  analysis_done: 1500,
  idle: 45_000,
};
/** How long the floating bubble stays (ms). */
const SHOW_MS: Partial<Record<MascotEvent, number>> = { analyzing: 25_000 };
const DEFAULT_SHOW_MS = 6500;
const GREETED_KEY = 'kcal-buddy:greeted';

interface Bubble { id: number; text: string; expression: MascotExpression; event: MascotEvent }

export interface MascotContextValue {
  /** Trigger a reaction. Silent when settings.mascotEnabled is false. */
  react: (event: MascotEvent) => void;
  /** Current expression (what the mascot is "doing" now). */
  expression: MascotExpression;
  /** Bubble currently showing, or null. */
  message: string | null;
  /** Latest line even after the bubble hid (for <MascotCard/>). */
  lastMessage: string | null;
  /** Increments on every reaction; pass to <Mascot pulse={...}/>. */
  pulse: number;
  dismiss: () => void;
  enabled: boolean;
}

const Ctx = createContext<MascotContextValue>({
  react: () => {}, expression: 'happy', message: null, lastMessage: null, pulse: 0, dismiss: () => {}, enabled: false,
});

/** `const { react } = useMascot(); react('meal_logged')`. Safe no-op outside the provider. */
export const useMascot = () => useContext(Ctx);

export function MascotProvider({ children }: { children: ReactNode }) {
  const { data } = useApp();
  const lang = data.settings.language;
  const enabled = data.settings.mascotEnabled;
  const hasProfile = !!data.profile;
  const mealsRef = useRef(data.meals);
  mealsRef.current = data.meals;

  const [bubble, setBubble] = useState<Bubble | null>(null);
  const [expression, setExpression] = useState<MascotExpression>('happy');
  const [lastMessage, setLastMessage] = useState<string | null>(null);
  const [pulse, setPulse] = useState(0);

  const lastAt = useRef<Partial<Record<MascotEvent, number>>>({});
  const lastText = useRef<string | undefined>(undefined);
  const idCounter = useRef(0);
  const langRef = useRef(lang);
  langRef.current = lang;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  useEffect(() => { preloadArtwork(); }, []);

  const react = useCallback((event: MascotEvent) => {
    if (!enabledRef.current) return;
    const now = Date.now();
    const prev = lastAt.current[event];
    if (prev !== undefined && now - prev < MIN_GAP[event]) return;
    lastAt.current[event] = now;
    const line = pickReaction(event, langRef.current, { exclude: lastText.current });
    lastText.current = line.text;
    setExpression(line.expression);
    setLastMessage(line.text);
    setPulse((p) => p + 1);
    setBubble({ id: ++idCounter.current, text: line.text, expression: line.expression, event });
  }, []);

  const dismiss = useCallback(() => setBubble(null), []);

  // Auto-hide
  useEffect(() => {
    if (!bubble) return;
    const id = window.setTimeout(() => setBubble((b) => (b && b.id === bubble.id ? null : b)), SHOW_MS[bubble.event] ?? DEFAULT_SHOW_MS);
    return () => window.clearTimeout(id);
  }, [bubble]);

  // Hide immediately if the user turns the mascot off.
  useEffect(() => { if (!enabled) setBubble(null); }, [enabled]);

  // Greet once per browser session, after onboarding is done.
  useEffect(() => {
    if (!enabled || !hasProfile) return;
    try { if (sessionStorage.getItem(GREETED_KEY)) return; sessionStorage.setItem(GREETED_KEY, '1'); } catch { /* private mode: greet each load */ }
    // Back after a few quiet days? Say a warm welcome instead of the usual greeting (never mention the gap).
    const lastDate = mealsRef.current.reduce((m, x) => (x.date > m ? x.date : m), '');
    const quietDays = lastDate ? (Date.now() - new Date(`${lastDate}T12:00:00`).getTime()) / 86_400_000 : 0;
    const id = window.setTimeout(() => react(quietDays >= 3 ? 'welcome_back' : 'greeting'), 700);
    return () => window.clearTimeout(id);
  }, [enabled, hasProfile, react]);

  const value = useMemo<MascotContextValue>(
    () => ({ react, expression, message: bubble?.text ?? null, lastMessage, pulse, dismiss, enabled }),
    [react, expression, bubble, lastMessage, pulse, dismiss, enabled],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <MascotBubble />
    </Ctx.Provider>
  );
}

/**
 * Floating speech bubble above the tab bar. Rendered automatically by <MascotProvider/>; do NOT add it
 * yourself. role="status" + aria-live="polite" so screen readers hear it without stealing focus.
 */
export function MascotBubble() {
  const { message, expression, pulse, dismiss, enabled } = useMascot();
  const { data } = useApp();
  const th = data.settings.language === 'th';
  // On Today the inline MascotCard already shows the latest line; avoid saying it twice.
  const onToday = useLocation().pathname === '/';
  // The live region must exist before the text changes, so it is always mounted.
  return (
    <div className="mascot-bubble-wrap" role="status" aria-live="polite">
      {enabled && message && !onToday && (
        <div className="mascot-bubble">
          <Mascot expression={expression} size={52} pulse={pulse} />
          <p className="mascot-bubble-text">{message}</p>
          <button type="button" className="icon-btn" onClick={dismiss} aria-label={th ? 'ปิดข้อความ' : 'Dismiss message'}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
        </div>
      )}
    </div>
  );
}

/** Inline mascot + latest line, for the Today dashboard: `<MascotCard />`. Renders nothing when the mascot is disabled. */
export function MascotCard({ className }: { className?: string }) {
  const { expression, lastMessage, pulse, enabled } = useMascot();
  const { data } = useApp();
  const lang = data.settings.language;
  const [fallback] = useState(() => pickReaction('idle', lang).text);
  if (!enabled) return null;
  return (
    <div className={`card card-tint mascot-card${className ? ` ${className}` : ''}`}>
      <Mascot expression={expression} size={80} pulse={pulse} />
      <p className="mascot-card-text" role="status" aria-live="polite">{lastMessage ?? fallback}</p>
    </div>
  );
}
