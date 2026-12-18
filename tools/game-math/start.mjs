import { build } from 'esbuild';
import { buildUI } from './build-ui.mjs';
import { pathToFileURL } from 'node:url';

// Private entry points stay out of Vite's public assets and Cloudflare's dist.
const [backend, frontend] = await Promise.all([
  build({
    entryPoints: ['tools/game-math/main.ts'],
    entryNames: '[name]-[hash]',
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node22',
    outdir: 'node_modules/.cache/pulse-math',
    metafile: true,
  }),
  buildUI(),
]);

const file = Object.keys(backend.metafile.outputs)[0];
const { start } = await import(pathToFileURL(file).href);
start(frontend.outputFiles);
