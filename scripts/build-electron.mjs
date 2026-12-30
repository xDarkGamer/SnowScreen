import * as esbuild from 'esbuild';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const outdir = resolve(process.cwd(), 'dist-electron');
mkdirSync(outdir, { recursive: true });

const commonConfig = {
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  external: ['electron'],
  sourcemap: true,
};

await Promise.all([
  esbuild.build({
    ...commonConfig,
    entryPoints: [resolve(process.cwd(), 'electron/main.ts')],
    outfile: resolve(outdir, 'main.cjs'),
  }),
  esbuild.build({
    ...commonConfig,
    entryPoints: [resolve(process.cwd(), 'electron/preload.ts')],
    outfile: resolve(outdir, 'preload.cjs'),
  }),
]);

console.log('[SnowScreen] Electron main & preload built to dist-electron/');
