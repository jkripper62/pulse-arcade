import { build } from 'esbuild';
import { buildUI } from '../build-ui.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';

// Embed only the allowlisted files in the Worker. No static asset route can
// bypass authentication, and the public game build never sees this directory.
const dir = fileURLToPath(new URL('../', import.meta.url));
const options = { absWorkingDir: dir, write: false, bundle: true, minify: true, target: 'es2022' };
const [web, engine, preview, fusion] = await Promise.all([
  buildUI(),
  build({ ...options, entryPoints: ['registry.ts'], format: 'esm' }),
  build({ ...options, entryPoints: ['preview.ts'], format: 'esm' }),
  build({ ...options, entryPoints: ['v3/service.ts'], format: 'esm' }),
]);
const files = {};
for (const file of web.outputFiles) files['/' + basename(file.path)] = file.text;
for (const name of ['index.html', 'login.html', 'login.css']) {
  files['/' + name] = readFileSync(new URL('../' + name, import.meta.url), 'utf8');
}
files['/cover.jpg'] = readFileSync(
  new URL('../../../public/assets/thumbnails/nova-ascent.jpg', import.meta.url),
).toString('base64');
const hash = createHash('sha256').update(engine.outputFiles[0].contents).digest('hex');
const fusionHash = createHash('sha256').update(fusion.outputFiles[0].contents).digest('hex');
const previewHash = createHash('sha256').update(preview.outputFiles[0].contents).digest('hex');
writeFileSync(
  new URL('private.generated.js', import.meta.url),
  'export const files=' +
    JSON.stringify(files) +
    ';\nexport const engineHash=' +
    JSON.stringify(hash) +
    ';\nexport const previewHash=' +
    JSON.stringify(previewHash) +
    ';\nexport const fusionHash=' +
    JSON.stringify(fusionHash) +
    ';\n',
);
