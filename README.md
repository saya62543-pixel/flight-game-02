# Aurora Mail Run — Night Courier over the Fjord

[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/saya62543-pixel/flight-game-02/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/saya62543-pixel/flight-game-02/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

Entry for the make.fun bounty [Make the best flight game](https://make.fun/bounty/best-flight-game-20261220-1200).

Fly the Aurora Post night run: a mail plane over a snowy fjord under the
northern lights. Thread eight glowing delivery rings strung along the water
between shore villages and a lighthouse, mind the crosswind, fuel and hull,
then put her down gently on the ice runway 36 beyond the last village.

## Play

Open `game/index.html` in a desktop browser (or serve the folder with any
static server, e.g. `node serve.ts`). No network, no build step.

- **Mouse** — steer (bank and climb)
- **A / D or ← / →** — bank · **W / S** — throttle · **Shift** — boost
- **C** — chase / cockpit camera · **M** — sound · **R** — restart

Dead-centre ring passes pay a bonus. Too slow and she stalls; too hot on
final and you bounce off the ice. Fuel, hull and time bonuses reward a
clean, quick sortie.

## Layout

- `game/` — the playable game (plain ES modules, canvas software 3D)
  - `src/world.js` fjord terrain, rings, villages · `src/plane.js` flight model
  - `src/render.js` sky, aurora, terrain, plane · `src/hud.js` lit gauges
  - `src/input.js`, `src/audio.js`, `src/config.js`, `src/main.js`
- `screenshots/` — real renders of the game (`?shot=cover|bank|cockpit|approach`)
- `main.ts` — hands `game/` + `screenshots/` + dossier to the grader
- `vendor/makefun-game.ts` — the kit library, unchanged

MIT licensed. Original art, names and code; no libraries.
