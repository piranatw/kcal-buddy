import { describe, it, expect } from 'vitest';
import { bmr, tdee, estimate, macroTargets, movingAverage } from './tdee';

describe('tdee', () => {
  it('matches Mifflin–St Jeor reference values', () => {
    // male 30y 180cm 80kg => 10*80 + 6.25*180 - 150 + 5 = 1780
    expect(bmr({ age: 30, sex: 'male', heightCm: 180, weightKg: 80 })).toBe(1780);
    // female 25y 165cm 60kg => 600 + 1031.25 - 125 - 161 = 1345.25
    expect(bmr({ age: 25, sex: 'female', heightCm: 165, weightKg: 60 })).toBeCloseTo(1345.25);
  });
  it('applies activity factor and goal delta', () => {
    const base = { age: 30, sex: 'male' as const, heightCm: 180, weightKg: 80, activity: 'moderate' as const };
    expect(tdee({ ...base, goal: 'maintain' })).toBe(Math.round(1780 * 1.55));
    expect(estimate({ ...base, goal: 'lose' }).suggestedTarget).toBe(Math.round((Math.round(1780 * 1.55) - 500) / 10) * 10);
  });
  it('never suggests below the safety floor', () => {
    const r = estimate({ age: 60, sex: 'female', heightCm: 150, weightKg: 45, activity: 'sedentary', goal: 'lose' });
    expect(r.suggestedTarget).toBeGreaterThanOrEqual(1200);
    expect(r.flooredBySafetyMinimum).toBe(true);
  });
  it('macro targets roughly add up to the calorie target', () => {
    const m = macroTargets(2000, 70);
    expect(m.proteinG * 4 + m.carbsG * 4 + m.fatG * 9).toBeGreaterThan(1950);
    expect(m.proteinG * 4 + m.carbsG * 4 + m.fatG * 9).toBeLessThan(2050);
  });
  it('moving average smooths', () => {
    expect(movingAverage([10, 20], 7)).toEqual([10, 15]);
  });
});
