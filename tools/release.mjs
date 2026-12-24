// node tools/release.mjs ["notes"]  -> stamps version.json and dist-ready sw.js from sw.src.js
import { createHash } from 'node:crypto'; import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs'; import { join, relative } from 'node:path';
const root = new URL('..', import.meta.url).pathname;
const skip = /^(\.git|tools|sw\.js|sw\.src\.js|version\.json|add\.html|README\.md|LICENSE|\.nojekyll|\.gitignore|tests)/;
const files = {};
(function walk(d) { for (const f of readdirSync(d).sort()) { const p = join(d, f), r = relative(root, p); if (skip.test(r)) continue; if (statSync(p).isDirectory()) walk(p); else { const b = readFileSync(p); files[r] = { h: createHash('sha256').update(b).digest('hex').slice(0, 20), s: b.length, c: /^media\/(mus|amb|vo|card|key|por|sky)_/.test(r) ? 0 : 1 }; } } })(root);
const hash = createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0, 7);
const prev = existsSync(root + 'version.json') ? JSON.parse(readFileSync(root + 'version.json')) : { build: 0 };
if (prev.hash === hash) { console.log('unchanged', prev.version); process.exit(); }
const build = prev.build + 1, version = `0.${build}`;
writeFileSync(root + 'version.json', JSON.stringify({ version, build, hash, date: new Date().toISOString().slice(0, 10), notes: process.argv[2] || prev.notes || '' }));
writeFileSync(root + 'sw.js', readFileSync(root + 'sw.src.js', 'utf8').replace('__VERSION__', version).replace('/*__FILES__*/', JSON.stringify(files).slice(1, -1)));
const tot = Object.values(files); console.log(version, hash, tot.length, 'files', (tot.reduce((a, f) => a + f.s, 0) / 1e6).toFixed(2) + ' MB, core', (tot.filter(f => f.c).reduce((a, f) => a + f.s, 0) / 1e6).toFixed(2) + ' MB');
