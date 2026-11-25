import type { MascotExpression } from './types';

/**
 * Mascot artwork. The owner supplied five poses (public/mascot/*.png, built from assets-src/mascot by
 * `npm run mascot`). The app has nine *expressions*; each one maps to the pose that fits it best:
 *
 *   idle          — everyday look, greetings, waving hello, analysis finished
 *   meal-logged   — arms up celebrating (meal saved, streaks, "ta-da")
 *   thinking      — hand on chin (analysing a meal photo, gentle tips)
 *   encouragement — thumbs up (weigh-in saved, proud / warm moments)
 *   sleepy        — yawning (late night, idle chill)
 */
export type MascotPose = 'idle' | 'meal-logged' | 'thinking' | 'encouragement' | 'sleepy';

export const MASCOT_DIR = '/mascot';
export const POSES: MascotPose[] = ['idle', 'meal-logged', 'thinking', 'encouragement', 'sleepy'];

export const POSE_FOR_EXPRESSION: Record<MascotExpression, MascotPose> = {
  happy: 'idle',
  wave: 'idle',
  eating: 'meal-logged',
  cheer: 'meal-logged',
  surprised: 'meal-logged',
  thinking: 'thinking',
  proud: 'encouragement',
  love: 'encouragement',
  sleepy: 'sleepy',
};

export const poseFor = (expression: MascotExpression): MascotPose => POSE_FOR_EXPRESSION[expression] ?? 'idle';
export const poseUrl = (pose: MascotPose) => `${MASCOT_DIR}/${pose}.png`;

/** Warm the browser/service-worker cache so pose swaps are instant (called once by MascotProvider). */
export function preloadArtwork(): void {
  if (typeof Image === 'undefined') return;
  POSES.forEach((p) => { const img = new Image(); img.decoding = 'async'; img.src = poseUrl(p); });
}
