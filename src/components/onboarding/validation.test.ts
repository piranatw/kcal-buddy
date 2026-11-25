import { describe, it, expect } from 'vitest';
import { clampTarget, firstInvalid, parseNum, parseTarget, validateBody } from './validation';

describe('parseNum', () => {
  it('handles decimals, commas, junk', () => {
    expect(parseNum('70.5')).toBe(70.5);
    expect(parseNum(' 70,5 ')).toBe(70.5);
    expect(parseNum('')).toBeNull();
    expect(parseNum('abc')).toBeNull();
    expect(parseNum('1e3')).toBeNull();
  });
});

describe('validateBody', () => {
  it('accepts valid values and rounds to 0.1', () => {
    const r = validateBody({ age: '30', heightCm: '172.04', weightKg: '70,26' });
    expect(r.values).toEqual({ age: 30, heightCm: 172, weightKg: 70.3 });
  });
  it('reports each problem', () => {
    const r = validateBody({ age: '12', heightCm: '', weightKg: '301' });
    expect(r.values).toBeNull();
    expect(r.errors).toEqual({ age: 'range', heightCm: 'required', weightKg: 'range' });
    expect(firstInvalid(r.errors)).toBe('age');
  });
  it('requires whole-number age and enforces boundaries', () => {
    expect(validateBody({ age: '30.5', heightCm: '170', weightKg: '60' }).errors.age).toBe('integer');
    expect(validateBody({ age: '13', heightCm: '100', weightKg: '25' }).values).not.toBeNull();
    expect(validateBody({ age: '100', heightCm: '250', weightKg: '300' }).values).not.toBeNull();
    expect(validateBody({ age: '101', heightCm: '99', weightKg: '24.9' }).errors).toEqual({ age: 'range', heightCm: 'range', weightKg: 'range' });
  });
});

describe('target', () => {
  it('parses within limits only', () => {
    expect(parseTarget('1850')).toBe(1850);
    expect(parseTarget('1850.4')).toBe(1850);
    expect(parseTarget('200')).toBeNull();
    expect(parseTarget('99999')).toBeNull();
    expect(parseTarget('')).toBeNull();
  });
  it('clamps', () => {
    expect(clampTarget(10)).toBe(800);
    expect(clampTarget(9999)).toBe(6000);
  });
});
