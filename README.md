# Solo Hub

A games launcher for me and my friends. Install it, start a party, send the code, play. It comes with a handful of multiplayer games, it can run Zombies Co-op, and anyone can make their own games for it.

**[Download Solo Hub for Windows](https://github.com/YbwSolo/Solo-HUB/releases/latest)** and run `Solo-Hub-Setup`. Windows will warn about an unknown publisher the first time: click **More info**, then **Run anyway**.

**On a Mac**, download `Solo-Hub-<version>-mac.dmg` from the same page, open it and drag Solo Hub into Applications. The first time you open it, macOS says it cannot check the app: open **System Settings**, go to **Privacy & Security**, scroll down and press **Open Anyway**. The Mac version has every party game, Dead Ink, Der Koloss, Hypersomnia and the web version of Zombies 2.0. Zombies 2.0 installs as a full game on Apple silicon Macs. It asks you to download new versions of the app instead of updating itself.

After that it keeps itself up to date. New games show up on their own, and new versions of the app download in the background and ask you to restart.

## Playing

1. Open **Settings** and set your name.
2. One of you opens **Party** and presses **Create party**, then **Copy invite**.
3. Everyone else pastes the invite into **Party** and presses **Join**. Up to 8 players.
4. The host picks a game and presses **Start game**. It opens for everybody.

Esc opens the menu in a game. F11 is full screen.

## Friends

Open **Friends**, copy your friend code and send it to someone. Once they add you and you accept, you can message each other and press **Invite** to pull them straight into your party. Messages sent while someone is offline arrive the next time they open Solo Hub. Friends needs the relay from the section below running on a server.

## Zombies

Press **Install all maps** on the Zombies Co-op card once. It downloads every map (about 3.3 GB, 10 GB on disk) so nothing loads in while you play. You can close it and carry on later.

In a party, the first person to press **Play** on Zombies hosts and everyone else gets a **Join** button. Without a party, host from the Co-op card in the corner of the zombies window, copy the link, and friends paste it into **Join with a link**. Up to 4 players.

Picking **MULTIPLAYER** on the game's own setup screen does the same thing: it hosts a co-op room through the hub. The panel in the top right of the zombies window shows the room and who is in it. Pausing pauses everyone.

Zombies runs in its own window with its frame rate uncapped. You can turn that off in Settings.

## What is in it

| Game | Players | What it is |
| --- | --- | --- |
| Sumo Ring | 2 to 8 | Shove everyone off a shrinking ring. First to five rounds. |
| Quick Draw | 2 to 8 | One draws a secret word, the rest race to guess it. |
| Blast Zone | 1 to 8 | Bombs, crates and power-ups. Last one standing wins the round. |
| Turbo Ball | 1 to 8 | Car football. First team to five. |
| Gun Yard | 1 to 8 | Top-down deathmatch. First to 15 kills. |
| Zombies Co-op | 1 to 4 | Black Ops 1 Zombies in its own window, with co-op. |
| Dead Ink | 1 to 4 | Round-based zombies drawn in ink. Opens in its own window, co-op over the hub relay. |
| Der Koloss | 1 to 4 | Round-based zombies in a factory. Opens in its own window, co-op by lobby code. |
| Hypersomnia | 1 to 8 | Top-down team shooter. Opens the official game in its own window. |
| Zombies 2.0 | 1 to 4 | Nazi Zombies: Portable. Opens the official web version in its own window. |
| Tag | 2 to 8 | Someone is it. Do not be it. |
| Four in a Row | 2 to 8 | Winner stays on. |

## Making a game

Open **Create**, type a name, pick a starting point and press **Create game**. You get a folder with a working multiplayer game in it. Change the files in any editor and the game reloads when you save. **Test with 2 players** opens a second window so you can try it on one PC.

When you start your game in a party, everyone in the party receives it automatically.

Everything a game can do is in [SOLO_SDK.md](SOLO_SDK.md).

Games in the `games` folder of this repo are sent to every Solo Hub. Add a folder there, push, and it appears in everyone's hub a few minutes later.

## Playing over the internet

Solo Hub needs a relay to pass messages between players. It runs free on Cloudflare.

1. Install [Node.js](https://nodejs.org) and make a free [Cloudflare](https://dash.cloudflare.com/sign-up) account.
2. Download this repo and double click `relay/Deploy relay.bat`. A browser opens, press **Allow**.
3. Copy the `https://solo-hub-relay.....workers.dev` address it prints.
4. Put it in `hub.json` in this repo as `"relay"` and push. Every hub picks it up.

### Or run the relay on your own server

The same relay runs on any VPS with [Node.js](https://nodejs.org) 20 or newer. Download this repo onto the server, then:

- **Windows server:** double click `relay/Start relay on this server.bat` to run it in a window. To keep it running for good, double click `relay/Keep relay always on.bat` instead: it sets the relay up as a scheduled task that starts with Windows, runs with nobody logged in, restarts if it stops, and updates itself. It writes to `relay/relay.log`. `relay/Stop always-on relay.bat` undoes it.
- **Linux server:**
  ```
  cd relay
  npm install --omit=dev
  node ../scripts/fetch-zombies.mjs relay
  PORT=8080 node server.mjs
  ```
  Keep it running with `pm2 start server.mjs --name solo-relay` or a systemd service.

Open the port (8080 unless you set `PORT`) in the server's firewall. Then put `"relay": "YOUR.SERVER.IP:8080"` in `hub.json` and push.

That covers parties, friends and zombies. Zombies reaches the relay through a small forwarder inside Solo Hub, so a bare IP address is fine.

The Windows start script checks this repo for a newer relay every time it starts, so closing the relay window and opening it again updates it.

Without a relay you can still play on the same network: **Create party** hosts it on your PC and the invite carries your address. That also works over Tailscale or any other VPN.

## Working on the app

```
npm install
npm run zombies      get the zombies co-op add-on
npm start            run the app
npm test             relay and game checks
npm run bench        open http://127.0.0.1:7900/?game=blast-zone&n=4 to watch a game with 4 fake players
npm run dist         build the Windows installer into dist/
```

To ship a new version of the app, change `version` in `package.json` and push to `main`. GitHub builds the installer, publishes it as a release, and every hub updates itself.

## Credits

Dead Ink is by Ehsan Sarshar (MIT). Der Koloss Community Edition is by Vesper (MIT code; see `games/der-koloss/NOTICE.md` for its assets, one of which is left out here). Hypersomnia is by Team Hypersomnia (AGPL-3.0) and is played on its own site, not copied into this repo. Each game folder has a `SOLO_HUB.md` listing what was changed. Zombies 2.0 is [Nazi Zombies: Portable](https://github.com/nzp-team/nzportable) by the NZ:P Team (GPL-2.0, assets CC BY-SA 4.0), played from its own site; the card picture is one of its loading screens.

Zombies Co-op uses the [BO1 Zombies Co-op](https://github.com/AllanLotta/bo1-zombies-coop) add-on by AllanLotta on top of [vel.gg](https://vel.gg/bsz) by MisaDev4. Solo Hub downloads the add-on from its own repo and is not affiliated with either project, or with Activision or Treyarch.
