/* As Advertised service worker.
   Files are stored by content hash, so a patch downloads only what changed, every file is
   checked before use, and a half-finished patch can never mix with the old version. */
const VERSION = '0.11';
const FILES = {"css/app.css":{"h":"55afd64c42478fcd60a8","s":15987,"c":1},"index.html":{"h":"6d4c852f3becf51e6a76","s":3467,"c":1},"js/core/audio.js":{"h":"c7ba6132b7ee935a5362","s":9640,"c":1},"js/core/crowd.js":{"h":"fe836cc386d739b9f101","s":2699,"c":1},"js/core/engine.js":{"h":"3c3d0a267d9ede1242f4","s":8137,"c":1},"js/core/fx.js":{"h":"e8b6151e45c65c87fef4","s":9136,"c":1},"js/core/input.js":{"h":"9639665be5a843fadbac","s":3702,"c":1},"js/core/kit.js":{"h":"b8f4130557af67f51d94","s":12104,"c":1},"js/core/rng.js":{"h":"c5f90d839ece4f5b9112","s":1578,"c":1},"js/core/save.js":{"h":"926e6ed9b4531f76f0c0","s":1909,"c":1},"js/core/update.js":{"h":"786c9c366a66a6682222","s":3645,"c":1},"js/data/boards.js":{"h":"243feba28224ae23c2be","s":17900,"c":1},"js/data/hats.js":{"h":"e4e3af4578cdd3ec05c5","s":3579,"c":1},"js/data/reviews.js":{"h":"77d4a3cbceefb857d6ca","s":5057,"c":1},"js/data/world.js":{"h":"2bff3e312a2af1f31470","s":8631,"c":1},"js/game.js":{"h":"7512e2b7bbacb98575af","s":40662,"c":1},"js/main.js":{"h":"427600d8eb147429c6cf","s":1174,"c":1},"js/sim/bridge.js":{"h":"34cfbebe88eb5f66943c","s":22605,"c":1},"js/sim/fort.js":{"h":"42cc1c75a00312adbca4","s":30740,"c":1},"js/sim/house.js":{"h":"7e1bd85529d0180e8450","s":30382,"c":1},"js/sim/rival.js":{"h":"6919ce9a4d4fdb03b3d9","s":16517,"c":1},"js/sim/tower.js":{"h":"1c933532332e914acc4f","s":11944,"c":1},"js/sim/vault.js":{"h":"e1181fc437f8b1bffbce","s":7425,"c":1},"js/ui/ui.js":{"h":"b66c8be7c35c19c8b36d","s":9295,"c":1},"js/view/base.js":{"h":"cd7fe10a12bc24ed2b63","s":4919,"c":1},"js/view/bridge.js":{"h":"58ed0e23decc2c18d7df","s":18138,"c":1},"js/view/fort.js":{"h":"74dac3f33665b99ac12e","s":21326,"c":1},"js/view/giant.js":{"h":"445d643975fff2b8e66d","s":2709,"c":1},"js/view/house.js":{"h":"18f666628aab46e0998a","s":26538,"c":1},"js/view/isle.js":{"h":"1f1a278c98764013ab72","s":5709,"c":1},"js/view/models.js":{"h":"1d64677e732b658d9afb","s":8390,"c":1},"js/view/props.js":{"h":"69040bd05322e5a52334","s":11599,"c":1},"js/view/rival.js":{"h":"4ab13fe11e133bab8845","s":9378,"c":1},"js/view/sea.js":{"h":"7c7465776f1e6a0e556d","s":32259,"c":1},"js/view/sponsor.js":{"h":"c2267699033165c63e19","s":11135,"c":1},"js/view/thumb.js":{"h":"11bb730cd003ef0b7002","s":2319,"c":1},"js/view/tower.js":{"h":"f828876a04d56d26f41e","s":18112,"c":1},"js/view/vault.js":{"h":"30f9d2a63ed187e3662a","s":8468,"c":1},"manifest.webmanifest":{"h":"4da8227ad80a29278591","s":552,"c":1},"media/CREDITS.json":{"h":"6e64416aa4029367d34e","s":15215,"c":1},"media/amb_fire.m4a":{"h":"87e4757831fc1c48d3cc","s":419742,"c":0},"media/amb_night.m4a":{"h":"a2c26f711a2de2020881","s":414014,"c":0},"media/amb_sea.m4a":{"h":"a1ada561c6b714150940","s":414426,"c":0},"media/audio.json":{"h":"07677b38aa7b68578266","s":3213,"c":1},"media/card_bridge.webp":{"h":"ccc684079a3ebc3f3860","s":62622,"c":0},"media/card_fort.webp":{"h":"65047746deffc3fc46f8","s":75866,"c":0},"media/card_house.webp":{"h":"dce2f9294c48c7246e73","s":25010,"c":0},"media/card_island.webp":{"h":"313005d06a1cc3fdc00d","s":38758,"c":0},"media/card_sponsor.webp":{"h":"ff93e9cb6b9b8de6c72a","s":44340,"c":0},"media/card_tower.webp":{"h":"b9a8f3bb969a4e9c1318","s":21486,"c":0},"media/card_vault.webp":{"h":"8710dde7a7b58afc4fcb","s":80334,"c":0},"media/ico_arc.webp":{"h":"32416c2358e75419ba32","s":4486,"c":1},"media/ico_bath.webp":{"h":"655022b381b2d1966422","s":4096,"c":1},"media/ico_bedroom.webp":{"h":"eb39b7c0d559fd65ee6f","s":4484,"c":1},"media/ico_boiler.webp":{"h":"a491bfc7d5e2d4ce3729","s":5590,"c":1},"media/ico_bucket.webp":{"h":"1fc2b0b9b5d3d55dff5b","s":5702,"c":1},"media/ico_bulb.webp":{"h":"fef1c17a32985b2de4c3","s":4098,"c":1},"media/ico_frost.webp":{"h":"40be63661b2cc334e1b5","s":4166,"c":1},"media/ico_fuse.webp":{"h":"a84b360465a5777eb4d6","s":4018,"c":1},"media/ico_greenhouse.webp":{"h":"4f7646def55932de600e","s":4636,"c":1},"media/ico_kitchen.webp":{"h":"bba04379aff456f485a1","s":4676,"c":1},"media/ico_lance.webp":{"h":"9f4ad0417b9ae32acc85","s":3616,"c":1},"media/ico_mortar.webp":{"h":"d6b8ebe07bd29a8b3c29","s":3868,"c":1},"media/ico_nursery.webp":{"h":"83510d487ba7a00188d7","s":5564,"c":1},"media/ico_pea.webp":{"h":"12d0351722c49c57c643","s":3624,"c":1},"media/ico_scatter.webp":{"h":"cbde59f8fc052785b511","s":4596,"c":1},"media/ico_study.webp":{"h":"51a744b3a7a7f95b75ab","s":6272,"c":1},"media/ico_twin.webp":{"h":"9e98721b451413234884","s":6196,"c":1},"media/ico_wood.webp":{"h":"4960d6a2cb787dcfb011","s":4550,"c":1},"media/ico_workshop.webp":{"h":"e6303b62a9381e83d84d","s":3998,"c":1},"media/icon-180.png":{"h":"60e94b48bf8b21fc9c33","s":38898,"c":1},"media/icon-192.png":{"h":"6218705da5ff856f5a18","s":44108,"c":1},"media/icon-512.png":{"h":"339a247e20b1698a8fb1","s":321059,"c":1},"media/icon_app.webp":{"h":"64fa89185198725cbf2d","s":41448,"c":1},"media/key_title.webp":{"h":"ba9cdcf95acc84dacaca","s":40112,"c":0},"media/media.json":{"h":"c3ed2164d4477013d9f8","s":1159,"c":1},"media/mus_bridge.m4a":{"h":"f0602df0daf01cf193ce","s":1010051,"c":0},"media/mus_fort.m4a":{"h":"50a53f0c3cd2eee61982","s":1103928,"c":0},"media/mus_house.m4a":{"h":"dd4c736d18a5dc16447c","s":1179629,"c":0},"media/mus_house_lit.m4a":{"h":"a8110d9d9099b6e18ae2","s":1297929,"c":0},"media/mus_lose.m4a":{"h":"6565aa624c1195408365","s":43511,"c":0},"media/mus_region.m4a":{"h":"6676ac8fa9884b6ad546","s":86196,"c":0},"media/mus_rival.m4a":{"h":"a02a4a8227581457a9db","s":899976,"c":0},"media/mus_sea.m4a":{"h":"f6afe5e13de82cee6fde","s":1328782,"c":0},"media/mus_sponsor.m4a":{"h":"0852eb73c75ac34c551d","s":1319829,"c":0},"media/mus_tower.m4a":{"h":"85f64eeeb743e69ffc0d","s":1126732,"c":0},"media/mus_win.m4a":{"h":"1e7cbdb65c4c08f40ecf","s":57746,"c":0},"media/por_captain_1.webp":{"h":"44b3069427506de13b33","s":36462,"c":0},"media/por_captain_2.webp":{"h":"f67f8311fe14044dc1f7","s":27784,"c":0},"media/por_captain_3.webp":{"h":"840738a6fe0a3ce3c411","s":27850,"c":0},"media/por_captain_4.webp":{"h":"79212b066c8f6d62663e","s":42392,"c":0},"media/por_captain_5.webp":{"h":"eb454870124af7b80b44","s":28500,"c":0},"media/por_nobody.webp":{"h":"dc4594946261f7e779de","s":22628,"c":0},"media/por_sponsor_asleep.webp":{"h":"7c4f0b8c97b0fd6d1a06","s":26516,"c":0},"media/por_sponsor_awake.webp":{"h":"968307d7e5371eec8730","s":33772,"c":0},"media/sfx_back.m4a":{"h":"54b5e45965c1e0389ce3","s":8260,"c":1},"media/sfx_boss_roar.m4a":{"h":"f3a3109fe92c88463578","s":33775,"c":1},"media/sfx_boss_step.m4a":{"h":"3dd65c7e112c48c5d452","s":15740,"c":1},"media/sfx_build.m4a":{"h":"818d3b5bd36a4a52d5cb","s":8242,"c":1},"media/sfx_close.m4a":{"h":"eb70c2e6b331a69914ba","s":6216,"c":1},"media/sfx_coin_1.m4a":{"h":"86cd577a2ccce121bbbf","s":6840,"c":1},"media/sfx_coin_2.m4a":{"h":"dd691a8f2ec5e5691b84","s":6876,"c":1},"media/sfx_coin_3.m4a":{"h":"fb9b1277b2eac42cc82b","s":6726,"c":1},"media/sfx_coin_4.m4a":{"h":"306586f4f753a17a65da","s":6859,"c":1},"media/sfx_coin_spend.m4a":{"h":"45ecdcf3fec4a519e884","s":13815,"c":1},"media/sfx_confirm.m4a":{"h":"3e4a452031d1974303d0","s":10834,"c":1},"media/sfx_die.m4a":{"h":"60ca98304a51014a2811","s":19910,"c":1},"media/sfx_door_creak.m4a":{"h":"9cc5ab990a4534aee5c7","s":28100,"c":1},"media/sfx_floorboard.m4a":{"h":"670024c575ceb1ba1e07","s":13556,"c":1},"media/sfx_gate_bad.m4a":{"h":"0ca80543501888c88001","s":10182,"c":1},"media/sfx_gate_good.m4a":{"h":"3be2e82643980ba36770","s":13668,"c":1},"media/sfx_heartbeat.m4a":{"h":"ec6fc9e8efd963b4fe80","s":6969,"c":1},"media/sfx_hit_wood.m4a":{"h":"2e91e4d32d313b23ccf8","s":3391,"c":1},"media/sfx_horn.m4a":{"h":"e138a583ecd190942718","s":20716,"c":1},"media/sfx_hurt.m4a":{"h":"e84a7f67a9cc5379ee65","s":3504,"c":1},"media/sfx_husk_groan_1.m4a":{"h":"410640efdeb1d1a4e75e","s":16987,"c":1},"media/sfx_husk_groan_2.m4a":{"h":"0209490c6e7cb2431279","s":17579,"c":1},"media/sfx_husk_pop.m4a":{"h":"e7441332ea5b6cda7dd4","s":7857,"c":1},"media/sfx_jar_burst.m4a":{"h":"785359678c8720739c16","s":25690,"c":1},"media/sfx_jar_crack.m4a":{"h":"0a3b7f37bbae8c0437df","s":8736,"c":1},"media/sfx_lamp_on.m4a":{"h":"26273ecd1a3e567696e1","s":14875,"c":1},"media/sfx_lava_hiss.m4a":{"h":"a73fe518f3a44801163d","s":28104,"c":1},"media/sfx_merge.m4a":{"h":"fa314123563151dff644","s":14010,"c":1},"media/sfx_number_big.m4a":{"h":"5172d48b1477bf2ddab0","s":19914,"c":1},"media/sfx_number_up.m4a":{"h":"2eb86d7e2cce61925d4d","s":8617,"c":1},"media/sfx_pin_pull.m4a":{"h":"7d7fdcf2ab2662b3b381","s":6892,"c":1},"media/sfx_popup.m4a":{"h":"396196dee874498100dc","s":6921,"c":1},"media/sfx_room_lit.m4a":{"h":"31b35638e4dcdfdd4a1b","s":24795,"c":1},"media/sfx_shot_arc.m4a":{"h":"cfa7055f6d93e2e14ffd","s":2640,"c":1},"media/sfx_shot_frost.m4a":{"h":"ae80c60c6851efd65e5a","s":8635,"c":1},"media/sfx_shot_lance.m4a":{"h":"410945375da0591efe0b","s":3931,"c":1},"media/sfx_shot_mortar.m4a":{"h":"ad240eb41e227f9a77fd","s":9652,"c":1},"media/sfx_shot_pea.m4a":{"h":"5f13ffa3c19928c61f85","s":2329,"c":1},"media/sfx_shot_scatter.m4a":{"h":"4b5f26db676f042a646c","s":6870,"c":1},"media/sfx_snap.m4a":{"h":"9f1460a461021ad8ba7a","s":9130,"c":1},"media/sfx_spill.m4a":{"h":"58e5100bd2bda7954330","s":23916,"c":1},"media/sfx_splash.m4a":{"h":"14673dfae468960cf4ff","s":15486,"c":1},"media/sfx_star.m4a":{"h":"07a9bf6845d31dcf30d7","s":17141,"c":1},"media/sfx_sword.m4a":{"h":"cf5faddecda76e9f226d","s":3452,"c":1},"media/sfx_tap.m4a":{"h":"f7ba889d2f9def582d89","s":2653,"c":1},"media/sfx_torch_click.m4a":{"h":"b5d31f8a2e9462e9ab54","s":1844,"c":1},"media/vo_ann_01.m4a":{"h":"91a53e44d9202f75721c","s":28335,"c":0},"media/vo_ann_02.m4a":{"h":"fb327274870b2098e2b2","s":19809,"c":0},"media/vo_ann_03.m4a":{"h":"108a417e5e5f4487f433","s":16486,"c":0},"media/vo_ann_04.m4a":{"h":"bfe671da56455fb94f38","s":18624,"c":0},"media/vo_ann_05.m4a":{"h":"22ca0bc60c8447af3741","s":20334,"c":0},"media/vo_ann_06.m4a":{"h":"335c7b7de36ef3e8fd1f","s":24975,"c":0},"media/vo_ann_07.m4a":{"h":"d587bb17e15459a433c6","s":38886,"c":0},"media/vo_ann_08.m4a":{"h":"378ccf848a6b6012b824","s":14065,"c":0},"media/vo_ann_09.m4a":{"h":"02f295f5d7cda8393227","s":19407,"c":0},"media/vo_ann_10.m4a":{"h":"3137e79fb6b652b3b754","s":15554,"c":0},"media/vo_ann_11.m4a":{"h":"27f245fb4cae6e3a55c2","s":38502,"c":0},"media/vo_ann_12.m4a":{"h":"3542a32b48c03ab4ac47","s":34810,"c":0},"media/vo_ann_13.m4a":{"h":"22046cb12a822134a1ca","s":18947,"c":0},"media/vo_ann_14.m4a":{"h":"c2fc2ca811ac118301ee","s":13351,"c":0},"media/vo_ann_15.m4a":{"h":"8c3d2bd84a417b208018","s":11462,"c":0},"media/vo_ann_16.m4a":{"h":"fdd165c7920018b76344","s":8869,"c":0},"media/vo_giant_01.m4a":{"h":"58c970321ac5781d2186","s":33582,"c":0},"media/vo_giant_02.m4a":{"h":"2e83dcd74540e31d2fac","s":89174,"c":0},"media/vo_giant_03.m4a":{"h":"774cf30176281f1d9d1b","s":41545,"c":0},"media/vo_giant_04.m4a":{"h":"93ba8122f434a67c175b","s":33386,"c":0},"package.json":{"h":"1239d4d885dcad42201a","s":18,"c":1},"vendor/three-LICENSE":{"h":"8b378ebe60e2fe500158","s":1081,"c":1},"vendor/three.core.js":{"h":"613e370f76638fdef839","s":1474799,"c":1},"vendor/three.module.js":{"h":"104f5614589972209455","s":658900,"c":1}};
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
