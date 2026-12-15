# Solo Hub

Electron launcher for multiplayer mini-games played by a small group of friends. `main/` is the app, `app/` is the launcher UI and the SDK, `relay/` is the room relay, `games/` is the game catalogue.

Everything under `games/` is live: every installed Solo Hub downloads `games/index.json` from the `main` branch and installs whatever changed. A push to `main` that adds or changes a game folder reaches players within minutes. Treat `main` as production.

## Adding or changing a game

Read `SOLO_SDK.md` first. It is the whole contract between a game and the hub.

1. Make `games/<id>/` with `game.json`, `index.html`, `game.js` and `thumb.svg`. `<id>` is lowercase letters, digits and dashes.
2. `index.html` is the three-line file from `SOLO_SDK.md`. No external scripts, fonts or network requests: games run offline inside a sandboxed frame.
3. `game.json` needs `name`, `description` (one line), `minPlayers`, `maxPlayers`, `controls`, `thumb`, `version` and `order` (lower shows first; new games use an `order` below the current lowest so they lead the list).
4. `thumb.svg` is 640 x 400, dark green background, the game's own art, and the title bottom left in the house style (see any existing thumb). The party picker crops the bottom strip, so nothing but the title goes there.
5. Follow the netcode pattern in `SOLO_SDK.md`: players move themselves, the host owns shared state, late joiners get a `sync`.
6. Check it:
   - `node test/smoke.mjs <id> 4` must report no errors and every client seeing 4 players.
   - `node test/smoke.mjs <id> 1` must not break either. A game that needs more players shows a line saying so.
   - Look at `test/shots/<id>-4.png`. All four views must show the same game state.
   - Add a scripted check to `test/logic.mjs` for the one rule that matters most (a goal counts on every client, a round ends for everyone, and so on).
7. Run `node scripts/build-index.mjs` and commit the game folder together with `games/index.json`.

## Games that open in their own window

A finished web game from somewhere else (its own menus, its own co-op) does not use the SDK. It gets `"window": true` in `game.json` and opens in its own window instead of the party frame. Only add one whose licence allows passing it on, keep its LICENSE in the folder, leave out any file its own notices say it does not own, and list what you changed in `games/<id>/SOLO_HUB.md`.

- `entry`: the page to open (default `index.html`). All paths in the game must be relative.
- `invite`: how the hub spots the game's own invite link so the party gets a Join button. Either `{ "param": "join" }` (the link is this page with that query parameter) or `{ "pattern": "<regex with one group>", "open": "index.html?join=$1" }`.
- `coop: "relay"`: the game reads `window.__SOLO_COOP_URL` for its co-op relay, served by `relay/server.mjs` at `/coop`. The relay also keeps Dead Ink's public games list: a host's `lobby` message says whether its room is listed, and `/coop?list=1` answers with the list (`test/relay-rooms.test.mjs`).
- `window.__SOLO_HUB` (hubs from 1.0.12): the player's hub friends inside the game. `friends()` resolves to `[{ code, name, online, status }]`, `onFriends(fn)` hears the list change, `invite(code, rel)` invites an online friend to a page of this game (`rel`, such as `index.html?join=ABCDE`) and resolves to whether it went out, `onInvite(fn)` hears `{ name, rel }` when a friend invites this player while the game is open. The friend's hub shows a Join button that opens the game at `rel`. The hub window does the talking (`app/hub.js`, `app/social.js`); `main/app-preload.cjs` and `main/main.js` only pass it on and check it (`test/ink-invite.mjs`).
- Leaderboards (hubs from 1.0.13, `window.__SOLO_HUB.version >= 2`): `score(board, seconds, detail)` gives a time under the player's account and `board(board)` resolves to `{ rows: [{ rank, name, v, at, d, you, friend }], you, with, accounts }` or null. A board is `"<the game's id>:<what>"` (lowercase letters, digits, dashes); a game can only use its own. The relay keeps each account's best (lowest) time per board in the social file (`relay/social.mjs`, messages `score` and `board`) and never gives out anyone's code. `test/relay-board.test.mjs` and `test/app-board.mjs` cover it.
- `nameKey` / `nameMax`: the localStorage key the game keeps the player's name in, so the hub fills it in.
- `site`: an `https://` address instead of files, for a game that is only played on its own official site.
- `credit`: one line naming the author and licence, shown on the card.

These are listed under `more` in `games/index.json`, which hubs older than 1.0.6 ignore. `test/apps.mjs` covers them; the SDK checks in step 6 do not apply.

## Changing Dead Ink

`games/dead-ink/` is a build. Its source, with this hub's changes, is in `mods/dead-ink/` (MIT, by Ehsan Sarshar). To change the game: edit the source there, run `mods/dead-ink/solo-build.sh`, run `npm test` in that folder (the game's own checks must all pass), run `node test/ink.mjs` in the hub (it plays the built game from the hub through the page's `?probe` hook) and, for anything sent between players, `node test/ink-pvp.mjs` (two hubs and a local relay; about five minutes), for the friends list and invites `node test/ink-invite.mjs`, for the second quest (the seals, Hell, the Devil, the ending) `node test/ink-hell.mjs`, open it from the hub once to see it, then bump `version` in `games/dead-ink/game.json`, add a line to `games/dead-ink/SOLO_HUB.md` and rebuild the index. The zombies' walking graph (`games/dead-ink/nav/compound.json`) is baked from the map: after changing anything solid (the compound, Hell in `zombies/hell.ts`, the city in `zombies/city.ts`), run `node scripts/check-player.mjs scripts/build-navgraph.ts` in `mods/dead-ink` and copy `public/nav/compound.json` to `games/dead-ink/nav/` before building, because the build takes its assets from `games/dead-ink` and would put the old graph back. Keep solid things thin (under a metre) and under ten metres tall: the bake takes ground inside a thick solid for ground. Co-op players must run the same build, so anything that changes what is sent between players needs everyone on the new version: it arrives by itself, but say so in the notes.

## ThaStreetsOfLondon

`games/tha-streets-of-london/` is a build, our own game. Its source is `mods/streets/`: a copy of Dead Ink's engine (MIT, by Ehsan Sarshar) that has gone its own way. Nothing there changes Dead Ink, and Dead Ink's fixes do not arrive there by themselves. `mods/streets/ROADMAP.md` says what the game is to become and what is done.

- It is live: Shay said on 11 December 2026 that everyone gets it. Work in progress is done on the `get-back` branch; `main` is moved up to it (a fast-forward) only when a version has passed its checks, because a push to `main` reaches every player within minutes.
- Everything in it is invented: the crews, the people, the places' names. No real person, crew, artist, brand or their likeness, sayings or story goes in. The players' own crew name and callouts are typed by them on the Crew page and kept on their own computer; the game writes none of them.
- No guns. Blades and fists.
- To change it: edit `mods/streets/src`, run `mods/streets/solo-build.sh` (it takes the game's assets from `games/tha-streets-of-london/`, so a new nav graph or picture goes there first), `npm test` in `mods/streets`, then from the hub `node test/streets.mjs` (the menu, the fighting, chapter one alone), `node test/streets-long.mjs` (a long blade's own moves) `node test/streets-coop.mjs` (a host and a guest) `node test/streets-roads.mjs` (The Roads: the lock-up, a sale, the visit, a guest) `node test/streets-bike.mjs` (the mopeds, alone and with a guest) `node test/streets-canal.mjs` (Canal Side and chapter two) and `node test/streets-heat.mjs` (the stove, the runner and the police). The whole set takes about fifty minutes on the test machine; never run two of the hub's tests at once. Bump `version` in its `game.json`, add a line to its `SOLO_HUB.md`, rebuild the index.
- It is one game (0.9.0): Play puts you on the roads, and a chapter opens when the crew's name (`nameLevel`) and house tier (`HOUSE` in `story/trade-rules.ts`) meet its `needs` in `story/rules.ts`; walking to its `start` begins it, and after its result the game goes back to the roads. There is no Story / Roads picker; don't bring one back.
- The Roads (the dealing loop) is `story/trade-rules.ts` (checked by `scripts/trade-checks.ts`) and `story/trade.ts`. Growing and cooking are game steps and timings only: never a real recipe or method. The police who come when the crew's heat is high are `Officers` in `story/people.ts`: on foot, unarmed, they only catch.
- The map is the engine's compound and Hell (unused here), the Dead End block (`zombies/city.ts`) and Canal Side east of it (`zombies/canal.ts`). After changing anything solid in either, bake the walking graph in `mods/streets` (`node scripts/check-player.mjs scripts/build-navgraph.ts`, about a minute) and copy `public/nav/compound.json` to `games/tha-streets-of-london/nav/` before building; `scripts/canal-checks.ts` checks the district is reachable and closed in. A new district must also be given to the player's collision world (`player.world.addObject`) and be inside `mapBounds` in `runtime.ts`, or players walk through it and are sent back from it.
- The mopeds are `story/bike-rules.ts` (checked by `scripts/bike-checks.ts`) and `story/bikes.ts`; the rider's body is carried by `PlayerBody.carry` and the keys come through `PlayerController.mount`. The estate's people are `story/people.ts`.
- The story's rules are `src/game/zombies/story/rules.ts` (checked by `scripts/story-checks.ts`); the chapters run in `story/story.ts`; the other side's look and every arm pose are in `story/goons.ts`; the first-person hands, stances and moves are in `src/game/weapons.ts` (`STANCES`).

## Runaway

`games/runaway/` is a build, our own game: first-person parkour (three.js, Vite). Single player, with races for up to four over the co-op relay (`coop: "relay"`; `mods/parkour/src/game/race.ts` is the whole protocol, `test/runaway-race.mjs` runs one between two hubs; it must never send a `lobby` message, which is Dead Ink's public list; racers must be on the same version; from 0.42.0 the same room plays tag, whose rules are `game/tag.ts` and whose test is `test/runaway-tag.mjs`, about six minutes and against the wall clock, so run it with nothing else running; from 0.48.0 tag is played in The Yard unless the host picks a place, and `YARD=1 node test/runaway-tag.mjs` plays it there) and a leaderboard through the hub (`mods/parkour/src/game/board.ts`: boards `runaway:run-<LAYOUT>` and `runaway:p<place>-<LAYOUT>`, so a layout change starts fresh boards). Its source is `mods/parkour/`; `mods/parkour/ROADMAP.md` says what it is to become and what is done.

- It is live: Shay said on 13 December 2026 to put it on the hub. Work in progress is done on the `parkour` branch; `main` is moved up to it only when a version has passed its checks.
- To change it: edit `mods/parkour/src`, `npm test` in `mods/parkour` (the movement, every place's route run by a bot, every surf map ridden by one, the endless city; about five minutes), run `mods/parkour/solo-build.sh`, then from the hub `node test/runaway.mjs` (its card opens it, it loads, the arms load, the runner runs) and `node test/runaway-surf.mjs` (the surf mode: a map ridden to its way out, kept, and the run still there after). Bump `version` in `games/runaway/game.json`, add a line to its `SOLO_HUB.md`, rebuild the index.
- Everything in it must be ours or free to pass on: the arms and knife are CC BY 4.0 (credited on the pause card and in `fps/CREDITS.txt`), textures and props CC0. No model, texture or animation taken from another game.
- Earning (from 0.37.0): almost everything worn, held or left behind is earned by playing. The rules are all in `mods/parkour/src/game/earn.ts` (points from what the game already keeps, levels from points, a level for each thing; checked by `scripts/earn-checks.ts`); `game/earned.ts` is what the pages ask. A thing a player had on when earning came in is theirs for good (`runaway-owned` on their computer). A new thing gets a level there, or it is free to everyone. Each place also has feats (through it without a fall, every diamond, every guard), worth points once each and kept in `runaway-feats`; the Unlocks page shows where a player's points come from and what every level opens. Nothing is sold and there is no way to buy a level.
- Jooka (from 0.37.0): the rarest thing to earn (level 20 and gold on all nine places). Shay's own character, a fictional one, not a real person (his word, 14 December 2026), made by him with Meshy (credited on the How to play page and in `fps/CREDITS.txt`; that credit must stay). His model is `public/runner/jooka/`: brought out of Shay's Blender as a copy, bound to the runner's 54 bones, and **the marks on his clothes that looked like real brands' were painted out of his picture: do not bring the original picture back in**. His hands are the runner's own, put on his bones when he is fetched (`handsFor` in `look/ped.ts`): the ones he was made with were a lump that the finger bones pulled into spikes. His crow is made in code (`look/crow.ts`). He is far faster (`JOOKA_GIFT` in `movement/tuning.ts`), so a run made as him counts for nothing but his own boards (`runaway:jrun-<LAYOUT>` and `runaway:jp<place>-<LAYOUT>`), and in a race he runs like everyone else. `scripts/jooka-checks.ts` (in `npm test`) runs every place from every checkpoint at his speed: a change to a place or to his gift must leave them all runnable.
- Smoothness (from 0.39.0; `mods/parkour/ROADMAP.md`, "Smoothness" and "Draw calls"): nothing in a place may be see-through in the way that bends what is behind it (`transmission`): it makes the renderer draw the whole place twice. Nothing is to be made when something happens in a run (a material, a mesh, a shader): make it once, show it and put it away, and have it drawn once in the first moments (`warm()` in `main.ts`, the `prime` of `look/diamonds.ts`). Many of one thing are one `InstancedMesh`. The test machine draws in software, so measure by counts (draw calls and triangles from `renderer.info`, shader links), never by its frame rate, and say so.
- One skin (from 0.40.0): `prefs.runner.skin` is the skin of the runner's body and of the first-person arms alike; the arms are lit by the place (`Viewmodel.light`), not by lamps of their own.
- Surf (from 0.41.0; `mods/parkour/ROADMAP.md`, "Surf"): a second way to play, the page opened with `?mode=surf` from the menu's Modes page. Its maps (`world/surf/maps.ts`, laid with `world/surf/line.ts`) are nothing but ramps; the stage is the run's own with a map for a place (`SURF` in `main.ts`), each map a run of its own. What only surf maps do to the movement is behind `Mover.surfing`, which is null on the run: a change there must leave `npm test`'s course and Jooka checks at the same times. The rules are `game/surf.ts` (names, pars, what is kept in `runaway-surf`, the ride of the day); boards are `runaway:surf<map>-<SURF_LAYOUT>`, so a change to a map's ramps bumps `SURF_LAYOUT`. After changing a map: `npx tsx scripts/surf-checks.ts` (a bot must ride it, and ride on from every ramp, with and without the rings; set the rings and the par from what it prints), then from the hub `node test/runaway-surf.mjs`. From 0.46.0 a room hosted from the surf page races a surf map (`Race.surf`; a guest on the other page is brought round by `onWrongWay`); `node test/runaway-surf-race.mjs` plays one between two hubs (open and shrink one game before the next, as it does: two at full size lost the test machine its graphics once).
- Challenges (from 0.43.0): three a day and one a week, the same for everyone; the rules are all in `mods/parkour/src/game/challenges.ts` (checked by `scripts/challenge-checks.ts`), the book is `runaway-challenges` on the player's computer. A new kind is a row in `DAILY` or `WEEKLY` there and either a total of `game/stats.ts` or a `happened()` call in `main.ts`; changing the tables changes what everyone has today (and a player still on the older version has the old ones until the hub updates them). No streaks, nothing sold, nothing lost by missing a day.
- Titles (from 0.44.0): `mods/parkour/src/game/titles.ts` (checked by `scripts/title-checks.ts`). Earned from what the game already knows, never bought; names are plain words of our own (no brand, show, game or real person). A title goes between players as its key in the runner's look, and `cleanLook` lets through only a key in `TITLES`: never show words another player's game sent.
- Emotes (from 0.47.0): `mods/parkour/src/look/emotes.ts` (checked by `scripts/emote-checks.ts`): turns of the runner's bones made in code, laid over its standing pose; no clip or file from anywhere. Before keeping a new one, look at it on the Runner page's stage from four sides. One is free, the rest take a level in `game/earn.ts`, never bought. An emote goes between players as its key in the runner's look, and `cleanLook` lets through only a key in `EMOTES`.
- The Yard (from 0.48.0; `mods/parkour/ROADMAP.md`, "The Yard"): `mods/parkour/src/world/arena/yard.ts`, an arena for tag, built only from what the places are built from. It is not one of the run's nine places and must stay unknown to them: it lives at index `YARD` in `main.ts`, which only `placeAt`, `meta` and `whereOf` know, and is made when a room first names it. After changing anything solid in it: `npx tsx scripts/arena-checks.ts` (nobody gets out of it, every spawn reaches every other) and the `YARD=1` tag test. Its wall leans in from nine metres so that it cannot be climbed; `inYard` puts back whoever leaves. An arena goes between players as a key (`RaceRules.arena`), and `cleanArena` lets through only a key in `ARENAS`.
- Graphics (from 0.41.0): four choices, kept in `parkour-graphics`: High, Fast, Fastest, Low-spec (three quarters of the window scaled up, no shadows, no bloom; for older PCs and MacBooks). `applyQuality()` in `main.ts` is the one place they are applied; the composer has a pixel ratio of its own, set there. A player who never chose is given Low-spec if the game is under 24 frames a second.
- The runner (from 0.29.0): the body was made for Shay by a friend; the clothes are Shay's own pieces brought in as plain models (`mods/parkour/scripts/blender-piece.py`), and **none of their textures are used or shipped** (they carried brands' marks): every piece is a plain colour the player changes and draws on. The moves are Shay's Mixamo clips baked into `public/runner/clips.bin` by `scripts/bake-clips.mjs`; the `.fbx` files are never committed or shipped. The hairs in his `Clothing\Hair` folder are all his own (he said so on 14 December 2026; the "no stealing" notice in one texture is his, put there against theft). Like the clothes they come in as plain models; their textures are not used unless he says to (the hairs built from flat cards need theirs to look like hair, and wait on that). The freemode skeleton `.yft` is an import tool only, never shipped.

## Games that are real Windows programs

A game with a `native` block in `game.json` is downloaded, checked and unpacked by the hub (`main/native.js`) into the player's data folder, then started as an ordinary program. The folder under `games/<id>/` holds only `game.json` and the thumb.

```json
"native": {
  "version": "2026.12.09",
  "win32": { "url": "https://github.com/YbwSolo/Solo-HUB/releases/download/<tag>/<file>.zip", "sha256": "<64 hex>", "size": 123456789, "exe": "game.exe" },
  "args": ["+name", "{name}"],
  "joinArgs": ["+connect", "127.0.0.1:{port}"],
  "hostArgs": ["-listen", "4"],
  "hostPort": 27500,
  "tunnel": "quakeworld",
  "keep": ["game/config.cfg"],
  "hostHelp": "One line telling the host how to open a co-op game."
}
```

- The package key is the platform (`win32`, `darwin`, `linux`) or the platform and chip (`darwin-arm64`), which wins when both are there. Zombies 2.0's Mac package is built by the `Zombies 2.0 for Mac` workflow from the NZ:Portable source; after it runs, copy the SHA256 and SIZE it prints into `games/zombies-2/game.json`.
- The package must be a zip attached to a release of this repo, marked as a pre-release so it never becomes the app's "latest" release. The hub refuses any other address, and refuses a download whose SHA-256 does not match.
- Only ship a program whose licence allows passing it on, and say where its source is in `credit`.
- `hostPort` is the UDP port the game's own server listens on. With it, a party member who hosts gets a Join button for the others, and their traffic is carried through the party connection, so nobody forwards ports. `{port}` in `joinArgs` is the local port a joining player connects to.
- `hostArgs` are added when the player starts the game while in a party, so the game opens ready to host.
- `tunnel` is `"quakeworld"` (one port for everyone, the default) or `"netquake"` (the server hands each player a new port; the tunnel follows it). Zombies 2.0 uses `"netquake"` on port 26000.
- `keep` lists files the game rewrites itself, such as its settings, so an update does not reset them.
- A game with both `native` and `site` gets a "Web version" button next to Install.
- Bump `native.version` to offer players an update. Their own files in the game folder are kept.
- These are listed under `native` in `games/index.json`, which hubs older than 1.0.7 ignore. `test/native.test.mjs` and `test/native.mjs` cover the installer and the tunnel with a stand-in game.

## What makes a game good here

- Playable within five seconds of loading, explained by one line of controls on screen.
- Fun with 2 players, better with 6. Rounds under two minutes, an instant rematch, a visible score.
- Something to be good at and something to laugh at.
- Original. No characters, names, logos, music or art from existing games, shows or brands.
- House look: near-black green background, neon green `#3dff8a` accents, player colours from `Solo.players`, Poppins.
- Small: plain canvas and the SDK, no libraries, well under 1 MB.

## Rules

- Do not change `main/`, `app/`, `relay/` or the workflows as part of adding a game.
- Bump `version` in a game's `game.json` when changing it.
- A new app version is released by bumping `version` in `package.json` and pushing to `main`. The Release workflow builds and publishes it.
- Windows updates itself through electron-updater. A Mac (hubs from 1.0.14) updates itself too, without an installer: the Release workflow uploads `Solo-Hub-<version>-mac.zip` and `mac-update.json` (its name, size and SHA-256) beside the dmg; `main/mac-update.js` fetches the zip, checks it against the manifest, unpacks it with `ditto` into the player's data folder, and on "Restart to update" a small shell script waits for the hub to close, swaps the `.app` where it stands and opens it (the old one is put back if the swap fails). The app is signed ad hoc, so this is not Squirrel. Where the app cannot be replaced (run from the disk image, moved aside by macOS, a folder the player may not write to) it offers the dmg as before. `test/mac-update.test.mjs` runs the pieces and the swap script without a Mac; nothing here has run on a real Mac until Shay updates one, so say so.
- `addons/zombies/coop.js` and `relay/src/bo1/` belong to another project and are fetched by `scripts/fetch-zombies.mjs`. Never commit them.
