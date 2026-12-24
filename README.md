# As Advertised
The game the ads promised. All of it. A portrait web game for iPhone: open the page in Safari, tap Share, then Add to Home Screen.

Plain ES modules, no build step. `three.js` (MIT) is vendored.

- `js/sim/` rules with no graphics, so bots can play them: `node tools/sim_*.mjs`
- `js/view/` what you see, `js/ui/` menus, `js/game.js` the flow, `js/data/world.js` places and buildings
- `sw.src.js` the service worker. Files are stored by content hash, so a patch downloads only what changed
- `node tools/release.mjs "notes"` stamps `version.json` and `sw.js`. Commit and push to publish

Art, music and sound were made for this game with openly licensed local models; see `media/CREDITS.json`.
