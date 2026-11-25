import { describe, it, expect } from 'vitest';
import type { WeightEntry } from '../../shared/types';
import { computeTrend, daysBetween, filterRange, formatSigned, parseWeight, shouldSuggestProfileUpdate, slopePerDay, smoothedSeries } from './weightStats';

const e = (date: string, weightKg: number): WeightEntry => ({ id: date, date, weightKg });

describe('daysBetween', () => {
  it('counts calendar days', () => {
    expect(daysBetween('2025-11-01', '2025-11-08')).toBe(7);
    expect(daysBetween('2025-02-28', '2025-03-01')).toBe(1);
    expect(daysBetween('2025-11-08', '2025-11-01')).toBe(-7);
  });
});

describe('computeTrend', () => {
  it('handles no data', () => {
    const t = computeTrend([]);
    expect(t.count).toBe(0);
    expect(t.latest).toBeNull();
    expect(t.weeklyRateKg).toBeNull();
  });
  it('handles a single entry', () => {
    const t = computeTrend([e('2025-11-01', 70)]);
    expect(t.latest?.weightKg).toBe(70);
    expect(t.changeSinceStart).toBeNull();
    expect(t.avg7).toBe(70);
    expect(t.avg7Change).toBeNull();
    expect(t.weeklyRateKg).toBeNull();
  });
  it('computes change since start (sorted regardless of input order)', () => {
    const t = computeTrend([e('2025-11-10', 69), e('2025-11-01', 70.5), e('2025-11-05', 70)]);
    expect(t.starting?.weightKg).toBe(70.5);
    expect(t.latest?.weightKg).toBe(69);
    expect(t.changeSinceStart).toBe(-1.5);
  });
  it('compares the last 7 days with the 7 before', () => {
    const t = computeTrend([e('2025-11-01', 72), e('2025-11-03', 71.8), e('2025-11-05', 72.2), e('2025-11-09', 71), e('2025-11-11', 71.2), e('2025-11-14', 70.8)]);
    // latest = 11-14: this week = 11-08..11-14 (71, 71.2, 70.8) ; previous = 11-01..11-07 (72, 71.8, 72.2)
    expect(t.avg7).toBe(71);
    expect(t.prevAvg7).toBe(72);
    expect(t.avg7Change).toBe(-1);
  });
  it('weekly rate needs >= 14 days of data and >= 3 entries', () => {
    expect(computeTrend([e('2025-11-01', 70), e('2025-11-08', 69.5), e('2025-11-13', 69.4)]).weeklyRateKg).toBeNull(); // 12 days
    expect(computeTrend([e('2025-11-01', 70), e('2025-11-15', 69)]).weeklyRateKg).toBeNull(); // only 2 entries
    const t = computeTrend([e('2025-11-01', 70), e('2025-11-08', 69.5), e('2025-11-15', 69)]);
    expect(t.weeklyRateKg).toBeCloseTo(-0.5, 2);
  });
  it('weekly rate uses only roughly the last 4 weeks', () => {
    const t = computeTrend([e('2025-09-01', 90), e('2025-10-18', 70), e('2025-10-25', 70), e('2025-11-01', 70), e('2025-11-08', 70), e('2025-11-14', 70)]);
    expect(t.weeklyRateKg).toBeCloseTo(0, 5);
  });
});

describe('slopePerDay', () => {
  it('fits a line', () => {
    expect(slopePerDay([{ day: 0, kg: 70 }, { day: 10, kg: 69 }])).toBeCloseTo(-0.1);
    expect(slopePerDay([{ day: 0, kg: 70 }])).toBeNull();
  });
});

describe('filterRange / smoothedSeries', () => {
  const entries = [e('2025-08-01', 75), e('2025-10-20', 72), e('2025-11-10', 71), e('2025-11-14', 70.5)];
  it('filters by trailing days', () => {
    expect(filterRange(entries, '30d', '2025-11-14').map((x) => x.date)).toEqual(['2025-10-20', '2025-11-10', '2025-11-14']);
    expect(filterRange(entries, '90d', '2025-11-14').map((x) => x.date)).toEqual(['2025-10-20', '2025-11-10', '2025-11-14']);
    expect(filterRange(entries, '90d', '2025-10-28').map((x) => x.date)).toContain('2025-08-01');
    expect(filterRange(entries, 'all', '2025-11-14')).toHaveLength(4);
  });
  it('smooths with a 7-entry trailing average', () => {
    const s = smoothedSeries(entries);
    expect(s).toHaveLength(4);
    expect(s[0].weightKg).toBe(75);
    expect(s[1].weightKg).toBeCloseTo(73.5);
  });
});

describe('formatSigned', () => {
  it('uses a real minus and plus', () => {
    expect(formatSigned(-0.44)).toBe('−0.4');
    expect(formatSigned(0.46)).toBe('+0.5');
    expect(formatSigned(0.01)).toBe('0.0');
  });
});

describe('shouldSuggestProfileUpdate', () => {
  const profile = { weightKg: 70, updatedAt: '2025-11-01T10:00:00.000Z' };
  it('needs a >= 2 kg difference', () => {
    expect(shouldSuggestProfileUpdate(profile, { weightKg: 71.5 }, '2025-11-20')).toBe(false);
    expect(shouldSuggestProfileUpdate(profile, { weightKg: 67.9 }, '2025-11-20')).toBe(true);
    expect(shouldSuggestProfileUpdate(profile, { weightKg: 72 }, '2025-11-20')).toBe(true);
  });
  it('needs the profile to be at least a week old', () => {
    expect(shouldSuggestProfileUpdate(profile, { weightKg: 75 }, '2025-11-05')).toBe(false);
    expect(shouldSuggestProfileUpdate(profile, { weightKg: 75 }, '2025-11-08')).toBe(true);
  });
  it('is false without data', () => {
    expect(shouldSuggestProfileUpdate(null, { weightKg: 75 })).toBe(false);
    expect(shouldSuggestProfileUpdate(profile, null)).toBe(false);
  });
});

describe('parseWeight', () => {
  it('parses and rounds', () => {
    expect(parseWeight('69.84')).toEqual({ ok: true, value: 69.8 });
    expect(parseWeight('70,5')).toEqual({ ok: true, value: 70.5 });
  });
  it('rejects bad input', () => {
    expect(parseWeight('')).toMatchObject({ ok: false, error: 'empty' });
    expect(parseWeight('abc')).toMatchObject({ ok: false, error: 'invalid' });
    expect(parseWeight('-5')).toMatchObject({ ok: false, error: 'invalid' });
    expect(parseWeight('5')).toMatchObject({ ok: false, error: 'range' });
    expect(parseWeight('900')).toMatchObject({ ok: false, error: 'range' });
  });
});
