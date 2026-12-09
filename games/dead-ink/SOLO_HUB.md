# Dead Ink in Solo Hub

This folder is a production build of Dead Ink by Ehsan Sarshar (MIT licence, see LICENSE), built from the source in `mods/dead-ink/` in this repo. Changes from the original:

- `src/game/shared/coop.ts`: the co-op relay address can be supplied by the hub (`__SOLO_COOP_URL`), so co-op uses the Solo Hub relay.
- Leaning (X and C in zombies mode): `src/player/controller.ts` moves the eye sideways, stopped by walls, so you can peek and shoot round a corner.
- Camera feel: `src/game/view-feel.ts` adds the roll of a lean, a stride bob, a tilt when strafing and a dip on landing. It is drawn only and never moves the aim; it is off with reduced motion, except the lean roll.
- Inspect on demand (B): `inspect()` in `src/game/weapons.ts` plays the existing inspect animation for any gun.
- Armory turntable: `src/game/zombies/cosmetics/preview.ts` draws the real in-game gun or knife live in the Armory. Drag to turn it, wheel to zoom, point at any camo, charm or knife to try it on, owned or not.
- Attachments: `src/game/zombies/cosmetics/attachments.ts` adds a red dot sight, suppressor, foregrip, laser and extended magazine, fitted per gun in a new Armory tab and placed along the gun with a slider. They change handling (aim-in speed, recoil, shot noise and flash, magazine size and reload time) through `setFittings` in `src/game/loot.ts`, are free, and are saved apart from the cosmetics profile. `scripts/attachment-checks.ts` covers them.
- More attachments, one to a slot (1.4.0): holo sight (a little zoom), 4x scope (twice the zoom, slower to aim in), muzzle brake (less recoil, bigger flash), angled grip (faster aim), drum magazine (twice the rounds, slower reload and aim; it takes the place of the gun's own magazine). Sight, muzzle, grip, side rail and magazine each hold one part, so fitting a second sight swaps the first. Sight zoom is `sightZoom` in `src/game/weapons.ts`, applied to the view in `src/game/zombies/runtime.ts`. Handling only; nothing new is sent between co-op players.
