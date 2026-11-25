import { describe, it, expect } from 'vitest';
import { backupFileName, inspectBackup } from './backup';

const good = {
  version: 1,
  profile: { age: 30, sex: 'male', heightCm: 175, weightKg: 70, activity: 'light', goal: 'maintain', targetKcal: 2200, targetIsCustom: false, updatedAt: '' },
  meals: [{ id: 'a', date: '2026-11-25', loggedAt: '', mealType: 'lunch', source: 'manual', items: [{ id: 'i', name: 'x', portion: '1', kcal: 100, proteinG: 1, carbsG: 1, fatG: 1 }] }],
  weights: [{ id: 'w', date: '2026-11-25', weightKg: 70 }],
  savedFoods: [],
  settings: { language: 'th' },
};

describe('inspectBackup', () => {
  it('accepts a valid backup and counts records', () => {
    const r = inspectBackup(JSON.stringify(good));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.summary).toEqual({ meals: 1, weights: 1, savedFoods: 0, hasProfile: true });
      expect(r.data.settings.reminders).toHaveLength(4); // defaults merged in
    }
  });
  it('rejects non-JSON', () => {
    expect(inspectBackup('not json')).toEqual({ ok: false, problem: 'unreadable' });
  });
  it('rejects other JSON and wrong versions', () => {
    expect(inspectBackup('[1,2]')).toEqual({ ok: false, problem: 'wrong-format' });
    expect(inspectBackup(JSON.stringify({ ...good, version: 2 }))).toEqual({ ok: false, problem: 'wrong-format' });
  });
  it('rejects damaged records', () => {
    expect(inspectBackup(JSON.stringify({ ...good, meals: [{ id: 'a', date: 'yesterday', items: [] }] }))).toEqual({ ok: false, problem: 'damaged' });
    expect(inspectBackup(JSON.stringify({ ...good, weights: 'oops' }))).toEqual({ ok: false, problem: 'damaged' });
    expect(inspectBackup(JSON.stringify({ ...good, profile: { age: 'x' } }))).toEqual({ ok: false, problem: 'damaged' });
  });
  it('accepts an empty profile-less backup', () => {
    const r = inspectBackup(JSON.stringify({ version: 1, profile: null }));
    expect(r.ok && r.summary.hasProfile).toBe(false);
  });
});

describe('backupFileName', () => {
  it('embeds the date', () => expect(backupFileName('2026-11-25')).toBe('kcal-buddy-backup-2026-11-25.json'));
});
