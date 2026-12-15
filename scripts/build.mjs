import { build } from 'esbuild';
import { cp, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dist', 'renderer');
const minify = process.env.TWW_NOMINIFY !== '1';

await mkdir(out, { recursive: true });

await build({
  entryPoints: [path.join(root, 'src/renderer/src/index.js')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['chrome120'],
  minify,
  sourcemap: false,
  outfile: path.join(out, 'app.js'),
  logLevel: 'info',
});

await build({
  entryPoints: [path.join(root, 'src/renderer/styles/index.css')],
  bundle: true,
  minify,
  outfile: path.join(out, 'app.css'),
  loader: { '.woff2': 'file' },
  assetNames: 'fonts/[name]',
  logLevel: 'info',
});

await cp(path.join(root, 'src/renderer/index.html'), path.join(out, 'index.html'));
console.log('Renderer built → dist/renderer');
