#!/usr/bin/env node
// Syncs the real Piin Web UI (internal/piin/ui/*) and design handbook (docs/design.html)
// into ./demo/ and ./docs/ with dynamic file discovery and build-time release metadata.
//
// Usage:
//   node scripts/sync-ui.mjs                     # reads local ../Piin (falls back to --remote)
//   node scripts/sync-ui.mjs --remote            # fetches latest published GitHub Release tag
//   node scripts/sync-ui.mjs --remote --ref main # fetches a specific tag or branch

import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const demoDir = join(rootDir, 'demo');
const localRepoDir = resolve(rootDir, '..', 'Piin');
const localUiDir = join(localRepoDir, 'internal', 'piin', 'ui');
const repoSlug = 'piin-dev/piin';

const ALLOWED_EXTS = new Set(['.html', '.css', '.js', '.svg']);
const OWNED_DEMO_FILES = new Set(['mock-backend.js', 'meta.js', 'meta.json']);

function parseArgs(argv) {
  let forceRemote = false;
  let ref = '';
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--remote') {
      forceRemote = true;
    } else if (arg === '--ref' && i + 1 < argv.length) {
      ref = argv[++i].trim();
    } else if (arg.startsWith('--ref=')) {
      ref = arg.slice('--ref='.length).trim();
    }
  }
  return { forceRemote, ref };
}

function githubHeaders(accept = 'application/vnd.github+json') {
  const headers = {
    'Accept': accept,
    'User-Agent': 'piin-site-sync',
  };
  const tok = (process.env.GITHUB_TOKEN || '').trim();
  if (tok) headers['Authorization'] = `Bearer ${tok}`;
  return headers;
}

async function fetchJSON(url) {
  const res = await fetch(url, { headers: githubHeaders() });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return await res.json();
}

async function fetchText(url) {
  const res = await fetch(url, { headers: githubHeaders('text/plain') });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return await res.text();
}

function parseServerVersion(typesGoText) {
  const m = typesGoText.match(/ServerVersion\s*=\s*"([^"]+)"/);
  return m ? m[1].trim() : '';
}

function patchDemoHTML(html) {
  let out = html
    .replace('href="/assets/app.css"', 'href="./app.css"')
    .replace(
      '<script type="module" src="/assets/app.js"></script>',
      '<script src="./meta.js"></script>\n<script src="./mock-backend.js"></script>\n<script type="module" src="./app.js"></script>'
    );
  for (const needle of ['./app.css', './meta.js', './mock-backend.js', './app.js']) {
    if (!out.includes(needle)) {
      throw new Error(`Unexpected internal/piin/ui/index.html structure while syncing demo (missing ${needle})`);
    }
  }
  return out;
}

function verifyDemoAssets(demoHtml) {
  const refs = [...demoHtml.matchAll(/(?:href|src)="\.\/([^"?#]+)"/g)].map(m => m[1]);
  for (const rel of refs) {
    if (!existsSync(join(demoDir, rel))) {
      throw new Error(`Demo integrity check failed: referenced ./${rel} does not exist in ${demoDir}`);
    }
  }
}

const { forceRemote, ref: cliRef } = parseArgs(process.argv.slice(2));
const useLocal = !forceRemote && !cliRef && existsSync(join(localUiDir, 'app.js'));

mkdirSync(demoDir, { recursive: true });
mkdirSync(join(rootDir, 'docs'), { recursive: true });

let sourceLabel = '';
let releaseTag = '';
let releaseVersion = '';
let uiFiles = [];
let readUIFile;
let readRepoFile;

if (useLocal) {
  sourceLabel = localUiDir;
  uiFiles = readdirSync(localUiDir, { withFileTypes: true })
    .filter(d => d.isFile() && ALLOWED_EXTS.has(extname(d.name).toLowerCase()))
    .map(d => d.name)
    .sort();
  readUIFile = async (name) => readFileSync(join(localUiDir, name), 'utf8');
  readRepoFile = async (relPath) => readFileSync(join(localRepoDir, relPath), 'utf8');
  const typesPath = join(localRepoDir, 'internal', 'piin', 'types.go');
  if (existsSync(typesPath)) {
    releaseVersion = parseServerVersion(readFileSync(typesPath, 'utf8'));
    if (releaseVersion) releaseTag = `v${releaseVersion}`;
  }
} else {
  let targetRef = cliRef;
  if (!targetRef) {
    const latest = await fetchJSON(`https://api.github.com/repos/${repoSlug}/releases/latest`);
    targetRef = String(latest.tag_name || '').trim();
    if (!targetRef) {
      throw new Error(`GitHub releases/latest for ${repoSlug} returned empty tag_name`);
    }
  }
  releaseTag = targetRef;
  if (/^v\d+\.\d+\.\d+/.test(targetRef)) {
    releaseVersion = targetRef.slice(1);
  }

  const rawBase = `https://raw.githubusercontent.com/${repoSlug}/${encodeURIComponent(targetRef)}`;
  sourceLabel = `${repoSlug}@${targetRef}`;

  const contents = await fetchJSON(
    `https://api.github.com/repos/${repoSlug}/contents/internal/piin/ui?ref=${encodeURIComponent(targetRef)}`
  );
  if (!Array.isArray(contents)) {
    throw new Error(`Unexpected contents response for internal/piin/ui@${targetRef}`);
  }
  uiFiles = contents
    .filter(entry => entry.type === 'file' && ALLOWED_EXTS.has(extname(entry.name).toLowerCase()))
    .map(entry => entry.name)
    .sort();

  readUIFile = async (name) => fetchText(`${rawBase}/internal/piin/ui/${encodeURIComponent(name)}`);
  readRepoFile = async (relPath) => fetchText(`${rawBase}/${relPath}`);

  if (!releaseVersion) {
    releaseVersion = parseServerVersion(await readRepoFile('internal/piin/types.go'));
  }
}

if (!uiFiles.includes('index.html') || !uiFiles.includes('app.js')) {
  throw new Error(`Missing required UI entrypoints in ${sourceLabel}: found [${uiFiles.join(', ')}]`);
}

let totalBytes = 0;
let demoIndexHTML = '';
const syncedSet = new Set(uiFiles);

for (const file of uiFiles) {
  let content = await readUIFile(file);
  if (file === 'index.html') {
    content = patchDemoHTML(content);
    demoIndexHTML = content;
  }
  writeFileSync(join(demoDir, file), content, 'utf8');
  totalBytes += Buffer.byteLength(content, 'utf8');
}

// Write build-time release metadata (eliminates hardcoded version strings in mock-backend.js).
const meta = {
  version: releaseVersion || 'demo',
  tag: releaseTag || (releaseVersion ? `v${releaseVersion}` : ''),
};
writeFileSync(join(demoDir, 'meta.json'), JSON.stringify(meta, null, 2) + '\n', 'utf8');
writeFileSync(join(demoDir, 'meta.js'), `window.__PIIN_RELEASE__ = ${JSON.stringify(meta)};\n`, 'utf8');

// Remove stale synced files from demo/ while always preserving website-owned demo files.
for (const entry of readdirSync(demoDir, { withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const name = entry.name;
  if (OWNED_DEMO_FILES.has(name) || syncedSet.has(name)) continue;
  if (ALLOWED_EXTS.has(extname(name).toLowerCase())) {
    rmSync(join(demoDir, name));
  }
}

// Render the project design handbook using the synced demo stylesheet.
const handbook = (await readRepoFile('docs/design.html'))
  .replace('../internal/piin/ui/app.css', '../demo/app.css')
  .replaceAll('assets/avatar.svg', '../piin.svg');
writeFileSync(join(rootDir, 'docs', 'design.html'), handbook, 'utf8');

// Sync llms.txt from the same source so agent setup instructions stay release-aligned.
const llms = await readRepoFile('llms.txt');
writeFileSync(join(rootDir, 'llms.txt'), llms, 'utf8');

verifyDemoAssets(demoIndexHTML);

console.log(
  `Synced ${uiFiles.length} UI files + design handbook + llms.txt from ${sourceLabel} (version=${meta.version}) -> ${demoDir} (${(totalBytes / 1024).toFixed(1)} KiB raw)`
);
