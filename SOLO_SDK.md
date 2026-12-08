# Making a game for Solo Hub

A Solo Hub game is a folder with three files. Solo Hub loads `index.html` for every player in the party and connects them to each other. You never touch sockets, rooms or servers.

```
my-game/
  game.json     name, description, player counts, thumbnail
  index.html    loads the Solo SDK, then your game
  game.js       the game
  thumb.svg     cover picture, 640 x 400 (svg, png or jpg)
```

`index.html` is always this:

```html
<!doctype html>
<html><head><meta charset="utf-8"><title>My game</title><script src="/__solo/solo.js"></script></head>
<body><script src="game.js"></script></body></html>
```

`game.json`:

```json
{
  "name": "My game",
  "description": "One line that sells it.",
  "minPlayers": 2,
  "maxPlayers": 8,
  "controls": "WASD to move, Space to jump",
  "thumb": "thumb.svg",
  "version": "1.0.0"
}
```

## Players

```js
Solo.ready(() => { ... })   // runs once you are connected. Start your game here.
Solo.me                     // { id, name, color }
Solo.players                // everyone whose game has loaded: [{ id, name, color, isHost, isMe }]
Solo.player(id)             // look one up, or null
Solo.isHost                 // true for exactly one player
Solo.onJoin((player) => {}) // somebody's game finished loading (also fires for late joiners)
Solo.onLeave((player) => {})
```

`id` is a number from 1 to 8 and stays the same for the whole party.

## Messages

Everything is JSON. Keep messages small and send positions about 15 times a second, not every frame.

```js
Solo.send("move", { x, y })          // to everyone else
Solo.send("secret", data, playerId)  // to one player
Solo.emit("score", data)             // to everyone, and your own handler runs too
Solo.toHost("shoot", data)           // to the host (runs straight away if you are the host)

Solo.on("move", (data, from) => {})  // from is the sender's id
```

## The pattern that works

1. **Each player moves themself** and sends their position. It feels instant and nobody rubber-bands.
2. **The host owns everything shared**: the ball, the score, whose turn it is, when the round ends. Other players ask with `Solo.toHost(...)`, the host decides and announces it with `Solo.emit(...)`.
3. **Handle late joiners.** In `Solo.onJoin`, the host sends the current state to that player with `Solo.send("sync", state, player.id)`.
4. If the host leaves, Solo Hub ends the game and takes everyone back to the lobby, so you do not need to handle that.

The host is also a player. Write the rules once as `Solo.on(...)` handlers and use `emit` / `toHost` so the same code runs for everybody.

## Drawing and input

```js
const ctx = Solo.canvas(1280, 720)  // a canvas that always fits the window. Draw in 1280 x 720.
Solo.loop((dt, time) => {})         // every frame. dt is seconds since the last one.
Solo.begin()                        // call first in each frame: clears and resets the canvas
Solo.every(15, () => {})            // 15 times a second, keeps running when the window is in the background

Solo.axis()        // { x, y } from WASD, arrows or a controller stick
Solo.keys          // Solo.keys.Space, Solo.keys.KeyE ... true while held
Solo.mouse         // { x, y, down } in canvas coordinates
```

Use `Solo.every` for anything the host must keep doing (timers, physics the host owns). `Solo.loop` is for drawing and your own movement.

Esc opens the Solo Hub menu. Do not use it in your game.

## Extras

```js
Solo.banner("Round 2", "Get ready", 1500)  // big text in the middle for 1.5 seconds
Solo.sfx("pick")   // click, shoot, hit, boom, pick, kick, goal, win, lose, tick
Solo.rng(seed)     // a random function everyone can share: same seed, same numbers
Solo.lerp(a, b, t) // glide other players towards their latest position
Solo.clamp(v, min, max)
```

Pictures and sounds of your own go in the game folder and load with normal relative paths (`new Image().src = "ship.png"`). Keep the whole folder under 25 MB.

## Testing

- **Play** in the Create tab runs it alone.
- **Test with 2 players** opens a second Solo Hub window on this PC and starts the game in both.
- The game reloads when you save a file.

## Sharing

Start your game in a party and everyone receives it automatically. **Export** makes a `.sologame` file friends can import.

## Asking Claude for a game

Give Claude this file and say what you want, for example: "Make a Solo Hub game where 2 to 8 players race snails across the screen by mashing Space. Follow SOLO_SDK.md." Put the files it gives you in a folder under My Games.
