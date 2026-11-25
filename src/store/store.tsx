import { createContext, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react';
import type { AppData, MealEntry, Profile, SavedFood, Settings, WeightEntry } from '../../shared/types';
import { uid } from '../lib/id';

const KEY = 'kcal-buddy:v1';

export const DEFAULT_SETTINGS: Settings = {
  reminders: [
    { id: 'breakfast', enabled: false, time: '08:00' },
    { id: 'lunch', enabled: false, time: '12:30' },
    { id: 'dinner', enabled: false, time: '19:00' },
    { id: 'weight', enabled: false, time: '07:30' },
  ],
  aiNoticeAccepted: false,
  mascotEnabled: true,
  language: 'en',
};

export const EMPTY: AppData = { version: 1, profile: null, meals: [], weights: [], savedFoods: [], settings: DEFAULT_SETTINGS };

function load(): AppData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    return normalize(JSON.parse(raw));
  } catch {
    return EMPTY;
  }
}

/** Tolerant parser used for localStorage and for imported backups. */
export function normalize(x: any): AppData {
  if (!x || typeof x !== 'object') return EMPTY;
  return {
    version: 1,
    profile: x.profile ?? null,
    meals: Array.isArray(x.meals) ? x.meals : [],
    weights: Array.isArray(x.weights) ? x.weights : [],
    savedFoods: Array.isArray(x.savedFoods) ? x.savedFoods : [],
    settings: { ...DEFAULT_SETTINGS, ...(x.settings ?? {}), reminders: mergeReminders(x.settings?.reminders) },
  };
}
function mergeReminders(r: any) {
  return DEFAULT_SETTINGS.reminders.map((d) => ({ ...d, ...(Array.isArray(r) ? r.find((q: any) => q?.id === d.id) : {}) }));
}

type Action =
  | { t: 'profile'; profile: Profile }
  | { t: 'addMeal'; meal: MealEntry }
  | { t: 'updateMeal'; meal: MealEntry }
  | { t: 'deleteMeal'; id: string }
  | { t: 'upsertWeight'; entry: WeightEntry }
  | { t: 'deleteWeight'; id: string }
  | { t: 'upsertSavedFood'; food: SavedFood }
  | { t: 'deleteSavedFood'; id: string }
  | { t: 'settings'; patch: Partial<Settings> }
  | { t: 'replace'; data: AppData };

function reducer(s: AppData, a: Action): AppData {
  switch (a.t) {
    case 'profile': return { ...s, profile: a.profile };
    case 'addMeal': return { ...s, meals: [...s.meals, a.meal] };
    case 'updateMeal': return { ...s, meals: s.meals.map((m) => (m.id === a.meal.id ? a.meal : m)) };
    case 'deleteMeal': return { ...s, meals: s.meals.filter((m) => m.id !== a.id) };
    case 'upsertWeight': {
      // one weigh-in per day: replace same-day entry
      const others = s.weights.filter((w) => w.id !== a.entry.id && w.date !== a.entry.date);
      return { ...s, weights: [...others, a.entry].sort((x, y) => x.date.localeCompare(y.date)) };
    }
    case 'deleteWeight': return { ...s, weights: s.weights.filter((w) => w.id !== a.id) };
    case 'upsertSavedFood': {
      const exists = s.savedFoods.some((f) => f.id === a.food.id);
      return { ...s, savedFoods: exists ? s.savedFoods.map((f) => (f.id === a.food.id ? a.food : f)) : [...s.savedFoods, a.food] };
    }
    case 'deleteSavedFood': return { ...s, savedFoods: s.savedFoods.filter((f) => f.id !== a.id) };
    case 'settings': return { ...s, settings: { ...s.settings, ...a.patch } };
    case 'replace': return a.data;
  }
}

export interface AppActions {
  saveProfile(p: Profile): void;
  addMeal(m: Omit<MealEntry, 'id'> & { id?: string }): MealEntry;
  updateMeal(m: MealEntry): void;
  deleteMeal(id: string): void;
  /** Records a weigh-in (one per day). profile.weightKg is NOT changed: it is the weight used for the calorie estimate until the user updates their details (the Weight screen offers that). */
  addWeight(w: Omit<WeightEntry, 'id'> & { id?: string }): WeightEntry;
  deleteWeight(id: string): void;
  upsertSavedFood(f: Omit<SavedFood, 'id' | 'uses'> & { id?: string; uses?: number }): SavedFood;
  deleteSavedFood(id: string): void;
  updateSettings(patch: Partial<Settings>): void;
  exportJson(): string;
  importJson(json: string): { ok: boolean; error?: string };
  resetAll(): void;
}

interface Ctx { data: AppData; actions: AppActions }
const AppCtx = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [data, dispatch] = useReducer(reducer, undefined, load);
  const dataRef = useRef(data);
  dataRef.current = data;

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage full/blocked: app keeps working in memory */ }
  }, [data]);

  const actions = useMemo<AppActions>(() => ({
    saveProfile: (profile) => dispatch({ t: 'profile', profile }),
    addMeal: (m) => { const meal = { ...m, id: m.id ?? uid() } as MealEntry; dispatch({ t: 'addMeal', meal }); return meal; },
    updateMeal: (meal) => dispatch({ t: 'updateMeal', meal }),
    deleteMeal: (id) => dispatch({ t: 'deleteMeal', id }),
    addWeight: (w) => {
      const entry = { ...w, id: w.id ?? uid() } as WeightEntry;
      dispatch({ t: 'upsertWeight', entry });
      return entry;
    },
    deleteWeight: (id) => dispatch({ t: 'deleteWeight', id }),
    upsertSavedFood: (f) => { const food = { uses: 0, ...f, id: f.id ?? uid() } as SavedFood; dispatch({ t: 'upsertSavedFood', food }); return food; },
    deleteSavedFood: (id) => dispatch({ t: 'deleteSavedFood', id }),
    updateSettings: (patch) => dispatch({ t: 'settings', patch }),
    // The access token is a secret, not user data: never write it into a backup file.
    exportJson: () => JSON.stringify({ ...dataRef.current, settings: { ...dataRef.current.settings, accessToken: undefined } }, null, 2),
    importJson: (json) => {
      try {
        const parsed = JSON.parse(json);
        if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) return { ok: false, error: 'Not a Kcal Buddy backup file.' };
        dispatch({ t: 'replace', data: normalize(parsed) });
        return { ok: true };
      } catch { return { ok: false, error: 'Could not read that file.' }; }
    },
    resetAll: () => {
      try { Object.keys(localStorage).filter((k) => k.startsWith('kcal-buddy:')).forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ }
      dispatch({ t: 'replace', data: EMPTY }); },
  }), []);

  return <AppCtx.Provider value={{ data, actions }}>{children}</AppCtx.Provider>;
}

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp must be used inside <AppProvider>');
  return c;
}
