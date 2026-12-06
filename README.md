# Sphere Siege

## Controls
| Action | Key |
|---|---|
| Move | W A S D |
| Shoot | Hold left-click, or Space |
| Camera | **Hold right-click** and drag (you can keep shooting with left-click) |
| Shift lock (hides the cursor, camera follows the mouse, tank shoots at the crosshair) | Shift |
| Auto fire | E |
| Spin tank clockwise | R |
| Face backwards (barrels point away from the cursor; with a shotgun the knockback launches you forward) | F |
| Evolve menu (open / close) | Q |
| Pick an evolution (menu open) | 7 / 8 / 9, or click the card |
| Upgrades | 1-6 (or click) |
| Zoom | Mouse wheel |
| Map | Z |
| Light / dark theme | T |
| Mute all sound | M |
| Settings (render distance, camera speed, sound, theme) | Esc |

## How things work
- **Evolving is optional.** When you reach a level that unlocks a new tank, the evolve menu opens by itself. Press Q to close it;
  a red badge on the evolve button (next to your level bar) shows how many evolutions you can still take. The menu always shows the
  next 1-3 tanks with a picture, the level you need, and a yellow bar for how close you are.
- **Reset** (green button, top-left): keep your level, get every upgrade point back unspent, go back to the basic tank. Only works out of combat.
  Hitting another tank, or being hit by one, starts a 15-second combat timer (shown bottom-left, with the crossed swords). Each hit restarts it.
- **Bullet Health** (upgrade 6) decides who wins when bullets collide, and bullets hit for (their current health) x a damage factor, so it multiplies
  damage. The Damage stat and levels only add a little. Inside a tank family, more barrels = more starting bullet health (octo beats penta);
  shotguns start with the most. A bullet that survived a clash is weakened and hits softer.
- **Map**: 860 x 860 with walls (rectangles, L, > and U shapes). Four big L walls surround the middle courtyard, which is full of pentagons, hexagons and alphas.
  Bullets pop on walls; tanks and shapes slide along them.
- **XP**: square 45, triangle 100, pentagon 300, hexagon 1,400, alpha 10,000. Level 200 takes about 3.5 million XP in total. Evolution levels:
  15, 30, 45, 60, 75, 90, 100, 110, and ULTRA at 130.
- **Admin panel** (top-right, under the leaderboard): give any amount of XP or upgrade points, bypass the per-stat limit, spawn bots with
  any XP and any tank, remove spawned bots, god mode. It is open to everyone for now; set `ADMIN_ENABLED` in `main.js` (and the checks in the
  `admin...` functions in `logic.js`) when you add accounts.

## Tuning
- Map size, wall layout, shape counts, combat time: `CFG` at the top of `logic.js`.
- Tank stats (`pen` = starting bullet health, `spread`, `bsize`, `recoil`, unlock `lvl`): the `CLASSES` table in `logic.js`.
- XP curve: `xpNeed` in `logic.js`. Shape XP: `SHAPE_SPECS`.

## Notes
- Browsers only play sound after a click or key press, so the music starts when the player first clicks or types.
- Three.js is loaded from the jsDelivr CDN (see the `importmap` in index.html). To self-host, download
  `three.module.js` into the repo and change that one URL.
- Settings (name, theme, render distance, camera speed, volumes) are saved in each player's browser.
- Single-player against bots. Real multiplayer would need a server (e.g. Node + WebSockets).
