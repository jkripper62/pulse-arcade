import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

// Both the local admin and the authenticated Worker serve the same flat manifest.
export function buildUI() {
  return build({
    absWorkingDir: fileURLToPath(new URL('./', import.meta.url)),
    entryPoints: { app: 'ui.tsx', fusion: 'v3/fusion.css', triad: 'triad.css' },
    outdir: 'web',
    chunkNames: '[name]-[hash]',
    format: 'esm',
    splitting: true,
    bundle: true,
    minify: true,
    target: 'es2022',
    jsx: 'automatic',
    write: false,
  });
}
