# ThaStreetsOfLondon in Solo Hub

Our own game, built on the engine of Dead Ink (MIT, by Ehsan Sarshar; see LICENSE). Its source is `mods/streets/`,
a copy of `mods/dead-ink/` that has gone its own way: Dead Ink is not changed by anything here.
Build with `mods/streets/solo-build.sh`; the game's assets are kept here and taken from here by the build.

Everything in it is made up: the crews, the people, the estate. The players' own crew name and callouts are typed
by them on the Crew page and kept on their own computer.

- 0.1.0: the first build.
  - Its own game: its own card, logo and menu (dark, one column of bars), and it boots straight into the campaign. No zombies, no guns, no game picker.
  - The fighting (`src/game/zombies/story/`): what is in the hand decides the hold and the moves. A knife (short): a forehand, a backhand, a sweep; held, a thrust. A machete or a Reaper (long): carried up by the shoulder; a chop, a flat slash through everyone in front, a rising cut; held, an overhead in both hands. Fists (key 1; 2 brings the blade back): a jab, a cross, a hook; held, a haymaker; twice the heat, and a hook that lands leaves a younger open to a finisher. Right mouse guards (a blade turns more of a blow than forearms do); raised just as a blow comes in it is a parry, and F finishes whoever is reeling. Heat, boiling over, kill runs and a mark from S to D for each chapter.
  - The hands are hands: fingers closed round the grip, knuckles, a thumb over the top; closed on nothing they are fists.
  - The other side are invented (the Cinders): youngers with blades, bigger ones with bats that break a held guard, and a boss who cannot be finished until he reels.
  - Chapter one, Dead End: four fights through the estate, a cutscene at each end, the guide pointing the way; a cleared stage is saved.
  - The Crew page: a crew name and six callouts each, typed by the players, said by their characters on everyone's screen.
  - Blades: Reaper, Machete, Hunter, Knuckle Bowie and the engine's own, picked on the Blades page.
  - Co-op for up to four through the hub's relay, as Dead Ink's: the host runs the fight; cuts, parries, finishers, callouts and what is in a friend's hands all cross.
  - Checks: `mods/streets/scripts/story-checks.ts`; `test/streets.mjs`, `test/streets-long.mjs`, `test/streets-coop.mjs`.
- 0.2.0: its own look. It is night: a navy sky, tarmac, stock brick and slate (`render/ink.ts` `WASH`, `zombies/colour.ts`), lights on in some of the windows and a pool of orange under every street lamp (`zombies/city.ts`, drawn only: not solid, and not in the walking graph). Your arms in front of you are your character's: the sleeves of their top, their hands or their gloves.
- 0.3.0: The Roads. The menu offers Story or The Roads (the host's choice, kept). On the roads there is no cutscene: you start at your lock-up in the Dead End garage with £40. Pots (plant, water, wait, cut down), a packing bench, a stash, and a supplies board that sells more pots and two better strains. People round the estate ask for one to three bags; a sale is cash for the crew, and the crew's name grows with sales and puts the price up. After every six sales the Cinders come for a cut: nobody buys while they stand, and seeing them off pays. One crew and one pot of cash in co-op: a guest's planting, packing and selling go through the host, so everyone must be on this version. The lock-up is kept between games on the host's computer (`streets-trade`). Growing is a game step and a timer, nothing more. Six natural skin tones on the Character page. Rules: `story/trade-rules.ts` (`scripts/trade-checks.ts`); scene: `story/trade.ts`; check: `test/streets-roads.mjs`.
