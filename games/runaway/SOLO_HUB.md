# Runaway in Solo Hub

Our own game. Its source is `mods/parkour/` (three.js, Vite); `mods/parkour/solo-build.sh` builds it into this
folder. `mods/parkour/ROADMAP.md` says how it came to be and what is next.

Third-party pieces, each with its credit file in the build: the arms and knife, "FPS Butterfly Knife" by BURNER
(@Alexander_Ovelar on Sketchfab, CC BY 4.0, `fps/CREDITS.txt`: converted to glTF, textures resized, its animation
cut into clips by `fps/arms.json`); textures from Poly Haven and ambientCG and props from Poly Haven (CC0,
`textures/CREDITS.txt`, `props/CREDITS.txt`); the sky from Poly Haven (CC0, `sky/CREDITS.txt`).

- 0.1.0: the first build. Five places joined by rifts (The Monolith Gate, Neon Downpour, Whiteout, The Eye,
  Golden Hour), each with its own weather that turns as you run; wall-runs that climb when you look up, spires,
  zip lines, slopes, vents, rails; the arms and butterfly knife (draw, idle, two slashes, flips while sprinting,
  F to flip); the arms' field of view follows yours. Single player; times and diamonds kept on the computer.
- 0.2.0: a proper menu over the game's cover art (Play, Places, Loadout, Settings, How to play); start a run
  from any place you have reached (practice: only a run from the first place counts for the best time); 37 knife
  camos from Shay's own textures, on the handles or the blade too, and six skin tones; a minimap (the place from
  above, turned to the way you face, with the course's line, diamonds, checkpoints and the rift); switches for
  the minimap, speed, crosshair and arms; the cloud sea no longer shows an edge.
- 0.3.0: the places look built. Cast concrete with shutter joints and tie holes; stretches of the run are canyons
  between great walls (fins, slit windows, pipe runs, wall lamps pooling light, beams and cables overhead) and
  corridors through the inside of a block; every place stands in a city of megastructures (battered towers,
  drums with lit rings, gates of piers and struts, slab blocks, cooling towers, stacks, viaducts) in place of
  plain boxes; the night city's climb walls are concrete with neon marks.
- 0.4.0: tattoos. Six sleeves (blackwork bands, sacred geometry, barbed wire, flames, storm, chain and cuff)
  drawn as ink and wrapped round both forearms, picked in the Loadout; they sit under any skin tone. The lamps
  in the night city's and The Eye's canyons are warm and their pools of light much softer.
- 0.5.0: bonus lines. In every place a marked wall beside the roof: look up on it and it carries you onto a deck
  with three rose diamonds (gold on the minimap; counted apart in the corner). Ten more Poly Haven models:
  concrete barriers to jump, lamp posts with pools of light, utility and power boxes, cameras on the great walls,
  gas bottles, cement bags, tyres, crates and rubbish bags. A calmer stone floor in Golden Hour; the night
  city's walls are a little lighter.
- 0.6.0: a sixth place, The Deep: the inside of the great works in still blue fog. Canyons between walls that
  go up out of sight, a bridge curving over the void on one pier, a climb up a shaft, a zip line, a bonus line.
  The top of the screen names the place you are in.
- 0.7.0: a tattoo studio (paint straight onto the arms with a brush that follows the skin, glowing ink, a
  mirror onto the other arm, undo; bring in your own images, place them, size and turn them); a finish for the
  knife (metal, polish, clear coat, pearl, tint, a glow that can pulse, fourteen ready-made ones from chrome to
  neon); every screen redrawn (menu, places with pictures, loadout with your hands live beside it, settings, a
  result card with each place's split, the screen while you run). The game waits while the menu is up. Type:
  Barlow (SIL Open Font License, `menu/OFL-Barlow.txt`). What you draw is kept on your own computer.
- 0.8.0: stepping through a rift no longer stops the game (every place is made ready beforehand: shaders,
  meshes, sky, map). Night and storm are lit so you can see. Momentum: speed above your top bleeds away far more
  slowly, landings keep more of it, wall-runs catch from further off and swing on faster, a rising wall-run needs
  only a small look up, climbs as steeply at speed as it does slowly, and carries you over the roof's edge at
  its top. The big steps up are gone (a vent throws you up instead). Boost strips on the floor. Rush: diamonds
  charge it, E sets it off. A line to copy your result to a friend.
- 0.9.0: the five built places laid out again for flow: a surf ramp in each (jump onto its face, hold towards
  it), chains of wall-runs on alternating sides, frames over gaps to jump through for speed, long slopes, longer
  slabs you can take at any speed, fewer hurdles. Two secret lines in each: blocks to climb at a roof's side and
  an express cable from the top to a roof far ahead. Walls stop adding speed above 22 m/s. A fall is judged
  from the course near you, not the last checkpoint. Every place now stands among great concrete works in haze
  (no office towers, no rock blobs, no ruined houses); the run walls are plain concrete. New rifts: a torn edge,
  the next place seen through it, sparks drawn in.
- 0.10.0: the clock is bigger and shows, at every checkpoint and rift, how far ahead of or behind your best run
  you are; Records in the menu keeps your ten best runs (best times from before 0.9.0's new layouts are cleared:
  they were for different places). More knife moves: a toss-and-catch while sprinting, closing the knife and
  drawing it again on F (it takes turns with the long flips), and a third attack that is both slashes run
  together. Guards: fifteen of them on roofs across the five built places; run into one and he shoves you, click
  when one is in front of you to go through him, or hold Q to slow time and lock onto one further off, then
  click to dash to him. They are figures built from simple solids, not a downloaded model. Q no longer sets off
  rush (E does).
- 0.11.0: The Monolith Gate is laid out again like the other places (no steps up a tower, no small slabs, no
  tunnel to slide into): a strip, a framed gap, a wall, a surf ramp, a zip line, a short corridor, a vent, the
  curving walkway and the gate; two secret lines. Roofs are clear: small things sit tight against the low wall,
  tanks, stair huts and aerials stand outside the roof on brackets, lamps are on the wall. The things you had to
  stop and jump are gone from every place (one beam to slide under, in a corridor, is left in each). Roofs after
  a vent are long enough to land on at any speed. 38 more camos from Shay's folders (75 in all). Shay's new cover
  art is the menu's background and the hub card; the menu is built round it (the art framed beside the menu,
  snow over it, a lean with the pointer, red accents, what is new on the front page, arrow keys and numbers to
  move through it).
- 0.12.0: A seventh place, Emberfall (a foundry at night: ember rain, rails to grind down, a hall of columns,
  wall chains, a spire), between The Deep and Golden Hour. Double jump: jump again in the air, once, for height,
  a turn and a little more speed. New pieces: grind rails, halls with a secret line over the top, arches to run
  through, lane marks and joints painted on the roofs. A far ring of huge buildings behind each place. A full
  flow bar now carries you faster (past 16 m/s on its own). The Places page is a carousel with a picture of
  each place. Old best times are cleared (the run is longer).
- 0.13.0: Sound. The game makes all of it itself (no sound files): footsteps that change with the ground,
  landings, wall-runs, slides, the wind rising with your speed, rails and zip lines, vents, boosts, rifts, the
  knife, takedowns, a heartbeat in slow time, thunder, rain, the foundry's fire, the menu, and a quiet pad of
  music. Diamonds ring a note higher each one you chain. Four volumes in Settings. Medals: bronze, silver, gold
  and diamond for each place and for the whole run, set against a clean run's time (diamond needs the secret
  lines); shown on the result, the Places page and your best time.
- 0.14.0: Your ghost: the best run is kept as it was run, and on the next run a runner of light follows it on
  the same clock (also a mark on the minimap). Hints: one line the first time you come up to each kind of
  thing (wall-run, running up a wall, slide, surf, zip line, rail, vent, boost, ring, guard, rush, flow, the
  double jump). Both have a switch in Settings.
- 0.15.0: An eighth place, High Harbour (fifth in the run: a white quay on a clear morning, yellow cranes,
  stacks of coloured boxes), and a new move, the swing: a line hangs from a gantry over a gap too wide to jump;
  jump out (or just run off the edge) and you catch it, swoop under the hook and are thrown onto the roof
  beyond, a little faster than you came. Space lets go early. Old best times and the ghost are cleared (the run
  is longer).
- 0.16.0: Swings in three older places (Neon Downpour, Whiteout, The Eye) in place of the rows of small slabs;
  the view follows the arc of a swing. Each place has its number and name painted on the deck where it starts.
  The Monolith Gate's concrete is paler and cooler; Neon Downpour's towers carry signs of light. Old best times
  and the ghost are cleared (three places changed).
- 0.17.0: The clock shows, live, how far ahead of or behind your ghost you are where you stand. Records has
  all-time totals (time played, distance, top speed, runs, rifts, diamonds, takedowns, swings, metres on walls,
  double jumps, falls). A result counts its time up and shows a bar towards the next medal. T takes you back to
  the last checkpoint with the clock still running. Resume says where the run stands. No layout changed.
- 0.18.0: A second pass over the look, no layout changed. The Eye is steel and storm-grey now (a dark wet
  steel deck, grey cast walls) instead of rust and olive. Golden Hour's ground is lighter. Masts with lights and
  wires run down the open sides of the long roofs in every place, in step with the way you run.
- 0.19.0: A ninth place, Blue Hour (glass towers at dusk; it is the new end of the run), with the big run: a
  spire up to a start gate, a 72 m slope dropping 24 m, and a vent at its foot that throws you out over the
  drop onto a long roof. Slides no longer cut your speed to 18 m/s (a slope pulls you up to 27, and what you
  came in with is kept), which makes every place faster. Old best times and the ghost are cleared.
- 0.20.0: A pass over everything the player reads: How to play rewritten (the basics, what carries you,
  diamonds and guards, the clock), the front page's list cut to four, T in the keys, clearer small print in the
  menu. No layout changed.
- 0.21.0: A controller works (standard layout: Start to play and for the menu, sticks to run and look, A jump,
  B slide, X or right trigger slash, Y rush, left trigger lock on, Back for the last checkpoint); the menu
  itself still takes the mouse. Settings: invert looking up and down, softer flashes, fullscreen.
- 0.22.0: Shay's ears, first note: running, walking and sliding were too loud and all whoosh. Footsteps are
  now a short tap (a knock with a little body, no breath of noise) at about a third of the level; the wind at
  speed is low and soft and starts later; a slide is a low dry scrape; jumps lost their hiss. They have their
  own volume in Settings ("Footsteps, slides and wind").
- 0.23.0: A Leaderboard page: the best time of every Solo Hub account, for the whole run and for each place,
  with medals, you and your friends marked. Times go up by themselves at each rift and at the finish (and the
  ones already on this computer when the game opens). Needs Solo Hub 1.0.13 or newer and a relay that has
  restarted since; older hubs see a line saying so. A layout change starts fresh boards.
- 0.24.0: Races. The Race page hosts a room on the hub's co-op relay (up to four) or joins one with a code;
  online Solo Hub friends can be invited from the page, and a copied link gives the party a Join button. The
  host picks the whole run or one place and starts: a count for everyone, one clock (the wall clock from GO),
  the others shown as runners of light with their names and on the minimap, standings on screen, a result at
  the end. No collisions. A race does not count for a best time, the ghost or the leaderboard. Racers must be
  on the same version of the game (a guest on another one is told so). `game.json` now has `coop`, `invite`
  and `nameKey`.
- 0.25.0: A Runner page: the runner the others see in a race, and your ghost, made by you (colour, trim, made
  of light, glass, chrome or wire, bare head, hood or cap, a ribbon, sparks or echoes behind at speed, how much
  it glows). It is kept on the player's computer and sent in the race's `hi` and `roster` messages, so racers
  must be on the same version to see it; an older racer shows as the plain runner. Photo mode: P on a run
  (not in a race) stops the world and frees the camera (WASD, Q and E, drag, wheel to zoom), with six looks,
  the runner shown or hidden, and Save picture, which downloads a PNG. Nothing new is fetched or sent.
- 0.25.1: 34 more knife camos (109 in all), listed first in the Loadout. Six are Shay's own new textures.
  Twenty-eight are made by `mods/parkour/scripts/make-camos.py` from noise and geometry (no picture goes in).
  The other pictures in the folder he pointed at were found on the web and are other people's work, so none
  of them is in the game; the made ones cover the same kinds of look.
- 0.26.0: A pass over the menu and the HUD. Both scale with the window (as drawn at 1440 x 860, up to 1.6
  times on a bigger one). The rail is one sheet in three groups (The run, You, Game) and shows what a door is
  for when you are on it; the front page's news is four short lines; panels are a little wider; every button
  has a focus ring for keyboard and pad; the results card keeps its buttons in view. The mover's state label
  is off the HUD on a run. No change to play.
- 0.27.0: The Eye (place 4) has a new route: a rail to grind down into the wind, three swings round a bend
  with the middle one through the Eye (a ring of steel fifty metres across, drawn, not solid), a hall, walls to
  kick between, the spire, and from its top a straight run to the rift. Its two secret lines moved (one cuts
  inside the bend past the ring). The layout number went up (16): best times, the ghost and the leaderboard
  boards start fresh, and racers must be on this version.
- 0.28.0: Watch it back. The results card (after a run that counts) and the Records page (your best run) play
  the run again with your runner in the world: a chase camera, a side-on tracking shot and a fixed camera the
  runner passes, cut between by themselves or picked with C; slow motion (S), pause (Space), five seconds back
  or on (arrows), a bar to click along, and P for photo mode from where the camera is. Esc goes back to the
  menu. The world is held still while it plays, nothing counts, nothing is sent. It plays the tape of positions
  the ghost already keeps, so the runner runs and tucks but does not slide or wall-run in pose.
- 0.29.0 (14 December 2026): **your own runner.** The first thing a player does now is make their runner
  (they are asked once; it can be changed on the Runner page): a real body (made for Shay by a friend) with a
  skin, a cut of hair, and Shay's own clothes as plain pieces in any colour: 17 tops, 7 trousers, 4 shoes. It
  moves by Shay's Mixamo clips (baked into `runner/clips.bin`; the FBX files are not shipped): it runs, walks,
  falls and lands, and in replays, as your ghost and to the others in a race it slides, wall-runs on the right
  side, hangs and flips where you did (the tape and the race's `p` message now say what the runner is doing).
  **Clothes studio**: on any piece, draw, add images and words, change its colour. **The tattoo studio has two
  halves**: FPS hands as before, and Full body (face, neck, anywhere on the runner), with a shelf of saved
  tattoos that can be put on either, or on clothes. Designs on clothes and tattoos on the body are kept on your
  own computer and seen on your own runner (menu, photographs, replays, ghost); **the others in a race see your
  body, clothes and colours but not yet the drawings**. Everyone in a race must be on this version. The
  figure of light is still there to pick. None of the clothes' original textures are used.
- 0.30.0 (14 December 2026): **the others see what you made, and more to wear.** The designs on the pieces
  you wear and the tattoos on your body now go to everyone in your race (small pictures sent beside your look,
  in their own `art` messages; what comes in is checked: a known piece or the body, a JPEG or PNG of 64,000
  characters at most, nine a runner). New slots that can be left bare: socks, mask, chains, wrist. New pieces
  from Shay's own: three track tops, a vest, four more trousers, mids, crew socks, three masks, a chain set, a
  watch, an arm cast. The Clothes part of the Runner page shows one slot at a time. Everyone in a race must be
  on this version.
- 0.30.1 (14 Dec 2026): a smaller download. The runner and every piece of clothing are stored tighter
  (`mods/parkour/scripts/slim-glb.py`: the same shapes, bones and UVs; normals and weights in bytes), and nine
  heavy pieces were brought in again with fewer triangles (the track tops, the Mids, the Loose shoes, Chunky,
  the Ski and Skull masks, the chain set): the runner's files go from 28 MB to 18 MB. A standing runner
  breathes. Nothing sent between players changes.
- 0.30.2 (14 Dec 2026): the runner's fingers move with the clips (a loose fist running, closed hands hanging,
  open hands falling): `scripts/bake-clips.mjs` now carries all thirty finger bones from the Mixamo clips
  (`clips.bin` 220 KB to 486 KB). Nothing sent between players changes.
- 0.30.3 (14 Dec 2026): the moves on a real run, seen in the replay and put right: a runner on a rail or
  sliding down a slope stands crouched on it (it ran on the spot on a rail, and fell down a slope); out of a
  landing roll straight into the run (it stood up while still moving); the replay's side camera looks from the
  open side of a wall run instead of pressing against the wall. The runner's files are packed with meshopt
  (`scripts/pack-glb.mjs`, read by meshoptimizer's plain JavaScript decoder, MIT): 18 MB to 9.5 MB, the same
  triangles byte for byte (`scripts/pack-check.mjs`). Nothing sent between players changes.
- 0.31.0 (14 Dec 2026): outfits. On the Runner page's Clothes part: Save this outfit (up to ten, kept on this
  computer like the saved tattoos; a chip each, click to wear, x to forget), Surprise me (a piece in every
  slot, one quiet colour and one loud) and All white. A piece's own design comes back with the outfit. The
  arms and the props are packed too (`scripts/pack-glb.mjs`, lossless): the game is about 42 MB. Nothing sent
  between players changes.
- 0.32.0 (14 Dec 2026): your own body. Look down and the runner you made is there: your top, your trousers,
  your shoes, striding, sliding with your legs out ahead, hanging in the air. Its head and arms are folded
  away (the first-person arms are drawn apart) and its back is held straight; it is not drawn at all while
  you run looking ahead. Settings: "Your body when you look down" (on). Nothing sent between players changes.
- 0.32.1 (14 Dec 2026): an outfit as a code to give to a friend. Runner, Clothes: "Copy this outfit's code"
  (it starts RW1.), and a box to paste a friend's into and wear it. Only the pieces and colours are in it;
  designs stay with whoever drew them. Nothing sent between players changes.
- 0.32.2 (14 Dec 2026): your shadow. You cast one now, on the ground and the walls, soft or sharp as the
  place's light is; it leaves your feet when you jump. Nothing sent between players changes.
- 0.32.3 (14 Dec 2026): the wall run was the wrong way round. The runner leaned into the wall with its feet
  out in the air; now the feet are on the wall and the body leans away, on both sides, for everyone who sees
  a runner (races, replays, ghosts) and for your own legs when you look down. Nothing sent between players
  changes.
- 0.33.0 (14 Dec 2026): keep another runner's outfit from a race. In the race room and on its results, "Keep
  outfit" beside each of the others saves the pieces and colours they are wearing to your outfits, marked
  "from <their name>". What they drew on their clothes is never kept. Nothing new is sent between players.
- 0.33.1 (14 Dec 2026): two of Shay's own hairs, Waves and Twists (Runner, Body), as plain models in any
  colour. Nothing sent between players changes.
- 0.33.2 (14 Dec 2026): making your runner for the first time has room: the panel is as wide as the Runner
  page's, and shows only what a new player needs (Surprise me and All white; saving and sharing outfits wait
  for the Runner page). Nothing sent between players changes.
- 0.34.0 (14 Dec 2026): no more skin through the clothes, and a real jump. Every part of the body that lies
  under a worn top, trousers, shoes or socks is no longer drawn at all (worked out piece by piece from where
  the cloth is), so it cannot come through when the runner moves. Shay's Running Jump clip plays on every
  hop; a long fall still goes over to the fall. Three pieces are out because they looked wrong: Track top
  and Track top 2 (torn to shards when they were thinned) and the Vest (an under-layer, not a top). Anyone
  wearing one is in the hoodie. Nothing sent between players changes.
- 0.34.1 (14 Dec 2026): the body bends as the clothes do. The runner's torso, arms, legs and feet now carry
  the weights of Shay's own clothes (copied in Blender from the nearest cloth of a sweater, sweats and shoes),
  so skin at a cuff, a hem or a collar moves with the cloth beside it. Head and hands are as they were.
  Nothing sent between players changes.
- 0.34.2 (14 Dec 2026): less skin through open and loose tops. What is hidden under the clothes now also
  goes by cloth lying close over the skin (an open shirt's back by its armholes), and reaches up over the
  shoulders to the back of the neck (never the face or the front of the neck). Nothing sent between players
  changes.
- 0.35.0 (14 Dec 2026): R let go quickly is the last checkpoint, held for half a second it is the whole run
  again (T is still the checkpoint). The right mouse button is a flip (a jump, or the second jump in the
  air, with the view going right over) and no longer slides: slide is C. A long drop (about two and a half
  metres or more) landed at a run is a roll: the view goes over low to the ground and no speed or flow is
  lost; landed standing it is the hard landing as before. Fixed: Design it did nothing on some pieces (the
  hoodie among them): a sliver of a triangle in the piece's unwrap threw the paint grid out of all size
  and the studio never opened. Nothing sent between players changes.
- 0.36.0 (14 Dec 2026): your own hands in first person (with "Your body when you look down" on, and the
  runner you made): hanging from an edge they are on it, in your own sleeves; running up a wall they go up it
  one after the other; coming over the top they press on the edge. The knife arms drop out of sight for as
  long. Less skin through cuffs and hems on every runner: the hands' own part is now hidden under a sleeve
  like the rest, skin standing just proud of the cloth is hidden, a triangle half under cloth is cut finer
  and what is left of it under the cloth is drawn in. Nothing sent between players changes.
- 0.37.0 (14 Dec 2026): something to run for. Clothes, hair, camos, finishes, sleeves, trails and what the
  runner is made of are earned: diamonds, places crossed, runs finished, ground covered, takedowns, races won
  and medals are points, points are levels (30 of them), and each thing has a level; a small starter set is
  free. What a player had on before this version (their runner, their saved outfits, their knife) is theirs
  for good, and everything they did before counts. A locked thing says what it takes; on the Runner page it
  can be tried on for a few seconds. The rarest thing is Jooka (level 20 and gold or better on all nine
  places): Shay's character, his crow over his head, and far faster (a 14 m/s sprint, 28 flat out). A run
  made as Jooka does not count for the player's best, medals or the usual boards; a whole one goes on his own
  board (Leaderboard, As Jooka). In a race he runs like everyone else. Racers should be on this version to
  see him (an older one shows the runner he replaced).
- 0.37.1 (14 Dec 2026): the level at the top of the menu also says what the next level opens, and sits on a
  plate of its own over the cover. The leaderboard has a switch, Runners or As Jooka, and Jooka has a board
  for each place as well as the whole run. His crow keeps within a wing's length of him however fast he
  goes. Every place is now checked at his speed from every checkpoint. Nothing sent between players changes.
- 0.38.0 (14 Dec 2026): feats, three to a place and worth points once each: through it without a fall (a
  checkpoint taken by hand counts as one), every diamond on the way in one go, every guard down; shown on
  the Places page and said as you cross the rift. A new Unlocks page: where your points come from, line by
  line, and what every level opens, with Jooka at the end. Past 16 m/s (Jooka, a rush, a cable) the view
  widens further and streaks come in at its edges (fainter with Calm on). Nothing sent between players
  changes.
- 0.38.1 (14 Dec 2026): running along a wall on your left, your own left hand trails on it (with "Your body
  when you look down" on); the knife arm stays, and the other first-person arm folds away for as long. A wall
  on the right is as before: that hand has the knife in it. The fitted jacket, the knuckles jacket and Track
  top 3 are brought in again thinned far less (24,000 triangles each for 16,000, with no un-subdividing):
  their torn hems and the holes in them are gone; designs drawn on them still fit. A run's result says the
  points it was worth and where your level stands. Nothing sent between players changes.
- 0.38.2 (14 Dec 2026): fixed: on the Places page a place with a medal drew the medal's name seventy pixels
  tall across the place's own name (it has done so since medals went on that page). A level gained during a
  run is said after the line that is up, not over it. The Unlocks page opens at the level being worked on.
  A run's result counts the feats it earned. In a race each runner's level is beside their name (racers
  need this version to send and see it; an older one just shows no level).
- 0.38.3 (14 Dec 2026): two more tops, Track top (level 14) and Track top 2 (level 16). They were left out
  because thinning shredded them: they are made of two layers of cloth a hair apart, and thinned together
  the layers cut through each other. Only the outer layer is kept now (the one facing away from the body),
  then thinned to 24,000 triangles. Nothing sent between players changes; a racer on an older version sees
  these two as the hoodie.
- 0.38.4 (14 Dec 2026): five tops no longer break into shards under the arm when the runner hangs from an
  edge (Hoodie, Pullover, Puffer, Track top, Track top 2). Round each shoulder those pieces now move as the
  skin under them does, spread wider where the cloth stands off the body. It is done when the piece is
  fetched (a third of a second at most on the test machine) and only for pieces marked `pit` in
  `clothes.json`: every top was tried, and the others were as good or better as they came. Nothing sent
  between players changes.
- 0.39.0 (14 Dec 2026): smoother. Shay's friend had stutters, mostly on taking a diamond. Measured on the
  test machine at the start of place 01, before and after: 3.45 million triangles a frame down to 1.93 million,
  2,356 calls to the graphics card down to 1,961, and no shader made after the game is up (there were one on
  the first diamond, three the first time you saw your own body, five as the ghost appeared).
  What changed: diamonds are no longer see-through (a see-through thing had the whole place drawn a second
  time every frame one was in sight); their shards are made once and used again (twelve new materials a
  diamond before); the count at the top right no longer has the page lay itself out mid-frame, and the words
  on the screen are only written when they change; the minimap is drawn about seventy times a second at most;
  each place's big meshes are cut into 320 m squares so a pass draws only what it can see (the sun's shadow
  pass went from 1.17 million triangles to 0.39 million); your body, the ghost and the shards are drawn once,
  out of sight, in the first half second of a game so nothing is compiled later. New in Settings: Graphics
  has Fastest (as Fast, and edges are not smoothed), and Screen has Frame rate (frames a second, and the
  slowest frame of the last half second). The test machine has no graphics card, so these are counts of
  work, not frame rates: nobody has yet measured this on a real one. Nothing sent between players changes.
- 0.39.1 (14 Dec 2026): fewer things to draw. At the start of place 01 a frame is now 270 draw calls (559
  before 0.39.0, 533 in it) and 2.25 million triangles (3.45 million before 0.39.0). A place's diamonds are
  four draws however many there are (two stones drawn many times over, one cloud of points for every glow and
  sparkle; they were three draws each); a place's props of a kind are one draw per part of the model (twelve
  cement bags were twelve); only the one very large mesh of a place is cut into squares now (cutting the
  smaller ones cost more draws than it saved). Pressing Play makes almost nothing: the place you stand in, your
  hands, the ambient shadow, bloom and grade, the diamonds, your body and the ghost are drawn once behind
  the menu (shaders made at Play: 23 before, 1 now). Counts from the test machine, not frame rates. Nothing
  sent between players changes.
- 0.40.0 (14 Dec 2026): one skin, and six finishes to earn. The arms and the runner's body were two choices
  (Loadout, Arms and Runner, Skin) and could disagree; now there is one, `runner.skin`, and either page sets
  it. Where a player's two differed, the body's is kept if their runner has a body, the arms' if it is a
  figure of light (once, `oneSkin`). The arms are tinted so that the skin of their own picture comes out the
  colour chosen, held down as the body's is, and they are lit by the place you are in (its sky light, its sun
  from where the sun is, less in shadow) instead of by lamps of their own, so the knife hand and your own
  hand on a wall are the same skin in the same light. Measured side by side in place 01: within a twentieth
  for the three lighter skins; the two darkest come out darker on the knife arm than on the body (about a
  fifth to a third). Six finishes lit from inside, all earned: Voltage (8), Magma (13), Phantom (17), Royal
  (21), Solar flare (25), Void (29). Window slits, strips and pools of light, lane marks and pads no longer
  cast shadows (264 draw calls at the start of 01). The frame rate readout is hidden in the menu. Nothing
  sent between players changes.
- 0.40.1 (14 Dec 2026): Jooka's hands. As he was made his fingers were a rough lump, and on the runner's
  finger bones they pulled into spikes. His own hands are taken off just past the cuff and the runner's
  hands (the friend's body's, real fingers the moves can close) are put on his bones in their place, cut
  down to the hand and a little wrist so nothing stands out through his sleeves, in his own skin's colour
  (read from his face in his picture; the hands he came with were painted far paler). Done when he is
  fetched (`handsFor` in `look/ped.ts`); his file is not changed. Nothing sent between players changes.
- 0.41.0: Surf, a second way to play, under a new Modes page in the menu (the same window, opened with
  `?mode=surf`). Three maps that are nothing but ramps, each its own world: Slipstream (dusk, 8 ramps, two wide
  bends, a kicker, a plunge), Afterburn (ash, 10 ramps, kickers thrown one to the next through rings, a
  carousel right round and back, a long jump) and Cold Front (snow, 12 ramps, a slalom from side to side, a
  long S between the towers, a forty-metre drop). Held into a ramp you ride it; looking up climbs its face
  and costs speed, looking down drops and gives it; steeper ramps are faster. Each map has its own clock, best
  time, ghost, medal and leaderboard (`runaway:surf<map>-<layout>`); a fall puts you back on the last ramp
  you held, moving. Points: a medal on each map, and the first finished ride of a (UTC) day on each is worth
  40. Nothing of the run changes, and nothing sent between players changes (surfing is not raced yet).
  Settings has a fourth graphics choice, Low-spec, for older PCs and MacBooks (the picture drawn at three
  quarters of the window and scaled up, no shadows, no bloom), and a player who never chose their graphics and
  whose game is under 24 frames a second is given it and told. On a dense screen (a MacBook's) Fast and Fastest
  now really draw fewer pixels: before, only High changed how many.
- 0.42.0: Tag, in a race's room (the Race page is Race and tag now). The host picks Tag and a place; two to
  four play. One is it (drawn by the host), marked in red for the others and with a red edge to their own
  picture; they stand still for four seconds, then a touch (within 1.8 m) passes it, and it cannot be passed
  back for 2.5 seconds. The place goes round: through its rift you are at its start again with your speed. A
  round is two minutes and whoever was it for the least time wins. The host keeps who is it and the clock and
  tells everyone; the one who is it says whom they touched and the host looks at how far apart it last heard
  them. Two new messages go between players in the room (`tag` from the host, `touch` to it), and `go` and
  `roster` carry whether it is tag: **everyone in a room must be on this version**, as a room already
  insists (a guest on another version is turned away with a line saying so). Nothing in the relay changed, and
  no message of type `lobby` is sent. Points: the first whole round of a (UTC) day is worth 30, and a win
  counts as a race won does. Nothing of the run, of Surf or of a race changes.
- 0.43.0: Challenges. Three a day and one a week, the same for every player (drawn from the UTC day and the
  Monday week, not from the player), on a card on the front page with how far each has got and when they
  change. A daily is worth 40 to 80 points, the weekly 250, each once; there is no streak and a day missed
  costs nothing. They count what the game already keeps since the day or week began (diamonds, rifts, metres on
  walls, takedowns, ground covered, double jumps, whole runs) or things as they happen (a place without a
  fall, a place at silver or better, a surf map ridden, rings on the surf maps, a top speed), whichever way
  the game is being played. One done is said in a line at the side, in the game. The book is kept on the
  player's computer (`runaway-challenges`); its points are a thirteenth line in the ledger. Nothing sent
  between players changes. The menu's rail is drawn a little closer on a window under 850 high, so that its
  new Modes door does not cover the foot of the page.
- 0.44.0: Titles. Seventeen to earn, listed on the Unlocks page with what each takes (levels, whole runs,
  diamonds, gold and diamond medals on places, medals on the surf maps, wins, tag played, challenge points, and
  one for whoever holds Jooka); a player wears one of those they hold, or none. It shows by their level on the
  front page, and to the others under their name in a race's or a tag's room and over their runner. A title
  travels with the runner's look as a key that every game checks against its own list, never as words. That
  is one more field in what a room's players send each other: **everyone in a room must be on this version**
  (a guest on another is turned away, as before). Finish emotes are not in this: the runner's baked moves
  have nothing that is one, and none were made.
- 0.45.0: a fourth surf map, Night Shift: night, heavy rain, the longest (15 ramps, about 54 s for the checks'
  rider). Switchbacks (four short one-faced ramps with a lip, facing about each time), a long way round to the
  right, two kickers in a row through rings, round again to the left, a climb that takes your speed away, the
  steep way down that gives it back, and two rings in the last gap. Its own best, ghost, medal and board
  (`runaway:surf3-1`). It was added after the other three, whose ramps, bests and boards are as they were.
  "A medal on every surf map" (the Ramp Rider title) now means four. Nothing sent between players changes.
- 0.46.0: the surf maps can be raced. The Race door is open on the surf page too: a room hosted from there
  races one map (the host picks which), up to four, started together on its deck side by side, on one clock,
  first to the way out; a fall puts you back on your last ramp. A room is the run's or the surf maps',
  whichever its host has open; its link says which (`index.html?mode=surf&join=CODE`, which the hub's invite
  passes on as it is), and a guest who joins with the other open (by typing the code, say) is brought round by
  the game: the page opens the other way, into the same room. A surf race counts for no best, ride of the
  day, board or challenge; a win counts as a win. The roster and `go` carry whether the room is the surf
  maps': **everyone in a room must be on this version**. No change to the relay; no `lobby` message. If the
  page is refused its graphics when it opens, it now says so and offers to try again instead of staying black.
  In tag the host can make the round two, three or five minutes (two as before unless they pick); `go` and
  the roster carry the length.
- 0.47.0: finish emotes. Four short moves the runner you made does where it stands: Arms up, Point, Shrug and
  Bow. They are made in code (`mods/parkour/src/look/emotes.ts`): turns of a few of the body's bones laid over
  its standing pose, about two seconds, eased in and out; no clip, no file, nothing brought in from anywhere.
  Chosen on the Runner page under Moves, where picking one plays it on the stage. Arms up is everybody's; Point
  is level 4, Shrug 9, Bow 15 (`game/earn.ts`; never bought). Seen: on the other runners in a race as each
  crosses the line, on the winner of a round of tag, and on your own runner at the end of a replay. A figure of
  light has no bones and does none. **Between players:** the emote is one more key in the runner's look, and
  `cleanLook` lets through only a key on the list, so nothing new is sent and an older game simply ignores it
  (racers must be on the same version anyway). Jooka does them too.
- 0.48.0: The Yard, an arena made for tag (`mods/parkour/src/world/arena/yard.ts`). A walled square sixty metres
  a side: the ground, a terrace along the north and south walls a storey up, a block in the middle two storeys
  up; four ramps to the terraces and two up the block, stepping blocks between, two cables down from the block,
  low walls to vault, two walls standing free and the long side walls to run along. No rift and no way out: the
  wall leans in over the yard from nine metres, where it can be neither run along nor climbed, and whoever
  does leave is put back on the nearest of seven spawns. Built only from what the places are built from (the
  same builder, kit, materials and CC0 props); nothing brought in. It is not one of the run's nine: it is made
  when a room first names it, and the run's totals, medals, boards, layout number and Jooka's checks do not
  know of it. Tag is played there unless the host picks one of the places instead ("Where" on the room page).
  **Between players:** the room's rules have one more word, `arena` (`yard` or nothing), in the `roster` and
  `go` messages; `cleanArena` (`game/tag.ts`) lets through only a key on its list. Everyone in a room must be
  on this version: an older game would not know of the yard and would stand in a place instead.
- 0.49.0: a challenge with friends. Beside the three of the day and the one of the week, one more a day,
  optional and shown apart on the card: finish a race with a friend, play a whole round of tag, win a race or
  a round, finish a race on a surf map, or play a whole round of tag in The Yard (`FRIENDS` and `withFriends`
  in `mods/parkour/src/game/challenges.ts`). The same for everyone on a day, worth 40 or 50 points once, never
  more than a solo one. It is drawn by itself, so the three of the day are the same three as before on every
  day (the checks hold sixty days and ten weeks to what 0.48.0 gave). Nothing counts that was done alone in a
  room, or in a round the host ended early. It is kept under a key of its own (`friend`) in the same book, so
  a book from before reads as it was. Nothing new goes between players: each game tells its own book what it
  already knows (how many are in the room, that the round ran its length, who was first).
- 0.50.0: Updraft, a fifth surf map (`layUpdraft` in `mods/parkour/src/world/surf/maps.ts`), at sundown (the
  Golden Hour's sky; a gold face, `surfGold`). The one that climbs: a plunge and then a ramp that rises ten
  metres and spends what the plunge gave, a long S, three short one-faced ramps, the S the other way, a plunge
  and a rise again, a short steep ramp with a kicker through two rings, and the long fall to the deck. Sixteen
  ramps, 99 diamonds, the rider's time 62.5 s, par 69.5 s. It is added at the end: the other four maps, their
  pars, their kept bests and their boards are as they were (`SURF_LAYOUT` is still 1; its own board is
  `runaway:surf4-1`). "A medal on every surf map" (the Ramp Rider title, and the ledger's count) now means
  five: a player who held the title holds it again after a medal on Updraft. To race it, everyone in the room
  must be on this version (an older game has no fifth map). Also: The Yard's name is painted on the face of
  the block you start in front of.
- 0.50.1: a look back over the night's ten releases, in pictures of every page at 1280 x 800 and at 1366 x 700
  (a small laptop), on the run and on the surf maps, and from a new player's first run. Fixed: in a room with
  Tag picked, the host's Start button was below the bottom of the page on a 700-high window (the game, the
  round and where are side by side now, the page's opening lines make way for the room, and the button says
  "Start the round"); the surf leaderboard's tabs were numbered from the second map and had an "As Jooka" tab
  that showed the same board (Jooka does not surf); the Surf card on the Modes page ran onto two lines; How to
  play had grown to twelve hundred words under one heading and is now under five (Moves, The run, Points and
  levels, With friends, Surf), with a line on racing it never had. Nothing in how the game plays is changed.
- 0.51.0: the map editor, first version (Modes, "Map editor"; the page opened with `?edit`). The nine places and
  The Yard: a free camera, click a thing to pick it, move, turn and size it (a gizmo, G R S, or numbers typed
  in), add the eighteen models, solid blocks and ramps, lamps and diamonds, copy, delete (a thing the map came
  with is hidden and can be brought back), undo and redo, Play from here, save to a file and open one. An edit
  is kept on the player's own computer and changes nothing for anyone else; on that page nothing done counts
  (no points, no totals, no challenges, no boards). Also: a frame handed a time from before the last one no
  longer steps the game backwards (it could set the lightning flashing for seconds on the first frame).
- 0.52.0: the editor's building kit. Beside blocks and ramps: floors, walls, pillars (round) and planes (one
  flat face). Every piece is sized on each axis and turned any way (about the vertical, tipped, leant: by the
  gizmo's three rings or by numbers), is made of the place's own material or one of 26 of the game's own picked
  by name, takes a tint, and is solid or not (a plane is not, to begin with); a model can be made solid (a box
  its own size). Added pieces have their edges drawn while editing. Tab goes from one number to the next. An
  edit made in 0.51.0 reads back to the letter. The Map editor and the Clothes studio are in the menu's rail,
  with Loadout, Runner, Unlocks and the Tattoo studio (Shay asked, 15 December); the clothes studio opened from
  there is on the top worn, and has a switch of its own between the pieces worn.
- 0.53.0: maps of one's own, from nothing (Shay asked for a blank canvas, 15 December). "New map" in the editor
  makes an empty map: a deck twenty metres square, ruled in two-metre squares, in the sky, and nothing else. It
  has a name (plain words, 32 letters) and a sky, light and weather picked from the ten the game has; a piece
  with no material of its own is made of that place's. Up to forty are kept on the player's computer, listed
  first in the editor's map box; rename, another sky, duplicate, delete (asked once), save to a file, open one
  (somebody else's comes in as a new map of yours). Played from the editor as the places are: a fall below
  everything built puts you back where play began. In the editor things now move by half metres and turn by
  fifteen degrees unless Ctrl is held (it was the other way round). The minimap no longer points a million
  metres away where there is no way out (The Yard had this too).
- 0.54.0: things that do something, in the editor (Shay's list of 15 December). A start (one to a map), checkpoints
  (named; reached, one is where a fall or R puts you back), a finish gate, portals (each comes with an exit to
  place: through the portal you come out there, facing its way, as fast as you went in; a colour), boosters (a
  speed set from 8 to 45 m/s; with a lift, a speed jump) and bounce pads (a height set from 1 to 60 m). "Play"
  runs the map from its start against a clock that starts when you move and stops at the finish (shown, never
  kept); "Play from here" is as before. R held starts again. A map can allow a longer fall than the game's 24
  metres (up to 500). Played from the editor, a fall always goes back to the checkpoint held. The game's own
  boost and launch do the work (`Mover.boost` takes a speed; `Mover.fallMost`); on the run nothing is changed.
- 0.55.0: things to look at, in the editor (Shay's words of 15 December: text, fonts, graffiti, his own pictures on
  walls and floors). Words: one or two lines, five fonts (the game's own Barlow in three cuts, and the computer's
  typewriter and book faces), any colour, glowing or lit by the place. Graffiti: a drawing pad in the editor
  (spray, marker, eraser, three sizes, the tattoo studio's inks and any colour, undo). Pictures: the maker's own
  PNG or JPG, made small (256 pixels each way at most). All three are flat: aimed at a wall they go flat against
  it, "Lay it flat" puts them on a floor, they size and turn as the kit does, and they are walked through unless
  made solid. A picture is kept inside the map as a small PNG and is let in only when it is exactly that; a map
  holds 16. Nothing here is shared yet.
  Also: R held for half a second now starts again even when the page has been out of sight (its timer had been
  left to run late, and a held R was taken for a short one).
- 0.56.0: My maps, a page in the menu after the Map editor: every map of your own with its sky and your best time
  on it; Play runs it from its start against the clock (on the editor's page, with the editor put away and a card
  for the map: Play, Edit, Back to My maps; Esc comes back to the card), Edit opens it in the editor. The best on
  each is kept on this computer with a fingerprint of the map, so changing the map starts its times fresh. A finish
  now says "Your first time on it", "New best" or the best to beat. Nothing from it counts for points, boards or
  challenges.
- 0.57.0: Community maps, built and tested but off for everyone until Shay decides how posted maps are looked after.
  The relay keeps posted maps at /maps (relay/maps.mjs; off unless RUNAWAY_MAPS=1), cleaned with the game's own
  rules (relay/maps-clean.mjs, bundled from the game's source); a takedown.txt Shay edits takes a map or a maker's
  maps down at once; reports are kept for him. In the game: a Community maps page (hidden), downloads that become
  maps of one's own marked as from the community, Post to Community maps in the editor (hidden). A map of one's own
  can now say it came from the community (written only when it did). Nothing else changes for players.
- 0.58.0: race your own maps with friends. On a map's card (My maps, Play), "Race it with friends" opens a room on
  that map; friends join with the code or the link (a code typed on the Race page goes round by itself) and the
  map comes to them through the room and becomes theirs, made by you. Everyone starts on the map's Start after the
  count, on one clock, and the map's finish ends it; the standings are shown on the card. Nothing raced counts as a
  best. Racers must be on the same version. Also: asking for the pointer when it is refused is no longer an error.
- 0.59.0: swings you cannot fall off by accident. Space on a hanging line is ignored as you catch it and until you
  are past the bottom on the way up; after that it lets go as before. While you swing, your own hands hold the line
  in front of you, and the line runs from your hands up to its hook (its glowing ring is put away while held). A
  guest in a room on someone's own map now sees "My maps" on the HUD, not "Editor".
- 0.60.0: moving platforms in the map editor. Tick "Moves" on any piece (floor, block, ramp, wall, pillar, plane): it
  goes there and back between where you put it and a far end you set (across, up, along), at a speed you set,
  waiting at each end, and carries whoever stands on it. Everyone in a race sees it in the same place (it runs on the
  race's clock).
- 0.61.0: tag on your own maps. In a room on one of your maps, pick Race or Tag (2, 3 or 5 minute rounds): the one
  who is it waits on the map's Start for the head start, a touch passes it, and whoever was it least wins. The host
  can end a round early. Racers must be on the same version.
  Also: a top speed reached in a race no longer counts for the day's speed challenge (nothing else in a race does).
- 0.62.0: Lava and lasers. In the Map editor any piece can be made Deadly: touching it puts a player back at the
  last checkpoint (in a room on a map of one's own too). Ticked, it glows orange like lava unless it has a material of its own.
  A deadly piece can also move, for a crusher or a sweeping laser. Racers must be on the same version.
- 0.63.0: Spinning pieces. In the Map editor any piece can spin (degrees a second, either way); standing on one turns
  you round with it, and a deadly one is a sweeping bar. Copy now keeps a piece's deadly and spin, and a moving
  laser that is not solid is drawn where it is. Racers must be on the same version.
- 0.64.0: Race your own ghost. On a map of your own run from its start, a new best keeps its ghost, and the next run
  from the start has it running beside you (the Ghost setting turns it off). A changed map starts without one.
- 0.65.0: Community maps are open to everyone (Shay's choice): post from the Map editor, download from the menu,
  report from the list. A map reported by three different players is hidden until Shay looks. The menu's list
  of pages scrolls when it is longer than the window.
- 0.66.0: Collect them all. A map of your own can want every diamond before its finish lets you through (under
  Your map in the Map editor); a timed finish says how many diamonds you got. Hold R now puts a map's diamonds back.
  Racers must be on the same version.
- 0.67.0: Find maps. Community maps has a search box (a map's name or its maker's) and can list the most
  downloaded first.
- 0.68.0: Repeat. In the Map editor a piece can be repeated: up to fifty copies at once, each a step on and turned
  as you like (stairs, rows, spirals); one Undo takes them all away.
- 0.69.0: Pick several. In the Map editor, Shift-click picks more than one thing; move them by so many metres, copy
  them or delete them together.
- 0.70.0: Surf: Undertow. A sixth surf map, in blue fog: a dive, the swell, the pull through two rings and the last
  dive. Its board starts empty; the other five are as they were.
- 0.71.0: Eight new titles to earn (Wave Rider, Crest, Marathon, Treasure Hunter, Long Haul, Rift Walker, Guard
  Breaker, Party Starter). Ramp Rider is a medal on five surf maps again, so Undertow does not take it from anyone.
- 0.72.0: A page for every Community map: click a map to see what is on it before downloading it.
- 0.73.0: Surf builds momentum: strafe and turn in the air on a surf map to gain speed, and it carries from ramp to
  ramp (up to 56 m/s). Landing from a big drop no longer rolls the view. Racers must be on the same version.
- 0.74.0: The party stays together. In a room the host picks Mode (the run or Surf) and everyone moves with them,
  same room, no closing the game or inviting again. Needs the relay update (it updates itself) and everyone on 0.74.0.
- 0.75.0: A new front page. The menu is five tabs along the top (Play, Maps, Runner, Records, Settings), and Play
  is the lobby: the party on four pads on a rooftop (look/lobbyStage.ts), name, level and title over each, the mode
  card bottom left (Change mode: cards for alone and with friends, including racing a map of your own), Play, Start
  or Ready up bottom right, the party on the right. Guests ready up; after a game everyone comes back to the lobby
  with the result on the pads. Racers must be on the same version (the ready message is new).
- 0.76.0: Cases: one to start and one for every level, opened on Runner > Cases with a reel. Each gives a thing not
  yet earned (camo, finish, clothes, sleeve, trail, emote, runner style), the rarer the higher its level, kept for
  good. Never sold (game/cases.ts, scripts/case-checks.ts). The lobby's city is Shay's own skyline, drifting, with
  rolling fog and a searchlight. No scroll bars anywhere; the wheel still scrolls.
- 0.77.0: The lobby is Shay's skyline from edge to edge (no roof), and each pad is a portal: light rising off it in
  its runner's colour, a glowing floor and sparks going up; empty pads glow purple.
- 0.78.0: Three new knives (Tactical, Karambit, Kukri; levels 6, 12, 18, or from cases), held on the butterfly's
  bone with moves made in code (thrown and caught, spun in the ring, turned over; F to look). Boosts from cases,
  injected with G (B picks): Adrenaline, Magnet, Featherweight, Second Wind, Reaper, Shoulder Charge (a new `knock`
  message in rooms: racers must be on 0.78.0) and Perfect Run; a boosted run counts for nothing but itself.
  The syringe and its arms are BURNER's (Sketchfab, credited in fps/CREDITS.txt).
- 0.79.0: Scenery keeps clear of the whole way, not only its marked points: no tower stands on a ramp or a launch any
  more (The Deep had one you ran through). Some far scenery in every place moved.
- 0.80.0: Camos and finishes on the new knives (the camo on the coloured part, or all of it with "on the blade too";
  every finish, glow and pulse), and the Kukri drawn at machete size, its grip moved to match.
- 0.81.0: Special skins (look/specials.ts), drawn in code and worn on any knife: Damascus (level 5), Molten (8),
  Circuit (10), Hologram (14), Nebula (17), Bloodline (20), or from cases; most have a light that moves. The
  fixed blades now sit in the fist by their own handle (`hilt` in game/knives.ts), not by the middle of the knife.
- 0.82.0: Five more boosts: Double Diamonds (twice the points), Glider (a slow fall), Air Walker (three more jumps in
  the air; `Mover.airMore`, 0 everywhere else), Bullet Time (everything at half speed) and Blink (twenty metres on
  along the way). Twelve in all, from cases.
- 0.83.0: The lobby's party stands on a stage: a dark tower-top deck with lit rims, a grid and a pool of light under
  the pads, a wider tier below, so the pads no longer float in the sky.
- 0.84.0: The Crossing, a tenth place and the run's finale: a thunderstorm over the city, a roof as wide as three
  ways and a choice (wall runs, big jumps, or ledges and a cable), a spire, the longest drop, a hall and out. The run
  is laid out again (layout 17: whole-run bests and the run's board start fresh), but the nine places' own boards and
  best times are kept. Racers must be on 0.84.0.
- 0.85.0: the fixed blades move the hand. The tactical, karambit and kukri are held on the right hand itself
  (not on the butterfly's bone, which has no hand under it), and their moves are made in code
  (`src/look/knifemoves.ts`): a draw, two or three slashes each, a look (F) and a trick, each moving the arm at the
  shoulder and elbow, the wrist and the fingers, with the knife's toss, spin round the finger or twirl in them. The
  butterfly is as it was. The animation files sent for these knives are not used (they are another game's).
- 0.86.0: the fixed blades' fingers. Each finger opens and closes a moment after the one before and spreads as the
  hand opens; the index finger has its own curl. The karambit's spin brings its ring onto the straightened index
  finger and turns about the finger's own line; the tactical is flicked up from the wrist, rises a third of a metre
  over the open hand spinning twice about its middle, and is caught as the fingers close.
- 0.87.0: the fixed blades use the butterfly's own moves again, on its bone, so the hand and every finger move as
  they were animated: its draw and slashes, a look (F) cut from the start of `inspect2` before the butterfly is
  shut, and of its tricks only those that suit each knife (tactical: three spins through the fingers; karambit:
  two; kukri: one). The moves made in code in 0.85.0 and 0.86.0 are gone.
- 0.88.0: the butterfly knife is only ever won from a case, Mythic (about one case in 170 while it is still to
  win), and everyone starts with the tactical; a player who had the butterfly on is given the tactical until a case
  gives it. Cases now also come from golds (one a place), feats (one for three), challenges (one for 300 points),
  surfing and tag (one for eight that counted), listed on the Cases page. The karambit sits in the fist (`seat`);
  every fixed blade has more of the butterfly's tricks, and F alternates its look and its whole look-and-redraw.
- 0.89.0: S Hory, a friend of Shay's, as a runner: won from a case, Epic, about one case in seven until he is
  won. The fixed blades are held in the fist and only turn there as the butterfly's bone turns (no more floating),
  with only the butterfly's closed-fist tricks; Flip it and F go through every move in turn. The lobby's name tag is
  over your head on any window size, and restyled.
- 0.90.0: crates. A case earned opens one of four crates: Weapon (camos, special skins, finishes, knives),
  Clothing, Cosmetic (runners, emotes, trails, sleeves, styles) and Boost. Every camo and special skin now comes
  only from crates; Factory red is everyone's, and what a player had already unlocked is kept. 62 new camos
  (chromes, emo and scene patterns, checkers, plaids, camouflage, flames, crackles) and 13 new animated special
  skins. The tactical and karambit sit deeper in the fist.
- 0.90.1: more room to recover from a fall: you are put back only 36 m below where you last stood (was 24), and sliding down a ramp or skimming down a slope too steep to stand on counts as held up, so a long ramp never sends you back (a friend was sent back sliding down a ramp on The Crossing).
- 0.91.0: the knives are held exactly as the butterfly is: each handle laid on the butterfly's own handle at rest (measured from it), then moved with the butterfly's handles through every clip, so the tactical, karambit and kukri sit in the fist and fingers where the butterfly does. 30 new camos in the cases (chromes, marbles, hexes, carbons, scales, camos, flames, crackles and more), and six new boosts: Dash, Triple Diamonds, Rocket Jump, Moon Gravity, Flow State and Diamond Storm.
