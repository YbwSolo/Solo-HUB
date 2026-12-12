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
- 0.5.0: mopeds. Every player has one, standing by the lock-up when a game starts (Story or The Roads). F gets
  on and off. W throttle, S brake (held: backs up), A/D steer; Shift with the throttle lifts the front wheel
  and too long sends you over the back; Space is the back brake and at speed the back slides out; brake and
  throttle from a standstill is a burnout, and the bars make it a doughnut. Walls take the speed off, and hit
  hard they throw you. First person over the handlebars; the view goes round with the moped. Wheelie metres,
  slide seconds and doughnuts are called out and the bests kept. Friends see your moped where it is, ridden or
  standing (it rides along in your own state, `bk`). Sales can be made from the saddle; the lock-up's jobs
  cannot. Rules: `story/bike-rules.ts` (`scripts/bike-checks.ts`); scene and sound: `story/bikes.ts`; the
  engine's hooks: `PlayerBody.carry` and `PlayerController.mount`; the hub's check: `test/streets-bike.mjs`.
- 0.6.0: Canal Side (`zombies/canal.ts`), the district east of Dead End, out through a gap in its east side.
  The High Road: 236 m of shops with lit signs (every name made up) under a railway viaduct, a bus at its stop,
  cars at the kerb. Behind the south side the canal, with railings you can see through and cannot get over, a
  towpath reached by two alleys and the viaduct's arch, and a road bridge at the far end to the wharf: a yard
  of containers and the warehouse with the counting office in its corner. It is in the walking graph (baked
  with the district; `scripts/canal-checks.ts` proves it is reachable and closed in). Chapter two, "Canal
  Side": the parade, the arches, the towpath, and Twice on the wharf. The menu lists the chapters; one opens
  when the one before is finished, and finishing a chapter moves Play on to the next. The Roads: six more
  corners for customers out there, which pay 1.35 times as much; eleven people about, across both districts.
  The hub's check: `test/streets-canal.mjs`.
- 0.7.0: more to The Roads. A stove from the supplies board (£300): F at it starts a batch of Blue Sherbet (a
  made-up thing), which is a needle to hold in a moving band for eight seconds and nothing else; the better
  the hold the more a bag is worth (£38 to £92), six bags to pack like anything else. A runner from the board
  (£250): every 22 seconds he sells two bags out of the stash by himself and keeps 30%. Heat: every bag sold
  adds to it (more out on the High Road, little through the runner), it cools after a few seconds of quiet,
  and at 60 two officers on foot set out from a corner near where the last sale was. They carry nothing and
  hurt nobody: a player they reach with bags on them loses the bags and a quarter of the crew's cash (up to
  £150) and is put back at the lock-up; with nothing on them they are let go and the heat drops; a moped at
  speed is not caught; left behind for twelve seconds they give up. The host walks them; guests are told where
  they are. Rules in `story/trade-rules.ts` (`scripts/trade-checks.ts`), the officers in `story/people.ts`,
  the hub's check `test/streets-heat.mjs`.
- 0.8.0: it rains, under a moon (`story/weather.ts`: drawn only, each screen its own, not under a roof;
  `localStorage['streets-rain'] = '0'` turns the rain off). H shows you from behind (the engine's own
  over-the-shoulder view): on the moped you are seen in the saddle with your hands on the bars, and so are
  friends on theirs. Riding into one of the other side at speed is a blow that makes him reel and takes nearly
  half the moped's speed (not the estate's people, not the police). Faster to draw: the lit panes, the signs'
  boards, the pools of light and the glints on the canal are one mesh a material instead of one each, and the
  lamps, bins, bollards, benches and crates of Canal Side are one drawing a kind (the walking graph was baked
  again for it; nothing solid moved).

## Done (0.9.0): one game with a purpose

Shay, 12 December 2026: story mode was only stabbing and The Roads was a separate game; he wants one game whose
end goal is to make money, build the house up, take out the opps and get the get back, with the selling and the
fighting mixed (customers who try to rob you). So:

- No picker. Play puts you on the roads; the opening words (first play only) say what the game is for. A panel
  says what the next chapter needs.
- Chapters are earned: a name on the estate (sales) and the house tier. Chapter one wants a name of level 1,
  chapter two level 2 and the place done up, chapter three (The Get Back, new: Auntie) level 3 and a proper
  set-up. Walking to a chapter's start begins it; after its result the game goes back to the roads.
- The house: The Lock-Up, Done Up, Proper Set-Up, The Castle. Each step holds more pots and softens a fall; the
  stove wants it done up and the runner a proper set-up.
- Some customers are robbers: more likely for a big order, out on the road and once the name is known (never past
  a quarter). Drop one and get your bags back and a bit of his money.
- Dropped: you wake up at your place with your pockets empty and a bill. The chapter stays where it was.
- Shay's own song, Little Dav - Wartime, is the menu music, quiet (his, with permission, 12 December).
- Menu pages, the HUD and the minimap are dark; the Character page has new cuts (gilet, bomber, windbreaker,
  football top, cargos, joggers, backwards cap, trapper, snood, crossbody bag, three chains) and the preview holds
  a blade, not a gun.
- Every weapon has a five-cut chain (the knife adds a reverse-grip stab and a gut rip, a long blade a back-spin
  and a two-handed drive, fists an uppercut and a body shot) and a running attack (click at a sprint).
- The moped's F works (it got on and straight off in the same press).

## Done (0.10.0): insides, things to do in them, and the look

Shay, 12 December 2026: keep on the story, upgrade the UI everywhere, make it a fun UK game, and above all
interiors: so many buildings had none.

- Interiors (`zombies/interiors.ts`): a room builder that merges a district's rooms into a few draws, and kits for a
  chicken shop, barbers, off-licence, launderette, caff, bookies, snooker hall, pub, pharmacy, phone shop, minicab
  office, nail bar, greengrocer, gym, a plain shop, a council flat and a block lobby. The High Road's north side
  (19 shops), Dead End's corner shop, and Wexley House (a lobby and two flats) on Dead End's north terrace.
- The counters: food, first aid, an energy drink, a burner phone, a wash for heat, cabs, a trim, Old Ray.
- Side jobs (`story/jobs.ts`): seven, from the people in the shops; fights and timed runs; once each.
- The look: the menu's own night backdrop and rain (`story/skyline.ts`), a crew card, dark pages, a health bar,
  a sign naming where you are. The engine's compound and Dead Ink's zombie-mode things are not drawn any more.

## Next, in this order

1. **Its own look.** Night-time London instead of white paper: a dark sky, brick, tarmac, lit windows, sodium
   street lamps, rain if it is cheap. This is what will make it stop looking like Dead Ink.
   (Night in 0.2.0, lit signs in 0.6.0, rain and a moon in 0.8.0. Still to do: wet-road shine, darker interiors.)
2. **The dealing loop, first version.** A lock-up that is yours: grow pots (plant, wait, harvest), a packing
   bench, product you carry; customers who stand about the estate and ask (a marker and a price), paid in cash;
   cash spent on more pots, better seed, blades. (Done in 0.3.0, all but spending on blades.) Cooking as the
   second product with a small timing game, heat from the police and a runner who sells for you are in 0.7.0.
   Still to do: its own customers for each product, more than one runner, a second lock-up to buy, the police
   in a car. Growing and cooking stay game steps and timings: never a real method.
   (Schedule I's own shape, for reference: manual steps with small minigames, set a price, find customers, then
   properties and hired workers and dealers to automate it.)
3. **People.** Civilians who walk about and react (done in 0.4.0); customers with a regular spot; the other
   side holding corners; people who talk.
4. **Interiors.** The lock-up, a flat, the corner shop: doors you walk through, rooms with things in them.
   (The warehouse in 0.6.0; the High Road's north side, the corner shop, a lobby and two flats in 0.10.0. Still to do:
   the south side's shops, upstairs, the lock-up as a room of its own, the other side's hideouts.)
5. **A bigger map.** Longer London streets joining several estates, so there is somewhere to ride. (Canal Side,
   0.6.0. Next: Larkspur Tower for chapter three, a footbridge over the canal, a second estate to the north.)
6. **Mopeds and bikes.** Riding, wheelies, slides, burnouts: done in 0.5.0; seen from behind and ramming in
   0.8.0. Still to do: the camera further back when riding; a passenger; tyre marks; a proper engine sound;
   more than one kind of bike.
7. **Characters and clothes.** A fuller figure and UK clothing. (More cuts in 0.9.0.)
9. **Multiplayer like GTA** (Shay, "down the line"): a shared world friends drop into, each with their own crew's
   place and money, that keeps going between sessions.
8. **More campaign.** Chapter two is in (0.6.0), chapter three in 0.9.0 (Auntie, on the wharf for now; Larkspur Tower later). More kinds of
   enemy; a boss look of his own for each chapter; a harder second run.

## Rules that do not change

- Invented people only. No real artists, crews, feuds, incidents, likenesses or catchphrases written by the game.
- No real-world how-to: growing and cooking are game steps and timings, never a real recipe or method.
- No guns.
- Check everything that crosses between players with `test/streets-coop.mjs`.
