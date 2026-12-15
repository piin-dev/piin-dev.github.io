#!/usr/bin/env node
// Syncs the real Piin Web UI (internal/piin/ui/*) into ./demo/ with zero manual duplication.
// Usage:
//   node scripts/sync-ui.mjs              # reads local ../Piin/internal/piin/ui (falls back to remote)
//   node scripts/sync-ui.mjs --remote     # fetches directly from piin-dev/piin main branch

import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const demoDir = join(rootDir, 'demo');
const localUiDir = resolve(rootDir, '..', 'Piin', 'internal', 'piin', 'ui');
const remoteBase = 'https://raw.githubusercontent.com/piin-dev/piin/main/internal/piin/ui';

const FILES = [
  'index.html',
  'app.css',
  'tokens.css',
  'language.js',
  'archive.js',
  'files.js',
  'markdown.js',
  'state.js',
  'store.js',
  'dialogs.js',
  'nav.js',
  'overview.js',
  'panel.js',
  'timeline.js',
  'composer.js',
  'admin.js',
  'sync.js',
  'app.js',
];
const OBSOLETE_FILES = ['render.js'];
const forceRemote = process.argv.includes('--remote');
const useLocal = !forceRemote && existsSync(join(localUiDir, 'app.js'));

mkdirSync(demoDir, { recursive: true });

async function readSource(name) {
  if (useLocal) {
    return readFileSync(join(localUiDir, name), 'utf8');
  }
  const url = `${remoteBase}/${name}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`);
  return await res.text();
}

function patchDemoHTML(html) {
  let out = html
    .replace('href="/assets/app.css"', 'href="./app.css"')
    .replace(
      '<script type="module" src="/assets/app.js"></script>',
      '<script src="./mock-backend.js"></script>\n<script type="module" src="./app.js"></script>'
    );
  if (!out.includes('./mock-backend.js') || !out.includes('./app.css')) {
    throw new Error('Unexpected internal/piin/ui/index.html structure while syncing demo');
  }
  return out;
}

let totalBytes = 0;
for (const file of FILES) {
  let content = await readSource(file);
  if (file === 'index.html') content = patchDemoHTML(content);
  writeFileSync(join(demoDir, file), content, 'utf8');
  totalBytes += Buffer.byteLength(content, 'utf8');
}

// Render the project handbook with the same CSS as the live demo.
const handbook = (await readSource('../../../docs/design.html'))
  .replace('../internal/piin/ui/app.css', '../demo/app.css')
  .replaceAll('assets/avatar.svg', '../piin.svg');
writeFileSync(join(rootDir, 'docs', 'design.html'), handbook, 'utf8');

for (const obsolete of OBSOLETE_FILES) {
  const p = join(demoDir, obsolete);
  if (existsSync(p)) rmSync(p);
}

console.log(`Synced ${FILES.length} real UI files from ${useLocal ? localUiDir : remoteBase} -> ${demoDir} (${(totalBytes / 1024).toFixed(1)} KiB raw)`);
