import sharp from 'sharp';
import pngToIco from 'png-to-ico';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const svg = await readFile(path.join(root, 'assets/icon.svg'));
const sizes = [16, 24, 32, 48, 64, 128, 256];
const pngs = [];
for (const size of sizes) {
  const buf = await sharp(svg, { density: 384 }).resize(size, size).png().toBuffer();
  pngs.push(buf);
  if (size === 256) {
    await mkdir(path.join(root, 'assets'), { recursive: true });
    await writeFile(path.join(root, 'assets/icon.png'), buf);
  }
}
const ico = await pngToIco(pngs);
await mkdir(path.join(root, 'build'), { recursive: true });
await writeFile(path.join(root, 'build/icon.ico'), ico);
await writeFile(path.join(root, 'assets/icon.ico'), ico);
const big = await sharp(svg, { density: 384 }).resize(512, 512).png().toBuffer();
await writeFile(path.join(root, 'build/icon.png'), big);
console.log('Icons generated → build/icon.ico, assets/icon.png');
