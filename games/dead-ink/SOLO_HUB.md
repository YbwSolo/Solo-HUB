# Dead Ink in Solo Hub

This folder is a production build of Dead Ink by Ehsan Sarshar (MIT licence, see LICENSE), built from the source in `mods/dead-ink/` in this repo. Changes from the original:

- `src/game/shared/coop.ts`: the co-op relay address can be supplied by the hub (`__SOLO_COOP_URL`), so co-op uses the Solo Hub relay.
- Leaning (X and C in zombies mode): `src/player/controller.ts` moves the eye sideways, stopped by walls, so you can peek and shoot round a corner.
- Camera feel: `src/game/view-feel.ts` adds the roll of a lean, a stride bob, a tilt when strafing and a dip on landing. It is drawn only and never moves the aim; it is off with reduced motion, except the lean roll.
- Inspect on demand (B): `inspect()` in `src/game/weapons.ts` plays the existing inspect animation for any gun.
- Armory turntable: `src/game/zombies/cosmetics/preview.ts` draws the real in-game gun or knife live in the Armory. Drag to turn it, wheel to zoom, point at any camo, charm or knife to try it on, owned or not.
