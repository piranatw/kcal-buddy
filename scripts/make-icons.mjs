// Renders public/icons/icon.svg into the PNG sizes the PWA needs. Run: npm run icons
import sharp from 'sharp';
import { readFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'public', 'icons');
await mkdir(dir, { recursive: true });
const svg = await readFile(join(dir, 'icon.svg'));

// Standard icons: the rounded-square artwork as is.
for (const [name, size] of [['icon-180.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]]) {
  await sharp(svg, { density: 384 }).resize(size, size).png().toFile(join(dir, name));
  console.log('wrote', name);
}

// Maskable: the OS crops to its own shape, so (1) fill the whole canvas with the background gradient
// (no rounded corners) and (2) keep the artwork inside the central safe zone (~72%).
const SIZE = 512;
const inner = Math.round(SIZE * 0.72);
const svgText = svg.toString('utf8');
const artOnly = Buffer.from(svgText.replace(/<rect [^>]*\/>/, ''));
const defs = svgText.match(/<defs>[\s\S]*?<\/defs>/)[0];
const bg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${defs}<rect width="512" height="512" fill="url(#bg)"/></svg>`);
const art = await sharp(artOnly, { density: 384 }).resize(inner, inner).png().toBuffer();
await sharp(bg, { density: 384 })
  .resize(SIZE, SIZE)
  .composite([{ input: art, gravity: 'center' }])
  .png()
  .toFile(join(dir, 'icon-maskable-512.png'));
console.log('wrote icon-maskable-512.png');
