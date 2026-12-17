# Tattoo Career Simulator

Shay's idea (17 December 2026): a relaxing, immersive career game. You start as a new tattoo artist in a small shop and work your way up to one of the best: better machines, a better shop, harder and better-paid pieces. Mostly solo. Never hard, never annoying: it should feel nice to do.

## What the research says makes this kind of game feel good

- Instant, visible results from every action (PowerWash Simulator's whole appeal is watching the dirt go).
- No pressure: no timers on the core job, no fail screens. Challenge is optional.
- A helper that shows what is left (PowerWash's highlight key) instead of punishing misses.
- Quiet sound design: the tool's hum, small satisfying sounds when something is done.
- The other tattoo games are shallow ("rub your finger round the screen"). The one that stands out hands you the machine itself. We go further: the whole ritual, done by hand, but forgiving.

## The ritual (one client)

1. Client walks in, picks or brings a design, sits or lies down.
2. Set up: gloves on, machine wrapped, new sealed needle cartridge, ink caps filled.
3. Clean the skin, place the transfer paper, spray, press, peel: the purple stencil stays.
4. Lining: dip the needle in black, trace the stencil. Steady-hand assist and a soft pull towards the line; a key to light up any lines still missed.
5. Shading and colour: rinse, dip in a colour, shade with a soft brush.
6. Wipe, wrap, aftercare talk. Tip by quality, cleanliness, care.
7. Clean down: needle in the sharps bin, wipe the station, bin the gloves.

Hygiene matters: some clients carry a blood-borne illness (you never know who). Re-use a needle or skip the clean and the next client can catch it; days later they sue. Fines, reputation, a letter on the door.

## Career

Days, money, reputation, a rating per piece. Upgrades: machines (steadier line, bigger ink load, quieter), needles, inks, chair, lights, decor, a second booth, staff later. Harder designs pay more. The shop grows into the second unit next door.

## Screens

- Loading: a short cutscene: rain at night down the street to the shop, the sign flickers on.
- Main menu: the shop itself in 3D; the things on the counter are the menu.
- Character creator: mould the face (sliders and pushing the face with a brush), hair, brows, beard, skin, clothes.

## What is ours

Everything in it must be ours or free to pass on. Shay's own: the shop layout (johanni_florafauna, his), the chairs and table, his Mixamo moves. The people are MakeHuman's (CC0) through MPFB 2: `scripts/people/README.md` says how they are made; the Meshy peds were dropped because their hands and arms bent badly. Textures named TS_* and EXT_* were made for this. BlenderKit and Poly Haven models are listed in public/CREDITS.txt. The ink bottle, pump bottle, cream jar and tattoo gun: confirm with Shay before release (the gun's mesh is named VictorPortugal_Arte; the chairs' and table's mesh and material names look like GTA's tattoo props).

## Done (17 December 2026, the first night)

- People: two MakeHuman bodies with a fitted Mixamo-named rig, 35 face controls as shape keys (two keys each) and four expressions, ten hairs, twelve brows, twelve outfits and six pairs of shoes fitted to each body and following the face. Beards, stubble, buzz cuts and fades are painted on the skin in the shader (`look/ped.ts`), never shells. Skin under a fitted outfit is not drawn, so it cannot poke through. Old Meshy peds and procedural clothes stay as a fallback (outfit `none`).
- The client lies flat on the bed; the working area (arm board, stool, tray, lamp, camera) moves to where each client's arm rests (`Session.fitBooth`); sleeves are pushed up past the elbow on the arm being worked on.
- Intro (real time, skippable) over a procedural street of flats and shops; menu on a table in the shop; career days, the laptop, letters, portfolio; the character creator with sliders and a sculpt brush.
- Hub: `games/tattoo-career-simulator` (a window game), `test/tattoo.mjs`. Still only on the `tattoo` branch.

## Next

- The interior: replace the remaining GTA meshes (ducts, lockers, panels, TVs, drawer kit, toilets) with our own, then re-export shop.glb.
- Gloves on the artist's hands; the needle tip on the model; ink drips, a spray mist, the paper curling as it peels; the client winces.
- A rolled cuff where a sleeve is pushed up.
- The female outfits' marks: check the female_casualsuit textures for printed logos as the male tees had.
