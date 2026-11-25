// Data model shared by the PWA (localStorage) and the server (only the API shapes in api.ts cross the wire).

export type Sex = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
export type Goal = 'lose' | 'maintain' | 'gain';
export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface Profile {
  name?: string;
  age: number; // years
  sex: Sex;
  heightCm: number;
  weightKg: number; // weight at last profile update; weight history lives in WeightEntry[]
  activity: ActivityLevel;
  goal: Goal;
  /** Daily calorie target actually in use (suggested or user-edited). */
  targetKcal: number;
  /** true if the user typed their own target rather than accepting the suggestion. */
  targetIsCustom: boolean;
  updatedAt: string; // ISO
}

export interface Nutrients {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface FoodItem extends Nutrients {
  id: string;
  name: string;
  nameTh?: string;
  /** Human-readable portion, e.g. "1 plate (~350 g)". */
  portion: string;
  /** Multiplier applied to the per-portion nutrients above when scaling in the review UI. Default 1. */
  servings?: number;
}

export interface AiMeta {
  provider: string;
  model: string;
  assumptions: string[];
  uncertaintyLevel: 'low' | 'medium' | 'high';
  uncertaintyNotes: string[];
  /** The readable AI reply, kept so the user can re-read how the estimate was made. */
  reply?: string;
}

export interface MealEntry {
  id: string;
  /** Local calendar day, "YYYY-MM-DD". */
  date: string;
  /** ISO timestamp of when it was logged/eaten. */
  loggedAt: string;
  mealType: MealType;
  items: FoodItem[];
  note?: string;
  source: 'manual' | 'photo' | 'quick';
  ai?: AiMeta;
}

export interface SavedFood extends Nutrients {
  id: string;
  name: string;
  nameTh?: string;
  portion: string;
  /** Times used — drives the "often eaten" ordering. */
  uses: number;
}

export interface WeightEntry {
  id: string;
  date: string; // "YYYY-MM-DD"
  weightKg: number;
  note?: string;
}

export interface ReminderSetting {
  id: 'breakfast' | 'lunch' | 'dinner' | 'weight';
  enabled: boolean;
  time: string; // "HH:mm" local time
}

export interface Settings {
  reminders: ReminderSetting[];
  /** Optional shared secret if the server sets APP_ACCESS_TOKEN. Stored locally only. */
  accessToken?: string;
  /** Whether the user acknowledged the "photos are sent to Google Gemini" notice. */
  aiNoticeAccepted: boolean;
  mascotEnabled: boolean;
  /** "en" | "th" — UI language for mascot lines and AI reply language hint. */
  language: 'en' | 'th';
}

export interface AppData {
  version: 1;
  profile: Profile | null;
  meals: MealEntry[];
  weights: WeightEntry[];
  savedFoods: SavedFood[];
  settings: Settings;
}
