import { describe, expect, it } from 'vitest';
import { GREETINGS, LINES, allLines, dayPart, pickLine, pickReaction } from './lines';
import type { MascotEvent } from './types';

const EVENTS: MascotEvent[] = ['greeting', 'meal_logged', 'weight_logged', 'goal_hit_streak', 'welcome_back', 'analyzing', 'analysis_done', 'idle'];
const BANNED = ['should have', 'too much', 'bad', 'cheat', 'fat', 'lazy', 'fail', 'missed', 'guilt', 'ashamed', 'overeat', 'gained'];

describe('mascot lines', () => {
  it('never contains guilt / shame words in any language', () => {
    for (const line of allLines()) {
      const lower = line.toLowerCase();
      for (const w of BANNED) expect(lower, `"${line}" contains "${w}"`).not.toContain(w);
    }
  });

  it('has a non-empty line for every event in EN and TH', () => {
    for (const ev of EVENTS) {
      for (const lang of ['en', 'th'] as const) {
        const line = pickLine(ev, lang);
        expect(line.length).toBeGreaterThan(0);
      }
    }
  });

  it('keeps EN and TH banks the same size', () => {
    for (const b of [...Object.values(LINES), ...Object.values(GREETINGS)]) expect(b.en.length).toBe(b.th.length);
  });

  it('uses the Thai bank for lang=th', () => {
    expect(pickLine('meal_logged', 'th')).toMatch(/[฀-๿]/);
    expect(pickLine('meal_logged', 'en')).not.toMatch(/[฀-๿]/);
  });

  it('is time-of-day aware for greetings and can avoid repeats', () => {
    expect(dayPart(8)).toBe('morning');
    expect(dayPart(23)).toBe('night');
    const night = pickReaction('greeting', 'en', { hour: 23, rng: () => 0 });
    expect(night.expression).toBe('sleepy');
    const first = pickLine('meal_logged', 'en', { rng: () => 0 });
    expect(pickLine('meal_logged', 'en', { rng: () => 0, exclude: first })).not.toBe(first);
  });
});
