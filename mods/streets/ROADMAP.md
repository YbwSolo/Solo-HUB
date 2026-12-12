# ThaStreetsOfLondon: what it is to become

Shay's own game for him and his friends: London, a crew, blades and fists, and a life on the roads. Written down
here so whoever picks the work up knows what was asked for and where it stands.

## What Shay asked for (11 December 2026)

- A game of its own, completely separate from Dead Ink, called ThaStreetsOfLondon. Dead Ink stays exactly as it is.
- London, gang-based, for him and his friends. Invented names and crews; their own slang goes in through the Crew
  page (they type it), never written by the game.
- No guns. Knives (zombie-style, hunting knives, machetes) and fist fighting. Brutal, and addictive.
- Authentic-feeling blade work: different swings for different blades, bigger blades held and swung differently.
- Hands that look like hands and hold the knife properly.
- A campaign with cutscenes.
- A dealing loop in the manner of Schedule I: grow or cook it first, then sell it to customers ("nittys"),
  with the money going back into the operation.
- Immersive: buildings with interiors, NPCs, a map that feels like London and nothing like Dead Ink.
- Mopeds and motorbikes to ride: wheelies, tricks, drifts, tyre spin.
- Characters with more detail than Dead Ink's, and real UK clothing (tracksuits, puffers, balaclavas, hoods up).
- A clean main menu. His own logo (in `games/tha-streets-of-london/art/logo.png`) is the title.

## Decided by him

- Everyone gets it (11 December, 23:37): it is on `main` from 0.2.0. Work goes on the `get-back` branch and
  `main` is fast-forwarded to it when a version has passed its checks.
- He asked for the work to carry on through the night of 11 to 12 December, in scheduled stretches.

## Done (0.1.0)

- Split out of Dead Ink into `mods/streets` and `games/tha-streets-of-london`; own card, logo, dark menu.
- Three move sets by what is in the hand (knife, long blade, fists), each with its own hold; guard, parry,
  finisher, heat, marks.
- Hands with fingers.
- Chapter one (Dead End) with cutscenes, the Cinders, the boss Kettle; saved progress.
- Crew page (name and callouts); four new blades.
- Co-op through the host.
- 0.2.0: night-time London palette, lit windows, lamp light, arms in your character's colours. (Rain, a moon,
  shop signs lit, and darker interiors are still to do under "its own look".)
- 0.3.0: The Roads, the dealing loop's first version. The menu offers Story or The Roads. A lock-up in the Dead
  End garage with pots (plant, water, wait, cut down), a packing bench, a stash and a supplies board (more pots,
  two better strains); people round the estate who ask for one to three bags; cash; a name that grows with
  sales and puts the price up; after every six sales the Cinders come for a cut and seeing them off pays. One
  crew, one pot of cash, in co-op through the host. Kept between games. Rules in `story/trade-rules.ts`
  (`scripts/trade-checks.ts`), the scene in `story/trade.ts`, the hub's check `test/streets-roads.mjs`.
  Six natural skin tones added to the Character page; the customers use them.
- 0.4.0: people. Everybody has a face (eyes and brows on the head, `cosmetics/character.ts`). New clothes: a
  puffer, a tracksuit top and bottoms (a stripe down the leg), a hood worn up, a balaclava. A player who has
  not dressed themselves is a person in a black hoodie, grey bottoms and white trainers (`STREET_LOOK`), so the
  hands in front of you are hands. The Cinders are people in their colours, hooded and masked. Six people of
  the estate walk between its corners on the walking graph, stand about, and run from anybody with a blade out
  for someone (`story/people.ts`; each screen walks its own, they are not sent between players).

## Next, in this order

1. **Its own look.** Night-time London instead of white paper: a dark sky, brick, tarmac, lit windows, sodium
   street lamps, rain if it is cheap. This is what will make it stop looking like Dead Ink.
2. **The dealing loop, first version.** A lock-up that is yours: grow pots (plant, wait, harvest), a packing
   bench, product you carry; customers who stand about the estate and ask (a marker and a price), paid in cash;
   cash spent on more pots, better seed, blades. (Done in 0.3.0, all but spending on blades.) Then cooking as
   the second product, with a small timing game. Then heat from the police, and dealers you take on to sell
   for you. Growing and cooking stay game steps and timings: never a real method.
   (Schedule I's own shape, for reference: manual steps with small minigames, set a price, find customers, then
   properties and hired workers and dealers to automate it.)
3. **People.** Civilians who walk about and react (done in 0.4.0); customers with a regular spot; the other
   side holding corners; people who talk.
4. **Interiors.** The lock-up, a flat, the corner shop: doors you walk through, rooms with things in them.
5. **A bigger map.** Longer London streets joining several estates, so there is somewhere to ride.
6. **Mopeds and bikes.** Riding, wheelies, drifts, tyre spin. The plan (`story/bikes.ts`, next up):
   - A moped built from simple shapes with drawn edges; a few parked round the estate; F gets on and off.
   - Its own ground movement: speed, heading, steer; W throttle, S brake, A/D steer; Shift pulls a wheelie (a
     balance angle: too far and you are off); Space is the back brake (the rear slides: a drift); brake and
     throttle together at a standstill is a burnout (smoke, and steering turns it into a doughnut).
   - Collision by the player's own capsule (`world.fits`, `world.floor`): slide along walls, a hard hit throws
     you off. The player's body is carried by the bike (`body.teleport`).
   - First person over the handlebars to begin with (the view tips back in a wheelie and leans in a turn);
     friends see the moped under you (its heading, pitch and lean ride along in the player's own state).
   - Style: wheelie distance and drift time shown and kept as bests. No guns from the saddle, ever.
7. **Characters and clothes.** A fuller figure and UK clothing.
8. **More campaign.** Chapter two (Twice, canal side) onward; more kinds of enemy; a harder second run.

## Rules that do not change

- Invented people only. No real artists, crews, feuds, incidents, likenesses or catchphrases written by the game.
- No real-world how-to: growing and cooking are game steps and timings, never a real recipe or method.
- No guns.
- Check everything that crosses between players with `test/streets-coop.mjs`.
