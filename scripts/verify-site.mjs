#!/usr/bin/env node
// Reusable zero-dependency Headless Chrome regression matrix for piin.dev
// (homepage, embedded live demo frame, and all website-owned documentation pages).
//
// Usage:
//   node scripts/verify-site.mjs [--shots <dir>] [--strict]
//
// In default mode (or --strict), exits non-zero if any console/page error, broken link,
// horizontal overflow, header clipping, or functional interaction check fails.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.resolve(__dirname, '..');

function parseArgs(argv) {
  let shotsDir = '';
  let reportOnly = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--shots' && i + 1 < argv.length) shotsDir = path.resolve(argv[++i]);
    else if (argv[i] === '--report-only') reportOnly = true;
  }
  return { shotsDir, reportOnly };
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.AGENT_BROWSER_EXECUTABLE_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Chrome/Chromium executable not found; set CHROME_PATH');
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.png': 'image/png',
};

const DOC_PAGES = [
  '/docs/',
  '/docs/quickstart.html',
  '/docs/server-to-local.html',
  '/docs/deploy-docker.html',
  '/docs/deploy-cloud.html',
  '/docs/deploy-vps.html',
  '/docs/operations.html',
  '/docs/reference.html',
];

const HOME_VIEWPORTS = [
  { name: '320x568', w: 320, h: 568, mobile: true },
  { name: '360x780', w: 360, h: 780, mobile: true },
  { name: '371x780', w: 371, h: 780, mobile: true },
  { name: '390x844', w: 390, h: 844, mobile: true },
  { name: '680x800', w: 680, h: 800, mobile: true },
  { name: '740x800', w: 740, h: 800, mobile: false },
  { name: '741x800', w: 741, h: 800, mobile: false },
  { name: '844x390-land', w: 844, h: 390, mobile: true },
  { name: '960x900', w: 960, h: 900, mobile: false },
  { name: '1280x860', w: 1280, h: 860, mobile: false },
  { name: '1600x960', w: 1600, h: 960, mobile: false },
];

const DOC_VIEWPORTS = [
  { name: '320x568', w: 320, h: 568, mobile: true },
  { name: '370x780', w: 370, h: 780, mobile: true },
  { name: '390x844', w: 390, h: 844, mobile: true },
  { name: '600x800', w: 600, h: 800, mobile: true },
  { name: '601x800', w: 601, h: 800, mobile: false },
  { name: '680x800', w: 680, h: 800, mobile: true },
  { name: '681x800', w: 681, h: 800, mobile: false },
  { name: '760x800', w: 760, h: 800, mobile: false },
  { name: '844x390-land', w: 844, h: 390, mobile: true },
  { name: '860x900', w: 860, h: 900, mobile: false },
  { name: '861x900', w: 861, h: 900, mobile: false },
  { name: '1120x900', w: 1120, h: 900, mobile: false },
  { name: '1121x900', w: 1121, h: 900, mobile: false },
  { name: '1280x860', w: 1280, h: 860, mobile: false },
  { name: '1600x960', w: 1600, h: 960, mobile: false },
];

function checkStaticLinks() {
  const htmlFiles = [
    path.join(SITE_DIR, 'index.html'),
    path.join(SITE_DIR, '404.html'),
    path.join(SITE_DIR, 'docs.html'),
    ...fs.readdirSync(path.join(SITE_DIR, 'docs'))
      .filter(f => f.endsWith('.html'))
      .map(f => path.join(SITE_DIR, 'docs', f)),
  ];
  const broken = [];
  let checked = 0;
  for (const file of htmlFiles) {
    const text = fs.readFileSync(file, 'utf8');
    const dir = path.dirname(file);
    for (const m of text.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const ref = m[1];
      if (/^(https?:|mailto:|#|javascript:)/i.test(ref)) continue;
      const clean = ref.split('#')[0].split('?')[0];
      if (!clean) continue;
      let target = clean.startsWith('/') ? path.join(SITE_DIR, clean.slice(1)) : path.resolve(dir, clean);
      if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
        target = path.join(target, 'index.html');
      }
      if (!fs.existsSync(target)) {
        broken.push(`${path.relative(SITE_DIR, file)} -> ${ref}`);
      }
      checked++;
    }
  }
  return { pages: htmlFiles.length, checked, broken };
}

const missingPath = '/missing/nested/page';

function startServer() {
  const missing404 = [];
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let filePath = path.join(SITE_DIR, urlPath);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html');
      }
      if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        if (urlPath !== missingPath) missing404.push(urlPath);
        res.writeHead(404, { 'Content-Type': MIME['.html'] });
        fs.createReadStream(path.join(SITE_DIR, '404.html')).pipe(res);
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, baseUrl: `http://127.0.0.1:${server.address().port}`, missing404 });
    });
  });
}

async function launchBrowser() {
  const chrome = findChrome();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'piin-site-matrix-'));
  const proc = spawn(chrome, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  const wsUrl = await new Promise((resolve, reject) => {
    let stderr = '';
    const timer = setTimeout(() => reject(new Error(`Chrome startup timeout: ${stderr}`)), 15000);
    proc.stderr.on('data', (c) => {
      stderr += c.toString();
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) { clearTimeout(timer); resolve(m[1]); }
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited early (${code}): ${stderr}`));
    });
  });

  const targets = await (await fetch(`http://127.0.0.1:${new URL(wsUrl).port}/json/list`)).json();
  const pageTarget = targets.find(t => t.type === 'page') || targets[0];
  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  let seq = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data.toString());
    if (m.id && pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? reject(new Error(m.error.message)) : resolve(m.result);
    } else if (m.method === 'Runtime.exceptionThrown') {
      errors.push(m.params.exceptionDetails.text + ' ' + (m.params.exceptionDetails.exception?.description || ''));
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      errors.push((m.params.args || []).map(a => a.value || a.description).join(' '));
    }
  };

  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  await send('Page.enable');
  await send('Runtime.enable');
  // A background target can change activeElement without dispatching focus.
  await send('Page.bringToFront');

  const evalJS = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) {
      throw new Error(`JS error: ${r.exceptionDetails.text} ${r.exceptionDetails.exception?.description || ''}`);
    }
    return r.result?.value;
  };

  async function goto(url, vp, theme = null, waitMs = 350) {
    errors.length = 0;
    await send('Emulation.setDeviceMetricsOverride', {
      width: vp.w,
      height: vp.h,
      deviceScaleFactor: vp.mobile ? 2 : 1,
      mobile: vp.mobile,
    });
    await send('Emulation.setTouchEmulationEnabled', vp.mobile ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
    if (theme) {
      await send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-color-scheme', value: theme }],
      });
    }
    await send('Page.navigate', { url });
    await new Promise(r => setTimeout(r, waitMs));
  }

  async function shot(file) {
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
  }

  async function close() {
    try { ws.close(); } catch (_) {}
    try { proc.kill(); } catch (_) {}
    await new Promise(r => setTimeout(r, 250));
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (_) {}
  }

  return { evalJS, goto, shot, errors, close };
}

const { shotsDir, reportOnly } = parseArgs(process.argv.slice(2));
if (shotsDir) fs.mkdirSync(shotsDir, { recursive: true });

const issues = [];
const warnings = [];
const noteIssue = (msg) => issues.push(msg);
const noteWarn = (msg) => warnings.push(msg);

const linkReport = checkStaticLinks();
console.log(`STATIC LINKS: ${linkReport.pages} pages, ${linkReport.checked} refs, ${linkReport.broken.length} broken`);
for (const b of linkReport.broken) noteIssue(`Broken static link: ${b}`);

const { server, baseUrl, missing404 } = await startServer();
const browser = await launchBrowser();

const LAYOUT_AUDIT_EXPR = `(() => {
  const doc = document.documentElement;
  const overflowX = doc.scrollWidth - doc.clientWidth;
  const header = document.querySelector('header');
  const headerIssues = [];
  if (header) {
    const hr = header.getBoundingClientRect();
    if (hr.right > doc.clientWidth + 1) headerIssues.push('header overflows right: ' + Math.round(hr.right) + '>' + doc.clientWidth);
    const items = [...header.querySelectorAll('a, button')].filter(el => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
    });
    for (const el of items) {
      const r = el.getBoundingClientRect();
      if (r.right > hr.right + 1 || r.left < hr.left - 1) {
        headerIssues.push('header item outside bounds: ' + (el.id || el.textContent.trim().slice(0, 20)));
      }
      if (r.height > hr.height + 2) {
        headerIssues.push('header item taller than header: ' + (el.id || el.textContent.trim().slice(0, 20)) + ' ' + Math.round(r.height) + '>' + Math.round(hr.height));
      }
      const lines = el.getClientRects().length;
      if (lines > 2) headerIssues.push('header item wrapped: ' + el.textContent.trim().slice(0, 20));
    }
    // Check overlap between visible header items
    for (let i = 0; i < items.length; i++) {
      const a = items[i].getBoundingClientRect();
      for (let j = i + 1; j < items.length; j++) {
        const b = items[j].getBoundingClientRect();
        if (items[i].contains(items[j]) || items[j].contains(items[i])) continue;
        const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (overlapX > 1 && overlapY > 1) {
          headerIssues.push('header overlap: ' + (items[i].id || items[i].textContent.trim().slice(0, 14)) + ' & ' + (items[j].id || items[j].textContent.trim().slice(0, 14)));
        }
      }
    }
    // Check header control height alignment in docs
    const searchBtn = document.getElementById('openSearchBtn');
    const langWrap = header.querySelector('.lang-switch');
    const themeBtn = document.getElementById('themeToggle');
    if (searchBtn && langWrap && themeBtn) {
      const hs = [searchBtn, langWrap, themeBtn].map(el => Math.round(el.getBoundingClientRect().height));
      if (Math.max(...hs) - Math.min(...hs) > 1) {
        headerIssues.push('header control height mismatch: ' + hs.join('/'));
      }
    }
  }
  const smallTargets = [];
  if (window.innerWidth <= 680 || matchMedia('(pointer: coarse)').matches) {
    const btns = [...document.querySelectorAll('header button, header a, .switch button, .copy-btn, #copy, .mobile-nav summary, .lang-switch button')].filter(el => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    for (const b of btns) {
      const r = b.getBoundingClientRect();
      const minH = b.closest('.lang-switch') ? 41.5 : 43.5;
      if (r.height < minH || r.width < 43.5) {
        smallTargets.push((b.id || b.className || b.tagName) + ':' + Math.round(r.width) + 'x' + Math.round(r.height) + '(' + b.textContent.trim().slice(0, 12) + ')');
      }
    }
  }
  const clippedCommands = [...document.querySelectorAll('.cli-reference dt, .cli-reference dd')]
    .filter(el => el.scrollWidth > el.clientWidth + 1).length;
  const wrappedTableCodes = [...document.querySelectorAll('td:not(:last-child) code')].filter(c => c.getClientRects().length > 1).length;
  const clippedTables = [...document.querySelectorAll('.table-wrap')].filter(w => {
    const r = w.getBoundingClientRect();
    return r.right > doc.clientWidth + 1;
  }).length;
  const h1 = document.querySelector('h1');
  const h1Font = h1 ? getComputedStyle(h1).fontFamily + ' ' + getComputedStyle(h1).fontSize : '';
  const bodyFont = getComputedStyle(document.body).fontFamily + ' ' + getComputedStyle(document.body).fontSize;
  return {
    overflowX,
    headerIssues,
    smallTargets,
    wrappedTableCodes,
    clippedCommands,
    clippedTables,
    lang: doc.lang,
    title: document.title,
    h1Font,
    bodyFont,
  };
})()`;

try {
  // Render the error document at a nested URL so relative links cannot accidentally pass.
  for (const lang of ['en', 'zh']) {
    for (const vp of HOME_VIEWPORTS.filter(v => [320, 390, 1280].includes(v.w))) {
      await browser.goto(`${baseUrl}${missingPath}?lang=${lang}`, vp, lang === 'en' ? 'light' : 'dark');
      const page = await browser.evalJS(`(() => {
        const links = [...document.querySelectorAll('main .actions a')];
        const rects = links.map(a => a.getBoundingClientRect());
        return {
          lang: document.documentElement.lang,
          heading: document.querySelector('h1')?.innerText,
          paths: links.map(a => a.pathname),
          fits: rects.every(r => r.left >= 0 && r.right <= innerWidth && r.height >= 44 && r.top === rects[0].top),
        };
      })()`);
      const label = `404 ${lang} ${vp.name}`;
      if (browser.errors.length) noteIssue(`${label}: ${browser.errors.join(' | ')}`);
      if (page.lang !== (lang === 'zh' ? 'zh-CN' : 'en') || page.heading !== (lang === 'zh' ? '找不到这个页面' : 'Page not found')) noteIssue(`${label}: wrong language or heading`);
      if (!page.fits || page.paths.join(',') !== '/,/docs/,/demo/') noteIssue(`${label}: check recovery links and touch targets`);
      if (shotsDir && vp.w === 390) await browser.shot(path.join(shotsDir, `404_${lang}_${vp.name}.png`));
    }
  }

  // 1. Homepage full viewport matrix (EN & ZH)
  for (const lang of ['en', 'zh']) {
    for (const vp of HOME_VIEWPORTS) {
      const theme = lang === 'en' ? 'light' : 'dark';
      await browser.goto(`${baseUrl}/?lang=${lang}`, vp, theme, 320);
      const r = await browser.evalJS(LAYOUT_AUDIT_EXPR);
      if (browser.errors.length) noteIssue(`HOME ${lang} ${vp.name}: console/page errors: ${browser.errors.join(' | ')}`);
      if (r.overflowX > 0) noteIssue(`HOME ${lang} ${vp.name}: horizontal overflow ${r.overflowX}px`);
      for (const hi of r.headerIssues) noteIssue(`HOME ${lang} ${vp.name}: ${hi}`);
      for (const st of r.smallTargets) noteIssue(`HOME ${lang} ${vp.name}: small touch target ${st}`);
      if (shotsDir && (
        (lang === 'en' && ['320x568', '390x844', '740x800', '844x390-land', '1280x860'].includes(vp.name)) ||
        (lang === 'zh' && ['390x844', '1280x860'].includes(vp.name))
      )) {
        await browser.shot(path.join(shotsDir, `home_${lang}_${vp.name}.png`));
      }
    }
  }
  console.log(`HOME MATRIX DONE (${HOME_VIEWPORTS.length * 2} runs)`);

  // 2. Homepage interactive checks (demo switch, theme sync, language switch, CLI tabs, copy, iframe load)
  await browser.goto(`${baseUrl}/?lang=en`, { name: '1280x860', w: 1280, h: 860, mobile: false }, 'light', 900);
  const homeIx = await browser.evalJS(`(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const frame = document.getElementById('heroDemoFrame');
    // Force eager load in case lazy iframe hasn't scrolled into view
    frame.scrollIntoView();
    await wait(900);
    const initialTitle = document.title;
    const initialFrameSrc = frame.src;

    // Switch demo stage to Inbox and Lobby
    document.querySelector('[data-stage="#overview"]').click();
    await wait(120);
    const fullHrefAfterOverview = document.getElementById('stageFullLink').getAttribute('href');
    const overviewPressed = document.querySelector('[data-stage="#overview"]').getAttribute('aria-pressed');

    // Toggle theme
    document.getElementById('themeToggle').click();
    await wait(120);
    const themeAfterClick = document.documentElement.dataset.theme;
    const themeIconAfterClick = document.getElementById('themeToggle').querySelector('use').getAttribute('href');
    const fullHrefAfterDark = document.getElementById('stageFullLink').getAttribute('href');

    // Switch CLI commands
    document.querySelector('[data-command="unix"]').click();
    const unixCmd = document.getElementById('command').textContent;
    document.querySelector('[data-command="win"]').click();
    const winCmd = document.getElementById('command').textContent;
    document.querySelector('[data-command="prompt"]').click();
    const promptCmd = document.getElementById('command').textContent;

    // Switch language to ZH
    document.getElementById('language').click();
    await wait(500);
    const zhTitle = document.title;
    const zhLang = document.documentElement.lang;
    const zhPrompt = document.getElementById('command').textContent;
    const zhFrameLang = frame.dataset.language;
    const zhHref = document.getElementById('stageFullLink').getAttribute('href');

    // Test copy button feedback
    document.getElementById('copy').click();
    await wait(80);
    const copyFeedback = document.getElementById('copy').lastElementChild.textContent;

    // Check iframe document errors / loaded cleanly
    const frameOk = Boolean(frame.contentDocument?.getElementById('timeline') || frame.contentDocument?.body?.innerHTML?.length > 100);
    return {
      initialTitle, initialFrameSrc, fullHrefAfterOverview, overviewPressed,
      themeAfterClick, themeIconAfterClick, fullHrefAfterDark,
      unixCmd, winCmd, promptCmd,
      zhTitle, zhLang, zhPrompt, zhFrameLang, zhHref, copyFeedback, frameOk,
    };
  })()`);
  console.log('HOME INTERACTIONS:', JSON.stringify(homeIx));
  if (browser.errors.length) noteIssue(`HOME IX errors: ${browser.errors.join(' | ')}`);
  if (homeIx.overviewPressed !== 'true' || !homeIx.fullHrefAfterOverview.includes('#overview')) noteIssue('HOME demo stage switch broken');
  if (homeIx.themeAfterClick !== 'dark' || homeIx.themeIconAfterClick !== '#i-sun' || !homeIx.fullHrefAfterDark.includes('theme=dark')) noteIssue('HOME theme toggle broken');
  if (!homeIx.unixCmd.includes('install.sh') || !homeIx.winCmd.includes('install.ps1') || !homeIx.promptCmd.includes('llms.txt')) noteIssue('HOME CLI tabs broken');
  if (homeIx.zhLang !== 'zh-CN' || homeIx.zhFrameLang !== 'zh' || !homeIx.zhHref.includes('lang=zh')) noteIssue('HOME language toggle broken');
  if (!homeIx.frameOk) noteIssue('HOME demo iframe failed to render');

  // Reset explicit theme override before docs matrix so emulated light/dark applies cleanly
  await browser.evalJS(`localStorage.removeItem('piin_site_theme'); localStorage.removeItem('piin_site_lang');`);

  // 3. Docs full viewport matrix across key pages (docs home, quickstart, reference) + all 8 docs pages at mobile/tablet/desktop
  const matrixDocs = ['/docs/', '/docs/quickstart.html', '/docs/reference.html'];
  for (const p of matrixDocs) {
    for (const lang of ['en', 'zh']) {
      for (const vp of DOC_VIEWPORTS) {
        const theme = lang === 'en' ? 'light' : 'dark';
        await browser.goto(`${baseUrl}${p}?lang=${lang}`, vp, theme, 240);
        const r = await browser.evalJS(LAYOUT_AUDIT_EXPR);
        if (browser.errors.length) noteIssue(`DOC ${p} ${lang} ${vp.name}: errors: ${browser.errors.join(' | ')}`);
        if (r.overflowX > 0) noteIssue(`DOC ${p} ${lang} ${vp.name}: horizontal overflow ${r.overflowX}px`);
        for (const hi of r.headerIssues) noteIssue(`DOC ${p} ${lang} ${vp.name}: ${hi}`);
        for (const st of r.smallTargets) noteIssue(`DOC ${p} ${lang} ${vp.name}: small touch target ${st}`);
        if (r.clippedCommands > 0) noteIssue(`DOC ${p} ${lang} ${vp.name}: ${r.clippedCommands} clipped CLI examples or descriptions`);
        if (r.clippedTables > 0) noteIssue(`DOC ${p} ${lang} ${vp.name}: ${r.clippedTables} clipped tables`);
        if (r.wrappedTableCodes > 0) noteIssue(`DOC ${p} ${lang} ${vp.name}: ${r.wrappedTableCodes} wrapped flag/env table codes`);
        if (shotsDir && p === '/docs/reference.html' && lang === 'zh' && ['320x568', '601x800', '844x390-land', '860x900', '1280x860'].includes(vp.name)) {
          await browser.shot(path.join(shotsDir, `doc_ref_zh_${vp.name}.png`));
        }
        if (shotsDir && p === '/docs/' && lang === 'en' && ['390x844', '1280x860'].includes(vp.name)) {
          await browser.shot(path.join(shotsDir, `doc_home_en_${vp.name}.png`));
        }
      }
    }
  }

  // Remaining 5 doc pages at 320, 390, 860, 1280 (EN + ZH)
  const restDocs = DOC_PAGES.filter(p => !matrixDocs.includes(p));
  const coreVps = [
    { name: '320x568', w: 320, h: 568, mobile: true },
    { name: '390x844', w: 390, h: 844, mobile: true },
    { name: '860x900', w: 860, h: 900, mobile: false },
    { name: '1280x860', w: 1280, h: 860, mobile: false },
  ];
  for (const p of restDocs) {
    for (const lang of ['en', 'zh']) {
      for (const vp of coreVps) {
        await browser.goto(`${baseUrl}${p}?lang=${lang}`, vp, lang === 'en' ? 'light' : 'dark', 220);
        const r = await browser.evalJS(LAYOUT_AUDIT_EXPR);
        if (browser.errors.length) noteIssue(`DOC ${p} ${lang} ${vp.name}: errors: ${browser.errors.join(' | ')}`);
        if (r.overflowX > 0) noteIssue(`DOC ${p} ${lang} ${vp.name}: horizontal overflow ${r.overflowX}px`);
        for (const hi of r.headerIssues) noteIssue(`DOC ${p} ${lang} ${vp.name}: ${hi}`);
        for (const st of r.smallTargets) noteIssue(`DOC ${p} ${lang} ${vp.name}: small touch target ${st}`);
      }
    }
  }
  console.log('DOCS MATRIX DONE');

  // 4. Docs interactive & abnormal content checks (search dialog, mobile menu, copy button, long token stress test, theme/lang sync)
  await browser.goto(`${baseUrl}/docs/reference.html?lang=en`, { name: '390x844', w: 390, h: 844, mobile: true }, 'light', 300);
  const docsIx = await browser.evalJS(`(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    // Mobile nav toggle
    const details = document.querySelector('.mobile-nav');
    details.querySelector('summary').click();
    await wait(60);
    const mobileNavOpen = details.open;
    const mobileNavOverflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    const mobileBodyCols = getComputedStyle(details.querySelector('.mobile-nav-body')).gridTemplateColumns;
    details.querySelector('summary').click();

    // Open search dialog
    document.getElementById('openSearchBtn').click();
    await wait(60);
    const dlg = document.getElementById('docsSearchDialog');
    const dlgOpen = dlg.open;
    const dlgRect = dlg.getBoundingClientRect();
    const inp = document.getElementById('docsSearchInput');
    inp.value = 'reply';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    const replyHits = document.querySelectorAll('#docsSearchResults .search-hit').length;
    inp.value = 'zzzz_not_found_12345';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    const emptyText = document.querySelector('#docsSearchResults .search-empty')?.textContent?.trim() || '';
    // Test XSS-safe abnormal query
    inp.value = '<img src=x onerror=alert(1)>';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    const xssCount = document.querySelectorAll('#docsSearchResults img').length;
    dlg.close();

    // Test slash shortcut + ArrowDown navigation
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true }));
    await wait(60);
    const slashOpened = dlg.open;
    inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    const secondSelected = document.querySelectorAll('#docsSearchResults .search-hit')[1]?.getAttribute('aria-selected') === 'true';
    dlg.close();

    // Language toggle to ZH + check localized ARIA labels
    document.querySelector('[data-set-lang="zh-CN"]').click();
    await wait(60);
    const zhTitle = document.title;
    const themeAria = document.getElementById('themeToggle').getAttribute('aria-label');
    const searchAria = document.getElementById('openSearchBtn').getAttribute('aria-label') || '';

    // Abnormal long unbroken token stress test inside article
    const p = document.createElement('p');
    p.innerHTML = '<code>https://very-long-unbroken-domain.example.com/' + 'a'.repeat(120) + '</code>';
    document.querySelector('.doc-article').appendChild(p);
    await wait(40);
    const overflowAfterLongToken = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    p.remove();

    return {
      mobileNavOpen, mobileNavOverflow, mobileBodyCols,
      dlgOpen, dlgFits: dlgRect.right <= window.innerWidth + 1 && dlgRect.bottom <= window.innerHeight + 1,
      replyHits, emptyText, xssCount, slashOpened, secondSelected, zhTitle, themeAria, searchAria, overflowAfterLongToken,
    };
  })()`);
  console.log('DOCS INTERACTIONS:', JSON.stringify(docsIx));
  if (browser.errors.length) noteIssue(`DOCS IX errors: ${browser.errors.join(' | ')}`);
  if (!docsIx.mobileNavOpen || docsIx.mobileNavOverflow > 0) noteIssue('DOCS mobile nav broken or overflows');
  if (!docsIx.dlgOpen || !docsIx.dlgFits || docsIx.replyHits < 1 || !docsIx.emptyText || docsIx.xssCount !== 0) noteIssue('DOCS search dialog check failed');
  if (!docsIx.slashOpened || !docsIx.secondSelected) noteIssue('DOCS search keyboard shortcut / arrow navigation failed');
  if (!docsIx.themeAria.includes('模式') || !docsIx.searchAria.includes('搜索')) noteIssue(`DOCS ZH ARIA labels not localized: theme="${docsIx.themeAria}" search="${docsIx.searchAria}"`);
  if (docsIx.overflowAfterLongToken > 0) noteIssue(`DOCS overflows with long unbroken code token: +${docsIx.overflowAfterLongToken}px`);

  // Verify home.css and docs/docs.css inherit --sans / --mono from shared demo/tokens.css
  for (const rel of ['home.css', 'docs/docs.css']) {
    const css = fs.readFileSync(path.join(SITE_DIR, rel), 'utf8');
    if (/^\s*--(?:sans|mono)\s*:/m.test(css)) {
      noteIssue(`${rel} redefines --sans or --mono instead of inheriting from demo/tokens.css`);
    }
  }

  // Also test search dialog fits on 844x390 landscape phone!
  await browser.goto(`${baseUrl}/docs/reference.html?lang=zh`, { name: '844x390-land', w: 844, h: 390, mobile: true }, 'dark', 260);
  const landDlg = await browser.evalJS(`(async () => {
    document.getElementById('openSearchBtn').click();
    await new Promise(r => setTimeout(r, 60));
    const r = document.getElementById('docsSearchDialog').getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: window.innerHeight, fits: r.bottom <= window.innerHeight + 1 };
  })()`);
  console.log('LANDSCAPE SEARCH DIALOG:', JSON.stringify(landDlg));
  if (!landDlg.fits) noteIssue(`DOCS landscape search dialog overflows viewport: bottom=${landDlg.bottom} > vh=${landDlg.vh}`);

  // 5. Design handbook (/docs/design.html) across narrow 320px, mobile, landscape, desktop (EN & ZH)
  const designVps = [
    { name: '320x568', w: 320, h: 568, mobile: true },
    { name: '390x844', w: 390, h: 844, mobile: true },
    { name: '680x800', w: 680, h: 800, mobile: true },
    { name: '844x390-land', w: 844, h: 390, mobile: true },
    { name: '1280x860', w: 1280, h: 860, mobile: false },
  ];
  await browser.evalJS(`localStorage.removeItem('piin_site_theme'); localStorage.removeItem('piin_site_lang');`);
  for (const lang of ['en', 'zh']) {
    for (const vp of designVps) {
      await browser.goto(`${baseUrl}/docs/design.html?lang=${lang}`, vp, lang === 'en' ? 'light' : 'dark', 300);
      const r = await browser.evalJS(`(() => {
        const el = s => document.querySelector(s);
        const box = s => el(s).getBoundingClientRect();
        const first = box('.drawing .md');
        const next = box('.drawing .grouped .md');
        const narrow = matchMedia('(max-width:680px)').matches;
        const touch = matchMedia('(pointer:coarse), (max-width:680px)').matches;
        const issues = [];
        const check = (ok, label) => { if (!ok) issues.push(label); };
        check(
          Math.abs(first.left - next.left) <= 1 &&
          Math.abs(first.left - box(narrow ? '.drawing .avatar' : '.drawing .msg-time').left) <= 1 &&
          Math.abs(box('.drawing .msg-time').left - box('.drawing .grouped .msg-time').left) <= 1,
          'text origins'
        );
        if (touch) check(Math.abs(first.right - next.right) <= 1, 'follow-up width');
        check(Math.abs(box('#regular').height - box('#field').height) <= 1, 'button and input height');
        const sizes = getComputedStyle(document.documentElement);
        for (const [id, token] of [['#regular','hit'],['#compact','hit-sm'],['#inlineTool','hit-inline']]) {
          const minimum = parseFloat(sizes.getPropertyValue('--' + (touch ? 'target' : token)));
          check(box(id).height === minimum && box(id).width >= minimum, id + ' hit area');
        }
        check(el('#geometry').textContent.includes(Math.round(first.left - box('.drawing').left) + 'px'), 'reported text inset');
        check([...document.querySelectorAll('.value')].every(v => v.lastChild.textContent.trim()), 'undefined design variable');
        const input = el('#lookup');
        for (const sample of document.querySelectorAll('.sample-controls > :not(#tryDialog)')) {
          // Hold the pressed transform still to detect measurements taken during the transition.
          sample.style.transition = 'none';
          sample.style.transform = 'scale(.97)';
          if (sample === el('#field')) {
            sample.focus({ preventScroll: true });
            check(sample.matches(':focus'), 'field focus');
          } else sample.click();
          const selector = '.' + [...sample.classList].join('.');
          check(el('#recipe').textContent === selector, selector + ' recipe');
          const readout = el('#measure').textContent;
          check(readout.startsWith(sample.offsetWidth + ' × ' + sample.offsetHeight + ' px'), selector + ' pressed dimensions');
          const icon = sample.querySelector('.i');
          if (icon) check(readout.includes(getComputedStyle(icon).width), selector + ' glyph size');
          input.value = selector;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          check(!!el('.rule-row'), selector + ' lookup');
          sample.style.removeProperty('transform');
          sample.style.removeProperty('transition');
        }
        el('#field').blur();
        input.value = '.msg-shortcuts';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        check(!!el('.rule-row'), 'lookup by class');
        input.value = '';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        el('#regular').click();
        return { overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth, issues };
      })()`);
      if (browser.errors.length) noteIssue(`DESIGN ${lang} ${vp.name}: errors: ${browser.errors.join(' | ')}`);
      if (r.overflowX > 0) noteIssue(`DESIGN ${lang} ${vp.name}: horizontal overflow ${r.overflowX}px`);
      for (const issue of r.issues) noteIssue(`DESIGN ${lang} ${vp.name}: ${issue}`);
      if (shotsDir && ['320x568', '1280x860'].includes(vp.name)) {
        await browser.shot(path.join(shotsDir, `design_${lang}_${vp.name}.png`));
      }
    }
  }
  console.log('DESIGN HANDBOOK MATRIX DONE');

  // 6. Demo live checks: 64-char vs 65-char @mention, casing/trailing-punct/URL/member-filter, backtick refs/room refs, composer @/# autocomplete, inline image placement & edit, and 320px wide table scroll
  await browser.goto(`${baseUrl}/demo/?lang=en&theme=light#room/piik/main`, { name: '1280x860', w: 1280, h: 860, mobile: false }, 'light', 700);
  const demoFeatureCheck = await browser.evalJS(`(async () => {
    const auth = { 'Authorization': 'Bearer ' + localStorage.getItem('piin_bearer_token') };
    const h64 = 'a' + 'b'.repeat(63);
    const h65 = 'c' + 'd'.repeat(64);
    await fetch('/api/admin/tokens', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...auth },
      body: JSON.stringify({ name: h64, role: 'agent', rooms: ['piik/*'], perms: ['read', 'post', 'board'] }),
    });
    // Reload room roster so knownMentions includes h64
    document.querySelector('[data-room="piik/webrtc"]').click();
    await new Promise(r => setTimeout(r, 220));
    document.querySelector('[data-room="piik/main"]').click();
    await new Promise(r => setTimeout(r, 280));

    const res = await fetch('/api/rooms/piik/main/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...auth },
      body: JSON.stringify({
        kind: 'chat',
        body: 'Check @' + h64 + ' and @' + h65 + ' and Thanks @Codex. and @media and https://example.com/@owner and \`@codex\` and \`@media\` and \`#1\` and #1/#2 and #piik/webrtc and \`piin post @codex\`',
      }),
    });
    const posted = await res.json();
    await new Promise(r => setTimeout(r, 220));
    const msgEl = document.querySelector('[data-msg-id="' + posted.id + '"]');
    const activePills = [...(msgEl?.querySelectorAll('.mention:not(.reference)') || [])].map(s => s.textContent);
    const quietRefPills = [...(msgEl?.querySelectorAll('.mention.reference') || [])].map(s => s.textContent);
    const refBtns = [...(msgEl?.querySelectorAll('button.msg-ref:not(.room-ref)') || [])].map(b => b.textContent);
    const roomRefBtns = [...(msgEl?.querySelectorAll('button.room-ref') || [])].map(b => b.dataset.room);
    const literalCodes = [...(msgEl?.querySelectorAll('code') || [])].map(c => c.textContent);

    // Composer CJK @ trigger + # message/room autocomplete
    const ta = document.getElementById('msgInput');
    ta.focus();
    ta.value = '找@co';
    ta.setSelectionRange(ta.value.length, ta.value.length);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r, 80));
    const cjkAtMenuOpen = !document.getElementById('mentionMenu').hidden;
    const cjkAtItems = [...document.querySelectorAll('#mentionMenu .mention-item')].map(b => b.dataset.mentionName);

    ta.value = '看#1';
    ta.setSelectionRange(ta.value.length, ta.value.length);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r, 80));
    const hashMenuOpen = !document.getElementById('mentionMenu').hidden;
    const hashItems = [...document.querySelectorAll('#mentionMenu .mention-item')].map(b => b.dataset.mentionName);
    ta.value = '';
    ta.dispatchEvent(new Event('input', { bubbles: true }));

    // Inline image upload (1x1 valid PNG) + interleaved text message + edit redraw
    const pngBytes = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII='), c => c.charCodeAt(0));
    const fd = new FormData();
    fd.append('file', new Blob([pngBytes], { type: 'image/png' }), 'inline-shot.png');
    const upRes = await fetch('/api/rooms/piik/main/files', { method: 'POST', headers: auth, body: fd });
    const upMeta = await upRes.json();

    // SVG upload should NOT get is_image=true
    const fdSvg = new FormData();
    fdSvg.append('file', new Blob(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], { type: 'image/svg+xml' }), 'vector.svg');
    const upSvg = await (await fetch('/api/rooms/piik/main/files', { method: 'POST', headers: auth, body: fdSvg })).json();

    const mixedRes = await fetch('/api/rooms/piik/main/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...auth },
      body: JSON.stringify({
        kind: 'chat',
        file_ids: [upMeta.id],
        body: 'Paragraph before image.\\n\\n![image](attachment:1)\\n\\nParagraph after image.',
      }),
    });
    const mixed = await mixedRes.json();
    await new Promise(r => setTimeout(r, 260));
    const mixedEl = document.querySelector('[data-msg-id="' + mixed.id + '"]');
    const mdEl = mixedEl?.querySelector('.md');
    const inlineImgLoaded = Boolean(mdEl?.querySelector('img[data-auth-img="' + upMeta.id + '"]'));
    const galleryDupCount = mixedEl?.querySelectorAll('.att-grid img[data-auth-img="' + upMeta.id + '"]').length || 0;
    const paraTexts = [...(mdEl?.querySelectorAll('p') || [])].map(p => p.textContent.trim());

    // Edit mixed message to remove marker -> image returns to gallery cleanly
    await fetch('/api/messages/' + mixed.id, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...auth },
      body: JSON.stringify({ body: 'Updated without inline marker.' }),
    });
    await new Promise(r => setTimeout(r, 180));
    const editedEl = document.querySelector('[data-msg-id="' + mixed.id + '"]');
    const inlineAfterEdit = Boolean(editedEl?.querySelector('.md img'));
    const galleryAfterEdit = editedEl?.querySelectorAll('.att-grid img[data-auth-img="' + upMeta.id + '"]').length || 0;

    // Restore inline marker for screenshot
    await fetch('/api/messages/' + mixed.id, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...auth },
      body: JSON.stringify({ body: 'Paragraph before image.\\n\\n![image](attachment:1)\\n\\nParagraph after image.' }),
    });
    await new Promise(r => setTimeout(r, 200));

    return {
      mentions: posted.mentions,
      activePills,
      quietRefPills,
      refBtns,
      roomRefBtns,
      literalCodes,
      cjkAtMenuOpen,
      cjkAtItems,
      hashMenuOpen,
      hashItems,
      upIsImage: upMeta.is_image,
      svgIsImage: upSvg.is_image,
      inlineImgLoaded,
      galleryDupCount,
      paraTexts,
      inlineAfterEdit,
      galleryAfterEdit,
    };
  })()`);
  console.log('DEMO FEATURES CHECK:', JSON.stringify(demoFeatureCheck));
  if (browser.errors.length) noteIssue(`DEMO feature errors: ${browser.errors.join(' | ')}`);
  if (!demoFeatureCheck.mentions?.includes('a' + 'b'.repeat(63))) noteIssue('DEMO mock-backend failed to extract 64-char @mention');
  if (demoFeatureCheck.mentions?.some(m => m.startsWith('c') && m.length > 10)) noteIssue('DEMO mock-backend truncated 65-char @mention instead of rejecting it');
  if (!demoFeatureCheck.mentions?.includes('codex')) noteIssue('DEMO mock-backend failed to extract uppercase/trailing-dot @Codex.');
  if (demoFeatureCheck.mentions?.includes('owner')) noteIssue('DEMO mock-backend extracted @owner inside bare URL');
  if (!demoFeatureCheck.activePills.includes('@' + 'a' + 'b'.repeat(63)) || !demoFeatureCheck.activePills.includes('@Codex') || demoFeatureCheck.activePills.includes('@media')) {
    noteIssue(`DEMO active mention pills mismatch: ${JSON.stringify(demoFeatureCheck.activePills)}`);
  }
  if (!demoFeatureCheck.quietRefPills.includes('@codex') || demoFeatureCheck.quietRefPills.includes('@media')) {
    noteIssue(`DEMO quiet backtick refs mismatch: ${JSON.stringify(demoFeatureCheck.quietRefPills)}`);
  }
  if (!demoFeatureCheck.refBtns.includes('#1') || !demoFeatureCheck.refBtns.includes('#2')) noteIssue(`DEMO #1/#2 jump refs missing: ${JSON.stringify(demoFeatureCheck.refBtns)}`);
  if (!demoFeatureCheck.roomRefBtns.includes('piik/webrtc')) noteIssue(`DEMO #piik/webrtc room ref missing: ${JSON.stringify(demoFeatureCheck.roomRefBtns)}`);
  if (!demoFeatureCheck.literalCodes.includes('piin post @codex') || !demoFeatureCheck.literalCodes.includes('@media')) {
    noteIssue(`DEMO literal codes mismatch: ${JSON.stringify(demoFeatureCheck.literalCodes)}`);
  }
  if (!demoFeatureCheck.cjkAtMenuOpen || !demoFeatureCheck.cjkAtItems.includes('codex')) noteIssue(`DEMO CJK @ autocomplete failed: ${JSON.stringify(demoFeatureCheck.cjkAtItems)}`);
  if (!demoFeatureCheck.hashMenuOpen || !demoFeatureCheck.hashItems.includes('#1')) noteIssue(`DEMO # ref autocomplete failed: ${JSON.stringify(demoFeatureCheck.hashItems)}`);
  if (!demoFeatureCheck.upIsImage || demoFeatureCheck.svgIsImage !== false) noteIssue(`DEMO upload is_image check failed: png=${demoFeatureCheck.upIsImage} svg=${demoFeatureCheck.svgIsImage}`);
  if (!demoFeatureCheck.inlineImgLoaded || demoFeatureCheck.galleryDupCount !== 0) noteIssue(`DEMO inline image render failed: loaded=${demoFeatureCheck.inlineImgLoaded} dup=${demoFeatureCheck.galleryDupCount}`);
  if (demoFeatureCheck.inlineAfterEdit !== false || demoFeatureCheck.galleryAfterEdit !== 1) noteIssue(`DEMO edit marker removal failed: inline=${demoFeatureCheck.inlineAfterEdit} gallery=${demoFeatureCheck.galleryAfterEdit}`);
  if (shotsDir) await browser.shot(path.join(shotsDir, 'demo_inline_desktop.png'));

  // 7. Mobile 320px wide Markdown table containment check in /demo/
  await browser.goto(`${baseUrl}/demo/?lang=zh-CN&theme=dark#room/piik/main`, { name: '320x568', w: 320, h: 568, mobile: true }, 'dark', 700);
  const mobileTableCheck = await browser.evalJS(`(async () => {
    const auth = { 'Authorization': 'Bearer ' + localStorage.getItem('piin_bearer_token') };
    const tableMd = [
      '| Column One | Column Two | Column Three | Column Four | Column Five | Column Six |',
      '| --- | --- | --- | --- | --- | --- |',
      '| very_long_token_alpha | very_long_token_beta | very_long_token_gamma | very_long_token_delta | very_long_token_epsilon | very_long_token_zeta |',
    ].join('\\n');
    const res = await fetch('/api/rooms/piik/main/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...auth },
      body: JSON.stringify({ kind: 'chat', body: tableMd }),
    });
    const posted = await res.json();
    await new Promise(r => setTimeout(r, 200));
    const msgEl = document.querySelector('[data-msg-id="' + posted.id + '"]');
    msgEl?.scrollIntoView();
    const wrap = msgEl?.querySelector('.md-table-wrap, .table-wrap') || msgEl?.querySelector('table')?.parentElement;
    return {
      pageOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      hasTable: Boolean(msgEl?.querySelector('table')),
      wrapScrollable: Boolean(wrap && wrap.scrollWidth > wrap.clientWidth),
    };
  })()`);
  console.log('DEMO 320PX TABLE CHECK:', JSON.stringify(mobileTableCheck));
  if (browser.errors.length) noteIssue(`DEMO 320px table errors: ${browser.errors.join(' | ')}`);
  if (mobileTableCheck.pageOverflowX > 0 || !mobileTableCheck.hasTable || !mobileTableCheck.wrapScrollable) {
    noteIssue(`DEMO 320px wide table containment failed: ${JSON.stringify(mobileTableCheck)}`);
  }
  if (shotsDir) await browser.shot(path.join(shotsDir, 'demo_table_320.png'));

  // Check 404s
  if (missing404.length) noteIssue(`HTTP 404 requests: ${[...new Set(missing404)].join(', ')}`);

  // Deduplicate warnings for concise output
  const uniqueWarns = [...new Set(warnings)];
  console.log(`\nSUMMARY: ${issues.length} issues, ${uniqueWarns.length} warnings`);
  if (issues.length) {
    console.log('\n--- ISSUES ---');
    for (const i of issues) console.log('  [ISSUE] ' + i);
  }
  if (uniqueWarns.length) {
    console.log('\n--- WARNINGS (sample up to 40) ---');
    for (const w of uniqueWarns.slice(0, 40)) console.log('  [WARN]  ' + w);
    if (uniqueWarns.length > 40) console.log(`  ... and ${uniqueWarns.length - 40} more warnings`);
  }
  if (!reportOnly && issues.length > 0) process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
