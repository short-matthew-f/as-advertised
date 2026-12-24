/* As Advertised service worker.
   Files are stored by content hash, so a patch downloads only what changed, every file is
   checked before use, and a half-finished patch can never mix with the old version. */
const VERSION = '__VERSION__';
const FILES = {/*__FILES__*/};
const FILE_CACHE = 'asadv-files';
const META_CACHE = 'asadv-meta';
const scope = new URL('./', self.location.href).href;
const keyFor = h => scope + '__f/' + h;
const strip = u => { const x = new URL(u); let p = x.href.split(/[?#]/)[0].slice(scope.length); return p === '' ? 'index.html' : p; };

async function sha(buf) {
  const d = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 20);
}
async function tell(msg) {
  for (const c of await self.clients.matchAll({ includeUncontrolled: true, type: 'window' })) c.postMessage(msg);
}
async function pull(path, info) {
  const cache = await caches.open(FILE_CACHE);
  if (await cache.match(keyFor(info.h))) return 0;
  let last;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(scope + path + '?h=' + info.h + (attempt ? '&r=' + Date.now() : ''), { cache: 'no-store' });
      if (!r.ok) throw new Error(path + ' ' + r.status);
      const buf = await r.arrayBuffer();
      if (await sha(buf) !== info.h) throw new Error(path + ' does not match yet');
      await cache.put(keyFor(info.h), new Response(buf, { headers: { 'Content-Type': r.headers.get('Content-Type') || 'application/octet-stream', 'Content-Length': String(buf.byteLength) } }));
      return buf.byteLength;
    } catch (e) { last = e; await new Promise(r => setTimeout(r, 700 * (attempt + 1))); }
  }
  throw last;
}
async function pullAll(list, label) {
  const cache = await caches.open(FILE_CACHE);
  const need = [];
  for (const [p, i] of list) if (!(await cache.match(keyFor(i.h)))) need.push([p, i]);
  const total = need.reduce((a, [, i]) => a + i.s, 0);
  let done = 0, idx = 0;
  if (total) tell({ type: label, done, total, version: VERSION });
  await Promise.all(Array.from({ length: 5 }, async () => {
    while (idx < need.length) { const [p, i] = need[idx++]; await pull(p, i); done += i.s; tell({ type: label, done, total, version: VERSION }); }
  }));
  return total;
}
self.addEventListener('install', e => {
  e.waitUntil(pullAll(Object.entries(FILES).filter(([, i]) => i.c), 'patch-progress'));
  // No skipWaiting here: the page decides when it is safe to swap (never mid-level).
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    await self.clients.claim();
    const keep = new Set(Object.values(FILES).map(i => keyFor(i.h)));
    const cache = await caches.open(FILE_CACHE);
    for (const r of await cache.keys()) if (!keep.has(r.url)) await cache.delete(r);
  })());
});
self.addEventListener('message', e => {
  const m = e.data || {};
  if (m.type === 'swap') self.skipWaiting();
  if (m.type === 'version') e.source.postMessage({ type: 'version', version: VERSION });
  if (m.type === 'warm') e.waitUntil(pullAll(Object.entries(FILES).filter(([, i]) => !i.c), 'media-progress').then(() => tell({ type: 'media-ready' }), () => {}));
});
async function serve(req) {
  const path = strip(req.url), info = FILES[path];
  if (!info) return fetch(req);
  const cache = await caches.open(FILE_CACHE);
  let hit = await cache.match(keyFor(info.h));
  if (!hit) {
    try { await pull(path, info); hit = await cache.match(keyFor(info.h)); } catch (_) { return fetch(req); }
  }
  const range = req.headers.get('range');
  if (range) { // iPhone media elements insist on range replies
    const buf = await hit.arrayBuffer(), m = /bytes=(\d+)-(\d*)/.exec(range);
    if (m) { const s = +m[1], end = m[2] ? Math.min(+m[2], buf.byteLength - 1) : buf.byteLength - 1;
      return new Response(buf.slice(s, end + 1), { status: 206, headers: { 'Content-Type': hit.headers.get('Content-Type'), 'Content-Range': `bytes ${s}-${end}/${buf.byteLength}`, 'Content-Length': String(end - s + 1), 'Accept-Ranges': 'bytes' } }); }
  }
  return hit;
}
self.addEventListener('fetch', e => {
  const u = e.request.url;
  if (e.request.method !== 'GET' || !u.startsWith(scope)) return;
  if (u.includes('version.json')) return; // always the network
  e.respondWith(serve(e.request));
});
