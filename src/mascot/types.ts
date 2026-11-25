/** Mascot contract. The Designer agent implements Mascot.tsx / MascotProvider against this file. */
export type MascotExpression =
  | 'happy' | 'wave' | 'eating' | 'cheer' | 'thinking' | 'sleepy' | 'surprised' | 'proud' | 'love';

/** App events the mascot can react to. Reactions must always be supportive — never guilt or shame. */
export type MascotEvent =
  | 'greeting'        // app opened
  | 'meal_logged'     // any meal saved (never comment negatively on content/amount)
  | 'weight_logged'   // any weight saved (never judge up/down: single weigh-ins fluctuate)
  | 'goal_hit_streak' // consistent logging streak
  | 'welcome_back'    // hasn't logged for a while: warm, no guilt
  | 'analyzing'       // AI photo analysis in progress
  | 'analysis_done'
  | 'idle';

export interface MascotProps {
  expression?: MascotExpression;
  /** px, default 96 */
  size?: number;
  /** Plays a one-shot bounce/wiggle; change the value to retrigger. */
  pulse?: number;
  className?: string;
  /** Accessible label; decorative if omitted (aria-hidden). */
  label?: string;
}
