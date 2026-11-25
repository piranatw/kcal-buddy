import { describe, it, expect } from 'vitest';
import { fitWithin, stripDataUrlPrefix } from './image';

describe('fitWithin', () => {
  it('downscales the long edge to 1280, keeping aspect ratio', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1280, height: 960 });
    expect(fitWithin(3024, 4032)).toEqual({ width: 960, height: 1280 });
  });
  it('never upscales', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(1280, 1280)).toEqual({ width: 1280, height: 1280 });
  });
  it('never returns zero', () => {
    expect(fitWithin(10000, 1).height).toBe(1);
  });
});

describe('stripDataUrlPrefix', () => {
  it('removes the data: prefix', () => {
    expect(stripDataUrlPrefix('data:image/jpeg;base64,AAAA')).toBe('AAAA');
    expect(stripDataUrlPrefix('AAAA')).toBe('AAAA');
  });
});
