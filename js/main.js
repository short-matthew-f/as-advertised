import { start, setScene, scene, loop, disposeScene, view, draw, step, resize, renderer, setQuality } from './core/engine.js'; import { input, clearFrame, readKeys } from './core/input.js'; import { load, S, save, setNoSave } from './core/save.js'; import { audio } from './core/audio.js'; import { initUpdates, patch } from './core/update.js'; import { setMedia } from './ui/ui.js';
const q = new URLSearchParams(location.search); if (q.has('mute')) audio.silent = true; if (q.has('nosave')) setNoSave(true); if (q.has('bot')) window.__bot = +q.get('bot'); load();
loop.hooks.add(() => readKeys()); const done = document.getElementById('bootbar'); done.style.width = '40%';
try { setMedia(await (await fetch('media/media.json')).json()); } catch { }
done.style.width = '70%'; const { Game } = await import('./game.js'); done.style.width = '95%'; const game = window.__game = new Game(); await game.boot(q); start(); loop.after = clearFrame; window.__AA_READY = true; window.__AA = { S, view, loop, step, draw, input, renderer, patch, scene, setQuality };
const b = document.getElementById('boot'); b.classList.add('gone'); setTimeout(() => b.remove(), 600); initUpdates();
