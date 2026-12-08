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
- `addons/zombies/coop.js` and `relay/src/bo1/` belong to another project and are fetched by `scripts/fetch-zombies.mjs`. Never commit them.
