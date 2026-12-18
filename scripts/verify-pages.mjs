// Run against Wrangler Pages dev or a deployment URL before moving the custom domain.
import assert from 'node:assert/strict';

const [, , origin, tag] = process.argv;
if (!origin || !tag) throw new Error('Usage: node scripts/verify-pages.mjs <origin> <Piin tag>');

async function get(path, status = 200) {
  const res = await fetch(new URL(path, origin), { redirect: 'manual', signal: AbortSignal.timeout(15000) });
  assert.equal(res.status, status, `${path}: expected ${status}, got ${res.status}`);
  const body = await res.text();
  return { headers: res.headers, body };
}

for (const path of ['/missing/nested/page', '/demo/missing-module.js']) {
  await get(path, 404);
}

const legacy = await get('/docs.html?lang=zh', 301);
assert.equal(new URL(legacy.headers.get('location'), origin).href, new URL('/docs/?lang=zh', origin).href);
assert.match((await get('/docs/')).body, /data-page="index"/);

const llms = await get('/llms.txt');
assert.match(llms.headers.get('content-type'), /^text\/plain;\s*charset=utf-8/i);
assert.match(llms.headers.get('cache-control'), /\bno-cache\b/);
assert.equal(llms.headers.get('x-content-type-options'), 'nosniff');

const meta = JSON.parse((await get('/demo/meta.json')).body);
assert.equal(meta.tag, tag);
assert.equal((await get('/demo/meta.js')).body.trim(), `window.__PIIN_RELEASE__ = ${JSON.stringify(meta)};`);
console.log(`Pages checks passed for ${origin} (${tag})`);
