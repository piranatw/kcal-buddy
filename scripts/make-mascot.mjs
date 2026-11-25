// Normalises the owner's source mascot art (assets-src/mascot/*.png) into public/mascot/*.png:
// trims transparent margins, scales every pose to the SAME character height, bottom-aligns on a square
// transparent canvas, and palette-compresses so swapping poses never "jumps" and files stay small.
// Usage: npm run mascot
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

const POSES = ['idle', 'meal-logged', 'thinking', 'encouragement', 'sleepy'];
const CANVAS = 640;          // output px (square)
const CHAR_H = 560;          // character height inside the canvas
const BOTTOM_MARGIN = 28;

await mkdir('public/mascot', { recursive: true });
for (const pose of POSES) {
  const trimmed = await sharp(`assets-src/mascot/${pose}.png`).ensureAlpha().trim({ threshold: 1 }).toBuffer();
  let fitted = await sharp(trimmed).resize({ height: CHAR_H, fit: 'inside' }).toBuffer();
  const meta = await sharp(fitted).metadata();
  if ((meta.width ?? 0) > CANVAS - 24) fitted = await sharp(fitted).resize({ width: CANVAS - 24, fit: 'inside' }).toBuffer();
  const m = await sharp(fitted).metadata();
  await sharp({ create: { width: CANVAS, height: CANVAS, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: fitted, left: Math.round((CANVAS - m.width) / 2), top: CANVAS - BOTTOM_MARGIN - m.height }])
    .png({ palette: true, quality: 92, effort: 10 })
    .toFile(`public/mascot/${pose}.png`);
  console.log('wrote', pose);
}
