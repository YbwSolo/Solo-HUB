# Runaway (begun as "Endless parkour", its working title)

## Waiting on Shay (15 December 2026)

Things only he can say. None of them is being assumed.

- **The hub.** Should Runaway run in a process of its own with the frame cap off (his "over 300 fps")? That
  is a change to `main/`, which is not touched without his plain yes.
- **His friend's numbers.** The frame-rate readout (Settings, Frame rate) on the friend's machine on High and
  on Low-spec, and what the machine is: everything about speed here is counted, not timed.
- **How the night's things feel**, played by people: Surf (the medal times; the rising ramps of Updraft; the
  three short ramps at speed), Tag (the reach, the grace, the round), The Yard (its size for two and for four;
  whether the block is too strong; whether R, back to a spawn, is too easy a way out of a chase).
- **Ramp Rider.** "A medal on every surf map" means five maps now, so whoever held it on four must medal on
  Updraft to hold it again. Keep it for those who had it instead?
- **Emotes.** The four are made in code. Mixamo clips dropped in `RunAway Animations` would go in beside them.
- **Steam, and things to buy** (he asked on 15 December): he wants the game free on Steam and, later, paid
  cosmetics. Nothing of either is started. Steam needs his account, the fee and a name checked; anything paid
  needs him to change the rule "nothing is sold" himself, and a server that knows who owns what.
- **Older ones, still open:** how long a level should take; whether the owner gets Jooka without earning him;
  the hairs made of flat cards (they need their textures to look like hair); which arms "move weird".


A beautiful, endless world to free-run through with your mates, so good to move in that you lose track of time.
Inspired by the feel of momentum parkour games; everything in it (names, places, art, sound) is our own.

## What Solo Hub needs (checked in the hub, 12 December 2026)

- A **window game**: a web build in `games/<id>/` with `"window": true` in `game.json`, opened by the hub in its
  own window (as ThaStreetsOfLondon and Dead Ink are). Every file is local and every path relative: it runs offline.
- **Multiplayer** through the hub's relay (`"coop": "relay"`, the game reads `window.__SOLO_COOP_URL`): rooms of a
  host and up to three guests, JSON text messages, the host passing them on. Four players is the relay's limit.
- **Friends and invites** inside the game through `window.__SOLO_HUB` (friends list, invite, invite received), and
  `"invite": { "param": "join" }` so a friend's hub shows a Join button.
- **Releasing** is a push of `games/<id>/` and `games/index.json` to `main`: it reaches every player within minutes,
  and there is no hidden or preview flag. So the game is built on the `parkour` branch, and goes on `main` only
  when Shay says it is ready.
- Size: every hub downloads the folder, so the build stays lean (tens of MB at most, music included).

## Engine: three.js in the browser (TypeScript, Vite), as ThaStreetsOfLondon

Why: it is what the hub already ships, updates and tests; multiplayer, invites and the relay already work with
it; it builds and can be tested here, frame by frame, with scripted inputs. Collision is three-mesh-bvh (MIT): a
capsule swept against the world's triangles, fast enough for a big streamed world.

What it costs, honestly:
- **Lighting.** The reference pictures look path-traced. In WebGL we get physically based materials, a proper
  sky and sun, shadows, fog and haze, bloom on neon, rain, wet-looking surfaces, a day-night cycle and baked-feel
  ambient light. Not real-time ray-traced reflections or global illumination. The aim is the same mood, made our
  own way, not a copy of those renders.
- **Art.** There is no art team: buildings are made in code from parts (so they can be generated), with
  textures made in code or taken from CC0 libraries. Those libraries are not reachable from this workspace's
  network yet; Shay can allow one (Poly Haven or ambientCG) or send files.
- **Voice chat.** Possible later over WebRTC (the relay can carry the handshake). Until then, Discord.
- **A native engine** (Godot, Unreal) through the hub's native installer would light better, but cannot be built
  and played through here, downloads are far bigger, and its multiplayer would start from nothing. Not now.

## How the code is laid out (each part separate)

- `src/sim/`: the fixed-step loop (120 steps a second, the same at any frame rate).
- `src/input/`: keys, mouse, pointer lock; jump buffering and coyote time live in movement.
- `src/movement/`: the parkour controller: its state machine, tuning numbers, and the probes that ask the world
  "is there a wall here, a ledge here, something to vault?". No drawing in it: it runs the same in the checks.
- `src/world/`: the collision world (BVH) and `space.ts` (a stream of them), the greybox gym, the set-pieces.
- `src/world/endless/`: the endless world: `neo.ts` (Neo District's sections), `endless.ts` (the seeded generator,
  its difficulty curve, building ahead and dropping behind), `decor.ts` (what is drawn and not collided with).
- `src/look/`: materials (Poly Haven scans and drawn facades), the HDR sky, light and haze, the skyline, the 3D
  props (`props.ts`), and `asset.ts` (loads a model or the sky, or its `.json` wrapped copy on hosts that will
  not serve .glb or .hdr: `node scripts/artifact-build.mjs` makes `dist-artifact/` that way).
- `src/game/run.ts`: what a run is for: beacons, sparks, glow, records.
- `src/camera/`: the first-person camera: bob, speed FOV, wall-run tilt, landing dip, comfort settings.
- `src/anim/`: the body and hands (later), driven by movement's events.
- `src/net/`: the relay connection and replication (later).
- `src/ui/`: HUD, menus, settings.
- `scripts/`: checks that run the real movement code headless with scripted inputs: `movement-checks.ts` on the
  gym, `endless-checks.ts` a bot through the generated city (several seeds, 600 m at a jog, 4 km at a sprint).

## Milestones

1. **Movement and camera on a greybox course** (now). Sprint with acceleration and momentum, jump, long jump,
   slide and dive-into-slide, wall-run and wall jumps (directional), wall climb, vault, mantle, ledge grab and
   climb, landings; fixed step; a camera that sells it. A test course with a lane for each move and a flow line
   chaining them. Checks for every move. A playable build for Shay to feel and tune.
2. **First-person body**: hands and arms for vaults, mantles, wall-runs, slides, landings; blended.
3. **First environment, made beautiful**: Neo District: rooftops, glass, skybridges, neon, wet concrete, the sky.
4. **Sections and the endless generator**: handcrafted sections with sockets (entrances and exits at known heights
   and speeds), chained by a seeded generator ahead of the players and unloaded behind; every section's routes
   checked by a bot running the real movement, so no impossible jumps and no dead ends.
5. **Multiplayer**: party through the hub, the seed and section choices from the host, smooth replication of
   movement and moves, names over heads, follow a friend.
6. **Social**: emotes, sit on ledges, viewpoints, group challenges.
7. **More environments and transitions**: industrial, a Tokyo-like district, mountains, overgrown, the Void;
   transition sections between them.
8. **Weather and time of day**: clear to storm and back, snow, fog, wind; sunrise to night; audio to match.
9. **Audio**: footsteps by surface, slides, wind with height and speed, ambience by area, music, volumes.
10. **Modes, progression and polish**: Free Run, Chill Sessions, Challenges; cosmetics, trails, titles, stats.

## Set-pieces (the moments the endless world builds up to)

Shay, 12 December 2026: relaxing, immersive, nice obstacles but nothing too crazy; a crane run; a jump over sharks
trying to bite you. Moving things run off the game clock (never chance) so a party sees them together.

- **Crane run** (in the city, done): sprint along a tower crane's jib, jump to the container hanging off its end.
  Later: the container swinging gently, a crane that slews round while you ride its jib.
- **Shark jump** (in the city, done): pontoons across a basin, sharks leaping across the gaps in turn; a bite or the
  water puts you back on the last pontoon. Later: splashes, fins circling, a harbour version with boats.
- **Train roof**: a train passes under a bridge; drop onto it, run along its roof, jump off at the next station.
- **Window cleaners' cradles**: platforms going slowly up and down a glass tower, to ride and hop between.
- **Billboard runs**: huge lit screens on the side of towers to wall-run across, showing invented adverts.
- **Ziplines**: across a valley, between towers, down from a mountain station.
- **Cable cars**: hop between cabins moving across a valley.
- **Behind the waterfall**: a wall-run along a cliff behind falling water, mist and spray.
- **Koi pond**: stepping stones across a garden pond in the Tokyo district, lanterns, falling petals.
- **Updraft fans**: big industrial fans that lift you up to the next level of the factory.
- **Glass roofs and pipes**: long slides down a greenhouse roof or along giant pipes, all momentum.
- **Airships**: in the Void, slow airships and balloons drifting between the floating blocks, to hop across.
- **Life**: pigeons that scatter where you land, washing lines, a skybridge with a whale of cloud under it.

## Done

### Milestone 1, first pass (12 December 2026)

- The collision world (three-mesh-bvh, a capsule pushed out of the triangles), a builder for boxes and ramps with
  surfaces tagged for sound, and the greybox gym (`src/world/greybox.ts`): a vault lane, a slide lane, a climb
  lane, 3 m and 5 m gaps, a 16 m wall-run, a chimney, a wall to run up, a ledge to catch, and the flow line.
- The movement (`src/movement/`): run with acceleration and momentum above top speed, steering that turns slower
  at speed, jumps (held for higher, tapped for a hop), long jumps, coyote time and jump buffering, slides with a
  boost and slopes that pull, dive-into-slide (the fall becomes speed), wall-runs (lift, light gravity, along the
  wall, ends at the wall's end), wall jumps aimed by where you look (and always away from the wall), running up a
  wall you face, vaults over low things without stopping, mantles, ledge catches and climbing up, stepping up
  kerbs while running or sliding, hard landings that cost speed unless you slide, falling puts you back.
- The camera (`src/camera/`): eye height that follows the body, stride bob, wider view at speed, tilt away from
  the wall, landing dip on a spring, nods on vaults and mantles; every effect has a setting.
- `npm test`: 25 checks run the real movement headless through every lane and the flow line.
- A playable copy for Shay as a private Claude artifact ("Parkour movement test"); not in Solo Hub yet.

### After Shay's first runs (12 December 2026)

He found it a bit buggy and wanted it smoother, wall-runs above all, and Shift as a full sprint. So:
- A jog by default (6 m/s) and a sprint on Shift (9.4 m/s); slide moved to C or the right mouse button.
- Wall-runs ease on over a moment instead of snapping, hold a steady distance off the wall (they used to push
  into it every step, which juddered), arc gently, last longer, and a jump just after leaving a wall still counts.
- Fixed a drift: long, thin floor triangles made the collision push runners sideways (off the crane's jib, for
  one). Faces are now cut into 2 m tiles, and the ground can no longer bend a run.
- The camera eases over kerbs and steps; softer wall-run tilt and head bob; hard landings cost less.
- The crane run and the shark jump, as greybox set-pieces with their own checks (32 in all).

### One endless city (12 December 2026)

Shay: vaulting and climbing were slow and glitchy; no separate levels, one huge endless map through different
terrain, easy for a good while then slowly harder, always fun and never annoying, and beautiful.
- Vaults and climbs are quick and keep your speed (a vault is about 0.2 s at a sprint); waist-high blocks are
  climbed onto just by running (or walking) into them.
- The city is the game now; the greybox is the gym (`?gym`, linked from the pause card). Sections are chained by
  a seeded generator: roof runs with things to vault, slide under and run up onto; gaps; wall-run alleys with
  red chevron walls (two walls to jump between later on); skybridges; drops; climbs; roof gardens with blossom
  trees to rest in every 650 to 900 m; the crane every 1.7 to 2.3 km; the harbour of sharks likewise.
- Difficulty: nothing a jog cannot do for the first 600 m, then a slow build to about 5 km, with swells and lulls.
  The run stays in a band of heights (it heads up when low and down when high). Landing zones are kept clear,
  roof sides are glass screens too tall to go over, so the only ways off a roof are its ends.
- The look: golden hour, a low sun off to the side, the sky reflected in glass, water and metal, a warm haze that
  swallows the streets so the roofs float above it, lit windows, light strips on every edge you jump from, soft
  bloom, a city of towers and cranes either side that never runs out. CC0 scans from Poly Haven.
- Checks: the bot runs 5 seeds without a fall (14 checks), and the 32 movement checks.

### Surf, climbs, flow and a purpose (12 December 2026)

Shay: too repetitive; wants big wall climbs and different levels, more wall-running, CS-style surfing now and
then; vaulting felt like it slowed you down; build up loads of speed; real 3D objects and HDRs; and a purpose.
- Vaults now speed you up (+1.3 m/s off them, quicker over); jumping at something low no longer grabs you into a
  climb (you vault it or clear it); climbing onto things keeps your speed.
- Flow (the bar under your speed): vaults, wall-runs, wall jumps, dives, surfing and sparks build it; it raises
  your top sprint from 9.4 to 15 m/s and drains when you stop or crash a landing. Landings on slopes are soft.
- Surfing: steep ramps (60°) you ride in the air with no friction; hold towards the ramp to keep your line, let go
  to slip down. Ramps falling away ahead turn height into speed (9 to about 24 m/s). A lip on the ridge stops you
  going over the top. Surf runs: one or two ramps in line, then a steep run-out onto a long roof. Gym lane 13.
- Terraces: up a stepped building wall after wall; later, tall tower faces with narrow ledges a storey apart.
  Slide roofs: long glass roofs to slide down. Gaps can sit to one side. Heights now range about -30 to +30 m.
- Districts, each with its own look and leaning: Redline Rooftops (concrete, red run walls), Glass Heights
  (curtain-wall glass, more surfing and wall-runs), Rustyards (brick, crates and drums, more climbing).
- The look: a real photographed sky (Poly Haven HDR, CC0), its sun found and the light and haze matched to it;
  reflections of it in glass, metal and water; CC0 3D props (air-con units on the vaults, benches, plants, drums,
  crates, generators, bins).
- The purpose: a beacon (a column of light seen from far off) in the garden at the start of every district; run
  through it to light it and bank the stretch, with your time against your best. Sparks over the lines, worth
  more the more flow you carry (glow). Records kept on the computer: furthest, top speed, beacons, sparks, glow.
- Checks: 37 movement (vault boost, flow, surf added), 24 endless (5 seeds, 600 m at a jog and 4 km at a sprint
  without a fall, sparks on the line, top speed over 16 m/s).

### Wall-running first, diamonds, the brutalist look (13 December 2026)

Shay: pickups as cool diamonds; more of a wall-running parkour game like VHOLUME; a huge visual update; remove
the vault system (jump over things, slide under them).
- No vaults and no running up onto things: low obstacles (pipes, air-con units, crates and drums, skylights, all
  under 0.9 m) are jumped, high ones (ducts, gantries) slid under. Clipping a top in a jump lifts you over it; a
  clean jump over something builds flow. Ledges higher than a jump are still climbed (with jump) or caught.
- Wall-runs: catching a wall kicks you faster along it, runs last longer, walls are caught from a little further.
  Wall-run chasms now come with two to four walls left and right in turn (run one, kick to the next), and now and
  then one long run along a tower face. They are the most common section; landings after them are long and clear.
- Diamonds: cut brilliants, clear and fiery (they bend and split the light), with a glow and a flashing glint;
  they burst into shards when taken; one in five is a rose diamond, worth three times as much.
- The look, after VHOLUME's brutalism: sand-coloured board-marked and cast concrete (ambientCG, CC0), brutalist
  facades (ribbon windows between fins, deep waffle recesses, slit monoliths), fins and cornices on every
  building, a skyline of cantilevered towers, stepped tiers, finned slabs, concrete drums, bridges and huge
  monoliths in the haze; a hazy purple-gold sunset sky (Poly Haven, CC0) with the haze kept warm and never blown
  out; red ribbed run walls with chevrons. Ambient occlusion, a warm filmic grade, vignette, grain and a radial
  speed blur. A Graphics setting (High with ambient occlusion, or Fast).
- Districts: The Monoliths (sand brutalism), Glass Heights, Rustyards.
- Checks: 38 movement (no vaults, clean hurdles, the lift over a clipped top), 24 endless on 5 seeds.

### Section 01 first (13 December 2026)

Shay's correction: this is a forward-moving parkour runner, not open world. The level geometry is the attraction:
suspended platforms, narrow walkways, big gaps, walls built for wall-running, wall-jumps, ramps, pillars, tunnels,
slides, climbs, at different heights, turning sideways and vertically. Handcrafted sections joined by a generator
that guarantees every route is playable. Six environments (brutalist city, industrial complex, floating
architecture, urban rooftops, overgrown structures, mountain facility) and weather (rain, storms, fog, snow,
sunset, sunrise, night, overcast) that change while you run. Before any of that: one fully playable section,
movement and level design perfected together, worth playing again and again.
- Section 01, "The Monolith Gate" (`src/world/course/monolith.ts`, built from `course/kit.ts`): the start roof
  with pipes to jump; four slabs on pillars stepping over the drop; a long jump down onto a great slab; a slide
  under a beam; a wall-run across a chasm; a turn west into a lamplit tunnel (slide in under its mouth); a ramp
  launch over a gap onto a narrow roof; a turn south into a wall-to-wall chimney; three walls up a tower; a
  walkway curving over the clouds on one pillar; the gate. About 300 m, 27 diamonds (3 rose), 6 checkpoints.
- It is the default mode now: a timer from the start line to the gate, checkpoints (a fall puts you back at the
  last one, facing on), best time and best diamonds kept, R to run it again. `?mode=endless` keeps the endless
  city as a preview; `?gym` the movement gym.
- The look (`look/courseLook.ts`): an overcast gradient sky, a drifting sea of cloud far below, teal-grey fog the
  concrete sinks into, soft warm light, warm lamps in the tunnel and at the gate. Pale panelled and cast concrete
  (ambientCG). Decor now has world-scale texture coordinates, so a 100 m pillar is not one stretched texture.
- `scripts/course-checks.ts`: a bot runs the route with the real movement (slab hops, long jump, slide,
  wall-run, tunnel, ramp launch, chimney wall-run and wall jump, three wall climbs) to the gate without a fall:
  28.5 s, 22 of 27 diamonds on its line.
- Next: Shay plays it; tune spacing, timing and feel from what he says; then Section 02 in another environment,
  then sections with designed entrances and exits that the generator joins, then weather.

## Five places, one run (13 December 2026)

Shay: "make the map huge… a bunch of different obstacles… wall running where u have to go up… really enhance
the graphics… different types of terrains, rain, snow, sunny, hurricane… almost like u are changing dimensions".
- The run is five places joined by rifts: The Monolith Gate (high cloud turning to sun), Neon Downpour (rooftops
  at night in heavy rain, lightning), Whiteout (a mountain plant in a blizzard that clears to blue), The Eye
  (a plant in a hurricane: slanted rain, flying debris, lightning, wind that leans on you in the air, then the
  calm and sun in its eye) and Golden Hour (old ruins at sunset, drifting light). About 2 km, 139 diamonds, the
  bot's run about 172 s. Coming through a rift keeps your speed; the screen flashes the next place's colour.
- Each place has a start look and an end look (`look/worlds.ts`); the weather turns as you go. `courseLook.ts`
  is driven by them (sky with stars and lightning, cloud sea, fog, lights, re-baked reflections);
  `look/weather.ts` draws rain, snow, debris and motes on the GPU and throws lightning; `look/rift.ts` the rifts.
- Looking up on a wall-run climbs it (`WALL.rise*`): about 6 m a wall. Spires are staggered facing walls: climb
  one, wall-jump to the next, climb that, off the last onto a roof up to 26 m higher. A wall-run that meets a
  roof's edge climbs onto it. Vents (grates across a roof) throw you up onto higher roofs (`Mover.launch`).
- New pieces (`course/kit.ts`, `course/path.ts`): crates, rail fences, AC units, kerbs, ducts to slide under,
  climb walls with arrows, vents, narrow rails, rift frames; each place has its own materials (new Poly Haven
  scans: snow, rock, old stone blocks, rusted metal, asphalt). `course/places.ts` lays the four new places out
  with `Path`, piece by piece, and puts towers, mountains, chimneys or ruins round them clear of the line.
- `scripts/course-checks.ts` runs every place with the bot (`scripts/course-bot.ts`, now steering a little way
  along the line ahead), from the start and from every checkpoint.
- First-person arms: `look/viewmodel.ts` draws `public/fps/arms.glb` over the world in its own scene (sway, bob,
  slide dip, wall lean) and plays its `draw` clip on spawn and at every rift. The file is not in the repo or the
  public build (`.gitignore`, `artifact-build.mjs`): the one Shay exported from Blender is CS2's knife and arms.
  The game runs without arms when the file is missing; his own arms and knife can drop in under that name.
- The arms now shipped are "FPS Butterfly Knife" by BURNER (@Alexander_Ovelar, Sketchfab, CC BY 4.0; credit in
  `public/fps/CREDITS.txt` and on the pause card). Converted to glTF, textures down to 1024. Its one 33 s
  timeline is cut into draw, idle, attack, attack2 and inspect by `public/fps/arms.json`. Click slashes (the two
  attacks take turns), F flips the knife.

## Corners, zip lines, real roofs (13 December 2026)

Shay: use the whole knife animation, flips at random while sprinting, arms further forward; the map still looks
AI-made and like running in a straight line: more realistic, more fun, more to do.
- Arms sit 11 cm further forward (smaller on screen). `inspect` (F) is the whole flip sequence; three tricks cut
  from it play at random every 5–14 s while sprinting.
- Courses turn corners: `Path.turn(angle)` lays a corner roof and turns everything after it (the builder and
  decor take a frame; textures keep their tiling). A place's turns add up to none, so it ends heading -z.
- Zip lines (`Path.zip`, `Mover.zip`): jump at the cable by the edge and ride it down to a roof far below, faster
  the steeper it is; jump to let go. Slopes to slide down (`Path.slope`).
- Real roofs: a low wall along both sides, and by them AC units, generators, barrels and crates (Poly Haven
  models), water tanks on legs, aerials and dishes, skylights, stair huts with a lamp.
- The night city: towers with each window drawn on its own (dark glass, some lit warm or cool behind blinds,
  whole stretches dark), set-back plant rooms, masts, crowns of neon on a few. The ruins: roofless stone houses
  with empty windows, colonnades, cypresses, ivy, in place of the floating rocks.
- The run is now about 2.5 km; the bot takes 221 s from the first roof to the last rift.

## Runaway on the hub; menu, loadout, minimap (13 December 2026)

- The game is called Runaway and is on Solo Hub (`games/runaway`, built by `solo-build.sh`; `test/runaway.mjs`).
- The arms' field of view follows the player's (`Viewmodel.followFov`).
- Menu (`ui/menu.ts`, `index.html`, `style.css`): Play, Places (start from any place reached; practice runs do
  not count), Loadout, Settings, How to play, over Shay's cover art (`public/menu/cover.jpg`).
- Loadout (`game/prefs.ts`, `Viewmodel.setCamo/setSkin`): 37 camos from Shay's own textures
  (`public/camos`), painted where the knife is red (keeping its light and shade) or on the steel too; six skin
  tones (a tint on the arms).
- Minimap (`ui/minimap.ts`): every upward face of the place drawn once from above; a round window turned to the
  way you face, with the line, diamonds, checkpoints, the rift, and a rim mark and distance to the next thing.

Next (Shay, with reference pictures of brutalist megastructures: enclosed concrete canyons, great curved walls,
bridges on single piers, small lit window slits, corridors with wall lamps, pipes, cables and neon signs):
- Make every place look built, not generated: walls close on both sides of the line in stretches (canyons and
  corridors, not only roofs in the open), concrete with formwork joints and tie holes, curved and battered walls,
  beams and bridges overhead, lit slits, lamps with light pools, pipes and cable runs; better CC0 models.
- The Monolith Gate's blocky fog towers; Whiteout's and The Eye's backgrounds; the flat magenta climb walls.
- Tattoos (the arms' UVs are the whole-character Mixamo atlas: find the arm islands first); more knife models.
- Optional side routes with bonus diamonds; more places; multiplayer ghosts through the hub's relay.

## Built, not generated: 0.3.0 (13 December 2026)

- `formwork()` (materials): cast concrete with shutter-panel joints, tie holes, pour tones and rain streaks, and a
  bump map; one tint a place (`formPale/Grey/Night/Cold/Storm/Warm`). `pool()`: additive pools of lamplight laid
  as decals (`Decor.decal`), so a canyon can have twenty lamps for no lights at all.
- `Kit.megaWall`: a solid great wall beside the way with fins, coping, rows of slits (some lit), pipes and lamps;
  `beamAcross`, `cables`. `Path.roof({ walls: 'left' | 'right' | 'both' })` makes a roof a canyon;
  `Path.corridor` runs through the inside of a block (ribbed ceiling, lamps, pipes, the mass over it).
- `course/scenery.ts` `megastructure()`: monolith, drum, gate, slab, cooling, stack, viaduct; `Path.megastructures`
  scatters them clear of the line, low near it and tall further off. The Monolith Gate's fog boxes are gone.
- Each new place has a walled first roof, a canyon, and a corridor. The run is about 2.7 km; the bot takes 230 s.

Next: tattoos (find the arm islands in the Mixamo atlas); optional side routes with bonus diamonds; more CC0
models on the roofs and in the corridors; Golden Hour's floor is too orange; a sixth place; ghosts of friends'
runs through the hub's relay.

## Tattoos: 0.4.0 (13 December 2026)

- `look/tattoos.ts`: each sleeve is drawn as black ink on a sheet (512 round the arm by 1024 down it; the top two
  thirds are the forearm, the rest the back of the hand). `Viewmodel.bakeSleeve` works out, once, where on a
  forearm every texel of the arms' skin is (from the mesh's own UVs and the forearm bones), so any sheet wraps
  both arms without seams; `setTattoo` inks the skin texture. A new design is one more entry in `TATTOOS`; a
  flat picture of Shay's own could be drawn onto the sheet the same way.
- Night and storm canyons: sodium lamps, `poolDim`.

Next: optional side routes with bonus diamonds; more CC0 models on the roofs and in the corridors; Golden Hour's
floor is too orange; a sixth place; Shay's own tattoo art as sheets; ghosts of friends' runs through the relay.

## Bonus lines and more models: 0.5.0 (13 December 2026)

- `Kit.bonusClimb` / `Path.roof({ bonus: 'left' | 'right' })`: a marked climb wall along a roof's side and a deck
  at its end; three rose diamonds flagged `bonus` (gold on the minimap, counted apart on the HUD, a banner as
  each is taken). One in every place; the checks ride one (`course-checks.ts`).
- Ten more CC0 models (`public/props`, packed by a gltf-transform script to 512 px WebP and at most 12k
  triangles): road barriers as a hurdle (`'barrier'`), lamp posts, utility and power boxes, cameras, gas
  bottles, cement bags, tyres, crates, rubbish bags, in the rooftop clutter and on the great walls.
- Golden Hour's floor is pale worn concrete; `formNight` is lighter.

## The Deep: 0.6.0 (13 December 2026)

- A sixth place between The Eye and Golden Hour (`buildDeep`, `PLACES` key `deep`): cold blue-grey fog, light
  from high up, no weather. `Path.bridge(len, bend)` is a walkway curving on one pier. Materials `formDeep`,
  `deepFloor`, `poolAmber`.

## Studio, finishes, a new face: 0.7.0 (13 December 2026)

- `look/skinpaint.ts` (`SkinPaint`): the arms' skin at 2048, with every texel's place on the arm in the rest pose
  (position, normal) in a grid. A brush is a ball in space (`stamp`), so strokes cross the picture's seams; a
  stroke builds to its opacity, not past it; undo and redo; glowing ink goes to the skin's emissive map; images
  (`Sticker`) are projected onto the arm and can be moved, sized, turned, used as ink or in colour. Layers: skin,
  ready-made sleeve, paint, images. Kept in localStorage `runaway-ink` (two PNGs and the images).
- `ui/studio.ts` (`Studio`): the arms on a stand (the rest pose, a BVH for aiming), orbit and zoom, the dock in
  index.html (`#studio`). The game draws its scene through the arms' pass while it is open.
- The knife is a `MeshPhysicalMaterial`; `Viewmodel.setFinish(Finish)` (metal, polish, tint, clear coat, pearl,
  glow colour and strength, where it glows: handles, inlay, blade, all; pulse). `FINISHES` in `game/prefs.ts`.
  `'steel'` as a camo strips the handles to bare metal.
- The menu (`ui/menu.ts`, index.html, style.css): a rail of numbered plates, the best run across the top, places
  as cards with pictures (`public/menu/places/<key>.jpg`, taken with `/tmp/tools/pk-thumbs.mjs`; retake them when
  a place changes), the loadout with your hands live beside it (`Viewmodel.showAt` / `present`), a result card
  with each place's split. What is behind the menu is its `mode()`: the cover, the game held still and blurred,
  the hands, the studio. The game is paused while the menu is up (`paused()` in main.ts).
- Type: Barlow and Barlow Condensed (OFL), inlined into the stylesheet from `src/fonts`.

## Rifts without a hitch, momentum, light at night: 0.8.0 (13 December 2026)

- `warm()` in the course stage (main.ts): each place still to come is put in the scene alone, drawn once small
  from above and its looks baked, one place every few frames while the menu is up (after everything has loaded).
  `/tmp/tools/pk-hitch2.mjs` counts new shader programs on entering a place after warming: it must print none.
  The place's lamps are a fixed pool of ten lights handed to the nearest lamps (`CourseLook.tendLamps`): the
  number of lights never changes, so nothing recompiles. Skies are baked once each and kept. The minimap keeps
  each place's picture.
- Tuning: `RUN.overDrag` 1.3, `LAND.keep` 0.9, coyote and buffer longer, `WALL.reach` 1.1, `ease` 14, `grace`
  0.24, `jumpAlong` 1; rising: `riseFrom` 0.08, `riseFull` 0.32, `riseSpeed` 6.2, `riseTime` 1.7, no slowing,
  `riseAngle` 0.56 (the climb is as steep at speed), `overTop` 3 (a wall-run mantles a roof edge that far up).
- `Path` thing `'boost'` (a strip; `Mover.boost`, `BOOST`), on the long roofs. `Path.climb` is no longer used.
- Rush (`Mover.rushNow`, `RUSH`): diamonds charge it (0.1, rose 0.2, bonus 0.34), E or Q sets it off.
- Neon Downpour and The Eye's start are much lighter; more lamps along every dark place.

## Laid out for flow, and the look of the works: 0.9.0 (13 December 2026)

- New pieces in `Path`: `surf(side, len)` (only on a leg heading the way the course starts: the mover takes a
  ramp's line to run along z), `chain(side, walls)`, `roof({ hoop: true })` (a frame over the gap;
  `Mover.hoop`), `secret(from, to, side)` (two blocks and an express zip between roofs by their number in
  `Path.roofs`; `scripts/secret-scout.ts` lists the lines that are clear and fall all the way: run it again
  whenever a place's pieces change, since the roof numbers move). `LAYOUTS` in places.ts are the places as laid,
  before their end and scenery.
- Slabs are 12 m long: at 25 m/s a jump carries 12 m, at a plain sprint 5, and both must land.
- The bot (`course-bot.ts`) rides surf ramps (act `'surf'`), goes through hoops, and drops a jump whose gap it
  has already flown over. The checks ride every secret line from its perch and test that it is clear.
- `floorNear` (path.ts): a fall is being 10 m under the lowest of the course within 40 m.
- `WALL.fast` 22: walls add no speed above it; a wall jump keeps the speed along the wall, not the whole of it.
- Scenery is megastructures everywhere (`Path.megastructures`); the slab kind has slots, not panes. Skins'
  `run` walls are formwork. `deepFloor` is tiles. `look/rift.ts` is new (`Beyond`: the next place's sky).
- The menu's place pictures were taken again.

## The clock, more knife, guards: 0.10.0 (13 December 2026)

- The best run (localStorage `parkour-run`) carries `marks` (its time at each checkpoint, `place:checkpoint`) and
  `layout` (`LAYOUT` in main.ts: raise it whenever the places are laid out again, and old times are dropped).
  The ten best runs are in `runaway-runs`. The HUD's head shows the gap (`#hud-distance em`).
- `arms.json`: `trick4` (frames 0-66, a toss and catch), `inspect2` (556-660: closed with both hands, put away,
  drawn again), `attack3` (724-792, both attacks, at 1.3x: `speed` in arms.json). The pack has only two attack
  moves; frames 66-184 are the closed knife held with small fidgets and are not used. `Viewmodel.attack` and
  `inspect` take turns through every clip named `attack*` / `inspect*`.
- Guards: `game/guards.ts` (the rule: `Guards.target`, `takedown`, `update` for shoves; `GUARD` for its numbers),
  `look/guardFigures.ts` (figures of capsules and boxes, posed by code: easy, alert, shoving, thrown down),
  `Mover.dash` and `Mover.shove`. `'guard'` is a `Thing` on a roof. In main.ts the course stage's `focus(held,
  realDt)` gives the time scale (slow while locked, a hit-stop as a blow lands) and turns the view to him;
  `strike()` is the click. The run's clock is not slowed. The checks' bot ignores guards; the checks strike one
  and run into one.

## Clear roofs, the first place rebuilt, the new cover: 0.11.0 (13 December 2026)

Shay, after playing 0.10.0: "much better"; now the maps and their quality above all; too much placed around
that breaks momentum; the stairs in the first place annoy; keep making more levels and upgrading the maps; keep
the menu getting more advanced and interactive; keep the game smooth, with ideas of our own. He keeps Blender
open for anything that needs making there, and gave two more texture folders (read only): `...\A-SolosWeapon\
DDS textures\DDS textures` and `...\A-SolosWeapon\@solo.designs Textures` (weapon camos and jewellery
textures; the flat atlases, the ChatGPT-named images, named people's textures and the GTA casino floor were
left out).

- `buildMonolith` in places.ts replaces the handwritten Section 01 (monolith.ts now holds only the types).
  `BUILDERS` is every place in order. `LAYOUT` 11.
- `Path.clutter`: nothing inside the roof's middle seven metres; big things outside on brackets.
- Vent roofs are 46 m long (at 26 m/s a vent carries you 33 to 38 m).
- The cover is `public/menu/cover.jpg` (Shay's art; the hub card `games/runaway/thumb.svg` has it inside).
  `#cover` and `#snow` in index.html; the accent colour is `--pink` (now red) in style.css.

## Emberfall, rails, halls, the double jump: 0.12.0 (13 December 2026, night)

Shay, going to sleep: work through the night without waiting, make it feel finished by morning; really
satisfying sounds, nothing annoying (NEXT: 0.13.0, the game has no sound yet); and his friend asks for a double
jump, for height and momentum.

- Seventh place `ember` (worlds.ts, EMBER skin and `layEmber` in places.ts), sixth in the run. `LAYOUT` 12.
- `Path.grind(len, drop)` (a rail: a zip with `grind`, ridden standing), `Path.hall(len, {things, over})`
  (columns, light shafts; `over` puts a secret roof line above), `arch` on a roof, `paint()` (lane dashes,
  joints), `megastructures(..., {scale})` for the far ring.
- Double jump: `JUMP.air/double/doubleAdd/doubleBoost` in tuning.ts, in `onAir` after the wall kick-off (a
  wall in reach still wins); `airJumps` resets on leaving the air. Event `doublejump`. The bot does not use
  it, so every line is still makeable without it.
- `FLOW.max` 7 with `RUN.overDrag` 1.3 (the endless check fails with a lower drag).
- course-checks: every place's bot run stays under 30 m/s (a higher top means it caught a secret by accident).
- Place pictures: `/tmp/tools`-style shots cropped to 520 x 325 in `public/menu/places/<key>.jpg`.

## Sound, medals: 0.13.0 (13 December 2026, night)

- `src/audio/sound.ts`: every sound is made from oscillators and filtered noise (no files, nothing to license).
  One-shots (`moves(events)` for what the mover did, `diamond`, `checkpoint`, `rift`, `finish`, `hit`, `swish`,
  `flips`, `thunder`, `menu`), loops that follow a `Frame` each frame (`update`: wind, slide, surf, rail, zip,
  rain, fire, hum, footsteps by distance, the pad's chords), and `Volumes` in the prefs. It starts on the first
  key or click. `build(ctx)` takes an offline context too: `/tmp/tools/pk-s.mjs`-style checks render every
  sound and measure it (no clicks, no stuck tails, peaks under 0.6). NOT YET HEARD BY ANYONE: it was balanced
  by measurement only. Shay's ears decide what stays.
- `Viewmodel.onPlay` tells the sound which knife clip started; `Weather.struck` tells it lightning struck.
- `src/game/medals.ts`: `PAR` per place (the checks' runner's time; course-checks fails if a layout moves it
  more than 8%), `medalFor`, `nextMedal`. `best.legs` keeps your best time through each place.

## The ghost, hints: 0.14.0 (13 December 2026, night)

- `src/look/ghost.ts`: `Recorder` writes [time, x, y, z] ten times a second for each place of a counted run;
  the best run's `Tape` is kept under `runaway-ghost` (with `layout`, so a new layout drops it); `sample` finds
  where it was at a run time; `GhostFigure` is the runner (no collision, no sound, fades as it nears you).
  It only shows on a counted run from the first place. `prefs.ghost`.
- Hints: `LINES`, `hint`, `coach` in the course stage; told ones are kept under `runaway-hints`; one at a
  time, five seconds apart, what needs a key before what works by itself. `prefs.hints`. `#hint` in the page.

## High Harbour, the swing: 0.15.0 (13 December 2026, night)

- Mover state `swing` (`Mover.swing(pivot)`, `onSwing`, `SWING` in tuning.ts): caught in the air within reach
  of a hook, the line is a rod; your speed turns along the arc at once; it lets go past the bottom (sooner and
  flatter the faster you are) with `launched` set so the arc carries. `mover.rope`, `mover.hands` for drawing.
- `Path.swing(gap, then)`: gantry, hook 8 m out from the edge (so running off catches it), far roof 56 m long
  and 2 m lower. `swings` in the course data, `nearSwing` in path.ts; the bot catches them like zips.
- `look/ropes.ts` draws the lines (in your hands while you swing, swaying back after).
- Place `harbour` (worlds.ts; HARBOUR skin; `layHarbour`/`buildHarbour`; structures `crane` and `boxes` in
  scenery.ts; materials harbourDeck, harbourSteel, box*, craneYellow: flat colour with the iron's ribs, no
  scanned colour, which is what makes it read clean and white). Fifth of eight. `LAYOUT` 13, `PAR` has 8.
  With the sun low everything stood in the long shadows of the giants behind: it is at 33 degrees or more.

## Swings in the older places, painted decks: 0.16.0 (13 December 2026, night)

- Neon, Whiteout and The Eye: `p.swing(22, ...)` where `p.slabs([...])` and the roof after it were. Their
  secret lines still hold (scouted). `PAR` 41.5, 43.5, 47.5. `LAYOUT` 14. Golden Hour keeps its slabs.
- Camera: `arc` (the view pitches with the swing), a dip on catching the line, a nod on letting go.
- `look/signs.ts`: `deckSign` paints each place's number and name on the deck at its start (a mesh in the
  place's group, not collision). Dark paint on the pale places, lit paint in Neon and Emberfall.
- `megastructure(..., signs)`: bars of light on towers (`megastructures(..., { signs })`), on in Neon.
- movement-checks: the swing, jumped and run off the edge.
- Not done: a live ahead/behind readout against the ghost; arms reaching up on a line.

## Live ghost gap, totals, results: 0.17.0 (13 December 2026, night)

- `ghostTimeAt` (look/ghost.ts): the tape's time at the sample nearest where you are; the course stage sets
  the HUD's `gap` from it four times a second (the same field the checkpoint deltas use).
- `game/stats.ts`: `Stats` (totals under `runaway-stats`), fed from the frame loop and the course stage; shown
  by `Menu.setStats` in `#totals` on the Records page.
- Results: `seconds` (the time counts up), `bar` (towards the next medal). `KeyT`: `stage.respawn`.
  `MenuHost.now()`: the Resume button says where the run stands.

## Second look pass: 0.18.0 (13 December 2026, night)

Looked at every place again from its checkpoints. The Eye was the muddiest (rust floor, olive board walls).
- The Eye: `stormDeck` is flat dark steel with the plate's normal map; `formStorm` is grey cast formwork.
- Golden Hour: `ruinStone` lifted (a colour above 1).
- `Path.masts()`: masts with an arm, a light and a wire down the open sides of roofs 34 m and longer, clear of
  the secret lines; called in every builder after its secrets. Drawn only.
- Whiteout, The Deep and Emberfall were left as they are: they read well.

## Blue Hour, the big run, slides that keep speed: 0.19.0 (14 December 2026, night)

- Place `bluehour` (last of nine; BLUE skin: blueDeck, glassTower (a mirror-like standard material, no map),
  whiteCast, glassRun). `Path.skijump(len, drop, gap)`: start gate, ramp on legs, a 12 m flat, then `launch`
  over the gap onto a 64 m roof 3 m lower. `LAYOUT` 15. `PAR` has 9.
- FOUND: `SLIDE.maxSpeed` (18) clipped any slide, however fast you came into it: the reason slopes and beams
  bled speed. Now a slope pulls you up to 27 and never takes away what you had. The checks' runner is 3 to 9 s
  quicker in six places; every `PAR` was reset to its new time.

## Finish pass: 0.20.0 (14 December 2026, night)

Every text the player reads was gone over (How to play rewritten in four short parts: the basics, what
carries you, diamonds and guards, the clock; the news list cut to four; the rail's small lines; the slide
hint). A first run from a clean profile was looked at page by page. No layout changed.

## A controller, three options: 0.21.0 (14 December 2026, night)

- `Controls.poll(dt)` reads the first standard gamepad each frame; `padDriving` (Start toggles it) lets the
  game run without the pointer locked (`controls.live` is what `paused()` asks now). Buttons that are keys
  elsewhere go through `onKey` ('PadStrike', 'KeyE', 'KeyF', 'KeyT'); the left trigger answers `held('KeyQ')`.
  Checked with a made-up pad in Electron (`/tmp/tools`-style: override `navigator.getGamepads`). Not tried
  with a real one. The menu is not worked by the pad.
- `prefs.invertY`, `prefs.calm` (rift and takedown flashes at a quarter, lightning at a fifth), `#fullscreen`.

## Measured, and left alone (14 December 2026, night; no release)

- Load: on the two-core test machine with software drawing, a reload takes about 14 s to be ready. 8.5 s of
  that is before any place is built (the page's script, the renderer and its passes), building the nine places
  takes 3.2 s (0.2 to 0.65 s each), and their meshes and collision 0.3 s. Building places only when needed
  would save at most those 3 s here and about a third of that on a gaming PC, for a real risk of breaking the
  totals and the menu, so it was not done. If Shay finds the first load slow, that is where to look next.
- Arms up on a line: tilting the whole arm rig up shows the cut end of the forearm; a smaller tilt could not be
  told apart from the draw clip in a still. Taken out again. It needs a made clip, not an offset.

## Shay's first notes on the sound: 0.22.0 (14 December 2026, morning)

He played it: "running sounds, walking sounds, and sliding sounds are a little too loud and it's like whooshing
sounds". Cause: every footstep carried a burst of filtered noise, the wind loop sat at 0.3 to 1.2 kHz, the slide
was white noise. Now: `step` is two short tones and a 12 ms tick; `wind` is pink noise at 150 to 500 Hz, later
and lower; `slide`/`surf`/`scuff` are low pink bands at a fraction of the level; a `move` bus and volume
(`Volumes.move`, default 0.7) carries feet, slide and wind. Still made blind: his ears decide again.

His list for the day (in his words: keep working through the day): better running/walking/sliding sounds
(this); more things that stand out like the tattoo studio (customisation, maps, graphics); better map design;
multiplayer that makes sense; a time leaderboard of every Solo Hub account; more modern UI everywhere.

## The leaderboard, through the hub: 0.23.0 and Solo Hub 1.0.13 (14 December 2026, morning)

Shay asked for "a time leaderboard that has every account made on solo hub", was told it means changing the
relay and the hub app and a hub release, and answered "i give u approval to do what u think is best".
- Relay (`relay/social.mjs`): `score` keeps an account's best time per board in the social file; `board`
  answers with everyone who has one, quickest first, names only. The relay picks this up from `main` when it
  next restarts (`relay/update.mjs`); until then boards do not answer and the page says so.
- Hub: `Social.score/board` (app/social.js), passed through `main/main.js` (a game may only use boards under
  its own id) to `window.__SOLO_HUB.score/board` (version 2). Hub 1.0.13.
- Game: `game/board.ts`; times given at each rift and the finish, and the kept bests when the game opens; the
  Leaderboard tab (`Menu.showBoard`). Nothing stops a made-up time: it is a board among friends.

## Races: 0.24.0 (14 December 2026, morning)

"i want a way we can implement multiplayer and make it make sense": races, not co-op. It is a time-trial game,
so the others are there to be beaten to the line, and nobody gets in anybody's way.
- `game/race.ts`: the room (host or guest on `/coop`), the roster, rules (whole run or one place), GO after a
  5 s count, positions 12 times a second through the host, finishes, the end, again. Wall-clock times.
- Course stage: `race.onGo` puts you at the start; `racing` holds you through the count and sets the clock;
  the line ends your race (`race.finish`); other racers are `GhostFigure`s with name tags (`others`), on the
  minimap too; `#race-hud` is the standings. A race runs as `practice`, so nothing of it is kept.
- `ui/racePage.ts`: the Race tab. `?join=CODE` goes straight into a room. The game is not paused during the
  count even without the mouse, so a guest sees it start.
- Checked by `test/runaway-race.mjs` (two hubs, a local relay). Not yet played by people.

## Your runner, and photographs: 0.25.0 (14 December 2026, morning)

Shay: the tattoo studio is the best thing in the game, "we need more stuff like that, that just stand out".

- `look/runner.ts`: `RunnerLook` (body, trim, style light / glass / chrome / wire, head bare / hood / cap,
  trail off / ribbon / sparks / echo, trail colour, aura), `cleanLook` (anything that arrives from another
  player goes through it), `RunnerFigure` (the figure the ghost used, now dressed) and its `Trail`.
- `ui/runnerPage.ts`: the page (swatches, a hue slider for each colour, picks) and `RunnerStage`, the runner
  running on the spot on a turntable beside the panel, drawn in the arms' pass like the tattoo studio's stand.
- Kept in prefs (`runner`). The ghost wears it without the trail, dimmed. In a race it goes out in `hi` and
  in the host's `roster`, and `race.relook()` sends a change made in the room; `test/runaway-race.mjs` checks
  that each side sees the other's.
- `ui/photo.ts`: P on a run (never in a race, whose clock does not stop). The world's pass is drawn through
  the photographer's camera, the arms' pass is off, the HUD hidden; the looks are CSS filters on the canvas
  and are put into the saved PNG through a 2D canvas with the same filter.
- The rail has ten doors now and draws in on a window under 900 px tall.

Not done: an emote or a pose picker for the photograph's runner (it stands in a running pose); a hat or a
pack from a model (everything is built from boxes and spheres, so it is ours).

## More camos: 0.25.1 (14 December 2026, morning)

Shay put 59 pictures in `Downloads\Camos` and asked for them in the loadout. Six are textures he made (the
PNGs, saved together): those are in. The other 53 are pictures saved from the web (other people's art,
photographs, a shop's product shot), which the game may not pass on, so none is in. In their place
`scripts/make-camos.py` makes 28 camos of the same kinds from numbers alone: five leopards (rosettes on a
jittered grid), three liquid chromes (a height field lit through a striped sky), four pours and an ink (warped
noise through a colour ramp), two op-art bursts, two glitter swirls, two Julia sets, an agate, a night of
glints, crushed foil, veins and cells (nearest-point distances), a tie-dye, a heat map, a glitch and sonar
lines. Every one has a seed, so the script gives the same files again. 109 camos, new ones first.

## The menu and the HUD, one system: 0.26.0 (14 December 2026, morning)

Shay: "keep upgrading the uis making them more modern".

- Scale: `fitUi()` in `main.ts` sets `--ui` (1 at 1440 x 860, never under 1, up to 1.6) and the body classes
  `short` / `tiny` from the room left once scaled; `#menu` and every HUD piece take `zoom: var(--ui)`. The
  cover's left edge follows it. The lock brackets and the tattoo studio are not scaled (they place themselves
  in screen pixels).
- The rail: ten boxed plates became one glass sheet with group labels; the sub-line opens on hover, focus or
  when the door is the open one. Tests click `[data-tab]` and `[data-act]` as before.
- News: four title lines with a short gloss each. Keep it to four.
- Focus rings everywhere (`:focus-visible`), one easing (`--ease`), reduced-motion respected.
- Looked at on 1280 x 800 and 1920 x 1080 with `/tmp/tools/pk-ui.mjs` (every page, a results card, the HUD).

Not done: the tattoo studio's own chrome; a pad-first focus order for the loadout grid; the pause page was
not looked at by eye this round.

## The Eye, composed: 0.27.0 (14 December 2026, morning)

Shay: "we need some better map design". One place at a time; The Eye was the plainest.

- The route (`layEye`): an opening deck, `grind` down, `swing` x3 with `turn(0.45)` between (the bend), `hall`,
  `turn(-0.9)`, `chain`, `zip`, `spire`, then `slope`, `launch`, `rail` in one straight line to the rift.
- The Eye itself is drawn in `buildEye` in the world's frame from the middle swing's hook (`eye.at`, `eye.yaw`
  kept by `layEye`): 36 rods on a 27 m circle, a lit inner line, two legs. Decor only, nothing to hit.
- Secrets: roof 3 to 6 on the left (inside the bend) and 11 to 13 on the right, from `secret-scout.ts eye`.
- The bot runs it in 44.4 s; PAR 44.5. `LAYOUT` 16.
- From the very first roof a megastructure stands between you and the ring; it shows from the first swing on.

Next places to compose the same way, plainest first by eye: The Deep, Whiteout.

## Watch it back: 0.28.0 (14 December 2026, morning)

- `ui/replay.ts`: `Replay` plays a `Tape` (look/ghost.ts) with a `RunnerFigure` and its own camera. Shots:
  chase, side, fixed (a point the runner is about to pass, checked for a clear sight with the place's
  collision world; falls back to the chase). Auto cuts 5 s / 4 s / until passed. Cameras come in along the line
  from the runner when a wall is in the way. A fall put back at a checkpoint is a cut.
- The stage gives it `enter(i, false, true)` (quiet: no knife draw, no "reached"), the look blend and weather
  for where the runner is, and puts place 1 back when it closes. `canReplay` is false during a run or a race.
- `lastTape` is the run just finished (kept only until the next one); the best run's tape is the ghost's.
- `drawFrame` draws it like photo mode: the world's pass through the replay's camera, the arms' pass off.
- Looked at with made-up tapes laid along the places' lines (`/tmp/tools/pk-rp*.mjs`): the three shots, the
  bar, crossing from one place to the next, photo mode from a paused replay, Esc back to the Records page.
  Not looked at: a real finished run's "Watch it back" on the results card (only the Records route was run).

Not done: slide, wall-run and swing poses (the tape has positions only: record the mover's state and bump the
tape's version); sound under it; a pad.

## Shay's ped as the runner: 0.29.0 (14 December 2026, morning)

HELD, NOT RELEASED (Shay, 08:50: "Noone should see any place holders"). The code below is on the `parkour`
branch only; `games/runaway` is still the 0.28.0 build and `main` has none of it. It goes out when the ped
wears his clothes and a first-run character creator picks them: "when they first load in they have to create
there character, they can still change there character later". His own legs, feet and the grey shorts made
here come off under his trousers and shoes ("remove the legs and feet... the upper body u can keep", "remove
the weird grey boxer shorts"): `ped.glb` now carries them as separate primitives (materials RW_legs, RW_feet,
RW_shorts) so each can be hidden. He says he made every piece in `Downloads\Clothing`; pieces that carry a
real brand's logo or signature design still stay out of the public game (CLAUDE.md). He also gave 22 Mixamo
clips in `Downloads\RunAway Animations` (allowed in a game when baked in; never commit the FBX files).

THE LOGO (Shay, 08:54): he made a mark for the game, a purple and silver lightning R (`art/logo-r.png`, his
own file with its own transparency, cropped; 512 px at `public/runner/logo-r.png`), and said: "if there is any
brand at all u can put this logo on it instead still keeping the texture". So a piece of his with a real
brand's mark on it is NOT left out: paint the mark out of its texture (the cloth's own colour and weave under
it) and put the R there. That replaces the rule above about leaving such pieces out. A piece whose whole
pattern is a brand's (an all-over monogram) still takes another variant or stays out.

Shay sent a ped (a body a friend made for a game of his: "its mine to use/own") and asked for it to be the
runner, with his own clothes to follow.

- In his Blender (sd_full_rig.blend, never saved by us; his objects untouched) the collection
  `Runaway_runner_test` holds `RW_body` (a copy, weighted automatically to the SKEL_ bones), `RW_shorts`
  (the body's own hip faces pushed out 14 mm, plus a hull round the open waist and leg tops; weights from the
  nearest body point) and `RW_skeleton`. Exported with deform bones only to
  `Documents\SoloHubParkour\runner-ped.glb`, here `public/runner/ped.glb`. Plain materials: the skin he had
  on it is a BlenderKit material and is not shipped.
- `look/ped.ts`: `PedRig` clones the file per figure and turns bones from their rest by rotations given in the
  model's space (`rest * (world^-1 * q * world)`), so no clip is needed: thighs, calves, feet, upper arms,
  forearms, a lean and a twist, a tuck in the air. `RunnerFigure` shows it in place of the figure of light when
  `look.figure === 'ped'` and the file has come.
- The file faces +z with its hips at the origin; `PedRig` turns it and lifts it a metre.

Next: his clothes, once he names the ones that are his own meshes with no real brand on them (Sollumz import
in his Blender, armature modifier to `RW_skeleton`, about 15k triangles an outfit, 1024 textures); then
slide and wall-run poses (record the mover's state on the tape); cleaner weights at the shoulders and hips.

## The ped's clothes, step 1: how a piece comes in (14 December 2026, 09:00; held with 0.29.0)

Two pieces are in `public/runner/clothes/`: `legs-sweats.glb` + `legs-sweats-a.jpg`, `top-hoodie.glb` +
`top-hoodie-a.jpg`. Nothing is wired into the game yet. How they were made, to do the rest the same way:

- Shay gave the freemode skeleton (`mp_m_freemode_01.yft`); it is on his PC at
  `Documents\SoloHubParkour\skeleton\` and is only a tool for importing: it is never shipped or committed.
  Sollumz 2.9 keeps a piece's weights only if that `.yft` lies in the folder it imports from, so each `.ydd`
  and `.ytd` is copied from `Downloads\Clothing` (read-only) to `Documents\SoloHubParkour\import\` beside it
  and imported with `bpy.ops.sollumz.import_assets(directory=..., files=[{"name": ...}])` (the operator's own
  skeleton arguments are ignored; his preferences are left alone). A `.ytd` imported the same way gives the
  texture as a new image (2048); the mesh's own diffuse slot is empty.
- Then, per piece: Decimate to about 13k triangles (`new_from_object` of the evaluated mesh), bake the object's
  transform in, fold the weights of helper bones (MH_, RB_, SM_...) into the SKEL_ bone that carries them
  (RB_x_ThighRoll into SKEL_x_Thigh), drop the doubled `.001` vertex groups, parent to `RW_skeleton` with an
  armature modifier, export a GLB of [RW_skeleton, piece] with deform bones only, UVs, and
  `export_materials='PLACEHOLDER'`. The texture is written at 1024 by copying its pixels into a new image
  (`foreach_set`) and saving JPEG; a `.copy()` of a scaled image will not save.
- Every texture is LOOKED AT before it ships. The sweats carried a real house's name on a black label, a bar
  code, and a red and green band: here the label was made plain black with Shay's R on it and the band turned
  to the R's purple and silver (done with PIL on the staged JPEG; the original is untouched on his PC). The
  hoodie (black, rows of small grey marks) carried no brand.
- `ped.glb` was exported again with the body in parts by material name: RW_skin (head and neck), RW_eye,
  RW_torso, RW_forearms, RW_hands, RW_legs, RW_feet. Shay: "some clothes might need the body and arms removed
  keeping the head and hands". He deleted the grey shorts himself; the file has none now, so `PedRig.wear`
  must not expect them. Without the torso hidden, skin shows through the hoodie.
- To fix: `legs-sweats.glb` is 2.1 MB (18k vertices with two UV sets and colours): export without the second
  UV set and the colour layers. Still to bring in: a second top and trousers, shoes, and the texture variants.

## Where it stands, and what is next

Runaway is nine places on one clock (The Monolith Gate, Neon Downpour, Whiteout, The Eye, High Harbour, The
Deep, Emberfall, Golden Hour, Blue Hour), with: wall-runs and rising wall-runs, double jump, slides that keep
speed, surf ramps, zip lines, rails, swings, vents, boost strips, rings, the big run; diamonds and rush; guards,
slow-time lock and takedowns; two secret lines in every place; checkpoints, medals, ten best runs, all-time
totals, the ghost of your best run with a live gap; hints; sound made in the game; the loadout (109 camos,
finishes, skins), the tattoo studio, the runner studio; photo mode; a replay of your run; a leaderboard and races through the hub;
a minimap; nine place pictures in the menu.

Needs Shay (nothing here can be judged from the workspace):
- The SOUND has never been heard by anyone. Levels and envelopes were measured, not listened to. He decides
  what stays; the music is a quiet pad and has its own slider.
- The looks made overnight: High Harbour (white, clean), The Eye (steel grey), Blue Hour (very blue glass).
- How the swing feels (catch, arc, let-go), and whether slides at full speed (no more cut to 18 m/s) feel right.
- The masts down the roofs' sides: do they read at speed, are they ever in the way of the eye.
- What he and his friend make of the guards, the secret lines and the medals' times once they have played.
- Better guard models and takedown animations if he has ones he may pass on; his own tattoo art.

Ideas not built:
- Arms reaching up on a line and on a zip (the pack has no such clip; it would be a pose made by hand).
- Things that move (lifts, a crane that swings a beam): the collision world is static, so this is a real job.
- Friends' ghosts through the hub (must not change `relay/`; a tape is about 100 KB).
- A tenth place; a daily seed of the endless city; a slow-motion replay of a run's best moment.
- The endless city and the movement gym are still reachable from the menu's foot and have had none of this.

### The ped's clothes, step 2: wearing them, and making your runner (done on `parkour`, 14 Dec; still held)

- **In the game.** `src/look/clothes.ts` lists what can be worn: a slot (top, legs, feet), pieces, variants and
  a colour to stand for each variant on its button. `PedRig.dress` (`look/ped.ts`) loads a piece's GLB once,
  binds it to the ped's own bones by name and gives it its texture (`flipY` off, sRGB, **repeat wrapping**: GTA
  pieces lay UV islands outside the square, and clamped they came out white down one leg). A worn piece hides
  the body under it (`COVERS`: trousers the legs, shoes the feet, a top the torso and forearms; head and hands
  stay). The ped is not drawn until all three slots are on, and nothing stands in for it meanwhile; the figure
  of light only if its files cannot be had. Cloth is `MeshStandardMaterial` at 0.77 colour and 0.3 env, or light
  cloth blows out white into the bloom. Glass, chrome and wire make the clothes of that too.
- **A look** carries `top`, `legs`, `feet` as "key:variant" (`cleanWear` gives the first outfit for anything
  unknown, so an old look or an old racer's look is fine).
- **Making your runner.** `prefs.made` is false for everyone until they press Done. On the course, the first
  thing the menu shows is the Runner page as "Create your runner" (`body.making`: no rail, no Play), on the ped
  in the first outfit (hoodie, sweats, lows); the pointer cannot be locked until Done. Afterwards it is the
  ordinary Runner page. The figure of light is still there to pick.
- **What is in** (all Shay's own pieces): tops Hoodie, Pullover x3, Zip top x3; trousers Sweats, Joggers x3,
  Sweatpants x3; shoes Lows.
- **Marks.** `scripts/clothes-marks.py` holds every change to a texture, by box: names, labels, a waistband's
  name and one real person's photograph painted out (inpainted, the weave's grain put back), the R put there.
  Run it on the textures as exported and it writes `public/runner/clothes`. LOOK at each result.
- **Left out, and why** (told to Shay once): the Puffer (its whole pattern is a fashion house's monogram), the
  12s and the Loose4s (each is a famous trainer's whole design, not a mark that can be swapped). His call.
- **The pipeline, as it stands** (it lives in his Blender session as `bpy.app.driver_namespace['rw_piece']`
  and is lost when Blender closes; the text is `scripts/blender-piece.py`): import beside the skeleton; weld;
  mark the points on a UV seam or open edge and, if over 24,000 triangles, decimate to 16,000 *sparing those
  points* (plain decimation tore the UVs: black speckle down the sweats); one UV set, no colour layers, all
  smooth; fold non-skeleton groups into their bone; export with the placeholder material. Do not weld a piece
  that is not being decimated if it has inner and outer faces on the same points (the first hoodie lost its
  front; its file is the unwelded one).
- **Before this can be released** (0.29.0): `test/runaway.mjs` and `test/runaway-race.mjs` in the hub start
  from a fresh profile and will meet the creator first; they must press Done. Then step 3 (the Mixamo clips).

### Shay's word, 14 Dec 09:49 to 09:56 (he is at work; no go-aheads needed, one-minute timers)

In his words: "We need to really fix the animations and make it look exactly like the Mixamo animations, make
sure u add every clothing item in"; "Instead of using any of the textures from the clothes just make plain
colors and let people customise them for example have every clothing piece fully white to begin with then they
can change color, add images, text, draw etc"; "I want the tattoo section to have 2 different parts ... the fps
hands ... and another one called full body where they can add face tattoos etc to the model people see ... they
should be able to save tattoos they make so they can transfer them right from the fps hands over to the full
body model"; "u don't need my go aheads u just work on making it look perfect and all work together perfectly".

So, in this order:
1. **The Mixamo clips on the ped** (done, below).
2. **Every piece in, white, a colour each** (done for 17 tops, 7 trousers, 4 shoes and four cuts of hair made
   here, below; the Saint hoodie came out shredded from 803,000 triangles and is out until it is redone). No texture of any
   piece is used or shipped any more: `scripts/clothes-marks.py` and every `.jpg` are gone.
3. **The clothes studio**: on a piece, colour, images, text, free drawing; saved like the tattoos; worn.
4. **The tattoo studio in two parts**: FPS hands (as now) and Full body (the ped: face, neck, anywhere), with a
   shelf of saved tattoos that can be stamped on either. The ped's body keeps its UV map for this.

### The moves: Shay's Mixamo clips (done on `parkour`, 14 Dec; held with 0.29.0)

- `scripts/bake-clips.mjs "<folder of the 22 .fbx>"` reads the FBX with three's loader in Node, carries each
  clip onto the ped's skeleton and writes `public/runner/clips.bin` (220 KB, 23 clips with the mirrored wall
  run). **The FBX are never committed or shipped**, only this baked file (Mixamo's terms).
- Carrying over: both face +z with x to their left. Each ped bone takes the Mixamo bone's turn from rest *in
  the world*, after the ped's limbs are lined up with Mixamo's T (the ped rests arms down): shortest turn from
  the ped's bone direction to Mixamo's, by the child bone. Spine, neck, head, hips: no lining up. Pelvis and
  Spine_Root (siblings in this skeleton) both follow Mixamo's Hips, turn and travel; travel is scaled by leg
  length. `ground: 'drift'` takes a loop's steady travel out, `'pin'` holds it on the spot (the game moves the
  body); `height: 'flat'` for the flips (the game makes the jump); `land` starts a landing where it meets the
  ground. No fingers yet.
- In the game: `look/clips.ts` (load, `sample`), `PedRig.move(name, dt, rate, mix)` (plays, mixes from the pose
  it was in over 0.16 s, puts the hips' travel on both root bones), and `RunnerFigure.animate` picks: a move
  asked for by `show()`, `fall` in the air, a `land-roll` or `land` after 0.9 s of air, `start` held at its
  first frame standing, `walk` under 3.4 m/s, `run` above (rate from speed). The stride in code is still there
  for when the clips cannot be had. The Runner page has a Moves row that plays slide, flips, wall run, vault,
  roll, land.
- Next for the moves: the tape and the race carry what the mover is doing (slide, wall side, swing, zip,
  double jump), so replays and other racers slide and wall-run and flip where you did; fingers; a breathing idle.

### Every piece, plain (done on `parkour`, 14 Dec; held with 0.29.0)

- A look is now `wear: {hair, top, legs, feet}` (a piece's key; '' for no hair) and `dye: {...}` (a colour
  each, white to start). `cleanLook` still reads this morning's `top: 'hoodie:a'`.
- `look/clothes.json` is the list: key, name, and `covers`, the body parts the piece hides. The body is now in
  finer parts (head, torso, upper arms, forearms, hands, legs, shins, feet) so a tee shows the arms and shorts
  show the shins. `covers` is worked out in Blender from how far the cloth reaches along the arm and the calf
  (`covers()` in the session; the rule is in `scripts/blender-piece.py`).
- Not in yet, and why: the three track tops and the 4s (Sollumz cannot read a texture embedded in those files:
  "Mip has invalid layer size"); the extras that are not a top, trousers or shoes (arm cast, backpack, masks,
  socks, chains, watch, sagged, knees, strap): they need slots of their own.
- **Hair is not in.** One of the hair textures (hair_043) carries another maker's notice ("NO STEALING ...
  DMCA"), so that folder is not all Shay's own. Nothing from it is shipped until he says which are his; a
  plain cut made here from the ped's own scalp is the way to have hair meanwhile.

### The moves where they happened (done on `parkour`, 14 Dec; held with 0.29.0)

- A tape made from now on has five numbers a sample (`n: 5`): the fifth is what the runner was doing, an index
  into `ACTS` in `look/ghost.ts` (ground, air, slide, wall-l, wall-r, climb, vault, hang, surf, zip, grind,
  swing, flip). `actOf(mover)` reads it off the mover; a double jump is a `flip` for 160 ms (`flipUntil` in
  main.ts), long enough to land on one sample. Old tapes (four numbers) still play, by how they move.
- The race's `p` message carries it as `a` (never a `lobby` message). Racers must be on the same version.
- `RunnerFigure.set(..., act)` and `animate`: slide holds the slide clip at its lowest (0.12 s in, held at
  0.5 s) for as long as the slide lasts; a wall run goes round its stride softly (0.2 s to 0.72 s) on its own
  side; climb, hang and zip hang; swing holds the swing; a flip and a vault play once through; standing is the
  first quarter second of Start Walking, held. Seen in a replay of a made-up tape: run, slide, flip, wall run.
- Not yet seen in a real run's replay or between two hubs.

### The clothes studio (done on `parkour`, 14 Dec; held with 0.29.0)

Shay: "have every clothing piece fully white to begin with then they can change color, add images, text, draw
etc ... save them to the game like the tattoos".

- `look/skinpaint.ts` now paints on anything, not only the arms: `new SkinPaint({ geometry, unit }, colour,
  { size, key, cloth })`. For cloth the paint is opaque over a plain colour that can be changed (`setBase`), the
  picture is 1024, a UV island outside the square is brought back into it, and what goes into the picture is
  held under the bloom the way the dyes are (`heldInto`), so the material's own colour is white.
- `look/designs.ts`: a piece's picture, by slot and key, kept in localStorage as `runaway-cloth-<slot>-<key>`
  (only once something is made on it). `PedRig.dress(..., mine)` gives the player's own runner (studio,
  photographs, ghost, replays: `new RunnerFigure(look, true)`) the picture; **other racers see the colour
  only**: the pictures do not travel.
- The studio (`ui/studio.ts`) takes either on its stand: `use(paint, material, 'arms' | 'cloth', name, colour)`.
  With cloth: no glow, no "in your hands", a Cloth colour (which is the slot's dye), mirror left to right.
  New for both: **words** (text, four faces, in the ink colour) come in as a picture of themselves and are
  placed like an image.
- Runner page: under each of top, trousers and shoes, "Design it" / "Edit your design" and "Plain again".
- Seen: a tee with a brushed line, the word RUNAWAY and a yellow cloth, worn by the runner on the Runner page.
- To do: the piece on the runner's body in the studio rather than alone; a design riding the race's `hi`
  (about 60 KB each, so not as it is); localStorage will fill if many pieces are designed (move to IndexedDB).

### The tattoo studio in two halves, and saved tattoos (done on `parkour`, 14 Dec; held with 0.29.0)

Shay: "I want the tattoo section to have 2 different parts ... the fps hands ... and another one called full
body where they can add face tattoos etc to the model people see ... they should be able to save tattoos they
make so they can transfer them right from the fps hands over to the full body model".

- **FPS hands / Full body** is a switch at the top of the studio (`#st-part`, `Studio.onPart`). Full body is
  `look/bodyink.ts`: the ped's skin (every part but the eyes, merged) as one `SkinPaint` with `body: true`
  (ink sits in the skin as on the arms; a plain skin colour underneath that follows the Runner page's skin),
  2048, kept as `runaway-body-ink`. Buttons go straight to Face, Chest, Back, Arm, Legs, All.
- **The body's UV map was laid out afresh** in Blender (Smart UV Project on RW_body, layer `RW_ink`, the old
  map dropped): as it came, its parts lay over each other in the picture and left and right shared one place,
  so ink on one hand came up on the other. `ped.glb` carries the new map.
- The player's own runner wears it (`RunnerFigure` with `mine`): its skin material takes the body's picture.
  Other racers do not see it yet (the picture does not travel).
- **Saved tattoos** (`look/stamps.ts`, `runaway-stamps`, eighteen at most): every image and every text brought
  into any studio is kept on a shelf in the Image tab; click one to carry it onto whatever is on the stand:
  the other arm, the body, a piece of clothing. "Save what I drew" lifts the paint and images in the middle of
  the view off as a picture of themselves (`SkinPaint.lift`) and puts that on the shelf: that is how a drawn
  hand tattoo goes over to the body.
- Seen: a line drawn on the forearm, lifted and saved; Full body; a line on the forehead; the saved one put on
  the chest; all kept.
- To do: the eyes are not on the stand in Full body (blank sockets there, though the runner has them); glow
  on the body; the body's ink in the race.

## Your own runner: 0.29.0 (14 December 2026, late morning)

Everything from "Shay's ped as the runner" down to here, released together once nobody could meet a
placeholder: the creator on first load, the ped with Shay's Mixamo moves, every piece plain with a colour, the
clothes studio, the tattoo studio in two halves with saved tattoos, the moves on the tape and in the race.

- The Runner page is in parts (Body, Clothes, Style, Moves) with Done always in reach; in the clothes studio
  the piece stands on the runner's body (head and hands for a top, shins and feet for trousers); Full body
  shows the eyes.
- Checks: `npm test` (movement, 198 course checks, endless) ok; `test/runaway.mjs` now meets the creator on a
  fresh profile, picks a colour, presses Done and checks the runner is kept; `test/runaway-race.mjs` presses
  Done for each hub and checks a made runner (ped, tee, its colour) crosses to the other.
- The test machine draws at half a frame a second since it restarted, so in-game shots are scarce: the white
  outfit was looked at in High Harbour (light, not blown out) and nowhere else.
- Known and said in the notes: designs and body tattoos are seen only on your own computer; racers must be on
  the same version; the clothes add 18 MB (quantising them would break how a piece is bound to the ped's
  bones as it stands: `mesh.bind` with the ped's bind matrix, and the painting's map of the shape).

### Next

- Pieces brought in but not yet looked at on the ped, so not in the list: the three track tops and the 4s
  (`lenient()` in scripts/blender-piece.py gets them past Sollumz); the Saint hoodie still to redo; slots for
  the extras (mask, backpack, socks, chain, watch, arm cast, sagged, knees). Hair from Shay's folder waits for
  his word on which are his.
- A design and the body's ink riding the race; a breathing idle and fingers; the moves seen in a real run's
  replay and between two hubs by eye; quantised pieces; IndexedDB for the pictures.

## More to wear, and the others see what you made: 0.30.0 (14 December 2026, midday; on `parkour` until checked)

- **Slots**: besides hair, top, trousers and shoes there are socks, mask, chains and wrist, each of which may
  be left bare (`BARE`); the Clothes part of the Runner page shows one slot at a time (`WORN`). A look from
  before has them empty. A piece may be `metal` (the chain set, the watch): drawn as metal, not cloth.
- **Pieces in from Shay's folder this round**: three track tops and the Mids (through `lenient()`), the Vest
  from under the jean jacket, four more trousers that were packed as accessories (Chunky, Baggy, Ripped knees,
  Sagged), crew socks, three masks (Demon, Ski, Skull), the chain set, a watch, an arm cast. Still out: the
  Saint hoodie (803,000 triangles), the backpack (560,000: comes down only to 44,000), the Draco strap.
- **What you made rides the race** (`look/art.ts`): each designed piece you wear goes as a 256 JPEG and an
  inked body as a 512 JPEG, in their own `art` messages (`{t:'art', k:'top:hoodie'|'body', src}`), never in
  `p`, never a `lobby`. A guest's go to the host, who keeps them, passes them on, and sends a newcomer
  everyone's. On receipt (`cleanArt`): only `body` or a slot and piece that exist, only a JPEG or PNG data URL
  of 64,000 characters at most, nine a runner at most; anything else is dropped. The others' figures are made
  again when a picture changes (`artV`). `test/runaway-race.mjs` sends one good picture, one for a piece that
  does not exist and one thing that is not a picture, and checks only the first arrives.

## A smaller download: 0.30.1 (14 December 2026, midday)

- `scripts/slim-glb.py` rewrites a GLB in place: normals as normalised bytes, weights as normalised bytes,
  joints as bytes, indices as 16 bit where they fit; positions and UVs are not touched
  (`KHR_mesh_quantization`). The ped and all 48 pieces: 28.3 MB to 19.3 MB. `look/bodyink.ts` copies the
  attributes flat (`flat()`) before it merges the body's parts, because the byte strips are interleaved.
- Nine heavy pieces brought in again from Shay's folder with fewer triangles (Decimate with the seam guard
  off, `factor=0.0`): track tops 29,000 / 36,000 / 14,000, Mids and Loose 12,000, Chunky 12,000, Ski mask
  12,700, Skull mask 10,000, chain set 14,000. `public/runner` is 18 MB; the whole game about 52 MB (62 before).
- A standing runner breathes (`PedRig.breathe`: spine, neck and collar bones, on top of the held pose).
- Checked: the nine on the ped in the Runner page, a stroke and a text on a slimmed tee in the clothes studio,
  the breathing is bounded (no drift over 400 steps).

### Next
- Still over the 40 MB hoped for. The next cut is meshopt compression of the same files (three's
  `MeshoptDecoder`; check first that the hub's window lets WebAssembly run) and a smaller sky.
- The Saint hoodie and the backpack are still out: un-subdividing does nothing for them and Decimate shreds
  the hoodie. They need a lighter export from Shay, or a remesh by hand.
- Fingers on the clips, a real run's replay seen by eye, the pictures in IndexedDB if localStorage gets tight.

## Fingers: 0.30.2 (14 December 2026, early afternoon)

- `scripts/bake-clips.mjs` maps the ped's thirty finger bones (`SKEL_<S>_Finger<0-4><0-2>`: thumb, index,
  middle, ring, little) to Mixamo's (`<Side>Hand<Thumb|Index|Middle|Ring|Pinky><1-3>`), the first two joints
  of each lined up by the joint after them. All 23 clips baked again from Shay's folder: `clips.bin` is 486 KB.
  The game reads the bone list from the file, so nothing else changed.
- Seen on the Runner page: a loose fist running, closed hands on the hang, open hands in the fall and swing.
- Still to see by eye: a real run's replay end to end, and a race with two made runners.

## A real run watched, and the files packed: 0.30.3 (14 December 2026, afternoon)

- `scripts/bot-tape.ts <out.json>`: the checks' bot runs all nine places and its run is written as a tape
  (with what it was doing at each moment) that `course.watch(tape)` replays. Stepping the replay by hand to
  each move, side-on, showed and fixed:
  - `grind` had no move of its own (the runner ran on the spot along the rail) and `surf` used the fall. Both
    now hold the first moment of the landing roll (`CROUCH`: feet planted, knees bent, arms ahead).
  - After a long fall at speed the whole of `land-roll` played, so the runner stood up slowly while still
    travelling. It now leaves the clip once the roll is round (1.12 s in) if it is moving, and leaves a heavy
    `land` after half a second if it is moving again (`PedRig.at`).
  - The replay's side camera chose its side by chance, and on a wall run was often pressed against the wall,
    filling the screen with a shoulder. With a wall within 4 m on its side and the other side clearer, it
    cuts to the other side.
  - Looked right as they were: the slide and the getting up from it, the vault, the zip and swing hangs, the
    wall run (seen from the open side), the fall.
- `scripts/pack-glb.mjs`: the ped and every piece packed with meshopt (`EXT_meshopt_compression`), vertices
  reordered to the order the triangles use them; nothing rounded. `scripts/pack-check.mjs before after` proves
  a packed file holds the same triangles with the same numbers (all 49 do). The game reads them with
  meshoptimizer's reference decoder (`src/vendor/meshopt-decoder.js`, plain JavaScript: no WebAssembly, so
  nothing depends on what a window allows). `public/runner`: 18 MB to 9.5 MB; the game about 43 MB.
  A new piece goes: `blender-piece.py` -> `slim-glb.py` -> `pack-glb.mjs` (slim refuses a packed file).
- Checked: the packed pieces on the ped, a stroke and a text in the clothes studio, a stroke and a stamp in
  the Full body studio, `bake-clips.mjs` reads the packed ped and bakes the same `clips.bin`.

### Next
- A smaller sky (4.6 MB) would bring the game under 40 MB.
- A running jump of its own (short hops use the fall), if Shay adds a Mixamo jump to his folder.
- The Saint hoodie and the backpack, the Hair folder question: waiting on Shay.

## Outfits: 0.31.0 (14 December 2026, afternoon)

- `look/outfits.ts`: a saved outfit is what is worn in each Clothes slot and each one's colour (hair and skin
  stay with the body), up to ten, in `runaway-outfits`. `outfitIs` says which saved outfit is on (its chip is
  lit and Save is hidden); `randomOutfit` puts a piece in every slot that must have one and some of the
  others, in one quiet colour and one loud (metal stays metal). The Runner page's Clothes part shows them
  above the slots: chips (the top's name and the colours of top, trousers, shoes), Save this outfit, Surprise
  me, All white. A design belongs to its piece (`look/designs.ts`), so it comes back with any outfit that
  wears the piece.
- `scripts/pack-glb.mjs` now also packs models whose vertex data is interleaved or whose index view is shared
  (those as a plain run of numbers), and leaves a primitive with morph targets in its order. The arms and the
  eighteen props are packed: 10.0 MB to 7.7 MB, checked the same by `scripts/pack-check.mjs` (which now
  unpacks each view once, as the loader does, and takes the first of a triangle's three turns). All the game's
  models load through `look/gltf.ts`.
- The sky stays as it is (2K, 4.6 MB): it is the sky you see, and halving it would show. The game is about
  42 MB.

### Next: the big ones
- **Your own body in first person.** Looking down you see the arms and knife only; the runner you made is not
  there. Legs and torso of your own runner under the camera (the ped without its head, the clips driven by
  what you are doing) is the next big step for "it is really me".
- Outfits and designs to give to a friend (a code or a file), and the others' outfits kept from a race.
- A running jump clip, the Saint hoodie and backpack, the Hair folder: waiting on Shay.

## Your own body: 0.32.0 (14 December 2026, afternoon)

- `RunnerFigure.own(feet, yaw, pitch, speed, dt, act)` (look/runner.ts) and `PedRig.firstPerson()`
  (look/ped.ts): one more figure of the runner you made, in the world, at your feet, facing the way you look,
  doing what the mover is doing (`doing()`, the same number the tape and the race carry).
  - The neck and all above it and both upper arms are scaled to nothing each frame (hair, mask and sleeves go
    with their bones): the camera is where the head would be, and the first-person arms are their own pass.
  - The four spine bones are held as they rest, so the chest stays under you however far the run leans it.
    Tried first: the clip's own lean (you looked down your collar) and folding everything above the waist
    (a crumpled cone of the top). Neither looked like a body.
  - It stands 0.24 m behind your eyes, and up to 0.48 m the steeper you look down, as your head comes forward
    when you look at your feet. Straight down you see your belly, a leg and a shoe.
  - It never plays the landing roll or a flip (the camera stays level), and its slide starts 0.4 s into the
    clip (the first moments bring a knee up through your eyes).
  - Not drawn at all while you are on the ground and looking less than 0.4 rad down: nothing of it is in
    sight then (checked at 0.3 and 0.45), and a dressed figure is a lot of triangles. Hidden in photo mode
    and replays (they have their own runner), and for a runner "of light".
- Settings: "Your body when you look down" (`prefs.body`, on).
  - From inside, a hang's tucked knees and the crouch's bent back fill the view: on a zip, a climb or a hang
    your own legs hang as in a fall, and on a rail or a slope they stand.
- Seen by hand-stepping the game (`__parkour.advance`): standing, running, straight down, a slide, the air,
  a landing, in two outfits; and with the act forced (the start is flat): a wall run, a vault, a zip, a
  swing, a rail, a slope, a climb, each looking a little down and a lot. Looking ahead nothing shows but a
  shoe coming over in the vault. Not yet seen in a real wall run, where the camera leans.
- `test/runaway.mjs` checks it is there looking down and gone looking ahead.

### Next
- Your own shadow on the ground; the body in a real wall run with the camera's lean.
- Outfits and designs to give to a friend; the others' outfits kept from a race.

## An outfit as a code: 0.32.1 (14 December 2026, afternoon)

- `outfitCode` / `outfitFrom` (look/outfits.ts): "RW1." and, for each Clothes slot, the piece's key and its
  colour in base 36 (`RW1.hoodie~9zckq.jshorts~9zldr...`, "-" for an empty slot). Read back strictly (the
  shape, the characters, the count) and then through the same `clean` as anything kept, so a piece this
  version does not have comes out as the slot's usual one. The Runner page's Clothes part has Copy this
  outfit's code, a box, and Wear it; the code is left in the box where the clipboard is not allowed.
- **Your own shadow: tried, not in.** A plain figure drawn with nothing written to the screen does cast a
  shadow, but the picture's later passes still pick its shape up (a pale dome over the view, outlines
  against the sky), and three's shadow pass will not draw a thing the camera's layers leave out. What would
  work: the caster stood a hundred metres up the sun's line (same shadow, out of sight), which needs the
  sun's direction from each of the three stages. Left for a round of its own.
- **Loading.** The two-hub race check twice ran past its 90 s wait for the second game. Not the packed files:
  unpacking every prop, the arms, the ped and a first outfit takes about 70 ms in all (measured in Node with
  the game's own decoder). It is two Electron hubs starting at once on a two-core machine with no GPU; the
  wait is 180 s now.

## Your shadow: 0.32.2 (14 December 2026, afternoon)

- `shadowMan` (main.ts): a plain figure (the runner "of light", bare head) whose meshes cast shadows and write
  nothing to the picture, stood up the sun's line from your feet (100 m, or four fifths of the way to the
  light if that is nearer). The sun's rays are parallel, so its shadow falls exactly where yours would, and at
  that distance none of the later passes can show its shape (what spoiled the first try, when it stood where
  you are). `theSun()` finds the stage's shadow-casting light (each stage has its own) and looks again now
  and then if it has gone.
- It strides with your speed and leaves the ground with you; it does not slide, hang or lean. Under a roof its
  shadow falls on the roof, not on you: right for you, wrong for the top of the roof, where nobody looks.
- Seen at the Monolith start: a soft person's shadow on the ground away from the sun, apart from the feet in
  a jump, nothing else in the view from any side. That place's light is hazy, so it is faint there.
  `test/runaway.mjs` checks the caster is there and far up.

### Next
- A real wall run from inside, with the camera's lean (only seen with the move forced on flat ground).
- The shadow sliding and hanging as you do (the caster could be the ped itself, whole, with its clips).

## The wall run the right way round: 0.32.3 (14 December 2026, afternoon)

- Seen from inside on a real wall run (the gym's wall-run lane, `?gym`, driven as `movement-checks.ts` drives
  it): with the wall on the right, your own feet reached left, into the air. Measured on the baked clips:
  in the one called `wall-r` the feet were 0.35 m left of the hips and the head 0.24 m right. Mixamo's
  "Wall Run" has its wall on the runner's left; `bake-clips.mjs` had named it for the right. The names are
  swapped in the bake (`wall-l` is Mixamo's own, `wall-r` its mirror) and the clips baked again. The mover's
  `wallSide` is +1 for a wall on the right, which `actOf` turns into `wall-r`.
- This was wrong for every figure since 0.29.0 (races, replays, ghosts); the replay's side-on camera on the
  open side did not show it. From inside it is plain.
- After: feet on the wall, legs striding along it, nothing through the view looking ahead.
- Not done this round: the shadow in a sunnier place.

### Next: one of the big ones
- The others' outfits kept from a race (wear theirs, with a nod to whose it is).
- The shadow sliding and hanging as you do (the caster as the whole ped with its clips).

## The sided clips, measured (14 December 2026, afternoon; nothing to release)

Posed from `clips.bin` on the ped and measured against the ped's own right (as the wall run was):
- `wall-r`: feet 0.28 m right of the hips, head 0.23 m left. `wall-l` the mirror. Right, since 0.32.3.
- `strafe-l` / `strafe-r`: the head leans 0.17 m the way the name says. Not played anywhere yet (your own body
  and the others always use `run` / `walk`, facing the way they go).
- `wall-jump`: no side to speak of (0.1 m). Not played anywhere yet. Nor are `flip-run`, `swing-run`, `back`.
- `swing` (held at 0.7 s) hangs 0.25 m to one side: it is a swing caught mid-way, and a swing has no side.
- A clip whose name does not say its side (as "Wall Run" did not) is measured before it is named.

## Plan: the others' outfits kept from a race (next to build)

- **What is already there.** Every racer's look (`RunnerLook`: `wear`, `dye`, skin, style) reaches every
  player in the race's own messages and is cleaned on arrival (`cleanLook`); their designs come as pictures
  in `art` messages (`look/art.ts`) and are only ever shown on their figure. `race.racers` holds each one's
  `name` and `look`.
- **What to keep.** Only what an outfit code holds: the pieces and colours of the Clothes slots
  (`outfitCode(look.wear, look.dye)` already makes it from a look). Never their designs: those are their
  drawings, and stay theirs.
- **Where.** In `runaway-outfits` like any saved outfit, with one more field, `from` (the name, cleaned and
  cut to 16 characters); `clean` in `look/outfits.ts` keeps it; the chip shows "from Jooka" under the top's
  name. Still ten in all.
- **The way in.** On the race's result card and in the room list, beside each other racer: "Keep their
  outfit" (`saveOutfit(look.wear, look.dye, name)`), which turns to "Kept" (and is "Kept" already if
  `outfitIs` finds it). Nothing new is sent between players.
- **Checks.** `test/runaway-race.mjs`: the guest keeps the host's outfit and it is in the guest's
  `runaway-outfits` with the host's name; a look with a piece that does not exist is kept as the usual piece.
- **Not in this step.** Asking the other player first (an outfit is pieces from the same wardrobe everyone
  has, in colours anyone can pick; if Shay wants a "let others keep my outfit" switch it goes in Settings).

## The others' outfits kept from a race: 0.33.0 (14 December 2026, afternoon)

Built as planned above. `Outfit.from` (cleaned, 16 characters); `saveOutfit(wear, dye, from)`; the chip on the
Runner page says "from <name>"; `ui/racePage.ts` puts Keep outfit / Kept beside each other racer who has made
a runner (`outfitIs` says whether it is kept already), and says so if the ten are full. Only `wear` and `dye`
of the Clothes slots are kept. `test/runaway-race.mjs`: the guest keeps the host's outfit and finds it under
the host's name with nothing else in it.

### Next
- The shadow sliding and hanging as you do; the shadow seen in a sunny place.
- A "let others keep my outfit" switch, if Shay wants one.

## The shadow in a sunny place, and in a slide (14 December 2026, afternoon; nothing to release)

- Golden Hour (`__course.enter(7)`): the sun is 9 degrees up, so your shadow is a long soft band, eleven metres
  of it, lying away behind you. It is there and nothing else shows. On that rough ground it reads as a long
  evening shadow more than as a figure.
- A slide: pressing the plain caster to half its height while the mover slides was tried
  (`shadowMan.pivot.scale.y`). It could not be judged from inside: looking back at your shadow in a slide,
  your own legs are what you see (your body faces the way you look, not the way you slide). Not kept; the
  shadow still only strides and jumps.
- Noted on the way: your own body always faces the way you look. Sliding or running one way while looking
  another, the legs point where you look. Right most of the time (you look where you go); the fix, if it
  matters, is to face the body along the mover's heading once the two differ by more than a quarter turn.

### Next
- A new player's first minute, by eye: the creator (with Surprise me in it), the menu, the first run. It is
  what Shay's friends meet first.

## Shay's hairs: 0.33.1 (14 December 2026, afternoon)

Shay, 14 December: he does not need the Saint hoodie or the backpack; every hair in `Clothing\Hair` is his
(the notice in one texture is his own, against theft); more Mixamo animations are coming.

- All seven brought in as plain models (`one('Hair', 'hair_<n>_u.ydd', 'hair', 'h<n>')` under `lenient`) and
  looked at on the runner:
  - **In:** `hair_043` as **Waves** (8,273 triangles) and `hair_031` as **Twists** (51,057 thinned to 15,998).
    Modelled hair: they read as hair in one colour. Slimmed and packed like every piece.
  - **Wait on their textures:** `028`, `029`, `103`, `152` are built from flat cards that their texture's
    see-through parts cut into strands; plain, they are a heap of shards. They need their own textures (the
    see-through part at least), which Shay has not yet said to use.
  - **Too heavy as it is:** `053` (curls, modelled, the best looking) is 142,000 triangles and will not thin
    below 73,000 (its curls are thousands of separate pieces). Wants a weld first, or a lighter export.
- Seen on the way: standing and walking, a patch of the upper arm's skin shows through the tee behind the
  shoulder (the tee's sleeve sits close there). Not there running. To fix in the tee's fit or by hiding the
  top of the upper arm under short sleeves.
- A hood up over long hair: the hair comes through the hood. The game's own cuts are short enough not to.

### Next
- Shay's new animations when they arrive (measure any sided clip before naming it).
- The four card hairs, if he says to use their textures; `053` thinned.
- A new player's first minute by eye (the creator), put off for the above.

## A new player's first minute: 0.33.2 (14 December 2026, afternoon)

- Seen with nothing kept (`/tmp/tools/pk-first.mjs` clears localStorage and reloads): the creator opened in a
  panel 215 px wide, because with the menu's rail hidden it fell into the rail's 300 px column. Its tabs were
  tiny and the Clothes part showed the outfit code box before any clothes.
- Now `body.making #menu` gives it a 500 px column, and in the creator the code row and Save this outfit are
  hidden; Surprise me and All white lead. After Done the menu and its news read well.
- Still there: a dot of skin at the hoodie's elbow when the arm bends; the patch behind the tee's shoulder.
- Shay's `RunAway Animations\New Animations` folder exists and is empty (15:10): his new clips go there.

## Skin under the clothes, and the running jump: 0.34.0 (14 December 2026, afternoon)

Shay, 15:11: "a lot of the clothing still pokes out ... the arms move weird ... I think you need to put the ped
weights on the actual ped as well it should match perfectly, also some of the clothing looks horrible", with
`Running_Jump.fbx`.

- **Why skin came through.** The clothes carry the weights they were cut with (GTA's freemode ped); the body
  is his friend's ped with weights of its own. Where both are drawn they bend apart. Until now a piece hid
  whole named parts of the body (`covers`), which left the upper arm under a short sleeve, the thigh under
  shorts, the shoulder under a tee.
- **Now** (`tucked` in look/ped.ts): of the parts still showing, every triangle that lies inside a worn top,
  trousers, shoes or socks as the ped rests is dropped. Inside: level rays from each corner to the four
  sides, three or more meeting the piece within 0.7 m (three-mesh-bvh, `indirect` so the piece's own triangle
  order, which the studio counts on, is not touched). Never the head, eyes or hands; masks, chains and hair
  hide nothing. Cached by part and set of pieces. Seen: tee and shorts, hoodie and sweats in five poses from
  two sides, every top and every pair of trousers walking: no skin through.
- **Running jump.** `jump` baked from his clip (0.9 s: off at 0.05, top at 0.33, down at 0.6; `height: 'flat'`,
  the game makes the jump). In the air the figure plays it from the take-off and holds it at 0.52 until the
  feet are down; after 0.95 s in the air it goes over to `fall`. Seen in a replay of the bot's run. It is on
  the Runner page's Moves.
- **Out:** `track1`, `track2` (thinned from very heavy meshes with the seam guard off: shards) and `jeanunder`
  (the Vest: the under-layer of the jean jacket, a collar and hood over a bare chest). Their files are gone;
  a look that names them comes out in the hoodie (`cleanWear`).
- **Not done, and next:** make the body bend as the clothes do, which is what Shay asked for. The body can
  take its weights from his own clothes in Blender (for each body vertex, the weights of the nearest cloth:
  tops for the torso and arms, trousers for the legs, socks and shoes for the feet), then be exported again
  (`ped-parts.py`, slim, pack). Then what still shows at a cuff or a collar moves with the cloth. "The arms
  move weird" to be looked at with that: which arms (first person, or the runner's), is asked.
- The track tops could come back from a gentler thinning (seam guard on, a higher count).

## The body weighted as the clothes are: 0.34.1 (14 December 2026, afternoon)

- In Shay's Blender (collection `Runaway_runner_test`, his file not saved): `RW_body_w`, a copy of `RW_body`.
  For each of its vertices whose faces are all in the torso, upper arms, forearms, legs, shins or feet
  (2,040 of 6,036; the head, eyes and hands and the vertices on their borders keep their own), the nearest
  point on `RW_top_sweater`, `RW_legs_sweats` or `RW_feet_lows` was found and the cloth's weights there
  (across the triangle) taken: wholly within 8 cm, fading to the body's own by 12 cm; the four largest kept
  and made to sum to one. Half of them were within 1.2 cm of cloth, nine tenths within 3.6 cm.
- Exported with `export()`, then `ped-parts.py`, `slim-glb.py`, `pack-glb.mjs` (checked the same by
  `pack-check.mjs`); `public/runner/ped.glb` replaced. The skeleton did not change; the clips bake the same.
- Seen: tee and shorts, hoodie and sweats, standing, walking, running, sliding, hanging, jumping, from two
  sides: bare arms and legs bend well, no skin through.
- The script is in this session's history, not in `scripts/` (it runs inside his Blender on his objects);
  the steps above are what it does.

## Every top looked at large: 0.34.2 (14 December 2026, afternoon)

All eighteen tops walking, front-side and back-side, 300 px each (`/tmp/tools/pk-fit.mjs`, `big-sheet.py`):
- **Fine:** hoodie, Pullover (hoodie2), set top, quarter zip, zip-up, sweater, puffer, jean jacket, long coat
  (dreanch), tee, loose tee, boxy tee (global), heavy tee (imback).
- **Skin through, now mostly gone:** the work shirt (open and loose: the back of the shoulders showed).
  `tucked` now also hides skin with cloth within 8 cm straight out from it, and takes in the head's part
  below the base of the neck (y 0.58) and, by close cloth only and never facing forward, up to y 0.68.
  Left: a small patch behind the work shirt's shoulder when hanging and walking, and one under the hood at
  the back of the hoodie's neck.
- **Thinned badly at the hem** (jagged lower edge, the trousers showing through it): fitted jacket, knuckles,
  half sleeve (vale), track top 3 (a tear low at the front). To bring in again more gently; their folders in
  `Downloads\Clothing` have to be found again first (the piece-to-file list was not written down: write it
  down this time).
- Trousers and shoes were looked at in thumbnails last round and nothing stood out.

## R, the flip, the roll, and the studio that would not open: 0.35.0 (14 December 2026, late afternoon)

Shay, 16:24 and 16:25: R to a checkpoint and held to restart; right click a flip instead of the slide; Design
it does nothing; a land-and-roll from height that keeps its speed; use the animations to make first person
immersive.

- **R**: `main.ts` arms on the key going down in the game (not in a text box), restarts after 550 ms held,
  and on the key coming up before that goes to the checkpoint. Checked by stepping the game: in place two a
  tap stays in place two, a hold is place one's start.
- **The flip**: the right button holds jump for 280 ms (`input.ts`: so it is a jump from the ground and the
  second jump in the air) and `PlayerCamera.flip()` turns the view right over forwards in 0.62 s. Only on
  the ground, in the air and on a wall run. Your own body is not drawn while the view goes over. The others
  see the flip clip as before (`flipUntil`).
- **The roll**: `LAND.roll` 11.5 m/s down (a drop of about 2.5 m) at `LAND.rollSpeed` 4.5 m/s or more is a
  `roll` event in place of `hardland`: no speed cut, no flow cut; the view goes over in 0.58 s, 0.85 m lower
  at the middle (not when the landing setting is at nothing); its own sound. Three movement checks.
- **Design it**: reproduced in the hub's own test and then outside it with the hoodie. `SkinPaint` gives each
  texel just outside a triangle (the skirt, 2.5 texels) a place on the piece by carrying the triangle's
  weights on outwards; for a sliver of a triangle that was kilometres away, the brush grid came to 48
  thousand million boxes and the typed array could not be made. Such a texel now takes the nearest place
  on its triangle. Texel counts and order are the same, so kept designs still fit. `test/runaway.mjs` now
  opens the studio from Design it and leaves it by Done.
- **Not done yet from 16:25**: the vault and the other clips in first person. The first-person body only
  shows looking down or off the ground and holds no climbing or vaulting pose (`under`). Next: the hands
  from the body's own clips on a mantle, a hang and a climb, in place of the knife arms for those moments.

## Your own hands on the edge: 0.36.0 (14 December 2026, early evening)

Shay, 16:25: "use the vault and all the animations to make first person look so immersive". First step: the
hands. `RunAway Animations\New Animations` is still empty, so this is made from the body itself.

- `Mover.grip`: what the hands are on (`hang`: the edge straight ahead; `mantle`: the edge being come over,
  kept from `startMantle`; `climb`: the wall). One movement check.
- `PedRig.reach(side, target, fingers, palm, pole)`: a two-bone arm (upper arm, forearm) brought to a place in
  the world, elbow towards `pole`; the hand laid with fingers and palm as asked, no further back at the wrist
  than 0.7 rad; the forearm takes 0.7 of the turn about its own line so the wrist is not wrung; fingers as
  they rest. `firstPerson(true)` leaves the arms unfolded, rests the collar bones and squares the chest over
  the feet (the fall clip turns the hips; before this the two hands were 0.90 and 1.31 arm lengths away).
- `RunnerFigure.own(..., grip)`: the body turns to the wall, comes under your eyes (not when you look down),
  and the hands come up from below your view, on the edge 24 cm either side, or up the wall hand over hand.
  `gripping` (0 to 1) drops the knife arms out of sight in `Viewmodel.update`.
- Looked at in the gym (`/tmp/tools/pk-grip.mjs`): a hang ahead, up and down; the wall climb; the mantle from
  below and looking down on it. In a hang the hands are 0.91 arm lengths off (reached). Over the top the body
  goes up faster than arms are long, so the hands leave the edge part way (they stay pointing at it).
- **Skin through cloth** (seen at once on the sleeves from this close): `RW_hands` was never tucked, so the
  wrist's stub came through every cuff. Now tucked like the rest; skin within 2.5 cm *outside* cloth is
  hidden too; a triangle partly under cloth is cut in four, twice, and the pieces wholly under go; corners
  under cloth are drawn in 1.4 cm. Four outfits looked at from outside after it: nothing lost.
- Not yet: a hand on the wall in a wall run, hands on a zip line and a rope, the vault clip's own arms, the
  body going over with the view in a flip or a roll.

## Something to earn, and Jooka: 0.37.0 (14 December 2026, evening)

Shay, 17:16: "i want to start introducing stuff people can acc earn, right now people have accsess to
everything i want them to have to earn stuff that gives the game a purpose, the rarest item i want to give
them is this ped and call the ped jooka ... a floating crow animated above his head, and i want him to run
super fast like crazy speeds and pick up a lot of momentum". He agreed the plan at 17:27.

- **The rules** (`game/earn.ts`, 106 checks): points = diamonds x 2 + rifts x 20 + runs finished x 150 +
  metres / 100 + takedowns x 5 + races won x 120 + medals (bronze 60, silver 150, gold 320, diamond 600 a
  place; three times that for the whole run). Level n takes 50 n (n + 1) points: a first run is about level
  3, ten runs level 11, seventy runs the top (30). Every piece of clothing has a level in the table there;
  camos are free for the first eight and then a level every four; finishes, sleeves, trails and what the
  runner is made of have theirs. Free: hoodie, pullover, tee, sweats, joggers, lows, court, buzz, crop.
- **Counting from day one**: the points come from `runaway-stats` and the best times, which every player
  already has. The first time a player who had made a runner meets earning, what they have on (runner,
  saved outfits, knife, sleeve, style, trail) is written to `runaway-owned` and is theirs whatever its level.
- **The pages**: the level and how far to the next at the top of the menu and on the Runner page; locked
  things dimmed with what they take; a locked piece, style, trail or Jooka clicked on the Runner page is put
  on the stage for nine seconds and taken off again (nothing kept); an outfit, a code or a surprise leaves
  out what is not earned and says so. A level gained in a run is said across the top with what it opened.
- **Jooka**: `Mesh_0` in Shay's Blender (Meshy, 4,690 points, 9,856 triangles, T pose) was only read. A copy
  was set on the runner's ground, weights carried from `RW_body_w` posed to a T (each arm turned up about its
  shoulder), the nearest place on the body for each point, four bones a point; then the turn undone exactly
  to give the runner's own rest. `RW_jooka` in `Runaway_runner_test`; exported with the runner's skeleton
  (`C:\Users\shays\Documents\SoloHubParkour\jooka`). 202 KB packed; colour 2048, relief 1024.
  **Five marks on his clothes looked like real brands' (one of them plainly) and are painted out** of the
  colour picture and flattened in the relief; the original picture is not in the game or the repository.
  `RunnerLook.who`; `PedRig(who)` is the same rig with another body and no clothes to put on.
- **The crow** (`look/crow.ts`): a body, head, beak, tail and two wings of two leaves, flat shaded, beating
  faster the faster he goes, kept over his head in the world so it trails and catches up. Not drawn over your
  own head from inside.
- **His speed**: `Mover.gift` (`JOOKA_GIFT`): sprint 14 for 9.4, flow worth 14 for 7 (28 flat out), gained
  1.6 times as fast, drained half as fast, 2.2 times the pull, half the drag above the top. A run with any of
  it is his own kind (`asJooka`): treated as practice for everything of the player's, and a whole one from
  the first place is given to `runaway:jrun-<LAYOUT>` and kept as his own best (`runaway-jooka`). Never in a
  race. The bots and checks run without it, so the places' pars are as they were.
- Shay says the character is fictional. He had said earlier that Jooka is a friend of his: told him to make
  sure his friend is happy to be the rare runner, if it is a nod to him.
- **Next**: the places have not been run at 28 m/s by anything but hand; a bot run as Jooka would show where
  he flies off them. The hair, masks and chain levels are a first guess. Per-place boards for Jooka.

## Jooka on the nine places: 0.37.1 (14 December 2026, evening)

- **At his speed** (`scripts/jooka-checks.ts`, now in `npm test`, 8 s): the checks' bot with `JOOKA_GIFT`, from
  the start and from every checkpoint of every place: 42 of 42 through with no fall, top speeds 28 to 33 m/s.
  The bot jumps where the route says, as the plain runner does, and still lands everything; its times are
  only 5 to 20 per cent under the pars because it steers the plain line. Nothing in the places needed changing.
- Seen from outside (a replay of the bot's run wearing him): the run, the jump and the roll all read; the crow
  trailed up to two metres at speed, so it is now held within 0.7 m of its place over his head.
- The level plate says what the next level opens. The leaderboard has Runners / As Jooka, and his runs from
  the start give each place's time to `runaway:jp<place>-<LAYOUT>`.
- **Looked at and left**: a hand on the wall in a wall run (the knife arms are both arms: the wall-side one
  would have to be folded away in the viewmodel first, or there are two left hands); hands on a zip line or a
  rope (overhead, so only seen looking up, and the knife arms would have to go for it). `New Animations` is
  still empty. The thinned tops are still to bring in again.

## Feats, the Unlocks page, and speed you can see: 0.38.0 (14 December 2026, evening)

- **Feats** (`FEATS`, `featsOf` in `game/earn.ts`; six more checks): clean 100, every diamond 150, every guard
  100, once each a place; counted over one go at a place from its start (`legFalls`, `legGot`, `legDowns` in
  the course stage, set back in `enter`), never as Jooka or in a race. Kept in `runaway-feats`.
- **Unlocks** (`Menu.setUnlocks`, `ledger` in `game/earn.ts`): nine lines that add up to the points, thirty
  levels with what each opens, the next one marked, Jooka last.
- **Speed**: the view is up to 9 degrees wider again from 15 to 28 m/s, and `#speed-fx` draws streaks at the
  edges from 16 m/s. Looked at as Jooka flat out (28 m/s, 117 degrees).
- Still to do: the wall-run hand, the thinned tops, daily or weekly challenges if Shay wants them (they need
  a clock that cannot be wound back to be fair; on one computer that is only the player's own).

## A hand on the wall, three tops brought in again: 0.38.1 (14 December 2026, evening)

- **The wall-run hand**: `Mover.grip` kind `wall` when the wall is on the left (`wallSide < 0`). The body is not
  turned to it; `firstPerson('L')` unfolds the left arm only and `RunnerFigure.hands` lays that hand flat on
  the wall 0.3 m ahead of the feet at 1.34 m, fingers along the wall the way you look. The viewmodel folds
  its own left arm (`mixamorigLeftShoulder` and `IK_Hand_l` scaled to nothing after the clip, each frame)
  for as long (`leftAway`). Looked at in the gym running back along the wall-run lane's wall, and the fold in
  the course. Never the right hand: it holds the knife.
- **The thinned tops**, piece to file (all under `C:\Users\shays\Downloads\Clothing`):
  fitted = `Fitted Jacket\jbib_009_u.ydd` (50,681 triangles as it comes); knuckles = `Jacket Knuckles\
  jbib_027_u.ydd` (34,023); vale = `Vale\jbib_057_u.ydd` (10,088: never thinned, its ragged hem is the
  piece's own); track1, track2, track3 = `TrackSuitSet\jbib_012_u.ydd`, `jbib_013_u.ydd`, `jbib_014_u.ydd`
  (98,246, 114,007 and 74,779). Brought in again with `bring2(folder, ydd, 'top', name, 0, 24000)` (no
  un-subdividing, collapse to 24,000): fitted, knuckles and track3 are whole now and are in the game (about
  330 KB each packed for about 250). track1 and track2 will not collapse below 29,000 and 36,000 (thousands
  of separate shells) and are still shredded when they do: they stay out.
- The result of a run has two more cells: the points it was worth, and the level.

## The game as a new player meets it: 0.38.2 (14 December 2026, evening)

`/tmp/tools/pk-new.mjs`: everything cleared, the runner made, the run started and each place's line crossed
(carried to it), reading what the game said, then the result and the pages.

- The feat line is said with the place's name ("0:04.4 · Diamond for The Monolith Gate · Clean +100"), the
  points and level come out on the result, the Unlocks ledger adds up.
- **Found**: `.pv-info u` (meant for the place's number) also caught the medal in the place's best line, so a
  place with a medal had its medal's name 70 px tall over the place's name. Now `.pv-info > u`. The level-up
  line would have replaced a place's line a moment after it went up: it waits for `bannerUntil`. The Unlocks
  ladder was scrolled before the page was shown (so not at all): now on `show('unlocks')`.
- `RunnerLook.level`, set as the look is sent, shown on the race page beside the name.
- Not done: hands on a zip line or rope (overhead: nothing to see looking ahead), the body going over with
  the view in a flip, hair 053 and track tops 1 and 2 (a remesh and weight transfer is the next thing to try).

## Track tops 1 and 2: 0.38.3 (14 December 2026, evening)

- Why they shredded: as they come (98,246 and 114,007 triangles) each is 35 closed shells with no open edge at
  all: an outer and an inner layer of cloth well under a millimetre apart. Collapsing both together leaves
  the two cutting through each other. (Welding at 1 mm joins them but leaves 6,502 edges with three faces.)
- What works: for each face, the nearest place on `RW_body_w`; a face whose normal points back at the body is
  the inner layer and goes (46,692 and 55,023 faces); what is left is collapsed to 24,000 and exported with
  the runner's skeleton. Done in Shay's Blender on copies in `Runaway_runner_test` (`RW_top_track1_w`,
  `RW_top_track2_w`; the raw imports were removed again). About 400 KB each packed.
- Looked at standing, running and hanging, both sides: whole. In the game as Track top (14) and Track top 2 (16).
- The same two-layer build may be why other heavy pieces thin badly: try this on hair 053 only if it is
  layers and not cards (it is thousands of separate pieces, so probably cards).

## Armpits: 0.38.4 (14 December 2026, night)

- What it was: with the arms overhead (the hang) the cloth between sleeve and chest tore into shards on the
  baggy tops. Not on every top, as the last note said: the zip top, loose tee, jean jacket and others hang
  clean as they come.
- Tried and dropped: smoothing a top's own weights along its triangles (the track tops are scraps, and the
  scraps came apart: holes), and giving every top the body's weights (the short sleeves' hems left the arm
  and the tight tops got slits on the back).
- What is in (`soften` in `look/ped.ts`): within 20 cm of a shoulder joint (fading out by 34 cm, and not above
  the shoulder: hoods), a point takes the weights of the eight nearest points of the body's skin; then,
  where the cloth stands more than a centimetre off the skin, those are spread over the cloth within about
  5 cm in space (gathered into 2 cm lumps first, so a 20,000 point top takes a third of a second rather than
  four). Only for a piece marked `pit` in `clothes.json`.
- Marked after looking at every top before and after, hanging, both sides: hoodie, hoodie2, puffer, track1,
  track2. Running and standing they look as before. Left as they came: settop, zipup, sweater, loosetee,
  quarterzip, jean, knuckles, fitted, vale, dreanch, imback, global, workshirt, tee, track3 (each no better
  or worse with it). Still torn at the armpit hanging, with or without: zipup, sweater, track3, workshirt.
  Those want their weights done by hand in Blender, piece by piece.
- `New Animations` was empty at 20:40.

## Smoothness: 0.39.0 (14 December 2026, night)

Shay: a friend gets lag spikes, mostly on diamonds; make it as smooth as it can be, over 300 fps.

- How it was measured (the test machine draws in software, so times mean little; counts are exact):
  `renderer.info` with `autoReset` off for draw calls and triangles over all passes; the WebGL context's calls
  wrapped and counted; `linkProgram` counted for shaders made mid-game. Scripts in /tmp/tools: `pk-count.mjs`
  (a frame's calls, steady and on a diamond brought to the runner), `pk-pass.mjs` (which pass draws what),
  `pk-census.mjs` (draws by kind of thing), `pk-links.mjs` (shaders made after the game is up), `pk-gem.mjs`.
- What a frame was, place 01 from the start line, High: the whole place drawn four times (755,000 triangles
  each): the view, a copy for the see-through diamonds to bend, the sun's shadow (1.17 million: all of the
  place, though the shadow only reaches 45 m), the ambient shadow's normals. 559 draw calls.
- Done: see `games/runaway/SOLO_HUB.md` 0.39.0. `look/chunks.ts` cuts a place's big decor geometries by 320 m
  squares (160 m drew fewer triangles but 130 more calls; 320 m is fewer calls than before, 533).
- Where the draw calls still go (533 a frame at the start of 01; `pk-census.mjs`): props are one mesh each
  and drawn in three passes (about 125 of the 371 view-pass draws: cement bags, air conditioners, propane,
  crates, the generator's five parts); each diamond is three draws (the stone and two sprites), 66 in a place
  of 22; the place's lamps and windows are 36 meshes a pass. Next: props as instanced meshes by kind, the
  diamonds as one instanced mesh and one cloud of points, then look again.
- 300 frames a second: the game is drawn once for each refresh of the screen (the hub's game window is an
  ordinary Electron window), so a 144 Hz screen shows 144 however little a frame costs. Past that needs the
  hub to run the game with `disable-frame-rate-limit` and `disable-gpu-vsync`, as it already does for
  Zombies 2.0 in a process of its own (`main/zombies.js`, `uncapped`). That is a change to `main/`, and a
  process of its own means its own storage, so players' bests and what they have earned would have to be
  carried over. Not done: Shay to say.
- Parked while this was done (git stash "one skin"): the arms taking the runner's skin colour. The arm is
  still lighter and pinker than the body's hand next to it; the body's colour is `held()` down and lit by
  the place, the arms by their own lamps.

## Draw calls: 0.39.1 (14 December 2026, night)

- Diamonds (`look/diamonds.ts`): a `Gem` is now only a place (`root`, an empty group the game still adds and
  removes, and reads the position of) and a few numbers. `update()` empties what is set out and each
  `animate()` after it sets one diamond out again: a matrix in one of two `InstancedMesh` (clear, rose) and two
  points in one `Points` cloud (glow, sparkle) with a small shader of its own (size in metres, colour, turn).
  A point cannot be bigger than the graphics card allows (about a thousand pixels), so the glow of a diamond
  right against your face is clipped; you are taking it by then.
- Props (`look/props.ts`): `place()` makes one `InstancedMesh` per part of a model per place. They are drawn
  whole or not at all, so the place's props far behind you are drawn too: more triangles (the 2.07 million
  became 2.25), 120 fewer draws.
- `chunked()` now only cuts geometries of 100,000 triangles or more (in 01 that is `dark`, the skyline,
  395,416; `slitWarm`, `formPale` and `courseCast` at 40 to 50 thousand stay whole).
- Warming (`warm()` in `main.ts`): its first step is the place you are in, its second one whole frame through
  the composer behind the cover. They are two steps on purpose: as one, the page stood still long enough on
  the test machine (two hubs drawing in software) for `test/runaway-race.mjs` to time out waiting on the
  guest's page, twice out of four runs; as two it passed three runs in a row.
- Where the 270 are now (`pk-census.mjs`): 53 meshes of the place itself in each of the view's two passes
  (29 of them small unlit things: lamps, light strips, lane marks, signs, beams), about 124 in the sun's shadow
  pass, 14 props a pass, 4 for diamonds. Next if wanted: the small unlit decor keys as one mesh with vertex
  colours; fewer things in the shadow pass (lamps and decals cast nothing worth having); on High the ambient
  shadow draws the whole view a second time, which Fast and Fastest do not.
- Not done: only the scene's target needing four samples (the composer swaps its two targets; it would hang on
  there always being an even number of swaps a frame).

## One skin: 0.40.0 (14 December 2026, late)

- `prefs.runner.skin` is the skin; `prefs.skin` is only which of the six it is nearest (for the Arms page).
  `Viewmodel.setSkin(colour)` tints the arms' picture by `held(colour)` over the picture's own skin colour
  (`skinOf`: the picture is a whole character's, clothes and all, and the model has that character's upper
  arms and shirt in it out of sight, so only triangles on forearm and hand bones are read, by area).
- `Viewmodel.light(sky, sun, eye, sunlit, env)`, called each game frame by `lightArms()` in `main.ts`: the
  arms' two lamps take the place's hemisphere light and sun, turned into the eye's space; `sunlit` is a ray
  from the eye to the sun through the place's collision world, six times a second, eased. The showroom
  (`present`) keeps its own lamps. The arms' skin has the body's shine now (roughness 0.62, sky 0.3).
- Measured with `/tmp/tools/pk-one.mjs` (the body's left hand held out as on a wall, the knife arm beside it)
  and `one-measure.py` (the middle colour of a box on each): body over arm, red green blue: skin 1 1.05 1.04
  1.10, skin 3 1.05 1.05 1.12, skin 5 1.11 1.19 1.36, skin 6 1.23 1.37 1.54. The darker the skin the more
  what is left is shine, not colour (the body's arm lies flat under the sky, the knife arm on its side).
- Earned finishes: `FINISHES` in `game/prefs.ts`, levels in `FINISH` in `game/earn.ts`, one check in
  `scripts/earn-checks.ts` (115 now).
- `New Animations` was empty at 23:10.
- Warming again: the race test timed out once more on the guest's page (the same 30 s wait), so the place you
  stand in is now made ready six of its things at a time, then the hands, then the whole picture (`warmHere`
  in `main.ts`), and that one wait in `test/runaway-race.mjs` is 90 s like every other in the file. Passed
  twice in a row after. Shaders made at Play: 1. Stepping into places 2, 3, 6 and 9 after the menu has
  finished: none (`/tmp/tools/pk-enter-links.mjs`).
- Shay, 23:09: "i approve of anything u think is best to get this to a fully finished addictive game packed
  with features that make sense to the game". Taken as leave to choose what goes in next without asking each
  time; not taken as an answer about running the game uncapped in a process of its own (left as it is).

## Jooka's hands: 0.40.1 (14 December 2026, late)

- Shay, 23:11: "jookas hands are really messed up u need to make them normal".
- `handsFor()` in `look/ped.ts`, when his file is fetched (it waits for the runner's own file): triangles of
  his with any point past the wrist (the hand bone's place, 12 mm along the line from the elbow, among points
  that hang most on a hand or finger bone) are dropped from his index; the runner's `RW_hands` geometry, cut
  to what lies no more than 35 mm before the wrist, is added as a skinned mesh on his bones (material
  `jooka_hands`, one for each of him so a ghost of him fades whole: `PedParts.hands`).
- Looked at on the stage from four sides running, and from inside hanging on an edge.
- Shay in the same message: packed with new features that make sense, new game modes, new online modes (a map
  that is only surf ramps like CS:GO surfing, tag), new customisation; "come up with what ever u can".
  Order taken: 1 a Surf mode (its own maps of ramps only, its own times and boards), 2 Tag online (over the
  race relay's room), 3 daily and weekly challenges, 4 more to wear and show (emotes at the finish, titles).

## Surf: 0.41.0 (15 December 2026, small hours)

- The first of the four. A mode is the page opened another way (`?mode=surf`, as the endless city and the gym
  already were), reached from a new Modes page in the menu (four cards; the one you are in is marked).
- The maps are laid in `world/surf/line.ts` (`Line`: a ramp after a ramp from where you ride, not from the
  ridge, so a ramp facing the other way is put down on the same line) and `world/surf/maps.ts`. A ramp is a
  ridge with a face at 60 degrees down one side or both, in short straight pieces (a bend is pieces turned a
  tenth of a radian each, their sections on the bisector so they meet), with an optional kicker at its end.
  Every ramp is a checkpoint with a speed to be put back on it with.
- The mover (`Mover.surfing`, null everywhere but on a surf map, so the run's movement is what it was: its
  checks pass with the same times): ramps may run any way (the map says which way, from the nearest piece);
  the top speed on one is 42 m/s; held into a ramp, looking up or down moves you up or down its face, and
  height is speed along it; the air holds you back by the square of your speed, so every ramp has a speed of
  its own by how steeply it falls (about 27 m/s at 8 in 100, 42 at 27 in 100); a ring gives twice the kick;
  nothing else is caught in the air (no ledge, no wall); only what is all but flat counts as ground (coming
  down at 34 m/s onto a face, the body's round foot touched a tile's edge and was told it was standing).
- The stage is the run's own (`courseStage` in `main.ts`), with a map for a place (`SURF`): each map is a
  run of its own. What is kept is in `runaway-surf` (`game/surf.ts`: best times, the day each map was last
  ridden for points, the rides that counted), each map's best ride's tape in `runaway-ghost-surf<map>`. No
  feats, guards, rush or race on the maps; Jooka runs like everyone else there.
- Points (`game/earn.ts`): a medal on each surf map is worth what one is on a place; the first finished ride
  of a UTC day on each map is worth 40. The run's own bests still count while surfing, and the other way
  round (each reads what the other kept). Par is the checks' rider's time over 0.9, so its own ride is the
  diamond time and gold is 14% slower.
- Checks: `scripts/surf-checks.ts` (in `npm test`, 107): each map ridden by a bot with the real movement,
  no fall, every ramp, every ring, three quarters of the diamonds, over the start of every ramp with room;
  from every ramp at its own speed the rest is ridden, with the rings and without them; the par; and the
  movement (a turned ramp, up and down a face, height for speed). Bot times: Slipstream 35.6 s, Afterburn
  47.6 s, Cold Front 48.0 s. `scripts/earn-checks.ts` has 14 more (129). From the hub,
  `test/runaway-surf.mjs`: Modes opens it, three maps, one ridden to its way out by a rider in the page
  (34.8 s), kept, ridden again (not another ride of the day), back on the run with the ledger's two new lines.
  `test/runaway.mjs` expects eleven lines in the ledger now, not nine; nothing else in it changed.
- Measured (the test machine draws in software: counts, not frame rates): a surf map is 200 to 225 draw calls
  and 0.8 to 1.3 million triangles a frame on High (the first place of the run: 264 and 2.1 million).
- Low-spec graphics (Shay, 00:04: "something in the settings that also makes the game optimised for bad pcs
  and mac books"): a fourth choice. Three quarters of the window's size scaled up, no samples, no ambient
  shadow, no bloom, and no light throws a shadow: on the first place, 61 draw calls and 0.75 million triangles
  against 268 and 2.16 million on High. A player who never chose and is under 24 frames a second over five
  seconds of play is given it, once, and told. Found on the way: the composer kept the pixel ratio it was
  made with, so on a dense screen Fast and Fastest still drew the full-size picture; with a screen scale of 2
  forced, a 640 by 400 window is now drawn 960 by 600 on High, 640 by 400 on Fast and Fastest, 480 by 300 on
  Low-spec. Not run on a real MacBook or a real slow PC: the numbers are counts and sizes, not frame rates.
- Not done, and next: Tag online (in the race relay's room), then daily and weekly challenges, then more to
  wear and show. Surf maps are not raced yet. A surf ghost from a friend's board time is an idea, not built.
  The maps' rings and pars are set for the bot's line; a person who dives the faces may beat it.

## Tag: 0.42.0 (15 December 2026, small hours)

- The second of the four. Played in the race's room, so nothing new had to be built to find each other:
  the relay's `/coop` room passes on whatever its players say (only a host's `lobby` is kept back, and none
  is sent), so tag is two more messages in `game/race.ts` and no change to `relay/`.
- The rules that are only rules are `game/tag.ts` (`scripts/tag-checks.ts`, 29, in `npm test`): who is it at
  the start, a touch, the 2.5 s grace, the four seconds the one who is it stands still (not counted against
  them), the one who is it leaving, the score (seconds as it; the least wins; they add up to the round), the
  round of the day. The host keeps the state (`Race.tag`): it draws who is it and sends it with `go`; the one
  who is it sees a touch themselves (1.8 m from where they see the other) and says so (`touch`); the host
  passes it if it last heard the two within 5.5 m, and tells everyone (`tag`, also once a second for anyone
  who missed one). At two minutes the host gives everyone their seconds as their time and ends it, so the
  room's own standings and result page serve.
- In the game (`main.ts`, the run's stage): everyone starts side by side 2.3 m apart (out of reach); the rift
  puts you at the place's start again with your speed (the place is a circuit); the one who is it has a red
  IT mark over their head and is red on the map; your own picture has a red edge while it is you; the clock
  counts down; the list on the left is seconds as it.
- Points: a whole round (not one the host ended early) with two or more in it, once a UTC day: 30 (kept in
  `runaway-tag`). A win counts as a race won. The ledger has a twelfth line.
- From the hub, `test/runaway-tag.mjs` (two hubs, a local relay): Tag alone does not start; both agree who is
  it; apart nobody is tagged; a touch passes it and both hear; not straight back, then back after the grace
  (2.6 s); through the rift a runner is at the start again; the host ends it and both have the same result.
  It is played against the wall clock with both games drawing in software, so it sets both to Low-spec; it was
  about 70 s into the 120 s round when the host ended it. With `SHOT` set it takes two pictures and then runs
  out of round: that is for looking, not for passing.
- Looked at: the picture of the one who is it (red edge, "You are it", the list). Not looked at well: the IT
  mark over the other runner (the picture taken for it was blank, taken while the window was being resized),
  and in that test the hands were drawn black on the just-tagged player's picture, which a single game on
  Low-spec does not show (hands lit before and after a resize). Not played by people yet: the reach, the grace
  and whether a place as a circuit is a good tag ground are guesses to be tried.
- Next: daily and weekly challenges; then more to wear and show. Ideas kept for after: an arena built for tag,
  surf maps raced in a room, a friend's ghost from the board, a fourth surf map.

## Challenges: 0.43.0 (15 December 2026, small hours)

- The third of the four. `game/challenges.ts` is all of the rules (`scripts/challenge-checks.ts`, 26, in
  `npm test`): `daily(day)` gives three of eleven kinds and `weekly(week)` one of six, from a seeded draw on the
  UTC day number and the Monday week, so every player has the same; over a year every kind comes up and the
  three change nearly every day. A challenge counts the growth of one of the game's totals since its period
  began (`STATS`: the book keeps what the totals were then) or something that happens and is told to the book
  (`EVENTS`: `clean`, `medal`, `surf`, `rings`, and `speed`, which is the most and not a sum). `settle()` marks
  what is finished and adds its points to the book once; the book's points never shrink and are one ledger
  line.
- In the game: the book (`runaway-challenges`) is read once, turned and settled about once a second while
  playing and whenever something is told; a finished one is said on a line of its own at the right
  (`#chal-toast`), not across the top, where it would wipe out a result. Told at: a place's end on the run
  (never as Jooka, never in a race, as the feats), a surf map's end, a ring on a surf map.
- Not counted yet: anything played with friends (a race, a round of tag), since a challenge nobody online can
  do alone is one that cannot be done; challenges that are for one mode only come up whichever mode you are
  in (today's first is two surf maps), which is meant: it sends people to the other mode.
- `test/runaway.mjs`: three for today and one for the week on a new player's front page, none done, their
  book kept; the ledger has thirteen lines. Looked at: the card with one done and the weekly part-way, and the
  line at the side in the game after a third rift.
- Next: more to wear and show (finish emotes, titles). Ideas kept: an arena built for tag, surf maps raced in
  a room, a friend's ghost from the board, a fourth surf map, a challenge or two for playing with friends.

## Titles: 0.44.0 (15 December 2026, small hours)

- The fourth of the four, or half of it. `game/titles.ts` (`scripts/title-checks.ts`, 21, in `npm test`):
  seventeen titles, each a key, a name, what it takes in words and a test against the same `Progress` the
  points come from; `worn(chosen, progress)` is the chosen one if it is held, otherwise none, so a title
  cannot be kept by someone who no longer holds it. `cleanTitle` lets through a known key and nothing else:
  `cleanLook` uses it, so what another player's game sends can only ever name one of ours.
- Chosen on the Unlocks page (a grid above the levels; `prefs.title`), shown by the level on the front page,
  beside the name in the room's list (`ui/racePage.ts`) and under the name over a runner (`nameTag` in
  `main.ts`: a taller tag with its anchor moved so the name stays where it was).
- Names are plain words of our own (New Blood, Roof Rat, Skyline Regular, High Wire, Apex, Finisher, Nine
  Lives, Magpie, Gilded, All That Glitters, Cut Diamond, Ramp Rider, Slipstreamer, Front Runner, Untouchable,
  Clockwork, Crow's Friend).
- Finish emotes: not done. The baked clips are run, walk, back, the strafes, fall, jump, hang, the starts, the
  landings, roll, slide, vault, the wall moves, four flips and the swings: nothing that is a move for the end
  of a run, and there are no new `.fbx` to bake. Making them from the 54 bones in code is its own piece of
  work (and should be looked at on the stage from four sides, like Jooka's hands were).
- `test/runaway.mjs`: eighteen buttons (seventeen and none), all locked for a new player, none worn. Looked
  at: the grid with a title worn and several held, and the title by the level.
- Not looked at: a title over another runner's head and in the room's list (they are drawn by code the two-hub
  tests run, but no picture was taken).
- The four asked for on 14 December are in: Surf (0.41.0), Tag (0.42.0), challenges (0.43.0), titles (0.44.0).
  Next, from the ideas kept: a fourth surf map; surf maps raced in a room; an arena built for tag; a friend's
  ghost from the board; finish emotes made in code; a challenge or two for playing with friends.

## Night Shift: 0.45.0 (15 December 2026, small hours)

- The first of the kept ideas: a fourth surf map (`layNightShift` in `world/surf/maps.ts`), under the neon
  place's sky (night, rain, lightning), with a ramp face of its own (`surfNight`: pink lines on violet). 15
  ramps: two to get going, four one-faced switchbacks 40 m long and 9 m apart, a 75 degree bend right over
  180 m, two kickers in a row with a ring after each, the bend back, a ramp that rises 6 m in 90 (in at 31 m/s,
  out at 17), one that falls 38 in 120 (out at 35), a kicker and a 30 m gap with two rings.
- `Ramp.hoops` (more rings in one gap) is new in `world/surf/line.ts`; nothing else there changed, and the
  three older maps come out triangle for triangle as they were (the checks print the same times: 35.6, 47.6,
  48.0 s), so `SURF_LAYOUT` stays 1 and their boards and bests stand.
- Laid once and it rode at the first try; the rings and the par were then set from what the bot printed.
  `scripts/surf-checks.ts`: 150 now (53.8 s, 78 of 87 diamonds, 4 of 4 rings, every ramp start cleared by
  0.9 m or more, on from all 15 ramps with and without rings). Par 60 s.
- A thing seen in the numbers and left: the "how high was it first touched" figure reads 5 m on the
  switchbacks, because for a moment after leaving one the rider still counts as surfing and the next ramp is
  already the nearest. In the game the same moment moves the checkpoint on to the next ramp a little early.
  Harmless (the next ramp is where a fall should put you), so not changed.
- Not played by a person. The switchbacks are over in a second each at 30 m/s: whether that reads as a
  rhythm or as a blur is to be seen.
- `test/runaway-tag.mjs` failed once in this round's run, at "the red edge moves to the one who is it now":
  nothing in tag had changed. The check asked each game in turn after the tag, and on a slow run the two
  answers took longer than the 2.5 s grace, by which time it had been passed back (the two stand side by
  side). It now reads each picture in the same moment that game sees the tag. Passed after.
- Next from the list: finish emotes made in code; surf raced in a room; an arena built for tag; a friend's
  ghost from the board; a challenge or two for playing with friends.

## Surf, raced: 0.46.0 (15 December 2026, small hours)

- A room is the run's or the surf maps'. `Race` is told which page it is on (`surf`), a host's roster and `go`
  say it, the link carries it (`?mode=surf&join=CODE`), and a guest on the other page leaves the room and
  opens the page the other way with the same code (`onWrongWay` in `main.ts`: it sets `location.search`),
  joining again from there. The hub needed nothing: its preload takes the whole path and query of a copied
  link that has `join` in it (`main/app-preload.cjs`, read, not changed), and its check of an invite's `rel`
  allows `?`, `=` and `&`.
- On the surf page the stage's `race.onGo` runs when the rules are a surf room's (and not otherwise); the
  count holds everyone side by side on the deck as tag does; the way out is the race's line before it is a
  ride's (the ride's own end, with its best, ghost, board and ride of the day, is for when no race is on);
  rings in a race are not told to the challenges; the list at the left shows how far down the map each is.
  The Race page there offers maps only: no whole run, no tag.
- `test/runaway-surf-race.mjs` (two hubs, a local relay): the host goes to Surf and hosts; the guest, on the
  run, types the code and is brought round into the same room; the second map is picked and started; both
  are on its deck 2.3 m apart; the guest reaches the way out, then the host; same standings on both; nothing
  kept as a ride, a best or a challenge; again; the host leaves.
- The first run of that test failed before the race: the host's page, opened the other way while both games
  were drawing at full size in software, was refused a WebGL context ("Web page caused context loss and was
  blocked"). With one game opened and made small and Low-spec before the next, it passed. That is the test
  machine's graphics; but a page refused its graphics was a black window, so now it says what happened and
  has a Try again button. Whether a real computer ever refuses a mode change is not known.
- Tag's round can be two, three or five minutes, the host's pick (`ROUNDS`, `cleanRound` and `Tag.round` in
  `game/tag.ts`; four more checks). It came from the test: `test/runaway-tag.mjs` is played against the wall
  clock, and in this round's full run the two games were so slow that the first tag came 118 s into a 120 s
  round and the rest ran out of round. It plays a five minute round now. A longer round is also simply a
  thing a host may want.
- `test/runaway-surf.mjs` had said there is no race door on the surf page; there is now, and it says so.
- Not looked at in pictures; not played by people. Next from the list: finish emotes made in code; an arena
  built for tag; a friend's ghost from the board; a challenge or two for playing with friends.

## Emotes: 0.47.0 (15 December 2026, before dawn)

Shay, 00:04: "packed with features, and cool stuff come up with ideas and just work through them". From the
kept list: finish emotes, made in code.

- `look/emotes.ts`: four emotes, each a function of time giving turns for a handful of bones (`Turn = [bone,
  x, y, z]`), laid over the standing pose (`start-walk` held, as the stand always is) by `PedRig.nudge`. The
  axes lie along the body's at rest and go with the bone: for a hanging arm, x swings it ahead or back, z
  lifts it to the side (positive for the left, negative for the right), y twists it. `RunnerFigure.cheer(key)`
  starts one: it waits up to four seconds for the runner to come to a stand, runs for the emote's two seconds
  or so, and stops if the runner moves off.
- How the poses were got: each was held at its fullest on the Runner page's stage and looked at from four
  sides (`/tmp/tools/pk-emotes.mjs`, which can try new turns without a build). First tries were wrong in ways
  worth knowing: lifting the left arm with a negative z takes it down through the body and up the far side
  (arms crossed over the head); a turn about y on a hanging forearm is only a twist along it, so a shrug's
  hands are sent outwards by twisting the upper arm (0.8 rad) with the elbow bent; raised arms want about
  -0.6 on x or they reach forward. Kept as looked at: Arms up (a V, upright from the side), Point (right arm
  straight ahead, the left hand at the small of the back), Shrug (shoulders up, forearms out, head to one
  side), Bow (0.9 rad through the spine, the right forearm across the stomach, the left arm out). None was
  dropped. Looked at as well on Jooka and in the zip-up and the puffer (the tops whose armpits tear when
  hanging): at the size of the stage nothing came apart; not looked at closer than that.
- Earning: `Kind` has `'emote'`; Arms up is free, Point level 4, Shrug 9, Bow 15. `Earned.opens` names them, so
  the Unlocks page and the level-up line say "the Bow emote". One not yet earned can be seen on the stage and
  is not kept. What is sent as your look is your emote only if you have it.
- Where: `RunnerLook.emote` (kept with the runner; a look from before has the first one; `''` is none).
  In a race, each of the others does theirs once when their time is in (`r.time !== null`); in tag, the one
  who won outright does at the end of the round; a replay's runner does at its end, standing where it stopped
  (the replay used to freeze it there). Your ghost does not: it is put away when its tape ends, and it is
  half a ghost anyway.
- Checks: `scripts/emote-checks.ts` (40: keys, bones the runner really has (read from `clips.bin`), each
  starts and ends in the standing pose, no bone turned right round, legs left alone, what each takes,
  `cleanEmote`, `cleanLook`). `test/runaway.mjs`: the picker, one free and three locked for a new player, one
  not earned shown and not kept. `test/runaway-race.mjs`: the guest's runner does its emote in the host's
  game when the guest is over the line.
- Not done, and not known: seen only on the stage and at the end of one replay in pictures, never over the
  line in a real race by a person; the emote in the two-hub test is asserted, not looked at. No sound goes
  with one. The hands stay as the standing pose leaves them (no pointing finger, no open palms).
- Next from the list: an arena built for tag; a friend's ghost from the board; a challenge or two for playing
  with friends. Shay could also drop Mixamo emote clips in `RunAway Animations` and they would go in beside
  these (a clip by name, as the moves are).

## The Yard: 0.48.0 (15 December 2026, before dawn)

From the kept list: an arena built for tag. Tag had only the run's places, which are corridors with a rift at
the end: a chase there is a race with a loop in it.

- `world/arena/yard.ts`, `buildYard()`: laid by hand with `WorldBuilder`, `Kit` and `Decor`, in the first
  place's concrete. The ground (60 by 60 m); terraces along the north and south walls at 3 m, each with two
  ramps down; a block in the middle (16 m square, 6 m) with a ramp up its west side and one up its east; a
  stepping block between each terrace and the block (a 4 m jump up 1.5 m, twice); two cables from the block
  down to the terraces; two walls standing free (5 m, run along either side); eight low things to vault; the
  east and west walls red to 6 m to run along. `YARD_SPAWNS`: seven, the first where a round starts.
- Closing it in. The first wall was 18 m and plain, and the checks' bot (run, hop, look up at whatever wall is
  met) was over it from the start spawn inside fourteen seconds, by climbing a corner. A wall-run or a climb
  needs a face within about twenty degrees of upright (`mover.ts`), so from 9 m the wall now leans in over
  the yard at thirty: it cannot be run or climbed, and there is nothing on it to stand on. The highest any of
  the bots gets is 9.4 m of a 14 m wall. `inYard` is the rule behind that (outside, under, or within half a
  metre of the wall's top): whoever is not in the yard is put back on `nearestSpawn`. A fall cannot happen
  (the floor is whole).
- How it sits in the game without being one of the nine: `courseStage` makes its places with `placeOf`; the
  yard is made by the same function the first time a room's rules name it (in the room, not at the count), at
  index `YARD` (9), which only `placeAt`, `meta` and `whereOf` know. `courses`, `places`, `PLACES`,
  `RUN_LAYOUT`, the totals, the map page, the boards and the checks are the nine as before (course checks:
  the whole run still 355.6 s). In the yard there are no checkpoints to reach and no rift; R puts you on the
  spawn you were last put on. Out of the room, the next step of the game puts you back on the run.
- Rules: `RaceRules.arena` (`'yard'` or `''`), cleaned by `cleanArena` at every place a message is read or
  sent; a place number from another game is now clamped too (`whereOf`). The host's "Where" has The Yard
  first, and choosing Tag chooses it.
- Checks: `scripts/arena-checks.ts` (336): every spawn stands on ground, is clear, is its own nearest; the
  four start places are clear and out of reach of each other; from every spawn in sixteen directions, level
  and looking up, hopping all the way for fourteen seconds, nobody leaves or falls (224 runs); a climbing
  wall-run from the ground and from a terrace stays under the lean; twenty ways between spawns are each gone
  by a bot with the real movement (ground both ways round, every ramp up and down, both cables, both stepping
  routes), and together they join every spawn to every other, each with at least two ways in and two out.
  `test/runaway-tag.mjs` plays on a place as before, and with `YARD=1` plays the round in the yard between
  two hubs: both there, a tag passes and passes back, a runner put over the wall is back inside on the
  nearest spawn, the round ends for both, and out of the room each is back on the run.
- Counts (the test machine draws in software, so counts, not frame rates): the yard is 13,580 triangles to
  stand on, 145,392 of decoration in 13 materials, 20 props, 7 lamps; on High, from six places in and over
  it, 277 to 304 draw calls and 1.14 to 1.23 million triangles a frame (the first place is 268 and 2.16
  million). Nothing is made during a round.
- Looked at in pictures from above and from five places inside before it was kept: it reads as a place
  (concrete, red walls with chevrons, the cables, the city over the wall). The first try had the whole block
  and the side walls to their tops in the run-wall red, which was too much; the block is concrete now and the
  red stops at 6 m.
- Not done, and not known: nobody has played tag in it. Whether sixty metres is the right size for two, and
  for four; whether the block is too strong a place to hold; whether R (back to a spawn) is too easy a way
  out of a chase (it is the same on the places). No diamonds, vents or boosts in it. The map shows it from
  above as it is.
- Looked at again the round after, at Low-spec: 68 to 69 draw calls and about 0.36 million triangles; it
  holds up. The first sight from the start spawn was a blank concrete face of the block 9.5 m ahead, so its
  name is painted there now (`wallSign` in `look/signs.ts`, the deck signs' paint on a wall: THE YARD, "Tag ·
  nobody leaves", chevrons out to both sides), made when the yard is made. Looked at from the start spawn: it
  reads; the south stepping block stands in front of its left end. Nothing solid changed.
- Next from the list: the optional with-friends challenge of the day; more emotes if Shay drops clips; a
  fifth surf map; a second arena if the first is liked.

## A challenge with friends: 0.49.0 (15 December 2026, early morning)

From the kept list. The game has a good deal to do with friends now (races, surf races, tag, The Yard) and
nothing on the front page that says so.

- `game/challenges.ts`: `FRIEND_EVENTS` (`raced`, `tagged`, `won`, `surfraced`, `yard`), a table `FRIENDS` of one
  challenge for each (40 points, 50 for a win), `withFriends(day)`: one a day from a die of its own
  (`dice(day * 13 + 500009)`), so `daily(day)` is not touched. The book has a `friend` period (the day, what
  was told, done or not) beside `day` and `week`; `tellFriends`, and `board` and `settle` know it.
- Told from `main.ts`, `together(...)`: at the line of a race when there are two or more in the standings
  (`raced`, on a surf map `surfraced` too, and `won` if first); at the end of a round of tag only if it ran
  its length (`race.tagEnded`) with two or more (`tagged`, `yard` if it was there, `won` if won outright).
- The card: a "With friends" line marked optional, under the week's, in the other colour.
- Checks: `challenge-checks.ts` is 43 now. It holds `daily` for sixty days and `weekly` for ten weeks to a
  hash of what 0.48.0 gave (worked out from the file at that commit before this change, and the same after).
  Every kind with friends comes up in a year; never worth more than a solo one; something else done with
  friends is not today's; done once; the three untouched by it; reads back; a new one next day; a day missed
  costs nothing; a book from before reads as it was and gets today's on its first turn; rubbish under the
  key is dropped. `test/runaway.mjs`: the fourth is on the card, apart and optional, not done, and kept.
  `test/runaway-race.mjs`: after a race between two hubs each book has been told `raced`, and only the one
  who was first `won`. `test/runaway-tag.mjs`: a round the host ended early told neither book anything.
- Found on the way: in this round's first full run `test/runaway-race.mjs` timed out at last round's check
  (the guest's runner does its emote in the host's game), having passed it twice before and passing again
  alone. Not reproduced, so the cause is a reading of the code, not a thing seen: an emote's clock went on by
  the whole of a frame's time, so one long frame (two games drawing in software; a finish is just when a
  frame is long) could carry it from begun to over, or run out its four second wait for the runner to stand,
  between two looks of the test. Now its clock goes on by a tenth of a second a frame at most, the wait is
  eight seconds, the figure counts the emotes it has begun (`cheers`), the test accepts one begun and over,
  and if it fails again it prints what the host knew. `test/runaway-tag.mjs` also failed once there, at a
  check of its own that read the count of tags after both games had answered: on a quick run it had already
  gone back once by then. It allows that now.
- Not done, and not known: a whole round of tag (two minutes at least, to its end) is not played by any test,
  so `tagged` and `yard` being told at its end is read from the code, not seen. Whether "win" as a challenge
  is a good thing to ask of friends (it is one day in five, optional, and 10 points more).
- Next from the list: a fifth surf map; a second arena if the first is liked; more emotes if Shay drops clips.

## Updraft: 0.50.0 (15 December 2026, morning)

From the kept list: a fifth surf map, one that rides differently from the four.

- `layUpdraft`: sixteen ramps from 355 m. What is its own: ramps that rise. "The updraft" climbs ten metres
  over ninety after a thirty-two metre plunge: the rider goes in at 36 m/s and comes out at 17. "Up again"
  climbs eight after the last plunge (37 in, 21 out), and a short steep ramp with a kicker then throws you
  across thirty metres through two rings. Between: an S (two 120 m ramps turning a radian one way and then
  the other), three 40 m one-faced ramps about-face, and the S the other way. The long fall (36 m in 140) and
  a last ramp to the deck.
- How it was got: the first lay had two plunge-and-rise pairs at the start and a kicker on the end of the
  rising ramp; the rider left that kicker at 12 m/s and fell short of the gap, and the whole would have run
  past seventy seconds. One pair went, and the kicker moved onto a ramp of its own after the rise. The second
  lay rode first time (62.5 s, no fall, both rings, 94 of 99 diamonds, top 38.6 m/s). From every ramp, with
  the rings and without: all but one, the updraft itself, where being put back at 28 m/s was too slow to
  climb it and cross; a rising ramp puts you back at 35 (what you would arrive with), and the plunge before
  it at 24.
- Rules: `SURF_MAPS` has `updraft` with the Golden Hour's look; `SURF_PAR` 69.5 (the rider's 62.5 over 0.9);
  `SURF_LAYOUT` stays 1 (a map added at the end changes no other map; boards are per map). Titles and the
  ledger count five maps now. Ramp Rider ("a medal on every surf map") is not kept for a player who had it on
  four: the title says every, the fix is one ride, and a list of titles once held would be a second way of
  holding one for the sake of very few players in the game's first days.
- Counts (software drawing, so counts): 33,062 triangles to ride; on High, 30 s into the ride, 236 draw calls
  and 1.46 million triangles a frame (the other maps: 200 to 225 and 0.8 to 1.3 million). A little more than
  the others; the towers stand closer along the S.
- Looked at in pictures at 10, 29 and 48 s and at the end (the page's own rider: 63.0 s, gold), and its
  thumbnail (`public/menu/places/updraft.jpg`, 24 KB).
- Not done, and not known: not ridden by a person. Whether a rising ramp is fun or only slow; whether the
  three short ramps at 30 m/s are fair at a person's reactions (the same ramps are in Night Shift, slower).
- Next from the list: a second arena if the first is liked; more emotes if Shay drops clips; a look back over
  everything shipped overnight for anything rough.

A beautiful, endless world to free-run through with your mates, so good to move in that you lose track of time.
Inspired by the feel of momentum parkour games; everything in it (names, places, art, sound) is our own.

## What Solo Hub needs (checked in the hub, 12 December 2026)

- A **window game**: a web build in `games/<id>/` with `"window": true` in `game.json`, opened by the hub in its
  own window (as ThaStreetsOfLondon and Dead Ink are). Every file is local and every path relative: it runs offline.
- **Multiplayer** through the hub's relay (`"coop": "relay"`, the game reads `window.__SOLO_COOP_URL`): rooms of a
  host and up to three guests, JSON text messages, the host passing them on. Four players is the relay's limit.
- **Friends and invites** inside the game through `window.__SOLO_HUB` (friends list, invite, invite received), and
  `"invite": { "param": "join" }` so a friend's hub shows a Join button.
- **Releasing** is a push of `games/<id>/` and `games/index.json` to `main`: it reaches every player within minutes,
  and there is no hidden or preview flag. So the game is built on the `parkour` branch, and goes on `main` only
  when Shay says it is ready.
- Size: every hub downloads the folder, so the build stays lean (tens of MB at most, music included).

## Engine: three.js in the browser (TypeScript, Vite), as ThaStreetsOfLondon

Why: it is what the hub already ships, updates and tests; multiplayer, invites and the relay already work with
it; it builds and can be tested here, frame by frame, with scripted inputs. Collision is three-mesh-bvh (MIT): a
capsule swept against the world's triangles, fast enough for a big streamed world.

What it costs, honestly:
- **Lighting.** The reference pictures look path-traced. In WebGL we get physically based materials, a proper
  sky and sun, shadows, fog and haze, bloom on neon, rain, wet-looking surfaces, a day-night cycle and baked-feel
  ambient light. Not real-time ray-traced reflections or global illumination. The aim is the same mood, made our
  own way, not a copy of those renders.
- **Art.** There is no art team: buildings are made in code from parts (so they can be generated), with
  textures made in code or taken from CC0 libraries. Those libraries are not reachable from this workspace's
  network yet; Shay can allow one (Poly Haven or ambientCG) or send files.
- **Voice chat.** Possible later over WebRTC (the relay can carry the handshake). Until then, Discord.
- **A native engine** (Godot, Unreal) through the hub's native installer would light better, but cannot be built
  and played through here, downloads are far bigger, and its multiplayer would start from nothing. Not now.

## How the code is laid out (each part separate)

- `src/sim/`: the fixed-step loop (120 steps a second, the same at any frame rate).
- `src/input/`: keys, mouse, pointer lock; jump buffering and coyote time live in movement.
- `src/movement/`: the parkour controller: its state machine, tuning numbers, and the probes that ask the world
  "is there a wall here, a ledge here, something to vault?". No drawing in it: it runs the same in the checks.
- `src/world/`: the collision world (BVH) and `space.ts` (a stream of them), the greybox gym, the set-pieces.
- `src/world/endless/`: the endless world: `neo.ts` (Neo District's sections), `endless.ts` (the seeded generator,
  its difficulty curve, building ahead and dropping behind), `decor.ts` (what is drawn and not collided with).
- `src/look/`: materials (Poly Haven scans and drawn facades), the HDR sky, light and haze, the skyline, the 3D
  props (`props.ts`), and `asset.ts` (loads a model or the sky, or its `.json` wrapped copy on hosts that will
  not serve .glb or .hdr: `node scripts/artifact-build.mjs` makes `dist-artifact/` that way).
- `src/game/run.ts`: what a run is for: beacons, sparks, glow, records.
- `src/camera/`: the first-person camera: bob, speed FOV, wall-run tilt, landing dip, comfort settings.
- `src/anim/`: the body and hands (later), driven by movement's events.
- `src/net/`: the relay connection and replication (later).
- `src/ui/`: HUD, menus, settings.
- `scripts/`: checks that run the real movement code headless with scripted inputs: `movement-checks.ts` on the
  gym, `endless-checks.ts` a bot through the generated city (several seeds, 600 m at a jog, 4 km at a sprint).

## Milestones

1. **Movement and camera on a greybox course** (now). Sprint with acceleration and momentum, jump, long jump,
   slide and dive-into-slide, wall-run and wall jumps (directional), wall climb, vault, mantle, ledge grab and
   climb, landings; fixed step; a camera that sells it. A test course with a lane for each move and a flow line
   chaining them. Checks for every move. A playable build for Shay to feel and tune.
2. **First-person body**: hands and arms for vaults, mantles, wall-runs, slides, landings; blended.
3. **First environment, made beautiful**: Neo District: rooftops, glass, skybridges, neon, wet concrete, the sky.
4. **Sections and the endless generator**: handcrafted sections with sockets (entrances and exits at known heights
   and speeds), chained by a seeded generator ahead of the players and unloaded behind; every section's routes
   checked by a bot running the real movement, so no impossible jumps and no dead ends.
5. **Multiplayer**: party through the hub, the seed and section choices from the host, smooth replication of
   movement and moves, names over heads, follow a friend.
6. **Social**: emotes, sit on ledges, viewpoints, group challenges.
7. **More environments and transitions**: industrial, a Tokyo-like district, mountains, overgrown, the Void;
   transition sections between them.
8. **Weather and time of day**: clear to storm and back, snow, fog, wind; sunrise to night; audio to match.
9. **Audio**: footsteps by surface, slides, wind with height and speed, ambience by area, music, volumes.
10. **Modes, progression and polish**: Free Run, Chill Sessions, Challenges; cosmetics, trails, titles, stats.

## Set-pieces (the moments the endless world builds up to)

Shay, 12 December 2026: relaxing, immersive, nice obstacles but nothing too crazy; a crane run; a jump over sharks
trying to bite you. Moving things run off the game clock (never chance) so a party sees them together.

- **Crane run** (in the city, done): sprint along a tower crane's jib, jump to the container hanging off its end.
  Later: the container swinging gently, a crane that slews round while you ride its jib.
- **Shark jump** (in the city, done): pontoons across a basin, sharks leaping across the gaps in turn; a bite or the
  water puts you back on the last pontoon. Later: splashes, fins circling, a harbour version with boats.
- **Train roof**: a train passes under a bridge; drop onto it, run along its roof, jump off at the next station.
- **Window cleaners' cradles**: platforms going slowly up and down a glass tower, to ride and hop between.
- **Billboard runs**: huge lit screens on the side of towers to wall-run across, showing invented adverts.
- **Ziplines**: across a valley, between towers, down from a mountain station.
- **Cable cars**: hop between cabins moving across a valley.
- **Behind the waterfall**: a wall-run along a cliff behind falling water, mist and spray.
- **Koi pond**: stepping stones across a garden pond in the Tokyo district, lanterns, falling petals.
- **Updraft fans**: big industrial fans that lift you up to the next level of the factory.
- **Glass roofs and pipes**: long slides down a greenhouse roof or along giant pipes, all momentum.
- **Airships**: in the Void, slow airships and balloons drifting between the floating blocks, to hop across.
- **Life**: pigeons that scatter where you land, washing lines, a skybridge with a whale of cloud under it.

## Done

### Milestone 1, first pass (12 December 2026)

- The collision world (three-mesh-bvh, a capsule pushed out of the triangles), a builder for boxes and ramps with
  surfaces tagged for sound, and the greybox gym (`src/world/greybox.ts`): a vault lane, a slide lane, a climb
  lane, 3 m and 5 m gaps, a 16 m wall-run, a chimney, a wall to run up, a ledge to catch, and the flow line.
- The movement (`src/movement/`): run with acceleration and momentum above top speed, steering that turns slower
  at speed, jumps (held for higher, tapped for a hop), long jumps, coyote time and jump buffering, slides with a
  boost and slopes that pull, dive-into-slide (the fall becomes speed), wall-runs (lift, light gravity, along the
  wall, ends at the wall's end), wall jumps aimed by where you look (and always away from the wall), running up a
  wall you face, vaults over low things without stopping, mantles, ledge catches and climbing up, stepping up
  kerbs while running or sliding, hard landings that cost speed unless you slide, falling puts you back.
- The camera (`src/camera/`): eye height that follows the body, stride bob, wider view at speed, tilt away from
  the wall, landing dip on a spring, nods on vaults and mantles; every effect has a setting.
- `npm test`: 25 checks run the real movement headless through every lane and the flow line.
- A playable copy for Shay as a private Claude artifact ("Parkour movement test"); not in Solo Hub yet.

### After Shay's first runs (12 December 2026)

He found it a bit buggy and wanted it smoother, wall-runs above all, and Shift as a full sprint. So:
- A jog by default (6 m/s) and a sprint on Shift (9.4 m/s); slide moved to C or the right mouse button.
- Wall-runs ease on over a moment instead of snapping, hold a steady distance off the wall (they used to push
  into it every step, which juddered), arc gently, last longer, and a jump just after leaving a wall still counts.
- Fixed a drift: long, thin floor triangles made the collision push runners sideways (off the crane's jib, for
  one). Faces are now cut into 2 m tiles, and the ground can no longer bend a run.
- The camera eases over kerbs and steps; softer wall-run tilt and head bob; hard landings cost less.
- The crane run and the shark jump, as greybox set-pieces with their own checks (32 in all).

### One endless city (12 December 2026)

Shay: vaulting and climbing were slow and glitchy; no separate levels, one huge endless map through different
terrain, easy for a good while then slowly harder, always fun and never annoying, and beautiful.
- Vaults and climbs are quick and keep your speed (a vault is about 0.2 s at a sprint); waist-high blocks are
  climbed onto just by running (or walking) into them.
- The city is the game now; the greybox is the gym (`?gym`, linked from the pause card). Sections are chained by
  a seeded generator: roof runs with things to vault, slide under and run up onto; gaps; wall-run alleys with
  red chevron walls (two walls to jump between later on); skybridges; drops; climbs; roof gardens with blossom
  trees to rest in every 650 to 900 m; the crane every 1.7 to 2.3 km; the harbour of sharks likewise.
- Difficulty: nothing a jog cannot do for the first 600 m, then a slow build to about 5 km, with swells and lulls.
  The run stays in a band of heights (it heads up when low and down when high). Landing zones are kept clear,
  roof sides are glass screens too tall to go over, so the only ways off a roof are its ends.
- The look: golden hour, a low sun off to the side, the sky reflected in glass, water and metal, a warm haze that
  swallows the streets so the roofs float above it, lit windows, light strips on every edge you jump from, soft
  bloom, a city of towers and cranes either side that never runs out. CC0 scans from Poly Haven.
- Checks: the bot runs 5 seeds without a fall (14 checks), and the 32 movement checks.

### Surf, climbs, flow and a purpose (12 December 2026)

Shay: too repetitive; wants big wall climbs and different levels, more wall-running, CS-style surfing now and
then; vaulting felt like it slowed you down; build up loads of speed; real 3D objects and HDRs; and a purpose.
- Vaults now speed you up (+1.3 m/s off them, quicker over); jumping at something low no longer grabs you into a
  climb (you vault it or clear it); climbing onto things keeps your speed.
- Flow (the bar under your speed): vaults, wall-runs, wall jumps, dives, surfing and sparks build it; it raises
  your top sprint from 9.4 to 15 m/s and drains when you stop or crash a landing. Landings on slopes are soft.
- Surfing: steep ramps (60°) you ride in the air with no friction; hold towards the ramp to keep your line, let go
  to slip down. Ramps falling away ahead turn height into speed (9 to about 24 m/s). A lip on the ridge stops you
  going over the top. Surf runs: one or two ramps in line, then a steep run-out onto a long roof. Gym lane 13.
- Terraces: up a stepped building wall after wall; later, tall tower faces with narrow ledges a storey apart.
  Slide roofs: long glass roofs to slide down. Gaps can sit to one side. Heights now range about -30 to +30 m.
- Districts, each with its own look and leaning: Redline Rooftops (concrete, red run walls), Glass Heights
  (curtain-wall glass, more surfing and wall-runs), Rustyards (brick, crates and drums, more climbing).
- The look: a real photographed sky (Poly Haven HDR, CC0), its sun found and the light and haze matched to it;
  reflections of it in glass, metal and water; CC0 3D props (air-con units on the vaults, benches, plants, drums,
  crates, generators, bins).
- The purpose: a beacon (a column of light seen from far off) in the garden at the start of every district; run
  through it to light it and bank the stretch, with your time against your best. Sparks over the lines, worth
  more the more flow you carry (glow). Records kept on the computer: furthest, top speed, beacons, sparks, glow.
- Checks: 37 movement (vault boost, flow, surf added), 24 endless (5 seeds, 600 m at a jog and 4 km at a sprint
  without a fall, sparks on the line, top speed over 16 m/s).

### Wall-running first, diamonds, the brutalist look (13 December 2026)

Shay: pickups as cool diamonds; more of a wall-running parkour game like VHOLUME; a huge visual update; remove
the vault system (jump over things, slide under them).
- No vaults and no running up onto things: low obstacles (pipes, air-con units, crates and drums, skylights, all
  under 0.9 m) are jumped, high ones (ducts, gantries) slid under. Clipping a top in a jump lifts you over it; a
  clean jump over something builds flow. Ledges higher than a jump are still climbed (with jump) or caught.
- Wall-runs: catching a wall kicks you faster along it, runs last longer, walls are caught from a little further.
  Wall-run chasms now come with two to four walls left and right in turn (run one, kick to the next), and now and
  then one long run along a tower face. They are the most common section; landings after them are long and clear.
- Diamonds: cut brilliants, clear and fiery (they bend and split the light), with a glow and a flashing glint;
  they burst into shards when taken; one in five is a rose diamond, worth three times as much.
- The look, after VHOLUME's brutalism: sand-coloured board-marked and cast concrete (ambientCG, CC0), brutalist
  facades (ribbon windows between fins, deep waffle recesses, slit monoliths), fins and cornices on every
  building, a skyline of cantilevered towers, stepped tiers, finned slabs, concrete drums, bridges and huge
  monoliths in the haze; a hazy purple-gold sunset sky (Poly Haven, CC0) with the haze kept warm and never blown
  out; red ribbed run walls with chevrons. Ambient occlusion, a warm filmic grade, vignette, grain and a radial
  speed blur. A Graphics setting (High with ambient occlusion, or Fast).
- Districts: The Monoliths (sand brutalism), Glass Heights, Rustyards.
- Checks: 38 movement (no vaults, clean hurdles, the lift over a clipped top), 24 endless on 5 seeds.

### Section 01 first (13 December 2026)

Shay's correction: this is a forward-moving parkour runner, not open world. The level geometry is the attraction:
suspended platforms, narrow walkways, big gaps, walls built for wall-running, wall-jumps, ramps, pillars, tunnels,
slides, climbs, at different heights, turning sideways and vertically. Handcrafted sections joined by a generator
that guarantees every route is playable. Six environments (brutalist city, industrial complex, floating
architecture, urban rooftops, overgrown structures, mountain facility) and weather (rain, storms, fog, snow,
sunset, sunrise, night, overcast) that change while you run. Before any of that: one fully playable section,
movement and level design perfected together, worth playing again and again.
- Section 01, "The Monolith Gate" (`src/world/course/monolith.ts`, built from `course/kit.ts`): the start roof
  with pipes to jump; four slabs on pillars stepping over the drop; a long jump down onto a great slab; a slide
  under a beam; a wall-run across a chasm; a turn west into a lamplit tunnel (slide in under its mouth); a ramp
  launch over a gap onto a narrow roof; a turn south into a wall-to-wall chimney; three walls up a tower; a
  walkway curving over the clouds on one pillar; the gate. About 300 m, 27 diamonds (3 rose), 6 checkpoints.
- It is the default mode now: a timer from the start line to the gate, checkpoints (a fall puts you back at the
  last one, facing on), best time and best diamonds kept, R to run it again. `?mode=endless` keeps the endless
  city as a preview; `?gym` the movement gym.
- The look (`look/courseLook.ts`): an overcast gradient sky, a drifting sea of cloud far below, teal-grey fog the
  concrete sinks into, soft warm light, warm lamps in the tunnel and at the gate. Pale panelled and cast concrete
  (ambientCG). Decor now has world-scale texture coordinates, so a 100 m pillar is not one stretched texture.
- `scripts/course-checks.ts`: a bot runs the route with the real movement (slab hops, long jump, slide,
  wall-run, tunnel, ramp launch, chimney wall-run and wall jump, three wall climbs) to the gate without a fall:
  28.5 s, 22 of 27 diamonds on its line.
- Next: Shay plays it; tune spacing, timing and feel from what he says; then Section 02 in another environment,
  then sections with designed entrances and exits that the generator joins, then weather.

## Five places, one run (13 December 2026)

Shay: "make the map huge… a bunch of different obstacles… wall running where u have to go up… really enhance
the graphics… different types of terrains, rain, snow, sunny, hurricane… almost like u are changing dimensions".
- The run is five places joined by rifts: The Monolith Gate (high cloud turning to sun), Neon Downpour (rooftops
  at night in heavy rain, lightning), Whiteout (a mountain plant in a blizzard that clears to blue), The Eye
  (a plant in a hurricane: slanted rain, flying debris, lightning, wind that leans on you in the air, then the
  calm and sun in its eye) and Golden Hour (old ruins at sunset, drifting light). About 2 km, 139 diamonds, the
  bot's run about 172 s. Coming through a rift keeps your speed; the screen flashes the next place's colour.
- Each place has a start look and an end look (`look/worlds.ts`); the weather turns as you go. `courseLook.ts`
  is driven by them (sky with stars and lightning, cloud sea, fog, lights, re-baked reflections);
  `look/weather.ts` draws rain, snow, debris and motes on the GPU and throws lightning; `look/rift.ts` the rifts.
- Looking up on a wall-run climbs it (`WALL.rise*`): about 6 m a wall. Spires are staggered facing walls: climb
  one, wall-jump to the next, climb that, off the last onto a roof up to 26 m higher. A wall-run that meets a
  roof's edge climbs onto it. Vents (grates across a roof) throw you up onto higher roofs (`Mover.launch`).
- New pieces (`course/kit.ts`, `course/path.ts`): crates, rail fences, AC units, kerbs, ducts to slide under,
  climb walls with arrows, vents, narrow rails, rift frames; each place has its own materials (new Poly Haven
  scans: snow, rock, old stone blocks, rusted metal, asphalt). `course/places.ts` lays the four new places out
  with `Path`, piece by piece, and puts towers, mountains, chimneys or ruins round them clear of the line.
- `scripts/course-checks.ts` runs every place with the bot (`scripts/course-bot.ts`, now steering a little way
  along the line ahead), from the start and from every checkpoint.
- First-person arms: `look/viewmodel.ts` draws `public/fps/arms.glb` over the world in its own scene (sway, bob,
  slide dip, wall lean) and plays its `draw` clip on spawn and at every rift. The file is not in the repo or the
  public build (`.gitignore`, `artifact-build.mjs`): the one Shay exported from Blender is CS2's knife and arms.
  The game runs without arms when the file is missing; his own arms and knife can drop in under that name.
- The arms now shipped are "FPS Butterfly Knife" by BURNER (@Alexander_Ovelar, Sketchfab, CC BY 4.0; credit in
  `public/fps/CREDITS.txt` and on the pause card). Converted to glTF, textures down to 1024. Its one 33 s
  timeline is cut into draw, idle, attack, attack2 and inspect by `public/fps/arms.json`. Click slashes (the two
  attacks take turns), F flips the knife.

## Corners, zip lines, real roofs (13 December 2026)

Shay: use the whole knife animation, flips at random while sprinting, arms further forward; the map still looks
AI-made and like running in a straight line: more realistic, more fun, more to do.
- Arms sit 11 cm further forward (smaller on screen). `inspect` (F) is the whole flip sequence; three tricks cut
  from it play at random every 5–14 s while sprinting.
- Courses turn corners: `Path.turn(angle)` lays a corner roof and turns everything after it (the builder and
  decor take a frame; textures keep their tiling). A place's turns add up to none, so it ends heading -z.
- Zip lines (`Path.zip`, `Mover.zip`): jump at the cable by the edge and ride it down to a roof far below, faster
  the steeper it is; jump to let go. Slopes to slide down (`Path.slope`).
- Real roofs: a low wall along both sides, and by them AC units, generators, barrels and crates (Poly Haven
  models), water tanks on legs, aerials and dishes, skylights, stair huts with a lamp.
- The night city: towers with each window drawn on its own (dark glass, some lit warm or cool behind blinds,
  whole stretches dark), set-back plant rooms, masts, crowns of neon on a few. The ruins: roofless stone houses
  with empty windows, colonnades, cypresses, ivy, in place of the floating rocks.
- The run is now about 2.5 km; the bot takes 221 s from the first roof to the last rift.

## Runaway on the hub; menu, loadout, minimap (13 December 2026)

- The game is called Runaway and is on Solo Hub (`games/runaway`, built by `solo-build.sh`; `test/runaway.mjs`).
- The arms' field of view follows the player's (`Viewmodel.followFov`).
- Menu (`ui/menu.ts`, `index.html`, `style.css`): Play, Places (start from any place reached; practice runs do
  not count), Loadout, Settings, How to play, over Shay's cover art (`public/menu/cover.jpg`).
- Loadout (`game/prefs.ts`, `Viewmodel.setCamo/setSkin`): 37 camos from Shay's own textures
  (`public/camos`), painted where the knife is red (keeping its light and shade) or on the steel too; six skin
  tones (a tint on the arms).
- Minimap (`ui/minimap.ts`): every upward face of the place drawn once from above; a round window turned to the
  way you face, with the line, diamonds, checkpoints, the rift, and a rim mark and distance to the next thing.

Next (Shay, with reference pictures of brutalist megastructures: enclosed concrete canyons, great curved walls,
bridges on single piers, small lit window slits, corridors with wall lamps, pipes, cables and neon signs):
- Make every place look built, not generated: walls close on both sides of the line in stretches (canyons and
  corridors, not only roofs in the open), concrete with formwork joints and tie holes, curved and battered walls,
  beams and bridges overhead, lit slits, lamps with light pools, pipes and cable runs; better CC0 models.
- The Monolith Gate's blocky fog towers; Whiteout's and The Eye's backgrounds; the flat magenta climb walls.
- Tattoos (the arms' UVs are the whole-character Mixamo atlas: find the arm islands first); more knife models.
- Optional side routes with bonus diamonds; more places; multiplayer ghosts through the hub's relay.

## Built, not generated: 0.3.0 (13 December 2026)

- `formwork()` (materials): cast concrete with shutter-panel joints, tie holes, pour tones and rain streaks, and a
  bump map; one tint a place (`formPale/Grey/Night/Cold/Storm/Warm`). `pool()`: additive pools of lamplight laid
  as decals (`Decor.decal`), so a canyon can have twenty lamps for no lights at all.
- `Kit.megaWall`: a solid great wall beside the way with fins, coping, rows of slits (some lit), pipes and lamps;
  `beamAcross`, `cables`. `Path.roof({ walls: 'left' | 'right' | 'both' })` makes a roof a canyon;
  `Path.corridor` runs through the inside of a block (ribbed ceiling, lamps, pipes, the mass over it).
- `course/scenery.ts` `megastructure()`: monolith, drum, gate, slab, cooling, stack, viaduct; `Path.megastructures`
  scatters them clear of the line, low near it and tall further off. The Monolith Gate's fog boxes are gone.
- Each new place has a walled first roof, a canyon, and a corridor. The run is about 2.7 km; the bot takes 230 s.

Next: tattoos (find the arm islands in the Mixamo atlas); optional side routes with bonus diamonds; more CC0
models on the roofs and in the corridors; Golden Hour's floor is too orange; a sixth place; ghosts of friends'
runs through the hub's relay.

## Tattoos: 0.4.0 (13 December 2026)

- `look/tattoos.ts`: each sleeve is drawn as black ink on a sheet (512 round the arm by 1024 down it; the top two
  thirds are the forearm, the rest the back of the hand). `Viewmodel.bakeSleeve` works out, once, where on a
  forearm every texel of the arms' skin is (from the mesh's own UVs and the forearm bones), so any sheet wraps
  both arms without seams; `setTattoo` inks the skin texture. A new design is one more entry in `TATTOOS`; a
  flat picture of Shay's own could be drawn onto the sheet the same way.
- Night and storm canyons: sodium lamps, `poolDim`.

Next: optional side routes with bonus diamonds; more CC0 models on the roofs and in the corridors; Golden Hour's
floor is too orange; a sixth place; Shay's own tattoo art as sheets; ghosts of friends' runs through the relay.

## Bonus lines and more models: 0.5.0 (13 December 2026)

- `Kit.bonusClimb` / `Path.roof({ bonus: 'left' | 'right' })`: a marked climb wall along a roof's side and a deck
  at its end; three rose diamonds flagged `bonus` (gold on the minimap, counted apart on the HUD, a banner as
  each is taken). One in every place; the checks ride one (`course-checks.ts`).
- Ten more CC0 models (`public/props`, packed by a gltf-transform script to 512 px WebP and at most 12k
  triangles): road barriers as a hurdle (`'barrier'`), lamp posts, utility and power boxes, cameras, gas
  bottles, cement bags, tyres, crates, rubbish bags, in the rooftop clutter and on the great walls.
- Golden Hour's floor is pale worn concrete; `formNight` is lighter.

## The Deep: 0.6.0 (13 December 2026)

- A sixth place between The Eye and Golden Hour (`buildDeep`, `PLACES` key `deep`): cold blue-grey fog, light
  from high up, no weather. `Path.bridge(len, bend)` is a walkway curving on one pier. Materials `formDeep`,
  `deepFloor`, `poolAmber`.

## Studio, finishes, a new face: 0.7.0 (13 December 2026)

- `look/skinpaint.ts` (`SkinPaint`): the arms' skin at 2048, with every texel's place on the arm in the rest pose
  (position, normal) in a grid. A brush is a ball in space (`stamp`), so strokes cross the picture's seams; a
  stroke builds to its opacity, not past it; undo and redo; glowing ink goes to the skin's emissive map; images
  (`Sticker`) are projected onto the arm and can be moved, sized, turned, used as ink or in colour. Layers: skin,
  ready-made sleeve, paint, images. Kept in localStorage `runaway-ink` (two PNGs and the images).
- `ui/studio.ts` (`Studio`): the arms on a stand (the rest pose, a BVH for aiming), orbit and zoom, the dock in
  index.html (`#studio`). The game draws its scene through the arms' pass while it is open.
- The knife is a `MeshPhysicalMaterial`; `Viewmodel.setFinish(Finish)` (metal, polish, tint, clear coat, pearl,
  glow colour and strength, where it glows: handles, inlay, blade, all; pulse). `FINISHES` in `game/prefs.ts`.
  `'steel'` as a camo strips the handles to bare metal.
- The menu (`ui/menu.ts`, index.html, style.css): a rail of numbered plates, the best run across the top, places
  as cards with pictures (`public/menu/places/<key>.jpg`, taken with `/tmp/tools/pk-thumbs.mjs`; retake them when
  a place changes), the loadout with your hands live beside it (`Viewmodel.showAt` / `present`), a result card
  with each place's split. What is behind the menu is its `mode()`: the cover, the game held still and blurred,
  the hands, the studio. The game is paused while the menu is up (`paused()` in main.ts).
- Type: Barlow and Barlow Condensed (OFL), inlined into the stylesheet from `src/fonts`.

## Rifts without a hitch, momentum, light at night: 0.8.0 (13 December 2026)

- `warm()` in the course stage (main.ts): each place still to come is put in the scene alone, drawn once small
  from above and its looks baked, one place every few frames while the menu is up (after everything has loaded).
  `/tmp/tools/pk-hitch2.mjs` counts new shader programs on entering a place after warming: it must print none.
  The place's lamps are a fixed pool of ten lights handed to the nearest lamps (`CourseLook.tendLamps`): the
  number of lights never changes, so nothing recompiles. Skies are baked once each and kept. The minimap keeps
  each place's picture.
- Tuning: `RUN.overDrag` 1.3, `LAND.keep` 0.9, coyote and buffer longer, `WALL.reach` 1.1, `ease` 14, `grace`
  0.24, `jumpAlong` 1; rising: `riseFrom` 0.08, `riseFull` 0.32, `riseSpeed` 6.2, `riseTime` 1.7, no slowing,
  `riseAngle` 0.56 (the climb is as steep at speed), `overTop` 3 (a wall-run mantles a roof edge that far up).
- `Path` thing `'boost'` (a strip; `Mover.boost`, `BOOST`), on the long roofs. `Path.climb` is no longer used.
- Rush (`Mover.rushNow`, `RUSH`): diamonds charge it (0.1, rose 0.2, bonus 0.34), E or Q sets it off.
- Neon Downpour and The Eye's start are much lighter; more lamps along every dark place.

## Laid out for flow, and the look of the works: 0.9.0 (13 December 2026)

- New pieces in `Path`: `surf(side, len)` (only on a leg heading the way the course starts: the mover takes a
  ramp's line to run along z), `chain(side, walls)`, `roof({ hoop: true })` (a frame over the gap;
  `Mover.hoop`), `secret(from, to, side)` (two blocks and an express zip between roofs by their number in
  `Path.roofs`; `scripts/secret-scout.ts` lists the lines that are clear and fall all the way: run it again
  whenever a place's pieces change, since the roof numbers move). `LAYOUTS` in places.ts are the places as laid,
  before their end and scenery.
- Slabs are 12 m long: at 25 m/s a jump carries 12 m, at a plain sprint 5, and both must land.
- The bot (`course-bot.ts`) rides surf ramps (act `'surf'`), goes through hoops, and drops a jump whose gap it
  has already flown over. The checks ride every secret line from its perch and test that it is clear.
- `floorNear` (path.ts): a fall is being 10 m under the lowest of the course within 40 m.
- `WALL.fast` 22: walls add no speed above it; a wall jump keeps the speed along the wall, not the whole of it.
- Scenery is megastructures everywhere (`Path.megastructures`); the slab kind has slots, not panes. Skins'
  `run` walls are formwork. `deepFloor` is tiles. `look/rift.ts` is new (`Beyond`: the next place's sky).
- The menu's place pictures were taken again.

## The clock, more knife, guards: 0.10.0 (13 December 2026)

- The best run (localStorage `parkour-run`) carries `marks` (its time at each checkpoint, `place:checkpoint`) and
  `layout` (`LAYOUT` in main.ts: raise it whenever the places are laid out again, and old times are dropped).
  The ten best runs are in `runaway-runs`. The HUD's head shows the gap (`#hud-distance em`).
- `arms.json`: `trick4` (frames 0-66, a toss and catch), `inspect2` (556-660: closed with both hands, put away,
  drawn again), `attack3` (724-792, both attacks, at 1.3x: `speed` in arms.json). The pack has only two attack
  moves; frames 66-184 are the closed knife held with small fidgets and are not used. `Viewmodel.attack` and
  `inspect` take turns through every clip named `attack*` / `inspect*`.
- Guards: `game/guards.ts` (the rule: `Guards.target`, `takedown`, `update` for shoves; `GUARD` for its numbers),
  `look/guardFigures.ts` (figures of capsules and boxes, posed by code: easy, alert, shoving, thrown down),
  `Mover.dash` and `Mover.shove`. `'guard'` is a `Thing` on a roof. In main.ts the course stage's `focus(held,
  realDt)` gives the time scale (slow while locked, a hit-stop as a blow lands) and turns the view to him;
  `strike()` is the click. The run's clock is not slowed. The checks' bot ignores guards; the checks strike one
  and run into one.

## Clear roofs, the first place rebuilt, the new cover: 0.11.0 (13 December 2026)

Shay, after playing 0.10.0: "much better"; now the maps and their quality above all; too much placed around
that breaks momentum; the stairs in the first place annoy; keep making more levels and upgrading the maps; keep
the menu getting more advanced and interactive; keep the game smooth, with ideas of our own. He keeps Blender
open for anything that needs making there, and gave two more texture folders (read only): `...\A-SolosWeapon\
DDS textures\DDS textures` and `...\A-SolosWeapon\@solo.designs Textures` (weapon camos and jewellery
textures; the flat atlases, the ChatGPT-named images, named people's textures and the GTA casino floor were
left out).

- `buildMonolith` in places.ts replaces the handwritten Section 01 (monolith.ts now holds only the types).
  `BUILDERS` is every place in order. `LAYOUT` 11.
- `Path.clutter`: nothing inside the roof's middle seven metres; big things outside on brackets.
- Vent roofs are 46 m long (at 26 m/s a vent carries you 33 to 38 m).
- The cover is `public/menu/cover.jpg` (Shay's art; the hub card `games/runaway/thumb.svg` has it inside).
  `#cover` and `#snow` in index.html; the accent colour is `--pink` (now red) in style.css.

## Emberfall, rails, halls, the double jump: 0.12.0 (13 December 2026, night)

Shay, going to sleep: work through the night without waiting, make it feel finished by morning; really
satisfying sounds, nothing annoying (NEXT: 0.13.0, the game has no sound yet); and his friend asks for a double
jump, for height and momentum.

- Seventh place `ember` (worlds.ts, EMBER skin and `layEmber` in places.ts), sixth in the run. `LAYOUT` 12.
- `Path.grind(len, drop)` (a rail: a zip with `grind`, ridden standing), `Path.hall(len, {things, over})`
  (columns, light shafts; `over` puts a secret roof line above), `arch` on a roof, `paint()` (lane dashes,
  joints), `megastructures(..., {scale})` for the far ring.
- Double jump: `JUMP.air/double/doubleAdd/doubleBoost` in tuning.ts, in `onAir` after the wall kick-off (a
  wall in reach still wins); `airJumps` resets on leaving the air. Event `doublejump`. The bot does not use
  it, so every line is still makeable without it.
- `FLOW.max` 7 with `RUN.overDrag` 1.3 (the endless check fails with a lower drag).
- course-checks: every place's bot run stays under 30 m/s (a higher top means it caught a secret by accident).
- Place pictures: `/tmp/tools`-style shots cropped to 520 x 325 in `public/menu/places/<key>.jpg`.

## Sound, medals: 0.13.0 (13 December 2026, night)

- `src/audio/sound.ts`: every sound is made from oscillators and filtered noise (no files, nothing to license).
  One-shots (`moves(events)` for what the mover did, `diamond`, `checkpoint`, `rift`, `finish`, `hit`, `swish`,
  `flips`, `thunder`, `menu`), loops that follow a `Frame` each frame (`update`: wind, slide, surf, rail, zip,
  rain, fire, hum, footsteps by distance, the pad's chords), and `Volumes` in the prefs. It starts on the first
  key or click. `build(ctx)` takes an offline context too: `/tmp/tools/pk-s.mjs`-style checks render every
  sound and measure it (no clicks, no stuck tails, peaks under 0.6). NOT YET HEARD BY ANYONE: it was balanced
  by measurement only. Shay's ears decide what stays.
- `Viewmodel.onPlay` tells the sound which knife clip started; `Weather.struck` tells it lightning struck.
- `src/game/medals.ts`: `PAR` per place (the checks' runner's time; course-checks fails if a layout moves it
  more than 8%), `medalFor`, `nextMedal`. `best.legs` keeps your best time through each place.

## The ghost, hints: 0.14.0 (13 December 2026, night)

- `src/look/ghost.ts`: `Recorder` writes [time, x, y, z] ten times a second for each place of a counted run;
  the best run's `Tape` is kept under `runaway-ghost` (with `layout`, so a new layout drops it); `sample` finds
  where it was at a run time; `GhostFigure` is the runner (no collision, no sound, fades as it nears you).
  It only shows on a counted run from the first place. `prefs.ghost`.
- Hints: `LINES`, `hint`, `coach` in the course stage; told ones are kept under `runaway-hints`; one at a
  time, five seconds apart, what needs a key before what works by itself. `prefs.hints`. `#hint` in the page.

## High Harbour, the swing: 0.15.0 (13 December 2026, night)

- Mover state `swing` (`Mover.swing(pivot)`, `onSwing`, `SWING` in tuning.ts): caught in the air within reach
  of a hook, the line is a rod; your speed turns along the arc at once; it lets go past the bottom (sooner and
  flatter the faster you are) with `launched` set so the arc carries. `mover.rope`, `mover.hands` for drawing.
- `Path.swing(gap, then)`: gantry, hook 8 m out from the edge (so running off catches it), far roof 56 m long
  and 2 m lower. `swings` in the course data, `nearSwing` in path.ts; the bot catches them like zips.
- `look/ropes.ts` draws the lines (in your hands while you swing, swaying back after).
- Place `harbour` (worlds.ts; HARBOUR skin; `layHarbour`/`buildHarbour`; structures `crane` and `boxes` in
  scenery.ts; materials harbourDeck, harbourSteel, box*, craneYellow: flat colour with the iron's ribs, no
  scanned colour, which is what makes it read clean and white). Fifth of eight. `LAYOUT` 13, `PAR` has 8.
  With the sun low everything stood in the long shadows of the giants behind: it is at 33 degrees or more.

## Swings in the older places, painted decks: 0.16.0 (13 December 2026, night)

- Neon, Whiteout and The Eye: `p.swing(22, ...)` where `p.slabs([...])` and the roof after it were. Their
  secret lines still hold (scouted). `PAR` 41.5, 43.5, 47.5. `LAYOUT` 14. Golden Hour keeps its slabs.
- Camera: `arc` (the view pitches with the swing), a dip on catching the line, a nod on letting go.
- `look/signs.ts`: `deckSign` paints each place's number and name on the deck at its start (a mesh in the
  place's group, not collision). Dark paint on the pale places, lit paint in Neon and Emberfall.
- `megastructure(..., signs)`: bars of light on towers (`megastructures(..., { signs })`), on in Neon.
- movement-checks: the swing, jumped and run off the edge.
- Not done: a live ahead/behind readout against the ghost; arms reaching up on a line.

## Live ghost gap, totals, results: 0.17.0 (13 December 2026, night)

- `ghostTimeAt` (look/ghost.ts): the tape's time at the sample nearest where you are; the course stage sets
  the HUD's `gap` from it four times a second (the same field the checkpoint deltas use).
- `game/stats.ts`: `Stats` (totals under `runaway-stats`), fed from the frame loop and the course stage; shown
  by `Menu.setStats` in `#totals` on the Records page.
- Results: `seconds` (the time counts up), `bar` (towards the next medal). `KeyT`: `stage.respawn`.
  `MenuHost.now()`: the Resume button says where the run stands.

## Second look pass: 0.18.0 (13 December 2026, night)

Looked at every place again from its checkpoints. The Eye was the muddiest (rust floor, olive board walls).
- The Eye: `stormDeck` is flat dark steel with the plate's normal map; `formStorm` is grey cast formwork.
- Golden Hour: `ruinStone` lifted (a colour above 1).
- `Path.masts()`: masts with an arm, a light and a wire down the open sides of roofs 34 m and longer, clear of
  the secret lines; called in every builder after its secrets. Drawn only.
- Whiteout, The Deep and Emberfall were left as they are: they read well.

## Blue Hour, the big run, slides that keep speed: 0.19.0 (14 December 2026, night)

- Place `bluehour` (last of nine; BLUE skin: blueDeck, glassTower (a mirror-like standard material, no map),
  whiteCast, glassRun). `Path.skijump(len, drop, gap)`: start gate, ramp on legs, a 12 m flat, then `launch`
  over the gap onto a 64 m roof 3 m lower. `LAYOUT` 15. `PAR` has 9.
- FOUND: `SLIDE.maxSpeed` (18) clipped any slide, however fast you came into it: the reason slopes and beams
  bled speed. Now a slope pulls you up to 27 and never takes away what you had. The checks' runner is 3 to 9 s
  quicker in six places; every `PAR` was reset to its new time.

## Finish pass: 0.20.0 (14 December 2026, night)

Every text the player reads was gone over (How to play rewritten in four short parts: the basics, what
carries you, diamonds and guards, the clock; the news list cut to four; the rail's small lines; the slide
hint). A first run from a clean profile was looked at page by page. No layout changed.

## A controller, three options: 0.21.0 (14 December 2026, night)

- `Controls.poll(dt)` reads the first standard gamepad each frame; `padDriving` (Start toggles it) lets the
  game run without the pointer locked (`controls.live` is what `paused()` asks now). Buttons that are keys
  elsewhere go through `onKey` ('PadStrike', 'KeyE', 'KeyF', 'KeyT'); the left trigger answers `held('KeyQ')`.
  Checked with a made-up pad in Electron (`/tmp/tools`-style: override `navigator.getGamepads`). Not tried
  with a real one. The menu is not worked by the pad.
- `prefs.invertY`, `prefs.calm` (rift and takedown flashes at a quarter, lightning at a fifth), `#fullscreen`.

## Measured, and left alone (14 December 2026, night; no release)

- Load: on the two-core test machine with software drawing, a reload takes about 14 s to be ready. 8.5 s of
  that is before any place is built (the page's script, the renderer and its passes), building the nine places
  takes 3.2 s (0.2 to 0.65 s each), and their meshes and collision 0.3 s. Building places only when needed
  would save at most those 3 s here and about a third of that on a gaming PC, for a real risk of breaking the
  totals and the menu, so it was not done. If Shay finds the first load slow, that is where to look next.
- Arms up on a line: tilting the whole arm rig up shows the cut end of the forearm; a smaller tilt could not be
  told apart from the draw clip in a still. Taken out again. It needs a made clip, not an offset.

## Shay's first notes on the sound: 0.22.0 (14 December 2026, morning)

He played it: "running sounds, walking sounds, and sliding sounds are a little too loud and it's like whooshing
sounds". Cause: every footstep carried a burst of filtered noise, the wind loop sat at 0.3 to 1.2 kHz, the slide
was white noise. Now: `step` is two short tones and a 12 ms tick; `wind` is pink noise at 150 to 500 Hz, later
and lower; `slide`/`surf`/`scuff` are low pink bands at a fraction of the level; a `move` bus and volume
(`Volumes.move`, default 0.7) carries feet, slide and wind. Still made blind: his ears decide again.

His list for the day (in his words: keep working through the day): better running/walking/sliding sounds
(this); more things that stand out like the tattoo studio (customisation, maps, graphics); better map design;
multiplayer that makes sense; a time leaderboard of every Solo Hub account; more modern UI everywhere.

## The leaderboard, through the hub: 0.23.0 and Solo Hub 1.0.13 (14 December 2026, morning)

Shay asked for "a time leaderboard that has every account made on solo hub", was told it means changing the
relay and the hub app and a hub release, and answered "i give u approval to do what u think is best".
- Relay (`relay/social.mjs`): `score` keeps an account's best time per board in the social file; `board`
  answers with everyone who has one, quickest first, names only. The relay picks this up from `main` when it
  next restarts (`relay/update.mjs`); until then boards do not answer and the page says so.
- Hub: `Social.score/board` (app/social.js), passed through `main/main.js` (a game may only use boards under
  its own id) to `window.__SOLO_HUB.score/board` (version 2). Hub 1.0.13.
- Game: `game/board.ts`; times given at each rift and the finish, and the kept bests when the game opens; the
  Leaderboard tab (`Menu.showBoard`). Nothing stops a made-up time: it is a board among friends.

## Races: 0.24.0 (14 December 2026, morning)

"i want a way we can implement multiplayer and make it make sense": races, not co-op. It is a time-trial game,
so the others are there to be beaten to the line, and nobody gets in anybody's way.
- `game/race.ts`: the room (host or guest on `/coop`), the roster, rules (whole run or one place), GO after a
  5 s count, positions 12 times a second through the host, finishes, the end, again. Wall-clock times.
- Course stage: `race.onGo` puts you at the start; `racing` holds you through the count and sets the clock;
  the line ends your race (`race.finish`); other racers are `GhostFigure`s with name tags (`others`), on the
  minimap too; `#race-hud` is the standings. A race runs as `practice`, so nothing of it is kept.
- `ui/racePage.ts`: the Race tab. `?join=CODE` goes straight into a room. The game is not paused during the
  count even without the mouse, so a guest sees it start.
- Checked by `test/runaway-race.mjs` (two hubs, a local relay). Not yet played by people.

## Your runner, and photographs: 0.25.0 (14 December 2026, morning)

Shay: the tattoo studio is the best thing in the game, "we need more stuff like that, that just stand out".

- `look/runner.ts`: `RunnerLook` (body, trim, style light / glass / chrome / wire, head bare / hood / cap,
  trail off / ribbon / sparks / echo, trail colour, aura), `cleanLook` (anything that arrives from another
  player goes through it), `RunnerFigure` (the figure the ghost used, now dressed) and its `Trail`.
- `ui/runnerPage.ts`: the page (swatches, a hue slider for each colour, picks) and `RunnerStage`, the runner
  running on the spot on a turntable beside the panel, drawn in the arms' pass like the tattoo studio's stand.
- Kept in prefs (`runner`). The ghost wears it without the trail, dimmed. In a race it goes out in `hi` and
  in the host's `roster`, and `race.relook()` sends a change made in the room; `test/runaway-race.mjs` checks
  that each side sees the other's.
- `ui/photo.ts`: P on a run (never in a race, whose clock does not stop). The world's pass is drawn through
  the photographer's camera, the arms' pass is off, the HUD hidden; the looks are CSS filters on the canvas
  and are put into the saved PNG through a 2D canvas with the same filter.
- The rail has ten doors now and draws in on a window under 900 px tall.

Not done: an emote or a pose picker for the photograph's runner (it stands in a running pose); a hat or a
pack from a model (everything is built from boxes and spheres, so it is ours).

## More camos: 0.25.1 (14 December 2026, morning)

Shay put 59 pictures in `Downloads\Camos` and asked for them in the loadout. Six are textures he made (the
PNGs, saved together): those are in. The other 53 are pictures saved from the web (other people's art,
photographs, a shop's product shot), which the game may not pass on, so none is in. In their place
`scripts/make-camos.py` makes 28 camos of the same kinds from numbers alone: five leopards (rosettes on a
jittered grid), three liquid chromes (a height field lit through a striped sky), four pours and an ink (warped
noise through a colour ramp), two op-art bursts, two glitter swirls, two Julia sets, an agate, a night of
glints, crushed foil, veins and cells (nearest-point distances), a tie-dye, a heat map, a glitch and sonar
lines. Every one has a seed, so the script gives the same files again. 109 camos, new ones first.

## The menu and the HUD, one system: 0.26.0 (14 December 2026, morning)

Shay: "keep upgrading the uis making them more modern".

- Scale: `fitUi()` in `main.ts` sets `--ui` (1 at 1440 x 860, never under 1, up to 1.6) and the body classes
  `short` / `tiny` from the room left once scaled; `#menu` and every HUD piece take `zoom: var(--ui)`. The
  cover's left edge follows it. The lock brackets and the tattoo studio are not scaled (they place themselves
  in screen pixels).
- The rail: ten boxed plates became one glass sheet with group labels; the sub-line opens on hover, focus or
  when the door is the open one. Tests click `[data-tab]` and `[data-act]` as before.
- News: four title lines with a short gloss each. Keep it to four.
- Focus rings everywhere (`:focus-visible`), one easing (`--ease`), reduced-motion respected.
- Looked at on 1280 x 800 and 1920 x 1080 with `/tmp/tools/pk-ui.mjs` (every page, a results card, the HUD).

Not done: the tattoo studio's own chrome; a pad-first focus order for the loadout grid; the pause page was
not looked at by eye this round.

## The Eye, composed: 0.27.0 (14 December 2026, morning)

Shay: "we need some better map design". One place at a time; The Eye was the plainest.

- The route (`layEye`): an opening deck, `grind` down, `swing` x3 with `turn(0.45)` between (the bend), `hall`,
  `turn(-0.9)`, `chain`, `zip`, `spire`, then `slope`, `launch`, `rail` in one straight line to the rift.
- The Eye itself is drawn in `buildEye` in the world's frame from the middle swing's hook (`eye.at`, `eye.yaw`
  kept by `layEye`): 36 rods on a 27 m circle, a lit inner line, two legs. Decor only, nothing to hit.
- Secrets: roof 3 to 6 on the left (inside the bend) and 11 to 13 on the right, from `secret-scout.ts eye`.
- The bot runs it in 44.4 s; PAR 44.5. `LAYOUT` 16.
- From the very first roof a megastructure stands between you and the ring; it shows from the first swing on.

Next places to compose the same way, plainest first by eye: The Deep, Whiteout.

## Watch it back: 0.28.0 (14 December 2026, morning)

- `ui/replay.ts`: `Replay` plays a `Tape` (look/ghost.ts) with a `RunnerFigure` and its own camera. Shots:
  chase, side, fixed (a point the runner is about to pass, checked for a clear sight with the place's
  collision world; falls back to the chase). Auto cuts 5 s / 4 s / until passed. Cameras come in along the line
  from the runner when a wall is in the way. A fall put back at a checkpoint is a cut.
- The stage gives it `enter(i, false, true)` (quiet: no knife draw, no "reached"), the look blend and weather
  for where the runner is, and puts place 1 back when it closes. `canReplay` is false during a run or a race.
- `lastTape` is the run just finished (kept only until the next one); the best run's tape is the ghost's.
- `drawFrame` draws it like photo mode: the world's pass through the replay's camera, the arms' pass off.
- Looked at with made-up tapes laid along the places' lines (`/tmp/tools/pk-rp*.mjs`): the three shots, the
  bar, crossing from one place to the next, photo mode from a paused replay, Esc back to the Records page.
  Not looked at: a real finished run's "Watch it back" on the results card (only the Records route was run).

Not done: slide, wall-run and swing poses (the tape has positions only: record the mover's state and bump the
tape's version); sound under it; a pad.

## Shay's ped as the runner: 0.29.0 (14 December 2026, morning)

HELD, NOT RELEASED (Shay, 08:50: "Noone should see any place holders"). The code below is on the `parkour`
branch only; `games/runaway` is still the 0.28.0 build and `main` has none of it. It goes out when the ped
wears his clothes and a first-run character creator picks them: "when they first load in they have to create
there character, they can still change there character later". His own legs, feet and the grey shorts made
here come off under his trousers and shoes ("remove the legs and feet... the upper body u can keep", "remove
the weird grey boxer shorts"): `ped.glb` now carries them as separate primitives (materials RW_legs, RW_feet,
RW_shorts) so each can be hidden. He says he made every piece in `Downloads\Clothing`; pieces that carry a
real brand's logo or signature design still stay out of the public game (CLAUDE.md). He also gave 22 Mixamo
clips in `Downloads\RunAway Animations` (allowed in a game when baked in; never commit the FBX files).

THE LOGO (Shay, 08:54): he made a mark for the game, a purple and silver lightning R (`art/logo-r.png`, his
own file with its own transparency, cropped; 512 px at `public/runner/logo-r.png`), and said: "if there is any
brand at all u can put this logo on it instead still keeping the texture". So a piece of his with a real
brand's mark on it is NOT left out: paint the mark out of its texture (the cloth's own colour and weave under
it) and put the R there. That replaces the rule above about leaving such pieces out. A piece whose whole
pattern is a brand's (an all-over monogram) still takes another variant or stays out.

Shay sent a ped (a body a friend made for a game of his: "its mine to use/own") and asked for it to be the
runner, with his own clothes to follow.

- In his Blender (sd_full_rig.blend, never saved by us; his objects untouched) the collection
  `Runaway_runner_test` holds `RW_body` (a copy, weighted automatically to the SKEL_ bones), `RW_shorts`
  (the body's own hip faces pushed out 14 mm, plus a hull round the open waist and leg tops; weights from the
  nearest body point) and `RW_skeleton`. Exported with deform bones only to
  `Documents\SoloHubParkour\runner-ped.glb`, here `public/runner/ped.glb`. Plain materials: the skin he had
  on it is a BlenderKit material and is not shipped.
- `look/ped.ts`: `PedRig` clones the file per figure and turns bones from their rest by rotations given in the
  model's space (`rest * (world^-1 * q * world)`), so no clip is needed: thighs, calves, feet, upper arms,
  forearms, a lean and a twist, a tuck in the air. `RunnerFigure` shows it in place of the figure of light when
  `look.figure === 'ped'` and the file has come.
- The file faces +z with its hips at the origin; `PedRig` turns it and lifts it a metre.

Next: his clothes, once he names the ones that are his own meshes with no real brand on them (Sollumz import
in his Blender, armature modifier to `RW_skeleton`, about 15k triangles an outfit, 1024 textures); then
slide and wall-run poses (record the mover's state on the tape); cleaner weights at the shoulders and hips.

## The ped's clothes, step 1: how a piece comes in (14 December 2026, 09:00; held with 0.29.0)

Two pieces are in `public/runner/clothes/`: `legs-sweats.glb` + `legs-sweats-a.jpg`, `top-hoodie.glb` +
`top-hoodie-a.jpg`. Nothing is wired into the game yet. How they were made, to do the rest the same way:

- Shay gave the freemode skeleton (`mp_m_freemode_01.yft`); it is on his PC at
  `Documents\SoloHubParkour\skeleton\` and is only a tool for importing: it is never shipped or committed.
  Sollumz 2.9 keeps a piece's weights only if that `.yft` lies in the folder it imports from, so each `.ydd`
  and `.ytd` is copied from `Downloads\Clothing` (read-only) to `Documents\SoloHubParkour\import\` beside it
  and imported with `bpy.ops.sollumz.import_assets(directory=..., files=[{"name": ...}])` (the operator's own
  skeleton arguments are ignored; his preferences are left alone). A `.ytd` imported the same way gives the
  texture as a new image (2048); the mesh's own diffuse slot is empty.
- Then, per piece: Decimate to about 13k triangles (`new_from_object` of the evaluated mesh), bake the object's
  transform in, fold the weights of helper bones (MH_, RB_, SM_...) into the SKEL_ bone that carries them
  (RB_x_ThighRoll into SKEL_x_Thigh), drop the doubled `.001` vertex groups, parent to `RW_skeleton` with an
  armature modifier, export a GLB of [RW_skeleton, piece] with deform bones only, UVs, and
  `export_materials='PLACEHOLDER'`. The texture is written at 1024 by copying its pixels into a new image
  (`foreach_set`) and saving JPEG; a `.copy()` of a scaled image will not save.
- Every texture is LOOKED AT before it ships. The sweats carried a real house's name on a black label, a bar
  code, and a red and green band: here the label was made plain black with Shay's R on it and the band turned
  to the R's purple and silver (done with PIL on the staged JPEG; the original is untouched on his PC). The
  hoodie (black, rows of small grey marks) carried no brand.
- `ped.glb` was exported again with the body in parts by material name: RW_skin (head and neck), RW_eye,
  RW_torso, RW_forearms, RW_hands, RW_legs, RW_feet. Shay: "some clothes might need the body and arms removed
  keeping the head and hands". He deleted the grey shorts himself; the file has none now, so `PedRig.wear`
  must not expect them. Without the torso hidden, skin shows through the hoodie.
- To fix: `legs-sweats.glb` is 2.1 MB (18k vertices with two UV sets and colours): export without the second
  UV set and the colour layers. Still to bring in: a second top and trousers, shoes, and the texture variants.

## Where it stands, and what is next

Runaway is nine places on one clock (The Monolith Gate, Neon Downpour, Whiteout, The Eye, High Harbour, The
Deep, Emberfall, Golden Hour, Blue Hour), with: wall-runs and rising wall-runs, double jump, slides that keep
speed, surf ramps, zip lines, rails, swings, vents, boost strips, rings, the big run; diamonds and rush; guards,
slow-time lock and takedowns; two secret lines in every place; checkpoints, medals, ten best runs, all-time
totals, the ghost of your best run with a live gap; hints; sound made in the game; the loadout (109 camos,
finishes, skins), the tattoo studio, the runner studio; photo mode; a replay of your run; a leaderboard and races through the hub;
a minimap; nine place pictures in the menu.

Needs Shay (nothing here can be judged from the workspace):
- The SOUND has never been heard by anyone. Levels and envelopes were measured, not listened to. He decides
  what stays; the music is a quiet pad and has its own slider.
- The looks made overnight: High Harbour (white, clean), The Eye (steel grey), Blue Hour (very blue glass).
- How the swing feels (catch, arc, let-go), and whether slides at full speed (no more cut to 18 m/s) feel right.
- The masts down the roofs' sides: do they read at speed, are they ever in the way of the eye.
- What he and his friend make of the guards, the secret lines and the medals' times once they have played.
- Better guard models and takedown animations if he has ones he may pass on; his own tattoo art.

Ideas not built:
- Arms reaching up on a line and on a zip (the pack has no such clip; it would be a pose made by hand).
- Things that move (lifts, a crane that swings a beam): the collision world is static, so this is a real job.
- Friends' ghosts through the hub (must not change `relay/`; a tape is about 100 KB).
- A tenth place; a daily seed of the endless city; a slow-motion replay of a run's best moment.
- The endless city and the movement gym are still reachable from the menu's foot and have had none of this.

### The ped's clothes, step 2: wearing them, and making your runner (done on `parkour`, 14 Dec; still held)

- **In the game.** `src/look/clothes.ts` lists what can be worn: a slot (top, legs, feet), pieces, variants and
  a colour to stand for each variant on its button. `PedRig.dress` (`look/ped.ts`) loads a piece's GLB once,
  binds it to the ped's own bones by name and gives it its texture (`flipY` off, sRGB, **repeat wrapping**: GTA
  pieces lay UV islands outside the square, and clamped they came out white down one leg). A worn piece hides
  the body under it (`COVERS`: trousers the legs, shoes the feet, a top the torso and forearms; head and hands
  stay). The ped is not drawn until all three slots are on, and nothing stands in for it meanwhile; the figure
  of light only if its files cannot be had. Cloth is `MeshStandardMaterial` at 0.77 colour and 0.3 env, or light
  cloth blows out white into the bloom. Glass, chrome and wire make the clothes of that too.
- **A look** carries `top`, `legs`, `feet` as "key:variant" (`cleanWear` gives the first outfit for anything
  unknown, so an old look or an old racer's look is fine).
- **Making your runner.** `prefs.made` is false for everyone until they press Done. On the course, the first
  thing the menu shows is the Runner page as "Create your runner" (`body.making`: no rail, no Play), on the ped
  in the first outfit (hoodie, sweats, lows); the pointer cannot be locked until Done. Afterwards it is the
  ordinary Runner page. The figure of light is still there to pick.
- **What is in** (all Shay's own pieces): tops Hoodie, Pullover x3, Zip top x3; trousers Sweats, Joggers x3,
  Sweatpants x3; shoes Lows.
- **Marks.** `scripts/clothes-marks.py` holds every change to a texture, by box: names, labels, a waistband's
  name and one real person's photograph painted out (inpainted, the weave's grain put back), the R put there.
  Run it on the textures as exported and it writes `public/runner/clothes`. LOOK at each result.
- **Left out, and why** (told to Shay once): the Puffer (its whole pattern is a fashion house's monogram), the
  12s and the Loose4s (each is a famous trainer's whole design, not a mark that can be swapped). His call.
- **The pipeline, as it stands** (it lives in his Blender session as `bpy.app.driver_namespace['rw_piece']`
  and is lost when Blender closes; the text is `scripts/blender-piece.py`): import beside the skeleton; weld;
  mark the points on a UV seam or open edge and, if over 24,000 triangles, decimate to 16,000 *sparing those
  points* (plain decimation tore the UVs: black speckle down the sweats); one UV set, no colour layers, all
  smooth; fold non-skeleton groups into their bone; export with the placeholder material. Do not weld a piece
  that is not being decimated if it has inner and outer faces on the same points (the first hoodie lost its
  front; its file is the unwelded one).
- **Before this can be released** (0.29.0): `test/runaway.mjs` and `test/runaway-race.mjs` in the hub start
  from a fresh profile and will meet the creator first; they must press Done. Then step 3 (the Mixamo clips).

### Shay's word, 14 Dec 09:49 to 09:56 (he is at work; no go-aheads needed, one-minute timers)

In his words: "We need to really fix the animations and make it look exactly like the Mixamo animations, make
sure u add every clothing item in"; "Instead of using any of the textures from the clothes just make plain
colors and let people customise them for example have every clothing piece fully white to begin with then they
can change color, add images, text, draw etc"; "I want the tattoo section to have 2 different parts ... the fps
hands ... and another one called full body where they can add face tattoos etc to the model people see ... they
should be able to save tattoos they make so they can transfer them right from the fps hands over to the full
body model"; "u don't need my go aheads u just work on making it look perfect and all work together perfectly".

So, in this order:
1. **The Mixamo clips on the ped** (done, below).
2. **Every piece in, white, a colour each** (done for 17 tops, 7 trousers, 4 shoes and four cuts of hair made
   here, below; the Saint hoodie came out shredded from 803,000 triangles and is out until it is redone). No texture of any
   piece is used or shipped any more: `scripts/clothes-marks.py` and every `.jpg` are gone.
3. **The clothes studio**: on a piece, colour, images, text, free drawing; saved like the tattoos; worn.
4. **The tattoo studio in two parts**: FPS hands (as now) and Full body (the ped: face, neck, anywhere), with a
   shelf of saved tattoos that can be stamped on either. The ped's body keeps its UV map for this.

### The moves: Shay's Mixamo clips (done on `parkour`, 14 Dec; held with 0.29.0)

- `scripts/bake-clips.mjs "<folder of the 22 .fbx>"` reads the FBX with three's loader in Node, carries each
  clip onto the ped's skeleton and writes `public/runner/clips.bin` (220 KB, 23 clips with the mirrored wall
  run). **The FBX are never committed or shipped**, only this baked file (Mixamo's terms).
- Carrying over: both face +z with x to their left. Each ped bone takes the Mixamo bone's turn from rest *in
  the world*, after the ped's limbs are lined up with Mixamo's T (the ped rests arms down): shortest turn from
  the ped's bone direction to Mixamo's, by the child bone. Spine, neck, head, hips: no lining up. Pelvis and
  Spine_Root (siblings in this skeleton) both follow Mixamo's Hips, turn and travel; travel is scaled by leg
  length. `ground: 'drift'` takes a loop's steady travel out, `'pin'` holds it on the spot (the game moves the
  body); `height: 'flat'` for the flips (the game makes the jump); `land` starts a landing where it meets the
  ground. No fingers yet.
- In the game: `look/clips.ts` (load, `sample`), `PedRig.move(name, dt, rate, mix)` (plays, mixes from the pose
  it was in over 0.16 s, puts the hips' travel on both root bones), and `RunnerFigure.animate` picks: a move
  asked for by `show()`, `fall` in the air, a `land-roll` or `land` after 0.9 s of air, `start` held at its
  first frame standing, `walk` under 3.4 m/s, `run` above (rate from speed). The stride in code is still there
  for when the clips cannot be had. The Runner page has a Moves row that plays slide, flips, wall run, vault,
  roll, land.
- Next for the moves: the tape and the race carry what the mover is doing (slide, wall side, swing, zip,
  double jump), so replays and other racers slide and wall-run and flip where you did; fingers; a breathing idle.

### Every piece, plain (done on `parkour`, 14 Dec; held with 0.29.0)

- A look is now `wear: {hair, top, legs, feet}` (a piece's key; '' for no hair) and `dye: {...}` (a colour
  each, white to start). `cleanLook` still reads this morning's `top: 'hoodie:a'`.
- `look/clothes.json` is the list: key, name, and `covers`, the body parts the piece hides. The body is now in
  finer parts (head, torso, upper arms, forearms, hands, legs, shins, feet) so a tee shows the arms and shorts
  show the shins. `covers` is worked out in Blender from how far the cloth reaches along the arm and the calf
  (`covers()` in the session; the rule is in `scripts/blender-piece.py`).
- Not in yet, and why: the three track tops and the 4s (Sollumz cannot read a texture embedded in those files:
  "Mip has invalid layer size"); the extras that are not a top, trousers or shoes (arm cast, backpack, masks,
  socks, chains, watch, sagged, knees, strap): they need slots of their own.
- **Hair is not in.** One of the hair textures (hair_043) carries another maker's notice ("NO STEALING ...
  DMCA"), so that folder is not all Shay's own. Nothing from it is shipped until he says which are his; a
  plain cut made here from the ped's own scalp is the way to have hair meanwhile.

### The moves where they happened (done on `parkour`, 14 Dec; held with 0.29.0)

- A tape made from now on has five numbers a sample (`n: 5`): the fifth is what the runner was doing, an index
  into `ACTS` in `look/ghost.ts` (ground, air, slide, wall-l, wall-r, climb, vault, hang, surf, zip, grind,
  swing, flip). `actOf(mover)` reads it off the mover; a double jump is a `flip` for 160 ms (`flipUntil` in
  main.ts), long enough to land on one sample. Old tapes (four numbers) still play, by how they move.
- The race's `p` message carries it as `a` (never a `lobby` message). Racers must be on the same version.
- `RunnerFigure.set(..., act)` and `animate`: slide holds the slide clip at its lowest (0.12 s in, held at
  0.5 s) for as long as the slide lasts; a wall run goes round its stride softly (0.2 s to 0.72 s) on its own
  side; climb, hang and zip hang; swing holds the swing; a flip and a vault play once through; standing is the
  first quarter second of Start Walking, held. Seen in a replay of a made-up tape: run, slide, flip, wall run.
- Not yet seen in a real run's replay or between two hubs.

### The clothes studio (done on `parkour`, 14 Dec; held with 0.29.0)

Shay: "have every clothing piece fully white to begin with then they can change color, add images, text, draw
etc ... save them to the game like the tattoos".

- `look/skinpaint.ts` now paints on anything, not only the arms: `new SkinPaint({ geometry, unit }, colour,
  { size, key, cloth })`. For cloth the paint is opaque over a plain colour that can be changed (`setBase`), the
  picture is 1024, a UV island outside the square is brought back into it, and what goes into the picture is
  held under the bloom the way the dyes are (`heldInto`), so the material's own colour is white.
- `look/designs.ts`: a piece's picture, by slot and key, kept in localStorage as `runaway-cloth-<slot>-<key>`
  (only once something is made on it). `PedRig.dress(..., mine)` gives the player's own runner (studio,
  photographs, ghost, replays: `new RunnerFigure(look, true)`) the picture; **other racers see the colour
  only**: the pictures do not travel.
- The studio (`ui/studio.ts`) takes either on its stand: `use(paint, material, 'arms' | 'cloth', name, colour)`.
  With cloth: no glow, no "in your hands", a Cloth colour (which is the slot's dye), mirror left to right.
  New for both: **words** (text, four faces, in the ink colour) come in as a picture of themselves and are
  placed like an image.
- Runner page: under each of top, trousers and shoes, "Design it" / "Edit your design" and "Plain again".
- Seen: a tee with a brushed line, the word RUNAWAY and a yellow cloth, worn by the runner on the Runner page.
- To do: the piece on the runner's body in the studio rather than alone; a design riding the race's `hi`
  (about 60 KB each, so not as it is); localStorage will fill if many pieces are designed (move to IndexedDB).

### The tattoo studio in two halves, and saved tattoos (done on `parkour`, 14 Dec; held with 0.29.0)

Shay: "I want the tattoo section to have 2 different parts ... the fps hands ... and another one called full
body where they can add face tattoos etc to the model people see ... they should be able to save tattoos they
make so they can transfer them right from the fps hands over to the full body model".

- **FPS hands / Full body** is a switch at the top of the studio (`#st-part`, `Studio.onPart`). Full body is
  `look/bodyink.ts`: the ped's skin (every part but the eyes, merged) as one `SkinPaint` with `body: true`
  (ink sits in the skin as on the arms; a plain skin colour underneath that follows the Runner page's skin),
  2048, kept as `runaway-body-ink`. Buttons go straight to Face, Chest, Back, Arm, Legs, All.
- **The body's UV map was laid out afresh** in Blender (Smart UV Project on RW_body, layer `RW_ink`, the old
  map dropped): as it came, its parts lay over each other in the picture and left and right shared one place,
  so ink on one hand came up on the other. `ped.glb` carries the new map.
- The player's own runner wears it (`RunnerFigure` with `mine`): its skin material takes the body's picture.
  Other racers do not see it yet (the picture does not travel).
- **Saved tattoos** (`look/stamps.ts`, `runaway-stamps`, eighteen at most): every image and every text brought
  into any studio is kept on a shelf in the Image tab; click one to carry it onto whatever is on the stand:
  the other arm, the body, a piece of clothing. "Save what I drew" lifts the paint and images in the middle of
  the view off as a picture of themselves (`SkinPaint.lift`) and puts that on the shelf: that is how a drawn
  hand tattoo goes over to the body.
- Seen: a line drawn on the forearm, lifted and saved; Full body; a line on the forehead; the saved one put on
  the chest; all kept.
- To do: the eyes are not on the stand in Full body (blank sockets there, though the runner has them); glow
  on the body; the body's ink in the race.

## Your own runner: 0.29.0 (14 December 2026, late morning)

Everything from "Shay's ped as the runner" down to here, released together once nobody could meet a
placeholder: the creator on first load, the ped with Shay's Mixamo moves, every piece plain with a colour, the
clothes studio, the tattoo studio in two halves with saved tattoos, the moves on the tape and in the race.

- The Runner page is in parts (Body, Clothes, Style, Moves) with Done always in reach; in the clothes studio
  the piece stands on the runner's body (head and hands for a top, shins and feet for trousers); Full body
  shows the eyes.
- Checks: `npm test` (movement, 198 course checks, endless) ok; `test/runaway.mjs` now meets the creator on a
  fresh profile, picks a colour, presses Done and checks the runner is kept; `test/runaway-race.mjs` presses
  Done for each hub and checks a made runner (ped, tee, its colour) crosses to the other.
- The test machine draws at half a frame a second since it restarted, so in-game shots are scarce: the white
  outfit was looked at in High Harbour (light, not blown out) and nowhere else.
- Known and said in the notes: designs and body tattoos are seen only on your own computer; racers must be on
  the same version; the clothes add 18 MB (quantising them would break how a piece is bound to the ped's
  bones as it stands: `mesh.bind` with the ped's bind matrix, and the painting's map of the shape).

### Next

- Pieces brought in but not yet looked at on the ped, so not in the list: the three track tops and the 4s
  (`lenient()` in scripts/blender-piece.py gets them past Sollumz); the Saint hoodie still to redo; slots for
  the extras (mask, backpack, socks, chain, watch, arm cast, sagged, knees). Hair from Shay's folder waits for
  his word on which are his.
- A design and the body's ink riding the race; a breathing idle and fingers; the moves seen in a real run's
  replay and between two hubs by eye; quantised pieces; IndexedDB for the pictures.

## More to wear, and the others see what you made: 0.30.0 (14 December 2026, midday; on `parkour` until checked)

- **Slots**: besides hair, top, trousers and shoes there are socks, mask, chains and wrist, each of which may
  be left bare (`BARE`); the Clothes part of the Runner page shows one slot at a time (`WORN`). A look from
  before has them empty. A piece may be `metal` (the chain set, the watch): drawn as metal, not cloth.
- **Pieces in from Shay's folder this round**: three track tops and the Mids (through `lenient()`), the Vest
  from under the jean jacket, four more trousers that were packed as accessories (Chunky, Baggy, Ripped knees,
  Sagged), crew socks, three masks (Demon, Ski, Skull), the chain set, a watch, an arm cast. Still out: the
  Saint hoodie (803,000 triangles), the backpack (560,000: comes down only to 44,000), the Draco strap.
- **What you made rides the race** (`look/art.ts`): each designed piece you wear goes as a 256 JPEG and an
  inked body as a 512 JPEG, in their own `art` messages (`{t:'art', k:'top:hoodie'|'body', src}`), never in
  `p`, never a `lobby`. A guest's go to the host, who keeps them, passes them on, and sends a newcomer
  everyone's. On receipt (`cleanArt`): only `body` or a slot and piece that exist, only a JPEG or PNG data URL
  of 64,000 characters at most, nine a runner at most; anything else is dropped. The others' figures are made
  again when a picture changes (`artV`). `test/runaway-race.mjs` sends one good picture, one for a piece that
  does not exist and one thing that is not a picture, and checks only the first arrives.

## A smaller download: 0.30.1 (14 December 2026, midday)

- `scripts/slim-glb.py` rewrites a GLB in place: normals as normalised bytes, weights as normalised bytes,
  joints as bytes, indices as 16 bit where they fit; positions and UVs are not touched
  (`KHR_mesh_quantization`). The ped and all 48 pieces: 28.3 MB to 19.3 MB. `look/bodyink.ts` copies the
  attributes flat (`flat()`) before it merges the body's parts, because the byte strips are interleaved.
- Nine heavy pieces brought in again from Shay's folder with fewer triangles (Decimate with the seam guard
  off, `factor=0.0`): track tops 29,000 / 36,000 / 14,000, Mids and Loose 12,000, Chunky 12,000, Ski mask
  12,700, Skull mask 10,000, chain set 14,000. `public/runner` is 18 MB; the whole game about 52 MB (62 before).
- A standing runner breathes (`PedRig.breathe`: spine, neck and collar bones, on top of the held pose).
- Checked: the nine on the ped in the Runner page, a stroke and a text on a slimmed tee in the clothes studio,
  the breathing is bounded (no drift over 400 steps).

### Next
- Still over the 40 MB hoped for. The next cut is meshopt compression of the same files (three's
  `MeshoptDecoder`; check first that the hub's window lets WebAssembly run) and a smaller sky.
- The Saint hoodie and the backpack are still out: un-subdividing does nothing for them and Decimate shreds
  the hoodie. They need a lighter export from Shay, or a remesh by hand.
- Fingers on the clips, a real run's replay seen by eye, the pictures in IndexedDB if localStorage gets tight.

## Fingers: 0.30.2 (14 December 2026, early afternoon)

- `scripts/bake-clips.mjs` maps the ped's thirty finger bones (`SKEL_<S>_Finger<0-4><0-2>`: thumb, index,
  middle, ring, little) to Mixamo's (`<Side>Hand<Thumb|Index|Middle|Ring|Pinky><1-3>`), the first two joints
  of each lined up by the joint after them. All 23 clips baked again from Shay's folder: `clips.bin` is 486 KB.
  The game reads the bone list from the file, so nothing else changed.
- Seen on the Runner page: a loose fist running, closed hands on the hang, open hands in the fall and swing.
- Still to see by eye: a real run's replay end to end, and a race with two made runners.

## A real run watched, and the files packed: 0.30.3 (14 December 2026, afternoon)

- `scripts/bot-tape.ts <out.json>`: the checks' bot runs all nine places and its run is written as a tape
  (with what it was doing at each moment) that `course.watch(tape)` replays. Stepping the replay by hand to
  each move, side-on, showed and fixed:
  - `grind` had no move of its own (the runner ran on the spot along the rail) and `surf` used the fall. Both
    now hold the first moment of the landing roll (`CROUCH`: feet planted, knees bent, arms ahead).
  - After a long fall at speed the whole of `land-roll` played, so the runner stood up slowly while still
    travelling. It now leaves the clip once the roll is round (1.12 s in) if it is moving, and leaves a heavy
    `land` after half a second if it is moving again (`PedRig.at`).
  - The replay's side camera chose its side by chance, and on a wall run was often pressed against the wall,
    filling the screen with a shoulder. With a wall within 4 m on its side and the other side clearer, it
    cuts to the other side.
  - Looked right as they were: the slide and the getting up from it, the vault, the zip and swing hangs, the
    wall run (seen from the open side), the fall.
- `scripts/pack-glb.mjs`: the ped and every piece packed with meshopt (`EXT_meshopt_compression`), vertices
  reordered to the order the triangles use them; nothing rounded. `scripts/pack-check.mjs before after` proves
  a packed file holds the same triangles with the same numbers (all 49 do). The game reads them with
  meshoptimizer's reference decoder (`src/vendor/meshopt-decoder.js`, plain JavaScript: no WebAssembly, so
  nothing depends on what a window allows). `public/runner`: 18 MB to 9.5 MB; the game about 43 MB.
  A new piece goes: `blender-piece.py` -> `slim-glb.py` -> `pack-glb.mjs` (slim refuses a packed file).
- Checked: the packed pieces on the ped, a stroke and a text in the clothes studio, a stroke and a stamp in
  the Full body studio, `bake-clips.mjs` reads the packed ped and bakes the same `clips.bin`.

### Next
- A smaller sky (4.6 MB) would bring the game under 40 MB.
- A running jump of its own (short hops use the fall), if Shay adds a Mixamo jump to his folder.
- The Saint hoodie and the backpack, the Hair folder question: waiting on Shay.

## Outfits: 0.31.0 (14 December 2026, afternoon)

- `look/outfits.ts`: a saved outfit is what is worn in each Clothes slot and each one's colour (hair and skin
  stay with the body), up to ten, in `runaway-outfits`. `outfitIs` says which saved outfit is on (its chip is
  lit and Save is hidden); `randomOutfit` puts a piece in every slot that must have one and some of the
  others, in one quiet colour and one loud (metal stays metal). The Runner page's Clothes part shows them
  above the slots: chips (the top's name and the colours of top, trousers, shoes), Save this outfit, Surprise
  me, All white. A design belongs to its piece (`look/designs.ts`), so it comes back with any outfit that
  wears the piece.
- `scripts/pack-glb.mjs` now also packs models whose vertex data is interleaved or whose index view is shared
  (those as a plain run of numbers), and leaves a primitive with morph targets in its order. The arms and the
  eighteen props are packed: 10.0 MB to 7.7 MB, checked the same by `scripts/pack-check.mjs` (which now
  unpacks each view once, as the loader does, and takes the first of a triangle's three turns). All the game's
  models load through `look/gltf.ts`.
- The sky stays as it is (2K, 4.6 MB): it is the sky you see, and halving it would show. The game is about
  42 MB.

### Next: the big ones
- **Your own body in first person.** Looking down you see the arms and knife only; the runner you made is not
  there. Legs and torso of your own runner under the camera (the ped without its head, the clips driven by
  what you are doing) is the next big step for "it is really me".
- Outfits and designs to give to a friend (a code or a file), and the others' outfits kept from a race.
- A running jump clip, the Saint hoodie and backpack, the Hair folder: waiting on Shay.

## Your own body: 0.32.0 (14 December 2026, afternoon)

- `RunnerFigure.own(feet, yaw, pitch, speed, dt, act)` (look/runner.ts) and `PedRig.firstPerson()`
  (look/ped.ts): one more figure of the runner you made, in the world, at your feet, facing the way you look,
  doing what the mover is doing (`doing()`, the same number the tape and the race carry).
  - The neck and all above it and both upper arms are scaled to nothing each frame (hair, mask and sleeves go
    with their bones): the camera is where the head would be, and the first-person arms are their own pass.
  - The four spine bones are held as they rest, so the chest stays under you however far the run leans it.
    Tried first: the clip's own lean (you looked down your collar) and folding everything above the waist
    (a crumpled cone of the top). Neither looked like a body.
  - It stands 0.24 m behind your eyes, and up to 0.48 m the steeper you look down, as your head comes forward
    when you look at your feet. Straight down you see your belly, a leg and a shoe.
  - It never plays the landing roll or a flip (the camera stays level), and its slide starts 0.4 s into the
    clip (the first moments bring a knee up through your eyes).
  - Not drawn at all while you are on the ground and looking less than 0.4 rad down: nothing of it is in
    sight then (checked at 0.3 and 0.45), and a dressed figure is a lot of triangles. Hidden in photo mode
    and replays (they have their own runner), and for a runner "of light".
- Settings: "Your body when you look down" (`prefs.body`, on).
  - From inside, a hang's tucked knees and the crouch's bent back fill the view: on a zip, a climb or a hang
    your own legs hang as in a fall, and on a rail or a slope they stand.
- Seen by hand-stepping the game (`__parkour.advance`): standing, running, straight down, a slide, the air,
  a landing, in two outfits; and with the act forced (the start is flat): a wall run, a vault, a zip, a
  swing, a rail, a slope, a climb, each looking a little down and a lot. Looking ahead nothing shows but a
  shoe coming over in the vault. Not yet seen in a real wall run, where the camera leans.
- `test/runaway.mjs` checks it is there looking down and gone looking ahead.

### Next
- Your own shadow on the ground; the body in a real wall run with the camera's lean.
- Outfits and designs to give to a friend; the others' outfits kept from a race.

## An outfit as a code: 0.32.1 (14 December 2026, afternoon)

- `outfitCode` / `outfitFrom` (look/outfits.ts): "RW1." and, for each Clothes slot, the piece's key and its
  colour in base 36 (`RW1.hoodie~9zckq.jshorts~9zldr...`, "-" for an empty slot). Read back strictly (the
  shape, the characters, the count) and then through the same `clean` as anything kept, so a piece this
  version does not have comes out as the slot's usual one. The Runner page's Clothes part has Copy this
  outfit's code, a box, and Wear it; the code is left in the box where the clipboard is not allowed.
- **Your own shadow: tried, not in.** A plain figure drawn with nothing written to the screen does cast a
  shadow, but the picture's later passes still pick its shape up (a pale dome over the view, outlines
  against the sky), and three's shadow pass will not draw a thing the camera's layers leave out. What would
  work: the caster stood a hundred metres up the sun's line (same shadow, out of sight), which needs the
  sun's direction from each of the three stages. Left for a round of its own.
- **Loading.** The two-hub race check twice ran past its 90 s wait for the second game. Not the packed files:
  unpacking every prop, the arms, the ped and a first outfit takes about 70 ms in all (measured in Node with
  the game's own decoder). It is two Electron hubs starting at once on a two-core machine with no GPU; the
  wait is 180 s now.

## Your shadow: 0.32.2 (14 December 2026, afternoon)

- `shadowMan` (main.ts): a plain figure (the runner "of light", bare head) whose meshes cast shadows and write
  nothing to the picture, stood up the sun's line from your feet (100 m, or four fifths of the way to the
  light if that is nearer). The sun's rays are parallel, so its shadow falls exactly where yours would, and at
  that distance none of the later passes can show its shape (what spoiled the first try, when it stood where
  you are). `theSun()` finds the stage's shadow-casting light (each stage has its own) and looks again now
  and then if it has gone.
- It strides with your speed and leaves the ground with you; it does not slide, hang or lean. Under a roof its
  shadow falls on the roof, not on you: right for you, wrong for the top of the roof, where nobody looks.
- Seen at the Monolith start: a soft person's shadow on the ground away from the sun, apart from the feet in
  a jump, nothing else in the view from any side. That place's light is hazy, so it is faint there.
  `test/runaway.mjs` checks the caster is there and far up.

### Next
- A real wall run from inside, with the camera's lean (only seen with the move forced on flat ground).
- The shadow sliding and hanging as you do (the caster could be the ped itself, whole, with its clips).

## The wall run the right way round: 0.32.3 (14 December 2026, afternoon)

- Seen from inside on a real wall run (the gym's wall-run lane, `?gym`, driven as `movement-checks.ts` drives
  it): with the wall on the right, your own feet reached left, into the air. Measured on the baked clips:
  in the one called `wall-r` the feet were 0.35 m left of the hips and the head 0.24 m right. Mixamo's
  "Wall Run" has its wall on the runner's left; `bake-clips.mjs` had named it for the right. The names are
  swapped in the bake (`wall-l` is Mixamo's own, `wall-r` its mirror) and the clips baked again. The mover's
  `wallSide` is +1 for a wall on the right, which `actOf` turns into `wall-r`.
- This was wrong for every figure since 0.29.0 (races, replays, ghosts); the replay's side-on camera on the
  open side did not show it. From inside it is plain.
- After: feet on the wall, legs striding along it, nothing through the view looking ahead.
- Not done this round: the shadow in a sunnier place.

### Next: one of the big ones
- The others' outfits kept from a race (wear theirs, with a nod to whose it is).
- The shadow sliding and hanging as you do (the caster as the whole ped with its clips).

## The sided clips, measured (14 December 2026, afternoon; nothing to release)

Posed from `clips.bin` on the ped and measured against the ped's own right (as the wall run was):
- `wall-r`: feet 0.28 m right of the hips, head 0.23 m left. `wall-l` the mirror. Right, since 0.32.3.
- `strafe-l` / `strafe-r`: the head leans 0.17 m the way the name says. Not played anywhere yet (your own body
  and the others always use `run` / `walk`, facing the way they go).
- `wall-jump`: no side to speak of (0.1 m). Not played anywhere yet. Nor are `flip-run`, `swing-run`, `back`.
- `swing` (held at 0.7 s) hangs 0.25 m to one side: it is a swing caught mid-way, and a swing has no side.
- A clip whose name does not say its side (as "Wall Run" did not) is measured before it is named.

## Plan: the others' outfits kept from a race (next to build)

- **What is already there.** Every racer's look (`RunnerLook`: `wear`, `dye`, skin, style) reaches every
  player in the race's own messages and is cleaned on arrival (`cleanLook`); their designs come as pictures
  in `art` messages (`look/art.ts`) and are only ever shown on their figure. `race.racers` holds each one's
  `name` and `look`.
- **What to keep.** Only what an outfit code holds: the pieces and colours of the Clothes slots
  (`outfitCode(look.wear, look.dye)` already makes it from a look). Never their designs: those are their
  drawings, and stay theirs.
- **Where.** In `runaway-outfits` like any saved outfit, with one more field, `from` (the name, cleaned and
  cut to 16 characters); `clean` in `look/outfits.ts` keeps it; the chip shows "from Jooka" under the top's
  name. Still ten in all.
- **The way in.** On the race's result card and in the room list, beside each other racer: "Keep their
  outfit" (`saveOutfit(look.wear, look.dye, name)`), which turns to "Kept" (and is "Kept" already if
  `outfitIs` finds it). Nothing new is sent between players.
- **Checks.** `test/runaway-race.mjs`: the guest keeps the host's outfit and it is in the guest's
  `runaway-outfits` with the host's name; a look with a piece that does not exist is kept as the usual piece.
- **Not in this step.** Asking the other player first (an outfit is pieces from the same wardrobe everyone
  has, in colours anyone can pick; if Shay wants a "let others keep my outfit" switch it goes in Settings).

## The others' outfits kept from a race: 0.33.0 (14 December 2026, afternoon)

Built as planned above. `Outfit.from` (cleaned, 16 characters); `saveOutfit(wear, dye, from)`; the chip on the
Runner page says "from <name>"; `ui/racePage.ts` puts Keep outfit / Kept beside each other racer who has made
a runner (`outfitIs` says whether it is kept already), and says so if the ten are full. Only `wear` and `dye`
of the Clothes slots are kept. `test/runaway-race.mjs`: the guest keeps the host's outfit and finds it under
the host's name with nothing else in it.

### Next
- The shadow sliding and hanging as you do; the shadow seen in a sunny place.
- A "let others keep my outfit" switch, if Shay wants one.

## The shadow in a sunny place, and in a slide (14 December 2026, afternoon; nothing to release)

- Golden Hour (`__course.enter(7)`): the sun is 9 degrees up, so your shadow is a long soft band, eleven metres
  of it, lying away behind you. It is there and nothing else shows. On that rough ground it reads as a long
  evening shadow more than as a figure.
- A slide: pressing the plain caster to half its height while the mover slides was tried
  (`shadowMan.pivot.scale.y`). It could not be judged from inside: looking back at your shadow in a slide,
  your own legs are what you see (your body faces the way you look, not the way you slide). Not kept; the
  shadow still only strides and jumps.
- Noted on the way: your own body always faces the way you look. Sliding or running one way while looking
  another, the legs point where you look. Right most of the time (you look where you go); the fix, if it
  matters, is to face the body along the mover's heading once the two differ by more than a quarter turn.

### Next
- A new player's first minute, by eye: the creator (with Surprise me in it), the menu, the first run. It is
  what Shay's friends meet first.

## Shay's hairs: 0.33.1 (14 December 2026, afternoon)

Shay, 14 December: he does not need the Saint hoodie or the backpack; every hair in `Clothing\Hair` is his
(the notice in one texture is his own, against theft); more Mixamo animations are coming.

- All seven brought in as plain models (`one('Hair', 'hair_<n>_u.ydd', 'hair', 'h<n>')` under `lenient`) and
  looked at on the runner:
  - **In:** `hair_043` as **Waves** (8,273 triangles) and `hair_031` as **Twists** (51,057 thinned to 15,998).
    Modelled hair: they read as hair in one colour. Slimmed and packed like every piece.
  - **Wait on their textures:** `028`, `029`, `103`, `152` are built from flat cards that their texture's
    see-through parts cut into strands; plain, they are a heap of shards. They need their own textures (the
    see-through part at least), which Shay has not yet said to use.
  - **Too heavy as it is:** `053` (curls, modelled, the best looking) is 142,000 triangles and will not thin
    below 73,000 (its curls are thousands of separate pieces). Wants a weld first, or a lighter export.
- Seen on the way: standing and walking, a patch of the upper arm's skin shows through the tee behind the
  shoulder (the tee's sleeve sits close there). Not there running. To fix in the tee's fit or by hiding the
  top of the upper arm under short sleeves.
- A hood up over long hair: the hair comes through the hood. The game's own cuts are short enough not to.

### Next
- Shay's new animations when they arrive (measure any sided clip before naming it).
- The four card hairs, if he says to use their textures; `053` thinned.
- A new player's first minute by eye (the creator), put off for the above.

## A new player's first minute: 0.33.2 (14 December 2026, afternoon)

- Seen with nothing kept (`/tmp/tools/pk-first.mjs` clears localStorage and reloads): the creator opened in a
  panel 215 px wide, because with the menu's rail hidden it fell into the rail's 300 px column. Its tabs were
  tiny and the Clothes part showed the outfit code box before any clothes.
- Now `body.making #menu` gives it a 500 px column, and in the creator the code row and Save this outfit are
  hidden; Surprise me and All white lead. After Done the menu and its news read well.
- Still there: a dot of skin at the hoodie's elbow when the arm bends; the patch behind the tee's shoulder.
- Shay's `RunAway Animations\New Animations` folder exists and is empty (15:10): his new clips go there.

## Skin under the clothes, and the running jump: 0.34.0 (14 December 2026, afternoon)

Shay, 15:11: "a lot of the clothing still pokes out ... the arms move weird ... I think you need to put the ped
weights on the actual ped as well it should match perfectly, also some of the clothing looks horrible", with
`Running_Jump.fbx`.

- **Why skin came through.** The clothes carry the weights they were cut with (GTA's freemode ped); the body
  is his friend's ped with weights of its own. Where both are drawn they bend apart. Until now a piece hid
  whole named parts of the body (`covers`), which left the upper arm under a short sleeve, the thigh under
  shorts, the shoulder under a tee.
- **Now** (`tucked` in look/ped.ts): of the parts still showing, every triangle that lies inside a worn top,
  trousers, shoes or socks as the ped rests is dropped. Inside: level rays from each corner to the four
  sides, three or more meeting the piece within 0.7 m (three-mesh-bvh, `indirect` so the piece's own triangle
  order, which the studio counts on, is not touched). Never the head, eyes or hands; masks, chains and hair
  hide nothing. Cached by part and set of pieces. Seen: tee and shorts, hoodie and sweats in five poses from
  two sides, every top and every pair of trousers walking: no skin through.
- **Running jump.** `jump` baked from his clip (0.9 s: off at 0.05, top at 0.33, down at 0.6; `height: 'flat'`,
  the game makes the jump). In the air the figure plays it from the take-off and holds it at 0.52 until the
  feet are down; after 0.95 s in the air it goes over to `fall`. Seen in a replay of the bot's run. It is on
  the Runner page's Moves.
- **Out:** `track1`, `track2` (thinned from very heavy meshes with the seam guard off: shards) and `jeanunder`
  (the Vest: the under-layer of the jean jacket, a collar and hood over a bare chest). Their files are gone;
  a look that names them comes out in the hoodie (`cleanWear`).
- **Not done, and next:** make the body bend as the clothes do, which is what Shay asked for. The body can
  take its weights from his own clothes in Blender (for each body vertex, the weights of the nearest cloth:
  tops for the torso and arms, trousers for the legs, socks and shoes for the feet), then be exported again
  (`ped-parts.py`, slim, pack). Then what still shows at a cuff or a collar moves with the cloth. "The arms
  move weird" to be looked at with that: which arms (first person, or the runner's), is asked.
- The track tops could come back from a gentler thinning (seam guard on, a higher count).

## The body weighted as the clothes are: 0.34.1 (14 December 2026, afternoon)

- In Shay's Blender (collection `Runaway_runner_test`, his file not saved): `RW_body_w`, a copy of `RW_body`.
  For each of its vertices whose faces are all in the torso, upper arms, forearms, legs, shins or feet
  (2,040 of 6,036; the head, eyes and hands and the vertices on their borders keep their own), the nearest
  point on `RW_top_sweater`, `RW_legs_sweats` or `RW_feet_lows` was found and the cloth's weights there
  (across the triangle) taken: wholly within 8 cm, fading to the body's own by 12 cm; the four largest kept
  and made to sum to one. Half of them were within 1.2 cm of cloth, nine tenths within 3.6 cm.
- Exported with `export()`, then `ped-parts.py`, `slim-glb.py`, `pack-glb.mjs` (checked the same by
  `pack-check.mjs`); `public/runner/ped.glb` replaced. The skeleton did not change; the clips bake the same.
- Seen: tee and shorts, hoodie and sweats, standing, walking, running, sliding, hanging, jumping, from two
  sides: bare arms and legs bend well, no skin through.
- The script is in this session's history, not in `scripts/` (it runs inside his Blender on his objects);
  the steps above are what it does.

## Every top looked at large: 0.34.2 (14 December 2026, afternoon)

All eighteen tops walking, front-side and back-side, 300 px each (`/tmp/tools/pk-fit.mjs`, `big-sheet.py`):
- **Fine:** hoodie, Pullover (hoodie2), set top, quarter zip, zip-up, sweater, puffer, jean jacket, long coat
  (dreanch), tee, loose tee, boxy tee (global), heavy tee (imback).
- **Skin through, now mostly gone:** the work shirt (open and loose: the back of the shoulders showed).
  `tucked` now also hides skin with cloth within 8 cm straight out from it, and takes in the head's part
  below the base of the neck (y 0.58) and, by close cloth only and never facing forward, up to y 0.68.
  Left: a small patch behind the work shirt's shoulder when hanging and walking, and one under the hood at
  the back of the hoodie's neck.
- **Thinned badly at the hem** (jagged lower edge, the trousers showing through it): fitted jacket, knuckles,
  half sleeve (vale), track top 3 (a tear low at the front). To bring in again more gently; their folders in
  `Downloads\Clothing` have to be found again first (the piece-to-file list was not written down: write it
  down this time).
- Trousers and shoes were looked at in thumbnails last round and nothing stood out.

## R, the flip, the roll, and the studio that would not open: 0.35.0 (14 December 2026, late afternoon)

Shay, 16:24 and 16:25: R to a checkpoint and held to restart; right click a flip instead of the slide; Design
it does nothing; a land-and-roll from height that keeps its speed; use the animations to make first person
immersive.

- **R**: `main.ts` arms on the key going down in the game (not in a text box), restarts after 550 ms held,
  and on the key coming up before that goes to the checkpoint. Checked by stepping the game: in place two a
  tap stays in place two, a hold is place one's start.
- **The flip**: the right button holds jump for 280 ms (`input.ts`: so it is a jump from the ground and the
  second jump in the air) and `PlayerCamera.flip()` turns the view right over forwards in 0.62 s. Only on
  the ground, in the air and on a wall run. Your own body is not drawn while the view goes over. The others
  see the flip clip as before (`flipUntil`).
- **The roll**: `LAND.roll` 11.5 m/s down (a drop of about 2.5 m) at `LAND.rollSpeed` 4.5 m/s or more is a
  `roll` event in place of `hardland`: no speed cut, no flow cut; the view goes over in 0.58 s, 0.85 m lower
  at the middle (not when the landing setting is at nothing); its own sound. Three movement checks.
- **Design it**: reproduced in the hub's own test and then outside it with the hoodie. `SkinPaint` gives each
  texel just outside a triangle (the skirt, 2.5 texels) a place on the piece by carrying the triangle's
  weights on outwards; for a sliver of a triangle that was kilometres away, the brush grid came to 48
  thousand million boxes and the typed array could not be made. Such a texel now takes the nearest place
  on its triangle. Texel counts and order are the same, so kept designs still fit. `test/runaway.mjs` now
  opens the studio from Design it and leaves it by Done.
- **Not done yet from 16:25**: the vault and the other clips in first person. The first-person body only
  shows looking down or off the ground and holds no climbing or vaulting pose (`under`). Next: the hands
  from the body's own clips on a mantle, a hang and a climb, in place of the knife arms for those moments.

## Your own hands on the edge: 0.36.0 (14 December 2026, early evening)

Shay, 16:25: "use the vault and all the animations to make first person look so immersive". First step: the
hands. `RunAway Animations\New Animations` is still empty, so this is made from the body itself.

- `Mover.grip`: what the hands are on (`hang`: the edge straight ahead; `mantle`: the edge being come over,
  kept from `startMantle`; `climb`: the wall). One movement check.
- `PedRig.reach(side, target, fingers, palm, pole)`: a two-bone arm (upper arm, forearm) brought to a place in
  the world, elbow towards `pole`; the hand laid with fingers and palm as asked, no further back at the wrist
  than 0.7 rad; the forearm takes 0.7 of the turn about its own line so the wrist is not wrung; fingers as
  they rest. `firstPerson(true)` leaves the arms unfolded, rests the collar bones and squares the chest over
  the feet (the fall clip turns the hips; before this the two hands were 0.90 and 1.31 arm lengths away).
- `RunnerFigure.own(..., grip)`: the body turns to the wall, comes under your eyes (not when you look down),
  and the hands come up from below your view, on the edge 24 cm either side, or up the wall hand over hand.
  `gripping` (0 to 1) drops the knife arms out of sight in `Viewmodel.update`.
- Looked at in the gym (`/tmp/tools/pk-grip.mjs`): a hang ahead, up and down; the wall climb; the mantle from
  below and looking down on it. In a hang the hands are 0.91 arm lengths off (reached). Over the top the body
  goes up faster than arms are long, so the hands leave the edge part way (they stay pointing at it).
- **Skin through cloth** (seen at once on the sleeves from this close): `RW_hands` was never tucked, so the
  wrist's stub came through every cuff. Now tucked like the rest; skin within 2.5 cm *outside* cloth is
  hidden too; a triangle partly under cloth is cut in four, twice, and the pieces wholly under go; corners
  under cloth are drawn in 1.4 cm. Four outfits looked at from outside after it: nothing lost.
- Not yet: a hand on the wall in a wall run, hands on a zip line and a rope, the vault clip's own arms, the
  body going over with the view in a flip or a roll.

## Something to earn, and Jooka: 0.37.0 (14 December 2026, evening)

Shay, 17:16: "i want to start introducing stuff people can acc earn, right now people have accsess to
everything i want them to have to earn stuff that gives the game a purpose, the rarest item i want to give
them is this ped and call the ped jooka ... a floating crow animated above his head, and i want him to run
super fast like crazy speeds and pick up a lot of momentum". He agreed the plan at 17:27.

- **The rules** (`game/earn.ts`, 106 checks): points = diamonds x 2 + rifts x 20 + runs finished x 150 +
  metres / 100 + takedowns x 5 + races won x 120 + medals (bronze 60, silver 150, gold 320, diamond 600 a
  place; three times that for the whole run). Level n takes 50 n (n + 1) points: a first run is about level
  3, ten runs level 11, seventy runs the top (30). Every piece of clothing has a level in the table there;
  camos are free for the first eight and then a level every four; finishes, sleeves, trails and what the
  runner is made of have theirs. Free: hoodie, pullover, tee, sweats, joggers, lows, court, buzz, crop.
- **Counting from day one**: the points come from `runaway-stats` and the best times, which every player
  already has. The first time a player who had made a runner meets earning, what they have on (runner,
  saved outfits, knife, sleeve, style, trail) is written to `runaway-owned` and is theirs whatever its level.
- **The pages**: the level and how far to the next at the top of the menu and on the Runner page; locked
  things dimmed with what they take; a locked piece, style, trail or Jooka clicked on the Runner page is put
  on the stage for nine seconds and taken off again (nothing kept); an outfit, a code or a surprise leaves
  out what is not earned and says so. A level gained in a run is said across the top with what it opened.
- **Jooka**: `Mesh_0` in Shay's Blender (Meshy, 4,690 points, 9,856 triangles, T pose) was only read. A copy
  was set on the runner's ground, weights carried from `RW_body_w` posed to a T (each arm turned up about its
  shoulder), the nearest place on the body for each point, four bones a point; then the turn undone exactly
  to give the runner's own rest. `RW_jooka` in `Runaway_runner_test`; exported with the runner's skeleton
  (`C:\Users\shays\Documents\SoloHubParkour\jooka`). 202 KB packed; colour 2048, relief 1024.
  **Five marks on his clothes looked like real brands' (one of them plainly) and are painted out** of the
  colour picture and flattened in the relief; the original picture is not in the game or the repository.
  `RunnerLook.who`; `PedRig(who)` is the same rig with another body and no clothes to put on.
- **The crow** (`look/crow.ts`): a body, head, beak, tail and two wings of two leaves, flat shaded, beating
  faster the faster he goes, kept over his head in the world so it trails and catches up. Not drawn over your
  own head from inside.
- **His speed**: `Mover.gift` (`JOOKA_GIFT`): sprint 14 for 9.4, flow worth 14 for 7 (28 flat out), gained
  1.6 times as fast, drained half as fast, 2.2 times the pull, half the drag above the top. A run with any of
  it is his own kind (`asJooka`): treated as practice for everything of the player's, and a whole one from
  the first place is given to `runaway:jrun-<LAYOUT>` and kept as his own best (`runaway-jooka`). Never in a
  race. The bots and checks run without it, so the places' pars are as they were.
- Shay says the character is fictional. He had said earlier that Jooka is a friend of his: told him to make
  sure his friend is happy to be the rare runner, if it is a nod to him.
- **Next**: the places have not been run at 28 m/s by anything but hand; a bot run as Jooka would show where
  he flies off them. The hair, masks and chain levels are a first guess. Per-place boards for Jooka.

## Jooka on the nine places: 0.37.1 (14 December 2026, evening)

- **At his speed** (`scripts/jooka-checks.ts`, now in `npm test`, 8 s): the checks' bot with `JOOKA_GIFT`, from
  the start and from every checkpoint of every place: 42 of 42 through with no fall, top speeds 28 to 33 m/s.
  The bot jumps where the route says, as the plain runner does, and still lands everything; its times are
  only 5 to 20 per cent under the pars because it steers the plain line. Nothing in the places needed changing.
- Seen from outside (a replay of the bot's run wearing him): the run, the jump and the roll all read; the crow
  trailed up to two metres at speed, so it is now held within 0.7 m of its place over his head.
- The level plate says what the next level opens. The leaderboard has Runners / As Jooka, and his runs from
  the start give each place's time to `runaway:jp<place>-<LAYOUT>`.
- **Looked at and left**: a hand on the wall in a wall run (the knife arms are both arms: the wall-side one
  would have to be folded away in the viewmodel first, or there are two left hands); hands on a zip line or a
  rope (overhead, so only seen looking up, and the knife arms would have to go for it). `New Animations` is
  still empty. The thinned tops are still to bring in again.

## Feats, the Unlocks page, and speed you can see: 0.38.0 (14 December 2026, evening)

- **Feats** (`FEATS`, `featsOf` in `game/earn.ts`; six more checks): clean 100, every diamond 150, every guard
  100, once each a place; counted over one go at a place from its start (`legFalls`, `legGot`, `legDowns` in
  the course stage, set back in `enter`), never as Jooka or in a race. Kept in `runaway-feats`.
- **Unlocks** (`Menu.setUnlocks`, `ledger` in `game/earn.ts`): nine lines that add up to the points, thirty
  levels with what each opens, the next one marked, Jooka last.
- **Speed**: the view is up to 9 degrees wider again from 15 to 28 m/s, and `#speed-fx` draws streaks at the
  edges from 16 m/s. Looked at as Jooka flat out (28 m/s, 117 degrees).
- Still to do: the wall-run hand, the thinned tops, daily or weekly challenges if Shay wants them (they need
  a clock that cannot be wound back to be fair; on one computer that is only the player's own).

## A hand on the wall, three tops brought in again: 0.38.1 (14 December 2026, evening)

- **The wall-run hand**: `Mover.grip` kind `wall` when the wall is on the left (`wallSide < 0`). The body is not
  turned to it; `firstPerson('L')` unfolds the left arm only and `RunnerFigure.hands` lays that hand flat on
  the wall 0.3 m ahead of the feet at 1.34 m, fingers along the wall the way you look. The viewmodel folds
  its own left arm (`mixamorigLeftShoulder` and `IK_Hand_l` scaled to nothing after the clip, each frame)
  for as long (`leftAway`). Looked at in the gym running back along the wall-run lane's wall, and the fold in
  the course. Never the right hand: it holds the knife.
- **The thinned tops**, piece to file (all under `C:\Users\shays\Downloads\Clothing`):
  fitted = `Fitted Jacket\jbib_009_u.ydd` (50,681 triangles as it comes); knuckles = `Jacket Knuckles\
  jbib_027_u.ydd` (34,023); vale = `Vale\jbib_057_u.ydd` (10,088: never thinned, its ragged hem is the
  piece's own); track1, track2, track3 = `TrackSuitSet\jbib_012_u.ydd`, `jbib_013_u.ydd`, `jbib_014_u.ydd`
  (98,246, 114,007 and 74,779). Brought in again with `bring2(folder, ydd, 'top', name, 0, 24000)` (no
  un-subdividing, collapse to 24,000): fitted, knuckles and track3 are whole now and are in the game (about
  330 KB each packed for about 250). track1 and track2 will not collapse below 29,000 and 36,000 (thousands
  of separate shells) and are still shredded when they do: they stay out.
- The result of a run has two more cells: the points it was worth, and the level.

## The game as a new player meets it: 0.38.2 (14 December 2026, evening)

`/tmp/tools/pk-new.mjs`: everything cleared, the runner made, the run started and each place's line crossed
(carried to it), reading what the game said, then the result and the pages.

- The feat line is said with the place's name ("0:04.4 · Diamond for The Monolith Gate · Clean +100"), the
  points and level come out on the result, the Unlocks ledger adds up.
- **Found**: `.pv-info u` (meant for the place's number) also caught the medal in the place's best line, so a
  place with a medal had its medal's name 70 px tall over the place's name. Now `.pv-info > u`. The level-up
  line would have replaced a place's line a moment after it went up: it waits for `bannerUntil`. The Unlocks
  ladder was scrolled before the page was shown (so not at all): now on `show('unlocks')`.
- `RunnerLook.level`, set as the look is sent, shown on the race page beside the name.
- Not done: hands on a zip line or rope (overhead: nothing to see looking ahead), the body going over with
  the view in a flip, hair 053 and track tops 1 and 2 (a remesh and weight transfer is the next thing to try).

## Track tops 1 and 2: 0.38.3 (14 December 2026, evening)

- Why they shredded: as they come (98,246 and 114,007 triangles) each is 35 closed shells with no open edge at
  all: an outer and an inner layer of cloth well under a millimetre apart. Collapsing both together leaves
  the two cutting through each other. (Welding at 1 mm joins them but leaves 6,502 edges with three faces.)
- What works: for each face, the nearest place on `RW_body_w`; a face whose normal points back at the body is
  the inner layer and goes (46,692 and 55,023 faces); what is left is collapsed to 24,000 and exported with
  the runner's skeleton. Done in Shay's Blender on copies in `Runaway_runner_test` (`RW_top_track1_w`,
  `RW_top_track2_w`; the raw imports were removed again). About 400 KB each packed.
- Looked at standing, running and hanging, both sides: whole. In the game as Track top (14) and Track top 2 (16).
- The same two-layer build may be why other heavy pieces thin badly: try this on hair 053 only if it is
  layers and not cards (it is thousands of separate pieces, so probably cards).

## Armpits: 0.38.4 (14 December 2026, night)

- What it was: with the arms overhead (the hang) the cloth between sleeve and chest tore into shards on the
  baggy tops. Not on every top, as the last note said: the zip top, loose tee, jean jacket and others hang
  clean as they come.
- Tried and dropped: smoothing a top's own weights along its triangles (the track tops are scraps, and the
  scraps came apart: holes), and giving every top the body's weights (the short sleeves' hems left the arm
  and the tight tops got slits on the back).
- What is in (`soften` in `look/ped.ts`): within 20 cm of a shoulder joint (fading out by 34 cm, and not above
  the shoulder: hoods), a point takes the weights of the eight nearest points of the body's skin; then,
  where the cloth stands more than a centimetre off the skin, those are spread over the cloth within about
  5 cm in space (gathered into 2 cm lumps first, so a 20,000 point top takes a third of a second rather than
  four). Only for a piece marked `pit` in `clothes.json`.
- Marked after looking at every top before and after, hanging, both sides: hoodie, hoodie2, puffer, track1,
  track2. Running and standing they look as before. Left as they came: settop, zipup, sweater, loosetee,
  quarterzip, jean, knuckles, fitted, vale, dreanch, imback, global, workshirt, tee, track3 (each no better
  or worse with it). Still torn at the armpit hanging, with or without: zipup, sweater, track3, workshirt.
  Those want their weights done by hand in Blender, piece by piece.
- `New Animations` was empty at 20:40.

## Smoothness: 0.39.0 (14 December 2026, night)

Shay: a friend gets lag spikes, mostly on diamonds; make it as smooth as it can be, over 300 fps.

- How it was measured (the test machine draws in software, so times mean little; counts are exact):
  `renderer.info` with `autoReset` off for draw calls and triangles over all passes; the WebGL context's calls
  wrapped and counted; `linkProgram` counted for shaders made mid-game. Scripts in /tmp/tools: `pk-count.mjs`
  (a frame's calls, steady and on a diamond brought to the runner), `pk-pass.mjs` (which pass draws what),
  `pk-census.mjs` (draws by kind of thing), `pk-links.mjs` (shaders made after the game is up), `pk-gem.mjs`.
- What a frame was, place 01 from the start line, High: the whole place drawn four times (755,000 triangles
  each): the view, a copy for the see-through diamonds to bend, the sun's shadow (1.17 million: all of the
  place, though the shadow only reaches 45 m), the ambient shadow's normals. 559 draw calls.
- Done: see `games/runaway/SOLO_HUB.md` 0.39.0. `look/chunks.ts` cuts a place's big decor geometries by 320 m
  squares (160 m drew fewer triangles but 130 more calls; 320 m is fewer calls than before, 533).
- Where the draw calls still go (533 a frame at the start of 01; `pk-census.mjs`): props are one mesh each
  and drawn in three passes (about 125 of the 371 view-pass draws: cement bags, air conditioners, propane,
  crates, the generator's five parts); each diamond is three draws (the stone and two sprites), 66 in a place
  of 22; the place's lamps and windows are 36 meshes a pass. Next: props as instanced meshes by kind, the
  diamonds as one instanced mesh and one cloud of points, then look again.
- 300 frames a second: the game is drawn once for each refresh of the screen (the hub's game window is an
  ordinary Electron window), so a 144 Hz screen shows 144 however little a frame costs. Past that needs the
  hub to run the game with `disable-frame-rate-limit` and `disable-gpu-vsync`, as it already does for
  Zombies 2.0 in a process of its own (`main/zombies.js`, `uncapped`). That is a change to `main/`, and a
  process of its own means its own storage, so players' bests and what they have earned would have to be
  carried over. Not done: Shay to say.
- Parked while this was done (git stash "one skin"): the arms taking the runner's skin colour. The arm is
  still lighter and pinker than the body's hand next to it; the body's colour is `held()` down and lit by
  the place, the arms by their own lamps.

## Draw calls: 0.39.1 (14 December 2026, night)

- Diamonds (`look/diamonds.ts`): a `Gem` is now only a place (`root`, an empty group the game still adds and
  removes, and reads the position of) and a few numbers. `update()` empties what is set out and each
  `animate()` after it sets one diamond out again: a matrix in one of two `InstancedMesh` (clear, rose) and two
  points in one `Points` cloud (glow, sparkle) with a small shader of its own (size in metres, colour, turn).
  A point cannot be bigger than the graphics card allows (about a thousand pixels), so the glow of a diamond
  right against your face is clipped; you are taking it by then.
- Props (`look/props.ts`): `place()` makes one `InstancedMesh` per part of a model per place. They are drawn
  whole or not at all, so the place's props far behind you are drawn too: more triangles (the 2.07 million
  became 2.25), 120 fewer draws.
- `chunked()` now only cuts geometries of 100,000 triangles or more (in 01 that is `dark`, the skyline,
  395,416; `slitWarm`, `formPale` and `courseCast` at 40 to 50 thousand stay whole).
- Warming (`warm()` in `main.ts`): its first step is the place you are in, its second one whole frame through
  the composer behind the cover. They are two steps on purpose: as one, the page stood still long enough on
  the test machine (two hubs drawing in software) for `test/runaway-race.mjs` to time out waiting on the
  guest's page, twice out of four runs; as two it passed three runs in a row.
- Where the 270 are now (`pk-census.mjs`): 53 meshes of the place itself in each of the view's two passes
  (29 of them small unlit things: lamps, light strips, lane marks, signs, beams), about 124 in the sun's shadow
  pass, 14 props a pass, 4 for diamonds. Next if wanted: the small unlit decor keys as one mesh with vertex
  colours; fewer things in the shadow pass (lamps and decals cast nothing worth having); on High the ambient
  shadow draws the whole view a second time, which Fast and Fastest do not.
- Not done: only the scene's target needing four samples (the composer swaps its two targets; it would hang on
  there always being an even number of swaps a frame).

## One skin: 0.40.0 (14 December 2026, late)

- `prefs.runner.skin` is the skin; `prefs.skin` is only which of the six it is nearest (for the Arms page).
  `Viewmodel.setSkin(colour)` tints the arms' picture by `held(colour)` over the picture's own skin colour
  (`skinOf`: the picture is a whole character's, clothes and all, and the model has that character's upper
  arms and shirt in it out of sight, so only triangles on forearm and hand bones are read, by area).
- `Viewmodel.light(sky, sun, eye, sunlit, env)`, called each game frame by `lightArms()` in `main.ts`: the
  arms' two lamps take the place's hemisphere light and sun, turned into the eye's space; `sunlit` is a ray
  from the eye to the sun through the place's collision world, six times a second, eased. The showroom
  (`present`) keeps its own lamps. The arms' skin has the body's shine now (roughness 0.62, sky 0.3).
- Measured with `/tmp/tools/pk-one.mjs` (the body's left hand held out as on a wall, the knife arm beside it)
  and `one-measure.py` (the middle colour of a box on each): body over arm, red green blue: skin 1 1.05 1.04
  1.10, skin 3 1.05 1.05 1.12, skin 5 1.11 1.19 1.36, skin 6 1.23 1.37 1.54. The darker the skin the more
  what is left is shine, not colour (the body's arm lies flat under the sky, the knife arm on its side).
- Earned finishes: `FINISHES` in `game/prefs.ts`, levels in `FINISH` in `game/earn.ts`, one check in
  `scripts/earn-checks.ts` (115 now).
- `New Animations` was empty at 23:10.
- Warming again: the race test timed out once more on the guest's page (the same 30 s wait), so the place you
  stand in is now made ready six of its things at a time, then the hands, then the whole picture (`warmHere`
  in `main.ts`), and that one wait in `test/runaway-race.mjs` is 90 s like every other in the file. Passed
  twice in a row after. Shaders made at Play: 1. Stepping into places 2, 3, 6 and 9 after the menu has
  finished: none (`/tmp/tools/pk-enter-links.mjs`).
- Shay, 23:09: "i approve of anything u think is best to get this to a fully finished addictive game packed
  with features that make sense to the game". Taken as leave to choose what goes in next without asking each
  time; not taken as an answer about running the game uncapped in a process of its own (left as it is).

## Jooka's hands: 0.40.1 (14 December 2026, late)

- Shay, 23:11: "jookas hands are really messed up u need to make them normal".
- `handsFor()` in `look/ped.ts`, when his file is fetched (it waits for the runner's own file): triangles of
  his with any point past the wrist (the hand bone's place, 12 mm along the line from the elbow, among points
  that hang most on a hand or finger bone) are dropped from his index; the runner's `RW_hands` geometry, cut
  to what lies no more than 35 mm before the wrist, is added as a skinned mesh on his bones (material
  `jooka_hands`, one for each of him so a ghost of him fades whole: `PedParts.hands`).
- Looked at on the stage from four sides running, and from inside hanging on an edge.
- Shay in the same message: packed with new features that make sense, new game modes, new online modes (a map
  that is only surf ramps like CS:GO surfing, tag), new customisation; "come up with what ever u can".
  Order taken: 1 a Surf mode (its own maps of ramps only, its own times and boards), 2 Tag online (over the
  race relay's room), 3 daily and weekly challenges, 4 more to wear and show (emotes at the finish, titles).

## Surf: 0.41.0 (15 December 2026, small hours)

- The first of the four. A mode is the page opened another way (`?mode=surf`, as the endless city and the gym
  already were), reached from a new Modes page in the menu (four cards; the one you are in is marked).
- The maps are laid in `world/surf/line.ts` (`Line`: a ramp after a ramp from where you ride, not from the
  ridge, so a ramp facing the other way is put down on the same line) and `world/surf/maps.ts`. A ramp is a
  ridge with a face at 60 degrees down one side or both, in short straight pieces (a bend is pieces turned a
  tenth of a radian each, their sections on the bisector so they meet), with an optional kicker at its end.
  Every ramp is a checkpoint with a speed to be put back on it with.
- The mover (`Mover.surfing`, null everywhere but on a surf map, so the run's movement is what it was: its
  checks pass with the same times): ramps may run any way (the map says which way, from the nearest piece);
  the top speed on one is 42 m/s; held into a ramp, looking up or down moves you up or down its face, and
  height is speed along it; the air holds you back by the square of your speed, so every ramp has a speed of
  its own by how steeply it falls (about 27 m/s at 8 in 100, 42 at 27 in 100); a ring gives twice the kick;
  nothing else is caught in the air (no ledge, no wall); only what is all but flat counts as ground (coming
  down at 34 m/s onto a face, the body's round foot touched a tile's edge and was told it was standing).
- The stage is the run's own (`courseStage` in `main.ts`), with a map for a place (`SURF`): each map is a
  run of its own. What is kept is in `runaway-surf` (`game/surf.ts`: best times, the day each map was last
  ridden for points, the rides that counted), each map's best ride's tape in `runaway-ghost-surf<map>`. No
  feats, guards, rush or race on the maps; Jooka runs like everyone else there.
- Points (`game/earn.ts`): a medal on each surf map is worth what one is on a place; the first finished ride
  of a UTC day on each map is worth 40. The run's own bests still count while surfing, and the other way
  round (each reads what the other kept). Par is the checks' rider's time over 0.9, so its own ride is the
  diamond time and gold is 14% slower.
- Checks: `scripts/surf-checks.ts` (in `npm test`, 107): each map ridden by a bot with the real movement,
  no fall, every ramp, every ring, three quarters of the diamonds, over the start of every ramp with room;
  from every ramp at its own speed the rest is ridden, with the rings and without them; the par; and the
  movement (a turned ramp, up and down a face, height for speed). Bot times: Slipstream 35.6 s, Afterburn
  47.6 s, Cold Front 48.0 s. `scripts/earn-checks.ts` has 14 more (129). From the hub,
  `test/runaway-surf.mjs`: Modes opens it, three maps, one ridden to its way out by a rider in the page
  (34.8 s), kept, ridden again (not another ride of the day), back on the run with the ledger's two new lines.
  `test/runaway.mjs` expects eleven lines in the ledger now, not nine; nothing else in it changed.
- Measured (the test machine draws in software: counts, not frame rates): a surf map is 200 to 225 draw calls
  and 0.8 to 1.3 million triangles a frame on High (the first place of the run: 264 and 2.1 million).
- Low-spec graphics (Shay, 00:04: "something in the settings that also makes the game optimised for bad pcs
  and mac books"): a fourth choice. Three quarters of the window's size scaled up, no samples, no ambient
  shadow, no bloom, and no light throws a shadow: on the first place, 61 draw calls and 0.75 million triangles
  against 268 and 2.16 million on High. A player who never chose and is under 24 frames a second over five
  seconds of play is given it, once, and told. Found on the way: the composer kept the pixel ratio it was
  made with, so on a dense screen Fast and Fastest still drew the full-size picture; with a screen scale of 2
  forced, a 640 by 400 window is now drawn 960 by 600 on High, 640 by 400 on Fast and Fastest, 480 by 300 on
  Low-spec. Not run on a real MacBook or a real slow PC: the numbers are counts and sizes, not frame rates.
- Not done, and next: Tag online (in the race relay's room), then daily and weekly challenges, then more to
  wear and show. Surf maps are not raced yet. A surf ghost from a friend's board time is an idea, not built.
  The maps' rings and pars are set for the bot's line; a person who dives the faces may beat it.

## Tag: 0.42.0 (15 December 2026, small hours)

- The second of the four. Played in the race's room, so nothing new had to be built to find each other:
  the relay's `/coop` room passes on whatever its players say (only a host's `lobby` is kept back, and none
  is sent), so tag is two more messages in `game/race.ts` and no change to `relay/`.
- The rules that are only rules are `game/tag.ts` (`scripts/tag-checks.ts`, 29, in `npm test`): who is it at
  the start, a touch, the 2.5 s grace, the four seconds the one who is it stands still (not counted against
  them), the one who is it leaving, the score (seconds as it; the least wins; they add up to the round), the
  round of the day. The host keeps the state (`Race.tag`): it draws who is it and sends it with `go`; the one
  who is it sees a touch themselves (1.8 m from where they see the other) and says so (`touch`); the host
  passes it if it last heard the two within 5.5 m, and tells everyone (`tag`, also once a second for anyone
  who missed one). At two minutes the host gives everyone their seconds as their time and ends it, so the
  room's own standings and result page serve.
- In the game (`main.ts`, the run's stage): everyone starts side by side 2.3 m apart (out of reach); the rift
  puts you at the place's start again with your speed (the place is a circuit); the one who is it has a red
  IT mark over their head and is red on the map; your own picture has a red edge while it is you; the clock
  counts down; the list on the left is seconds as it.
- Points: a whole round (not one the host ended early) with two or more in it, once a UTC day: 30 (kept in
  `runaway-tag`). A win counts as a race won. The ledger has a twelfth line.
- From the hub, `test/runaway-tag.mjs` (two hubs, a local relay): Tag alone does not start; both agree who is
  it; apart nobody is tagged; a touch passes it and both hear; not straight back, then back after the grace
  (2.6 s); through the rift a runner is at the start again; the host ends it and both have the same result.
  It is played against the wall clock with both games drawing in software, so it sets both to Low-spec; it was
  about 70 s into the 120 s round when the host ended it. With `SHOT` set it takes two pictures and then runs
  out of round: that is for looking, not for passing.
- Looked at: the picture of the one who is it (red edge, "You are it", the list). Not looked at well: the IT
  mark over the other runner (the picture taken for it was blank, taken while the window was being resized),
  and in that test the hands were drawn black on the just-tagged player's picture, which a single game on
  Low-spec does not show (hands lit before and after a resize). Not played by people yet: the reach, the grace
  and whether a place as a circuit is a good tag ground are guesses to be tried.
- Next: daily and weekly challenges; then more to wear and show. Ideas kept for after: an arena built for tag,
  surf maps raced in a room, a friend's ghost from the board, a fourth surf map.

## Challenges: 0.43.0 (15 December 2026, small hours)

- The third of the four. `game/challenges.ts` is all of the rules (`scripts/challenge-checks.ts`, 26, in
  `npm test`): `daily(day)` gives three of eleven kinds and `weekly(week)` one of six, from a seeded draw on the
  UTC day number and the Monday week, so every player has the same; over a year every kind comes up and the
  three change nearly every day. A challenge counts the growth of one of the game's totals since its period
  began (`STATS`: the book keeps what the totals were then) or something that happens and is told to the book
  (`EVENTS`: `clean`, `medal`, `surf`, `rings`, and `speed`, which is the most and not a sum). `settle()` marks
  what is finished and adds its points to the book once; the book's points never shrink and are one ledger
  line.
- In the game: the book (`runaway-challenges`) is read once, turned and settled about once a second while
  playing and whenever something is told; a finished one is said on a line of its own at the right
  (`#chal-toast`), not across the top, where it would wipe out a result. Told at: a place's end on the run
  (never as Jooka, never in a race, as the feats), a surf map's end, a ring on a surf map.
- Not counted yet: anything played with friends (a race, a round of tag), since a challenge nobody online can
  do alone is one that cannot be done; challenges that are for one mode only come up whichever mode you are
  in (today's first is two surf maps), which is meant: it sends people to the other mode.
- `test/runaway.mjs`: three for today and one for the week on a new player's front page, none done, their
  book kept; the ledger has thirteen lines. Looked at: the card with one done and the weekly part-way, and the
  line at the side in the game after a third rift.
- Next: more to wear and show (finish emotes, titles). Ideas kept: an arena built for tag, surf maps raced in
  a room, a friend's ghost from the board, a fourth surf map, a challenge or two for playing with friends.

## Titles: 0.44.0 (15 December 2026, small hours)

- The fourth of the four, or half of it. `game/titles.ts` (`scripts/title-checks.ts`, 21, in `npm test`):
  seventeen titles, each a key, a name, what it takes in words and a test against the same `Progress` the
  points come from; `worn(chosen, progress)` is the chosen one if it is held, otherwise none, so a title
  cannot be kept by someone who no longer holds it. `cleanTitle` lets through a known key and nothing else:
  `cleanLook` uses it, so what another player's game sends can only ever name one of ours.
- Chosen on the Unlocks page (a grid above the levels; `prefs.title`), shown by the level on the front page,
  beside the name in the room's list (`ui/racePage.ts`) and under the name over a runner (`nameTag` in
  `main.ts`: a taller tag with its anchor moved so the name stays where it was).
- Names are plain words of our own (New Blood, Roof Rat, Skyline Regular, High Wire, Apex, Finisher, Nine
  Lives, Magpie, Gilded, All That Glitters, Cut Diamond, Ramp Rider, Slipstreamer, Front Runner, Untouchable,
  Clockwork, Crow's Friend).
- Finish emotes: not done. The baked clips are run, walk, back, the strafes, fall, jump, hang, the starts, the
  landings, roll, slide, vault, the wall moves, four flips and the swings: nothing that is a move for the end
  of a run, and there are no new `.fbx` to bake. Making them from the 54 bones in code is its own piece of
  work (and should be looked at on the stage from four sides, like Jooka's hands were).
- `test/runaway.mjs`: eighteen buttons (seventeen and none), all locked for a new player, none worn. Looked
  at: the grid with a title worn and several held, and the title by the level.
- Not looked at: a title over another runner's head and in the room's list (they are drawn by code the two-hub
  tests run, but no picture was taken).
- The four asked for on 14 December are in: Surf (0.41.0), Tag (0.42.0), challenges (0.43.0), titles (0.44.0).
  Next, from the ideas kept: a fourth surf map; surf maps raced in a room; an arena built for tag; a friend's
  ghost from the board; finish emotes made in code; a challenge or two for playing with friends.

## Night Shift: 0.45.0 (15 December 2026, small hours)

- The first of the kept ideas: a fourth surf map (`layNightShift` in `world/surf/maps.ts`), under the neon
  place's sky (night, rain, lightning), with a ramp face of its own (`surfNight`: pink lines on violet). 15
  ramps: two to get going, four one-faced switchbacks 40 m long and 9 m apart, a 75 degree bend right over
  180 m, two kickers in a row with a ring after each, the bend back, a ramp that rises 6 m in 90 (in at 31 m/s,
  out at 17), one that falls 38 in 120 (out at 35), a kicker and a 30 m gap with two rings.
- `Ramp.hoops` (more rings in one gap) is new in `world/surf/line.ts`; nothing else there changed, and the
  three older maps come out triangle for triangle as they were (the checks print the same times: 35.6, 47.6,
  48.0 s), so `SURF_LAYOUT` stays 1 and their boards and bests stand.
- Laid once and it rode at the first try; the rings and the par were then set from what the bot printed.
  `scripts/surf-checks.ts`: 150 now (53.8 s, 78 of 87 diamonds, 4 of 4 rings, every ramp start cleared by
  0.9 m or more, on from all 15 ramps with and without rings). Par 60 s.
- A thing seen in the numbers and left: the "how high was it first touched" figure reads 5 m on the
  switchbacks, because for a moment after leaving one the rider still counts as surfing and the next ramp is
  already the nearest. In the game the same moment moves the checkpoint on to the next ramp a little early.
  Harmless (the next ramp is where a fall should put you), so not changed.
- Not played by a person. The switchbacks are over in a second each at 30 m/s: whether that reads as a
  rhythm or as a blur is to be seen.
- `test/runaway-tag.mjs` failed once in this round's run, at "the red edge moves to the one who is it now":
  nothing in tag had changed. The check asked each game in turn after the tag, and on a slow run the two
  answers took longer than the 2.5 s grace, by which time it had been passed back (the two stand side by
  side). It now reads each picture in the same moment that game sees the tag. Passed after.
- Next from the list: finish emotes made in code; surf raced in a room; an arena built for tag; a friend's
  ghost from the board; a challenge or two for playing with friends.

## Surf, raced: 0.46.0 (15 December 2026, small hours)

- A room is the run's or the surf maps'. `Race` is told which page it is on (`surf`), a host's roster and `go`
  say it, the link carries it (`?mode=surf&join=CODE`), and a guest on the other page leaves the room and
  opens the page the other way with the same code (`onWrongWay` in `main.ts`: it sets `location.search`),
  joining again from there. The hub needed nothing: its preload takes the whole path and query of a copied
  link that has `join` in it (`main/app-preload.cjs`, read, not changed), and its check of an invite's `rel`
  allows `?`, `=` and `&`.
- On the surf page the stage's `race.onGo` runs when the rules are a surf room's (and not otherwise); the
  count holds everyone side by side on the deck as tag does; the way out is the race's line before it is a
  ride's (the ride's own end, with its best, ghost, board and ride of the day, is for when no race is on);
  rings in a race are not told to the challenges; the list at the left shows how far down the map each is.
  The Race page there offers maps only: no whole run, no tag.
- `test/runaway-surf-race.mjs` (two hubs, a local relay): the host goes to Surf and hosts; the guest, on the
  run, types the code and is brought round into the same room; the second map is picked and started; both
  are on its deck 2.3 m apart; the guest reaches the way out, then the host; same standings on both; nothing
  kept as a ride, a best or a challenge; again; the host leaves.
- The first run of that test failed before the race: the host's page, opened the other way while both games
  were drawing at full size in software, was refused a WebGL context ("Web page caused context loss and was
  blocked"). With one game opened and made small and Low-spec before the next, it passed. That is the test
  machine's graphics; but a page refused its graphics was a black window, so now it says what happened and
  has a Try again button. Whether a real computer ever refuses a mode change is not known.
- Tag's round can be two, three or five minutes, the host's pick (`ROUNDS`, `cleanRound` and `Tag.round` in
  `game/tag.ts`; four more checks). It came from the test: `test/runaway-tag.mjs` is played against the wall
  clock, and in this round's full run the two games were so slow that the first tag came 118 s into a 120 s
  round and the rest ran out of round. It plays a five minute round now. A longer round is also simply a
  thing a host may want.
- `test/runaway-surf.mjs` had said there is no race door on the surf page; there is now, and it says so.
- Not looked at in pictures; not played by people. Next from the list: finish emotes made in code; an arena
  built for tag; a friend's ghost from the board; a challenge or two for playing with friends.

## Emotes: 0.47.0 (15 December 2026, before dawn)

Shay, 00:04: "packed with features, and cool stuff come up with ideas and just work through them". From the
kept list: finish emotes, made in code.

- `look/emotes.ts`: four emotes, each a function of time giving turns for a handful of bones (`Turn = [bone,
  x, y, z]`), laid over the standing pose (`start-walk` held, as the stand always is) by `PedRig.nudge`. The
  axes lie along the body's at rest and go with the bone: for a hanging arm, x swings it ahead or back, z
  lifts it to the side (positive for the left, negative for the right), y twists it. `RunnerFigure.cheer(key)`
  starts one: it waits up to four seconds for the runner to come to a stand, runs for the emote's two seconds
  or so, and stops if the runner moves off.
- How the poses were got: each was held at its fullest on the Runner page's stage and looked at from four
  sides (`/tmp/tools/pk-emotes.mjs`, which can try new turns without a build). First tries were wrong in ways
  worth knowing: lifting the left arm with a negative z takes it down through the body and up the far side
  (arms crossed over the head); a turn about y on a hanging forearm is only a twist along it, so a shrug's
  hands are sent outwards by twisting the upper arm (0.8 rad) with the elbow bent; raised arms want about
  -0.6 on x or they reach forward. Kept as looked at: Arms up (a V, upright from the side), Point (right arm
  straight ahead, the left hand at the small of the back), Shrug (shoulders up, forearms out, head to one
  side), Bow (0.9 rad through the spine, the right forearm across the stomach, the left arm out). None was
  dropped. Looked at as well on Jooka and in the zip-up and the puffer (the tops whose armpits tear when
  hanging): at the size of the stage nothing came apart; not looked at closer than that.
- Earning: `Kind` has `'emote'`; Arms up is free, Point level 4, Shrug 9, Bow 15. `Earned.opens` names them, so
  the Unlocks page and the level-up line say "the Bow emote". One not yet earned can be seen on the stage and
  is not kept. What is sent as your look is your emote only if you have it.
- Where: `RunnerLook.emote` (kept with the runner; a look from before has the first one; `''` is none).
  In a race, each of the others does theirs once when their time is in (`r.time !== null`); in tag, the one
  who won outright does at the end of the round; a replay's runner does at its end, standing where it stopped
  (the replay used to freeze it there). Your ghost does not: it is put away when its tape ends, and it is
  half a ghost anyway.
- Checks: `scripts/emote-checks.ts` (40: keys, bones the runner really has (read from `clips.bin`), each
  starts and ends in the standing pose, no bone turned right round, legs left alone, what each takes,
  `cleanEmote`, `cleanLook`). `test/runaway.mjs`: the picker, one free and three locked for a new player, one
  not earned shown and not kept. `test/runaway-race.mjs`: the guest's runner does its emote in the host's
  game when the guest is over the line.
- Not done, and not known: seen only on the stage and at the end of one replay in pictures, never over the
  line in a real race by a person; the emote in the two-hub test is asserted, not looked at. No sound goes
  with one. The hands stay as the standing pose leaves them (no pointing finger, no open palms).
- Next from the list: an arena built for tag; a friend's ghost from the board; a challenge or two for playing
  with friends. Shay could also drop Mixamo emote clips in `RunAway Animations` and they would go in beside
  these (a clip by name, as the moves are).

## The Yard: 0.48.0 (15 December 2026, before dawn)

From the kept list: an arena built for tag. Tag had only the run's places, which are corridors with a rift at
the end: a chase there is a race with a loop in it.

- `world/arena/yard.ts`, `buildYard()`: laid by hand with `WorldBuilder`, `Kit` and `Decor`, in the first
  place's concrete. The ground (60 by 60 m); terraces along the north and south walls at 3 m, each with two
  ramps down; a block in the middle (16 m square, 6 m) with a ramp up its west side and one up its east; a
  stepping block between each terrace and the block (a 4 m jump up 1.5 m, twice); two cables from the block
  down to the terraces; two walls standing free (5 m, run along either side); eight low things to vault; the
  east and west walls red to 6 m to run along. `YARD_SPAWNS`: seven, the first where a round starts.
- Closing it in. The first wall was 18 m and plain, and the checks' bot (run, hop, look up at whatever wall is
  met) was over it from the start spawn inside fourteen seconds, by climbing a corner. A wall-run or a climb
  needs a face within about twenty degrees of upright (`mover.ts`), so from 9 m the wall now leans in over
  the yard at thirty: it cannot be run or climbed, and there is nothing on it to stand on. The highest any of
  the bots gets is 9.4 m of a 14 m wall. `inYard` is the rule behind that (outside, under, or within half a
  metre of the wall's top): whoever is not in the yard is put back on `nearestSpawn`. A fall cannot happen
  (the floor is whole).
- How it sits in the game without being one of the nine: `courseStage` makes its places with `placeOf`; the
  yard is made by the same function the first time a room's rules name it (in the room, not at the count), at
  index `YARD` (9), which only `placeAt`, `meta` and `whereOf` know. `courses`, `places`, `PLACES`,
  `RUN_LAYOUT`, the totals, the map page, the boards and the checks are the nine as before (course checks:
  the whole run still 355.6 s). In the yard there are no checkpoints to reach and no rift; R puts you on the
  spawn you were last put on. Out of the room, the next step of the game puts you back on the run.
- Rules: `RaceRules.arena` (`'yard'` or `''`), cleaned by `cleanArena` at every place a message is read or
  sent; a place number from another game is now clamped too (`whereOf`). The host's "Where" has The Yard
  first, and choosing Tag chooses it.
- Checks: `scripts/arena-checks.ts` (336): every spawn stands on ground, is clear, is its own nearest; the
  four start places are clear and out of reach of each other; from every spawn in sixteen directions, level
  and looking up, hopping all the way for fourteen seconds, nobody leaves or falls (224 runs); a climbing
  wall-run from the ground and from a terrace stays under the lean; twenty ways between spawns are each gone
  by a bot with the real movement (ground both ways round, every ramp up and down, both cables, both stepping
  routes), and together they join every spawn to every other, each with at least two ways in and two out.
  `test/runaway-tag.mjs` plays on a place as before, and with `YARD=1` plays the round in the yard between
  two hubs: both there, a tag passes and passes back, a runner put over the wall is back inside on the
  nearest spawn, the round ends for both, and out of the room each is back on the run.
- Counts (the test machine draws in software, so counts, not frame rates): the yard is 13,580 triangles to
  stand on, 145,392 of decoration in 13 materials, 20 props, 7 lamps; on High, from six places in and over
  it, 277 to 304 draw calls and 1.14 to 1.23 million triangles a frame (the first place is 268 and 2.16
  million). Nothing is made during a round.
- Looked at in pictures from above and from five places inside before it was kept: it reads as a place
  (concrete, red walls with chevrons, the cables, the city over the wall). The first try had the whole block
  and the side walls to their tops in the run-wall red, which was too much; the block is concrete now and the
  red stops at 6 m.
- Not done, and not known: nobody has played tag in it. Whether sixty metres is the right size for two, and
  for four; whether the block is too strong a place to hold; whether R (back to a spawn) is too easy a way
  out of a chase (it is the same on the places). No diamonds, vents or boosts in it. The map shows it from
  above as it is.
- Looked at again the round after, at Low-spec: 68 to 69 draw calls and about 0.36 million triangles; it
  holds up. The first sight from the start spawn was a blank concrete face of the block 9.5 m ahead, so its
  name is painted there now (`wallSign` in `look/signs.ts`, the deck signs' paint on a wall: THE YARD, "Tag ·
  nobody leaves", chevrons out to both sides), made when the yard is made. Looked at from the start spawn: it
  reads; the south stepping block stands in front of its left end. Nothing solid changed.
- Next from the list: the optional with-friends challenge of the day; more emotes if Shay drops clips; a
  fifth surf map; a second arena if the first is liked.

## A challenge with friends: 0.49.0 (15 December 2026, early morning)

From the kept list. The game has a good deal to do with friends now (races, surf races, tag, The Yard) and
nothing on the front page that says so.

- `game/challenges.ts`: `FRIEND_EVENTS` (`raced`, `tagged`, `won`, `surfraced`, `yard`), a table `FRIENDS` of one
  challenge for each (40 points, 50 for a win), `withFriends(day)`: one a day from a die of its own
  (`dice(day * 13 + 500009)`), so `daily(day)` is not touched. The book has a `friend` period (the day, what
  was told, done or not) beside `day` and `week`; `tellFriends`, and `board` and `settle` know it.
- Told from `main.ts`, `together(...)`: at the line of a race when there are two or more in the standings
  (`raced`, on a surf map `surfraced` too, and `won` if first); at the end of a round of tag only if it ran
  its length (`race.tagEnded`) with two or more (`tagged`, `yard` if it was there, `won` if won outright).
- The card: a "With friends" line marked optional, under the week's, in the other colour.
- Checks: `challenge-checks.ts` is 43 now. It holds `daily` for sixty days and `weekly` for ten weeks to a
  hash of what 0.48.0 gave (worked out from the file at that commit before this change, and the same after).
  Every kind with friends comes up in a year; never worth more than a solo one; something else done with
  friends is not today's; done once; the three untouched by it; reads back; a new one next day; a day missed
  costs nothing; a book from before reads as it was and gets today's on its first turn; rubbish under the
  key is dropped. `test/runaway.mjs`: the fourth is on the card, apart and optional, not done, and kept.
  `test/runaway-race.mjs`: after a race between two hubs each book has been told `raced`, and only the one
  who was first `won`. `test/runaway-tag.mjs`: a round the host ended early told neither book anything.
- Found on the way: in this round's first full run `test/runaway-race.mjs` timed out at last round's check
  (the guest's runner does its emote in the host's game), having passed it twice before and passing again
  alone. Not reproduced, so the cause is a reading of the code, not a thing seen: an emote's clock went on by
  the whole of a frame's time, so one long frame (two games drawing in software; a finish is just when a
  frame is long) could carry it from begun to over, or run out its four second wait for the runner to stand,
  between two looks of the test. Now its clock goes on by a tenth of a second a frame at most, the wait is
  eight seconds, the figure counts the emotes it has begun (`cheers`), the test accepts one begun and over,
  and if it fails again it prints what the host knew. `test/runaway-tag.mjs` also failed once there, at a
  check of its own that read the count of tags after both games had answered: on a quick run it had already
  gone back once by then. It allows that now.
- Not done, and not known: a whole round of tag (two minutes at least, to its end) is not played by any test,
  so `tagged` and `yard` being told at its end is read from the code, not seen. Whether "win" as a challenge
  is a good thing to ask of friends (it is one day in five, optional, and 10 points more).
- Next from the list: a fifth surf map; a second arena if the first is liked; more emotes if Shay drops clips.

## Updraft: 0.50.0 (15 December 2026, morning)

From the kept list: a fifth surf map, one that rides differently from the four.

- `layUpdraft`: sixteen ramps from 355 m. What is its own: ramps that rise. "The updraft" climbs ten metres
  over ninety after a thirty-two metre plunge: the rider goes in at 36 m/s and comes out at 17. "Up again"
  climbs eight after the last plunge (37 in, 21 out), and a short steep ramp with a kicker then throws you
  across thirty metres through two rings. Between: an S (two 120 m ramps turning a radian one way and then
  the other), three 40 m one-faced ramps about-face, and the S the other way. The long fall (36 m in 140) and
  a last ramp to the deck.
- How it was got: the first lay had two plunge-and-rise pairs at the start and a kicker on the end of the
  rising ramp; the rider left that kicker at 12 m/s and fell short of the gap, and the whole would have run
  past seventy seconds. One pair went, and the kicker moved onto a ramp of its own after the rise. The second
  lay rode first time (62.5 s, no fall, both rings, 94 of 99 diamonds, top 38.6 m/s). From every ramp, with
  the rings and without: all but one, the updraft itself, where being put back at 28 m/s was too slow to
  climb it and cross; a rising ramp puts you back at 35 (what you would arrive with), and the plunge before
  it at 24.
- Rules: `SURF_MAPS` has `updraft` with the Golden Hour's look; `SURF_PAR` 69.5 (the rider's 62.5 over 0.9);
  `SURF_LAYOUT` stays 1 (a map added at the end changes no other map; boards are per map). Titles and the
  ledger count five maps now. Ramp Rider ("a medal on every surf map") is not kept for a player who had it on
  four: the title says every, the fix is one ride, and a list of titles once held would be a second way of
  holding one for the sake of very few players in the game's first days.
- Counts (software drawing, so counts): 33,062 triangles to ride; on High, 30 s into the ride, 236 draw calls
  and 1.46 million triangles a frame (the other maps: 200 to 225 and 0.8 to 1.3 million). A little more than
  the others; the towers stand closer along the S.
- Looked at in pictures at 10, 29 and 48 s and at the end (the page's own rider: 63.0 s, gold), and its
  thumbnail (`public/menu/places/updraft.jpg`, 24 KB).
- Not done, and not known: not ridden by a person. Whether a rising ramp is fun or only slow; whether the
  three short ramps at 30 m/s are fair at a person's reactions (the same ramps are in Night Shift, slower).
- Next from the list: a second arena if the first is liked; more emotes if Shay drops clips; a look back over
  everything shipped overnight for anything rough.

## A look back: 0.50.1 (15 December 2026, morning)

Ten releases went out overnight with nobody playing them, so this round added nothing and looked: every menu
page on the run and on the surf maps at 1280 x 800 and 1366 x 700 (the hub opens the game at 1600 x 900, and a
cheap laptop gives it about 1366 x 700), a room as its host, and a new player's first run on a fresh profile.

- Found and fixed (all words and layout):
  - In a room with Tag picked, the page had grown three stacked choices (game, round, where) and the host's
    Start button was below the fold at 700 high. They are side by side now; in a room the page's opening
    paragraph makes way; the button says "Start the round" (it said "Start the tag").
  - The surf leaderboard numbered its tabs as the run's (the first has no number there: it is the whole run),
    so Slipstream had none and Afterburn was 01; and it had an "As Jooka" tab that showed the same board, since
    Jooka does not surf. Numbered from 01; no such tab on the surf page.
  - The Surf card on the Modes page ran onto a second line ("Five maps · nothing but ramps" now), and the
    Run's card says "races and tag".
  - How to play was twelve hundred words under the one heading "Moves". It has five now (Moves, The run,
    Points and levels, With friends, Surf) and a line on racing, which it never had.
- Looked at and left: the first run (create your runner, then a front page with the news as five titles and
  the day's challenges) has nothing in its way; the level line and the challenges are there from the first
  moment, which is right; a title picker with nothing held shows what each takes. At 1024 x 640 the front
  page does not fit (the news rides up over the header): the hub never opens it that small and its own
  window will not go under 1040 x 700, so it is written down, not fixed.
- Documents: this file's title and the list above; CLAUDE.md's "To change it" (what `npm test` runs and how
  long, and the whole set of hub tests).
- The pictures were taken on a profile that the night's tests have used (level 14, Jooka owned), and on a
  fresh one for the first run.
- Timed on the way: `npm test` takes about a minute now, the six hub tests about half an hour together (tag
  6 min, the menus 2, surf 3, a race 8, a surf race 5, tag in the yard 6 to 9).
- The yard's tag test failed once in this round's full run and passed alone, again on a wait of its own: it
  waited for the count of tags to be exactly two, and on a slow run the two games, standing side by side,
  had already passed it on again. It waits for it to be back with the first one at any even count now.

## The map editor, first version: 0.51.0 (15 December 2026)

Shay asked for "my own map builder app ... like roblox studio": move props, add more, place things; then, the same
morning, for an editor for everyone, with a Community maps page where a map has a name and a picture taken in
the map, is downloaded (a queue, an Installed list) and, in a room, offered to the others when the host picks
it. He gave his plain yes (15 December, 08:11) to changing the relay **for posting and downloading maps**, and
for nothing else.

**What 0.51.0 is.** The page opened with `?edit` (Modes, "Map editor"): the game itself with an editor in place
of the menu, so what is placed is drawn and stood on by the real game.

- The nine places and The Yard. A free camera (right mouse held: look, WASD, Q/E, Shift; the wheel).
- Click a thing to pick it; move, turn and size it with a gizmo (G, R, S as in Blender; Ctrl snaps) or by numbers
  typed in. Models keep their shape; blocks and ramps are sized on each axis.
- Add: the eighteen models, a block, a ramp (both solid, in the place's own materials), a lamp (colour, power),
  a diamond (plain or rose). Copy (Ctrl+D), delete; a thing the map came with is hidden, never deleted, and can
  be brought back. Undo and redo, a hundred steps.
- Play from here: the game from where the camera is, with the edit in place; Esc comes back. Nothing done
  there counts.
- The edit is kept on the player's computer (`runaway-edit-<map>`), saved to a file and opened from one.

**What it is not, yet.** It does not change what anyone else gets, and it cannot touch a place's roofs and walls
(they are built by code as one piece): only what stands on them and what is added.

**How it is made.** `game/edit.ts` is the data and every rule about it (an `Edit`: added, moved, hidden; ids
that stay the same; cleaned from anywhere; `scripts/edit-checks.ts`). `ui/editor.ts` is the editor; it asks the
game for everything through `EditHost`, which `courseStage` in `main.ts` gives it. `world/edit-solids.ts` builds
blocks and ramps with the maps' own builder. On the `?edit` page every write the game would make to the
player's storage is refused but the edits (`EDIT` in `main.ts`), `Stats` is frozen, and challenges hear nothing.
`test/runaway-edit.mjs` plays it from the hub.

**Found on the way.** A frame could be handed a time from before the last one (seen at -3.6 s on the first frame
after a long start): the weather's lightning then flashed for seconds. `frame()` never steps backwards now.

**Next, in this order** (Shay's lists of 15 December, 08:06 to 08:24):

1. **A building kit.** Planes, floors, walls, pillars, wedges, each stretched, turned any way (not only about
   the vertical), with a material and a colour picked for it, solid or not. Models solid if wanted.
2. **Things that do something**, each with its own settings: spawn points, checkpoints, the way out; portals in
   pairs (a way in and where it lets out); speed boosters (how fast), bounce pads (how high), speed jumps;
   zip lines, swings, vents; guards.
3. **Things to look at.** Words (a choice of our fonts), graffiti drawn in the game (the tattoo studio's
   canvas), a player's own PNG as a flat piece for a wall or a floor.
4. **A map of one's own, from nothing**: an empty deck, a sky, weather and time of day chosen, a name. A map is
   then data alone (no code), which is what lets it be passed on.
5. **Community maps** (the relay change he has said yes to): post a map with its name and a picture the game
   takes inside it; browse; download with a queue; Installed; remove. A map is data, checked by
   `game/edit.ts` on the way in, so it cannot run anything. Pictures a player brings (their PNGs, graffiti)
   are the hard part: size, and people posting what is not theirs or not fit to be seen. To be thought
   through before any of it is public: a size limit, a way to report a map, a way for Shay to take one down.
6. **In a room**: the host picks a community map; whoever has not got it is offered the download; the round
   starts when everyone has it.
7. **His own models** (.glb, .obj) on his own computer first; passing them on with a map comes after 5.
8. **Baking an edit of one of the nine places into the game** for everyone, if he wants a place changed.

## The building kit: 0.52.0 (15 December 2026)

Step 1 of the list above. Shay: people should "use plains etc to build floors, walls", have "full control", make
"crazy insane maps". And, at 09:50: the map editor "in the same part as loadout, runner, unlocks, tattoo studio",
and the clothing editor there too "so its easier for people to find".

- **Pieces** (`PIECES` in `game/edit.ts`): block, ramp, floor, wall, pillar (round, fourteen sides), plane (one
  flat face, drawn from both sides). Each has a size on every axis (`SIZES` is what it is added at).
- **Turned any way**: `turn` (about the vertical) and now `tilt` (tipped about its own side-to-side axis, then
  leant about its own front-to-back one; the order is Y, X, Z). The gizmo's Turn shows three rings for a piece
  and one for a model. "Stand it straight" takes a tilt off.
- **Made of**: nothing said is the place's own (its floor on top, its wall on the sides); or one of 26 by plain
  names (`MATERIALS`; `KIT` in `world/edit-solids.ts` says which of the game's materials each is, and what it
  sounds like underfoot). A **tint** multiplies its colour (a material is copied once for each material and
  tint in use; nothing is made during a run).
- **Solid or not**: a piece is, a plane is not, a model is not, until told otherwise. A solid model is a box
  the size of its own bounds.
- **Seen while editing**: every added piece has its edges drawn (put away when the map is played).
- **Numbers**: Tab and Shift+Tab go between them (the panel is still drawn again at every change; the caret
  is put back); a number that changes nothing is not a step to undo.
- **Older edits**: what the kit adds is only written down when it is not the plain case, so an edit from
  0.51.0 reads back to the letter (checked with one kept in `scripts/edit-checks.ts`).
- **The rail**: Map editor and Clothes studio are entries of the menu's rail under "You". The clothes studio
  from there opens the Runner page and then the studio on the top worn (or the first thing worn that can be
  drawn on); inside it a switch goes between the pieces worn, keeping each as it is left.

Looked at before keeping: a small build (a floor on four pillars, a ramp up to it, a glass wall, a ribbed
one, a glowing plane, a tipped kicker, a tinted block) in Neon Downpour, High Harbour (in the place's own
materials) and The Monolith Gate. The dark materials (wood, metal plate) are very dark at night: a thing to
know, not a fault.

Not done here, and next: things that do something (spawn points, checkpoints, the way out, portals in pairs,
boosters, bounce pads), then words, graffiti and a player's own pictures, then a map from nothing.

## Maps of one's own: 0.53.0 (15 December 2026)

Moved up the list because Shay asked (10:26): "can u make it so they can start from a blank canvas not editing the
maps we already made". Until now the editor only worked on top of a place.

- **New map** makes an edit of the **blank base** (`world/blank.ts`): a deck twenty metres square at height 0,
  ruled every two metres, one lamp, a start, no way out. It is place number `BLANK` in `main.ts`, after the
  yard, only on the editor's page, made when first asked for; the run, its totals and its boards know nothing
  of it.
- **Whose it is** (`own` on the `Edit`): an id (eight small letters and digits), a name, a look. `cleanEdit`
  refuses the blank base without it, cleans the name (`cleanName`: one line, no `< > & " \``, 32 letters) and
  takes the look only from `LOOKS` (the ten places' keys). The name is shown as text everywhere; the HUD
  strips it once more because that line is written as HTML.
- **The look** is a place's own start look, weather and all (the blank base takes it and the name in `wear`).
  It also decides what a piece with no material of its own is made of.
- **Kept** under `runaway-edit-own-<id>`, even with nothing on it; the list is whatever keys are there (no list
  of its own to fall out of step). Forty at most. An edit of a place is kept as before.
- **In the editor**: the map box lists My maps first; with nothing picked, the right panel is the map's own
  (name, sky, duplicate, delete: asked once). A file that is somebody's own map opens as a new map of yours.
- **Lining up**: the gizmo moves by half metres, turns by fifteen degrees and sizes by quarters unless Ctrl is
  held. (In 0.51.0 and 0.52.0 Ctrl was what snapped; nobody had built with it yet.)
- **Falling**: below the lowest thing built, less fifteen metres, you are put back where play began (the
  places' own rule is ten metres below the route). The mover's own rule still holds everywhere: a drop of more
  than 24 metres from where you last stood puts you back there, and nothing can be played below -90.

**How much room there is.** Up: as far as anyone will build. Down: the cloud is some forty to sixty metres
under the deck, and the mover gives up at -90, so a map is built from the deck upwards and a little below. A
drop of more than 24 metres in one fall cannot be made part of a map yet: that wants a setting on the map
(with the things that do something, next).

**Not done:** a way out, checkpoints and spawns on one's own map (next round); playing an own map from the
menu rather than from the editor; sharing.

## Things that do something: 0.54.0 (15 December 2026)

Shay (08:20 to 08:24): "place spawn points, portals etc, then they should be able to place something that is
where the players go when they go through the portal", "speed jumps, be able to change how fast the speed
boosters make u go, be able to control how high the bounce pads bring u".

- **What there is** (`DOERS` in `game/edit.ts`): start, checkpoint, finish, portal and its exit, booster,
  bounce pad. A start is one to a map (asked for again, it is moved). A portal is added with its exit
  (`addPortal`), each knows the other (`pairOf`), and taking either away takes both; from a file, a portal
  without its exit or an exit without its portal is left out.
- **Settings**, all cleaned and bounded (`LIMITS`): a booster's speed 8 to 45 m/s and lift 0 to 40 m (with a
  lift it is the "speed jump"), a bounce pad's height 1 to 60 m, a checkpoint's name, a portal's colour, a size
  for gates, rings and pads (0.5 to 5), and for the map the longest fall (24 to 500 m).
- **What each does** is `game/edit-play.ts`: rules alone, checked without a page. `main.ts` asks it each step
  while a map is played from the editor and does what it says with the mover's own `launch`, `boost` (which now
  takes a speed) and `teleport`. Nothing of it runs on the run, in a race or in tag.
- **How they look** is `look/edit-things.ts`: plain shapes made in code (a ring and an arrow, a post and a
  flag, a gate with a squared sheet, a ring, pads with arrows).
- **Play** runs from the start (the maker's, or the map's own) against a clock that starts when you move off
  it and stops at a finish; the time is shown and not kept. **Play from here** is untimed, as before.
- **Falls** while a map is played from the editor are the editor's to judge: further below where you last
  stood than the map allows, and you are back at the checkpoint held (or where play began). The mover's own
  rule (back where you last stood) is set aside for that time (`Mover.fallMost`), and put back on leaving.

**Found on the way.** A dashed line (`LineDashedMaterial`) is not drawn at all in this game's scenes; a plain
line is. The line from a portal to its exit is plain. (Not looked into further.)

**Not done:** times kept for one's own maps and a page to play them from (after the things to look at);
moving platforms; a way to say which checkpoint comes after which (any reached is held).

## Words, graffiti and pictures: 0.55.0 (15 December 2026)

Shay (08:24): "being able to add text, change the font, be able to draw grafiti, add png images as plains to put
on walls, floors etc".

- **What there is** (`FLATS` in `game/edit.ts`): `words` and `picture`. Both are flat sheets standing on their
  base (`look/edit-flats.ts`), sized and turned any way as the kit's pieces are (`tilt`), walked through unless
  made solid (then a thin slab in `world/edit-solids.ts`), glowing or lit by the place. Aimed at a wall, the
  editor puts one flat against it (it looks to each side to find which way the wall runs); aimed at a floor, it
  stands there facing you; "Lay it flat" lays it down.
- **Words**: one or two lines, 80 letters at most, cleaned (`cleanText`: no control characters, no `<` or `>`).
  Five fonts (`FONTS`): the game's own Barlow Condensed slanted and upright and Barlow (bundled, OFL), and the
  computer's own typewriter and book faces (nothing fetched). Drawn to a canvas with a thin dark edge, once when
  made or changed, redrawn when its font has loaded.
- **Graffiti**: the editor's pad (`ui/graffiti.ts`): spray, marker, eraser, three sizes, the tattoo studio's inks
  and any colour, undo, clear. Kept as a picture. "Draw on it" opens any picture on the pad again.
- **Pictures**: the maker's own PNG or JPG from a file, scaled down on the way in (`shrink`: 256 pixels on the
  long side, smaller until it fits) and kept as a PNG. The panel says a picture must be the maker's own or free
  to use. Nothing is ever loaded from an address.
- **How a picture is let in** (`cleanImage`): a `data:image/png;base64,` string of nothing but base64, no longer
  than 80 000 characters, whose own first bytes are a PNG's signature and header saying it is 1 to 256 pixels
  each way. Anything else (an SVG, an address, more after the picture) is no picture, and a picture thing
  without a picture is left out. It is only ever given to an `Image` as its source.
- **Size**: a map holds 16 pictures (`PICTURES_MOST`, about 1.3 MB at the very most). When the computer has no
  room left the editor says so and suggests saving to a file or taking a picture out.

**What sharing maps will need first, because of these.** Words and pictures are the first things in a map that
other players will see and that we did not make. Before Community maps go live:
- a size limit on a posted map (in the relay, before it is stored), and the same cleaning on the way in there
  as here: the relay must run `cleanEdit` itself and keep only what it gives back;
- a way for any player to report a map (from its page and from inside it), and a short reason;
- a way for Shay to take a map down at once (and its maker's other maps), and for a taken-down map to go from
  every player's Installed list the next time they open the page;
- pictures are where the risk is (anything can be drawn or brought in): until Shay says how he wants to
  moderate, a posted map could be shown with its pictures hidden until a player chooses to see them, or
  posted maps could hold words but no pictures. This is Shay's call; ask him before anything is public.

**Not done:** stickers placed straight from the pad onto a wall where you click; words that follow a curve.

## My maps: 0.56.0 (15 December 2026, evening)

- **The page**: My maps in the menu's rail, after the Map editor (`ui/mymaps.ts`): every map of one's own on this
  computer, its sky, how much is on it, and the best time on it as it now is (or "No time yet", or "No start and
  finish yet"). Play and Edit on each. A map's name only ever goes onto the page as text.
- **Where it is played**: on the editor's page, `?edit&play=<id>`, with the editor put away (`Editor.only`) and a
  card for the map in its place (Play, Edit, Back to My maps); Esc comes back to the card. Why there and not on
  the run's page: the blank base (`BLANK`) and everything a map of one's own needs (its pieces, its doers, its
  falls, the storage guard that refuses every write but the editor's) already live there and only there, so the
  run's page stays as it was and nothing played from My maps can reach the run's records, boards, challenges or
  totals. The cost is a page load between the menu and a map; it is a few seconds.
- **Times** (`game/mytimes.ts`, checked in `scripts/edit-checks.ts`): kept under `runaway-edit-times` (an editor's
  key, so the guard lets it through), the best on each map, each with a fingerprint of what the map is made of
  (`printOf`: what is on it and its longest fall; not its name or its sky), so a changed map starts fresh. A time
  counts only for a run from the start on a map with a start and a finish, and is cleaned on the way in like
  everything else. A timed run from the editor's own Play counts too: it is the same run. At most 100 maps'
  times; the oldest goes.
- Also: the finish says "Your first time on it", "New best, by 1.2 s" or the best to beat.

**Not done:** a map's own picture on its row (Community maps will need one taken from inside the map: that is
next); sorting by most recently played.


## Community maps, built but not open: 0.57.0 (15 December 2026, evening)

Shay (08:06 and 08:08): a Community maps section where players post their own maps with a name and a picture
taken from inside the map, a download queue and an Installed list. His yes of 08:11 covers changing `relay/` for
posting and downloading maps and nothing else. **It is built and tested, and off for everyone** until he says how
posted maps are to be looked after.

- **The relay** (`relay/maps.mjs`, at `/maps` beside `/coop`): post, list (newest first, twelve at a time), get,
  report, and take off (by its maker only). It is **off unless the relay is started with `RUNAWAY_MAPS=1`**: until
  then it answers `{ t: "off" }` and keeps nothing. It cleans every posted map with the game's own code
  (`relay/maps-clean.mjs`, bundled from `src/game/community.ts` and `game/edit.ts` by `scripts/relay-clean.mjs`;
  `scripts/community-checks.ts` fails if the bundle is not what the sources make). Limits: a map's JSON 320 000
  characters (a websocket frame is 400 KB: so a map with many pictures cannot be posted, and says so), its picture
  a PNG of 192 by 120 at most, twenty maps a maker, ten posts a day from one address. Nobody's key, address or
  maker id is ever sent. On disk in `relay/data/maps/` (not in git): `index.json`, one file per map,
  `reports.json` (what players reported, with the maker's short id), and **`takedown.txt`, which Shay edits**: a
  map's id on a line takes it down, `maker <id>` takes down everything that maker posted; it is read on every
  request, so it works at once.
- **Who is who**: there is no hub account in a game (the hub's account is in `main/`, which is not to be changed),
  so a maker is a key made once on their computer (`runaway-edit-maker`) and sent with what they post; only that
  computer can take its maps off. A maker's name is their Runaway name.
- **The game**: a Community maps page in the menu after My maps (`ui/community.ts`), hidden unless this computer
  has `runaway-community` set to 1: the list with each map's picture, name, maker, size and downloads; Download
  (a queue, one at a time); Installed; Posted by you (with Take it off); Report (four reasons). A download is
  cleaned again on this computer and becomes a map of one's own marked `from` the community and `by` its maker
  (`Own.from`, `Own.by`, written only when there): played from My maps, and never posted again as one's own. The
  editor's Your map panel has Post to Community maps; its picture is the editor's view as it is, without the
  editing lines.
- **Checks**: `scripts/community-checks.ts` (in `npm test`), `test/relay-maps.test.mjs` (off by default; posted,
  cleaned, listed, downloaded, reported once, taken off by its maker only, taken down by `takedown.txt`, the
  limits), `test/runaway-community.mjs` (two hubs: hidden while off; posted from the editor; listed, downloaded,
  played from My maps, reported, not posted again; taken off by its maker).
- **The relay updates itself** from `main` (`server.mjs` checks every half hour when nobody is in a game). Its
  list of files now has `maps.mjs` and `maps-clean.mjs`, and a file it does not have yet counts as newer, so
  Shay's relay picks them up by itself, with maps off. A relay that has not picked them up yet says nothing of
  maps and runs as before.

**Waiting on Shay: how posted maps are looked after.** What each choice would change:
1. *Live at once, players report, Shay takes down*: start the relay with `RUNAWAY_MAPS=1`, ship the game with the
   page shown to everyone. Shay reads `relay/data/maps/reports.json` and adds lines to `takedown.txt`. (Could add:
   a map hidden by itself after three reports from different addresses until Shay looks.)
2. *As 1, but pictures in others' maps hidden until a player chooses to see them*: a "Show pictures" switch on a
   downloaded map, off by default; words still shown.
3. *Nothing live until Shay approves it*: posts wait in a queue; Shay approves by a line in an `approve.txt` beside
   `takedown.txt` (or a page in the game only his computer's key can use).
4. *No pictures in posted maps*: the relay strips pictures (graffiti and files) from a posted map, or refuses it;
   words and everything else stay.

**Not done:** maps in rooms (the host picks a map and the others get a download prompt): after Community maps is
on. Searching and sorting the list; a page of a map's own before downloading.

## Racing your own maps with friends: 0.58.0 (15 December 2026, evening)

- **Where it runs**: on the editor's page, as a map of one's own is played from My maps (`?edit&play=<id>`, the
  editor put away). A room hosted from there races that map; its link is `index.html?edit&join=<code>`, and a
  guest who types the code on the run's page is sent round to it (`Race.onWrongWay`, as the surf page does).
  Why there and not on the run's page: the map's pieces, words, pictures and the things that do something are
  drawn and done by the editor and its host (`Editor`, `EditHost`), which only that page has; the run's page and
  its nine places stay as they were, and nothing raced on an own map can touch the run's bests, boards or
  challenges (the page's storage guard refuses it all).
- **The map goes through the room** (`game/ownrace.ts`, checked by `scripts/ownrace-checks.ts`): the roster names
  it (`RaceRules.own`: the host's map id, name, fingerprint and length, cleaned by `cleanOwnRace`); a guest who does
  not have it as it is asks (`getmap`), and the host sends it to them alone in pieces of 200 000 characters
  (`mappart`; a relay frame is 400 KB), up to 2 million in all. Put together, it is cleaned as a download is
  (`installed`) and kept as a map of the guest's own, made by the host (`Own.from` is the host's map's id, `by`
  the host's name): theirs to play and change afterwards, never to post as theirs. A guest who already has it,
  unchanged, is not sent it again.
- **The race**: the race's own count, clock and standings (game/race.ts); everyone starts on the map's Start, side
  by side; the map's finish ends it for each (`race.finish()`); falls are the map's own rule. Nothing is kept as a
  best on the map. The card on the editor's page (`ui/ownroom.ts`) is the room: who is in it, Start / Race again,
  Copy link, Invite (hub friends online), Leave, and the standings after.
- **Pointer**: a guest's count starts without a click of theirs, so the pointer is asked for and may be refused;
  the count goes on, and a click on the game takes it (`askLock` never throws).
- **Checks**: `scripts/ownrace-checks.ts`; `test/runaway-ownrace.mjs` (two hubs: the card offers a room; the guest
  types the code on the run's page and is sent round; the map comes through the room and is theirs, made by the
  host; both counted in at its start; both through; the same standings; no best kept). `runaway-race` and
  `runaway-tag` are unchanged.

**Next:** tag on an own map (a room's own map with Tag: who is it, on the map, from its start); a room picking a
Community map (once Community maps is on).

## Safe swings, and the rope in your hands: 0.59.0 (15 December 2026, night)

Shay (20:36): "me and my friends keep accidentally clicking space bar and it jumps off the swing too early and we
just fall to our death ... it would be really cool if we could actually see the swings and its like we are grabbing
the rope".

- **Safe to press jump** (`Mover.onSwing`, `SWING.grace` and `SWING.early` in `movement/tuning.ts`): jump no longer
  lets go of a hanging line at any moment. A press in the first 0.35 s after catching it, or before you are about
  17 degrees (0.3 rad) past the bottom and on the way up, is let pass, and you swing on; past that, a press lets
  go there, sooner than the line would by itself. The line's own release is as it was. A first try that remembered
  an early press and let go at the first safe moment still dropped short of the far roof: it was not kept.
  `scripts/movement-checks.ts` rides a swing four ways (by itself; jump as you catch it; jump before the bottom;
  jump past the bottom going up) and the first three land on the far roof.
- **The rope in your hands**: a swing is a hold of your own body's (`Mover.grip` kind `rope`, `RunnerFigure.hands`):
  both hands close round the line, one above the other, a little ahead of and above your eyes
  (`Mover.ropeHold`, `SWING.holdDown` and `SWING.holdAhead`), so you see your arms up and the line running from
  your hands to its hook (look/ropes.ts draws it into the hold). The line's lit ring is put away while you hold
  it (it was right in front of your eyes). Only with a made runner (the body): the light figure has no hands.
- The hints and How to play say how Space works on a line now.
- Also: a guest in a room on someone's own map saw "Editor" on the HUD; it says My maps now.

## Moving platforms: 0.60.0 (15 December 2026, night)

- **What**: any of the kit's pieces can move (`Added.go`, `rate`, `wait` in `game/edit.ts`; written only when it
  moves, and its pace and wait only when not the plain 3 m/s and 1 s). It goes from where it is put to `go` away
  (up to 200 m any way: across, up and down, or both) and back, waiting at each end. Where it is is a plain function
  of time (`moverAt` in `game/edit-play.ts`): from when play began, or from a race's GO in a room, so everyone sees
  it in the same place.
- **Standing on it**: the player's collision is the map plus each moving piece's own small collision world, built
  once with the piece at its own origin and set where the piece is before each step (`world/worlds.ts`, `Worlds`:
  queries shifted into the piece's frame and back; nothing is rebuilt while playing). Standing on one carries you
  by as far as it moved that step. A piece that moves is not part of the map's still collision (`solidsOf`) but
  of `moversOf`.
- **The editor**: "Moves" on a piece's panel; where it goes (across, up, along), its speed and its wait; its far end
  is outlined, with a line to it, while editing; it is drawn where it is while playing and put back after.
- **Checks**: `scripts/edit-checks.ts` (cleaning, bounds, older edits to the letter, positions over time, and a
  runner standing on a moving floor carried to its far end by the game's own movement code); `test/runaway-edit.mjs`
  sets a floor moving from the panel and rides it.
- **Cost**: one more small collision world per moving piece, asked only within its box (the BVH's bounds), so a
  map with a few is a few more box tests a step; counted, not timed (the test machine draws in software).

**Not done:** a platform that turns; a ghost of it moving while editing; tag on an own map (next).

## Tag on your own maps: 0.61.0 (16 December 2026, small hours)

- In a room on a map of one's own (the card, `ui/ownroom.ts`), the host picks **Race** or **Tag** and, for tag, a
  round of 2, 3 or 5 minutes (`ROUNDS`). Tag is game/tag.ts's own: everyone starts on the map's Start side by side,
  the one who is it is held there for the head start, a touch passes it, the round ends on its time (or when the
  host ends it), and the least time as it wins. The map's finish ends nothing in tag. Falls go back to the map's
  checkpoints as in the editor's play.
- `Race.setRules` and `start` on the editor's page keep `tag` and `round` (they were forced to a race); `main.ts`
  holds the one who is it at the map's start (`editStart`), not the blank base's, and keeps nothing of a round on
  the editor's page (no round of the day: the page keeps nothing but edits).
- The card shows who is it during the round and each one's time as it after; "End it now" for the host.
- `test/runaway-ownrace.mjs` plays a round after the race: both agree who is it, a touch passes it, the host ends
  it, both see the same result. It no longer expects the host to finish the race first (on the test machine the
  guest's finish was heard first once); it checks both finished and agree.

**Next:** more for the editor and for players (Shay's "packed with features"): pieces that spin or fall, kill
zones, things to collect that a map counts, a ghost of your best run on your own maps.

**Found on the way:** a top speed reached in a race was told to the day's challenges (everything else in a race is
kept from them); it showed only on a day whose dice had a speed challenge (`test/runaway-surf-race.mjs` on 16 December). Fixed: `!racing`.

## Lava and lasers: 0.62.0 (16 December 2026, small hours)

- A kit piece can be **deadly** (`Added.deadly`, kept only as true and only on a piece: an older edit reads back to
  the letter). The editor's panel has a "Deadly" box; ticked, a piece with no material of its own is made
  lava (`glow-pink` tinted orange, `LAVA` in `ui/editor.ts`: plain `glow-red` went white under the bloom) (any material can be chosen after).
- What touching is: `touches` in `game/edit-play.ts`, rules alone: the player as three points up the body
  (`PLAY.body`) as wide as the mover (`PLAY.wide`), in the piece's own frame (its turn, then its tilt, as
  `frameOf` draws it). A block, floor and wall are their box, a pillar is round, a ramp the wedge it is, a plane a
  sheet. Standing on one counts. A deadly piece that moves is touched where `moverAt` has it (the race's clock in
  a room, as the movers). `scripts/edit-checks.ts` holds it to three's own turning at 4000 points.
- Played from the editor (and in a room on one's own map), touching one puts you back at the checkpoint held, as a
  long fall does, with a red flash. Solid or not as the maker chose: a solid lava floor, a laser one runs into.
- `test/runaway-edit.mjs` makes a floor deadly and plays: beside it nothing happens, on it you are back at the start.

**Next:** pieces that spin; things to collect that a map counts; a ghost of your best run on your own maps.

## Spinning pieces: 0.63.0 (16 December 2026, small hours)

- A kit piece can spin (`Added.spin`, degrees a second, -360 to 360, less than one is none; kept only when set):
  about the upright through its foot, at the same angle for everyone at the same time (`spinAt` in
  `game/edit-play.ts`, the race's clock in a room, as `moverAt`). It can move as well, and be deadly as well.
- A spinning piece is a mover (`moversOf`), never part of `solidsOf`. `world/worlds.ts` turns a part by its `yaw`
  about `at` (`intoPart`, `outOfPart`): rays, pushes and fits are put into its frame and their answers back out.
  Stood on, you are carried round with it and turned as it turns (`main.ts`: where your feet were on it, then
  where that is now). A deadly piece that spins is touched where it has turned to (`touches(..., spun)`); one that
  is not solid is shown turning by the deadly step (it is not among the movers).
- Found on the way: Copy (Ctrl D) did not copy a piece's deadly; it copies deadly and spin now. And a deadly piece
  that moves but is not solid (a laser) was deadly where it went but drawn where it was put; it is drawn moving now.
- `scripts/edit-checks.ts`: the world turned a quarter (three's own sense), a runner carried round a quarter in a
  second, a spinning deadly bar touched where it has turned. `test/runaway-edit.mjs` spins a floor and rides it.

**Next:** things to collect that a map counts; a ghost of your best run on your own maps.

## Your ghost on your own maps: 0.64.0 (16 December 2026, early morning)

- A run of a map of one's own from its start, against the clock (the editor's Play from the start, or My maps), is
  written down as a run on the course is (`Recorder`). A new best keeps its tape beside the map
  (`runaway-edit-ghost-<id>`, under the editor page's own keys) with the map's fingerprint (`printOf`), and the next
  such run has that ghost running beside you (`look/ghost.ts`'s `sample`, the same ghost as the course's; the
  Ghost setting turns it off). A changed map has no ghost until a new best is set, as its times start fresh.
- `game/ownghost.ts` is the rules alone: what is read back must be a tape of numbers and nothing more, no bigger
  than `GHOST_MOST` (about ten minutes of running); a run longer than that is not kept. Deleting the map (the
  editor) or uninstalling it (Community maps) takes its ghost too. Not in a room: a race is the room's.
- `scripts/edit-checks.ts` checks the keeping and the cleaning; `test/runaway-edit.mjs` runs a map from My maps,
  finds the ghost kept with the same time, and runs again with it.

**Next:** things to collect that a map counts; editor multi-select.

## Community maps open, and a menu that scrolls: 0.65.0 (16 December 2026, early morning)

- **Shay chose (04:41): "1"**: live at once, players report, he takes down. So: the relay's maps are on unless it
  is started with `RUNAWAY_MAPS=0` (his relay updates itself from `main` and needs nothing set), and the game's
  Community maps page is shown to everyone (a computer with `runaway-community` set to 0 has none).
- The "could add" of choice 1 is in: a map reported by three different addresses is hidden by itself (not listed,
  not downloaded; its maker sees it as down) until Shay looks. **For Shay**: reports are in
  `relay/data/maps/reports.json`; in `relay/data/maps/takedown.txt` a map's id on a line takes it down,
  `maker <id>` takes down everything that maker posted, and `keep <id>` brings back a map hidden by reports.
- `test/relay-maps.test.mjs`: off only when told; three reports from different addresses hide a map (one address
  twice counts once), `keep` brings it back. `test/runaway-community.mjs`: in the menu with nothing set; set to 0,
  not.
- Shay (05:13), with a picture of the menu cut off below Settings: **the menu's rail scrolls** when it is longer
  than the window (`.rail` keeps to its row of the menu's grid, `max-height: 100%`, a thin red scrollbar).

**Not done:** maps in rooms from Community maps (the host picks a downloaded map: it already works for one's own,
and a download is one's own); search and sort.

## Collect them all: 0.66.0 (16 December 2026, morning)

- A map of one's own can want every diamond before its finish lets a player through (`Edit.all`, written only
  when set; "Every diamond before the finish" under Your map in the editor). Short of them, the finish says how
  many you have and lets you through to nothing (`main.ts`, solo and in a race on the map; tag has no finish).
  A timed finish says how many diamonds you got on any map that has some.
- The fingerprint of a map (`printOf`) takes `all` in only when it is set: a map that wants every diamond is timed
  apart from the same map without it, and every map made before keeps its times and its ghost.
- Found on the way: "Hold R" to run a map of one's own again did not put its diamonds back. It does now.
- `scripts/edit-checks.ts`; `test/runaway-edit.mjs` sets a map to want its one diamond, is turned away at the
  finish without it, and goes through with it.

**Next:** editor multi-select; search and sort on Community maps.

## Finding Community maps: 0.67.0 (16 December 2026, morning)

- The Community maps page has a search box and an order: Newest or Most downloaded. What is typed is cleaned
  (`cleanQuery` in `game/community.ts`: lower case, letters and numbers, 32 at most); a map is found when every
  word is in its name or its maker's (`matches`); `sortMaps` puts them in order. The relay runs the same rules
  (bundled into `relay/maps-clean.mjs`), asked with `q` and `sort` on `list`; a relay from before answers with all
  of them, newest first. One's own posted maps are always all of them.
- The search waits a moment after typing, and goes at once on Enter. The bar is made once, so typing keeps its place
  while the list is drawn again.
- `scripts/community-checks.ts`, `test/relay-maps.test.mjs` (found by name, by maker, nothing, most downloaded),
  `test/runaway-community.mjs` (searched on the second hub).

- Found on the way: the front page's news had grown to seventeen lines and covered the middle of the menu. It is
  the newest four again (and the page shows no more than four, whatever the list holds).

**Next:** editor multi-select; a page of a map's own before downloading.

## Repeat: 0.68.0 (16 December 2026, morning)

- In the editor, a piece (or any thing added but a start, a portal or an exit) has **Repeat**: how many copies (up
  to 50), how far on each one is (across, up, along; up to 50 metres) and how much more each is turned. A flight of
  steps, a row of platforms, a fan of walls, a spiral: one click, and one Undo takes them all away. A copy is the
  thing as it is (material, tint, deadly, moving, spinning). `repeat` in `game/edit.ts` (rules alone; as many as
  there is room for; turns kept within one round).
- `scripts/edit-checks.ts`; `test/runaway-edit.mjs` makes six steps from a block and undoes them.

**Next:** select several things at once; a page of a Community map's own before downloading.

## Pick several: 0.69.0 (16 December 2026, morning)

- In the editor, Shift-click adds a thing to what is picked (or takes it out). The first keeps the arrows; the rest
  are shown by their boxes (`Editor.also`, `alsoBoxes`). With more than one picked the panel says how many and has
  Move by (metres across, up, along: all of them, one step to undo), Copy all (Ctrl D; a metre over, and the copies
  become what is picked; a start, a portal and an exit stay behind) and Delete all (Del; one step). A plain click
  is one thing again.
- `test/runaway-edit.mjs` picks three, moves them two metres up, copies them, deletes the copies and undoes it.

**Next:** dragging several with the arrows; a page of a Community map's own before downloading.

## Undertow: 0.70.0 (16 December 2026, late morning)

- A sixth surf map (`layUndertow` in `world/surf/maps.ts`), on The Deep's look (blue fog, still air): Under, The
  dive, The swell (ramps that rise and fall in turn, each rise given a `go` as fast as a rider comes to it), The long
  bend, The pull (two kickers and their rings), Back round, The last dive. Added at the end of `SURF_BUILDERS`,
  `SURF_MAPS` and `SURF_PAR`, so the others' ramps, bests and boards are as they were (`SURF_LAYOUT` stays 1).
- `scripts/surf-checks.ts`: the bot rides it in 51.5 s through both rings without a fall, and from every ramp; par
  57 s. Its card picture (`public/menu/places/undertow.jpg`) is taken from a ride, as the others' were.
- `test/runaway-surf.mjs` expects six maps.

**Next:** dragging several with the arrows in the editor; a page of a Community map's own before downloading.

## More titles: 0.71.0 (16 December 2026, midday)

- Eight more titles (`game/titles.ts`), each a count of something the game already keeps: Wave Rider (a medal on
  six surf maps), Crest (gold or better on four), Marathon (the whole run 25 times), Treasure Hunter (10,000
  diamonds), Long Haul (100 km), Rift Walker (500 rifts), Guard Breaker (250 guards), Party Starter (10 wins in races
  or tag). Plain words of our own, as every title.
- **Found on the way**: Ramp Rider was "a medal on every surf map", so 0.70.0's sixth map took it from whoever held
  it. It is "a medal on five surf maps" now (as it was when there were five), and every surf title is a count, so a
  new map never takes one away again.
- `scripts/title-checks.ts` checks each at its count and one short of it.

## A page for every Community map: 0.72.0 (16 December 2026, afternoon)

- In Community maps, a map's picture or name opens its own page: the picture large, its name and maker, when it
  was posted, its size and downloads, and what is on it (pieces, and how many move, spin or are deadly; a start and
  a finish or not; checkpoints, diamonds and whether all are needed; portals, boosters, bounce pads; signs and
  pictures). Download or Play from there; Back to the list.
- The relay answers `info` (relay/maps.mjs; the yes of 15 December covers maps) with the map's listing and
  `mapStats` of the map as it keeps it; looking is not a download. `mapStats` and `cleanStats` are in
  `game/community.ts` (rules alone; bundled into relay/maps-clean.mjs). Everything shown is text.
- `scripts/community-checks.ts`, `test/relay-maps.test.mjs` (a page, not a download, none for a map there is not),
  `test/runaway-community.mjs` (the page opened on the second hub before downloading).

**Next:** maps in rooms from Community maps; dragging several with the arrows in the editor.

## Surf momentum, and no roll on landing: 0.73.0 (16 December 2026, afternoon)

- Shay (15:54): surfing should feel more like the old surf games, building momentum; and the roll on a hard landing
  was too much (they lost their sense of direction).
- **Air-strafing on surf maps** (`Mover.steer`, only with `Mover.surfing`): in the air, steering across your way
  adds speed along the way you steer while your speed that way is under `SURF.airCap` (1.2 m/s): strafe and turn
  the mouse together and you gain; straight on, nothing. Never past the map's top (`SURF_TOP`, now 56).
- **Speed you build carries**: on a surf map's ramps the drag is as it was up to `SURF.knee` (40 m/s, the ramps'
  own speeds) and far lighter above (`dragHigh`), so the maps' bot times, pars and boards are unchanged
  (`SURF_LAYOUT` stays 1) and a player who strafes well goes faster.
- **The landing roll** keeps the body's roll but no longer turns the view over (`camera.ts`): it dips and comes up.
- `scripts/surf-checks.ts`: every map ridden as before; strafing and turning builds speed, straight on does not,
  never past the top.

**Next (Shay, 15:57):** a party lobby across every mode (waiting on his yes to a relay change); building a map
together and posting it as a group map.

## The party stays together: 0.74.0 (16 December 2026, afternoon)

- Shay (15:54 and 15:57): after a game, changing mode meant closing the game and inviting again; he wants a party
  that stays together across everything (and a whole lobby redesign, next). His **yes of 16 December 2026, 16:00**
  covers changing the relay so a party's room stays open while its host's page moves between ways of playing.
- **The relay** (`relay/server.mjs`, `joinInk`): a host that makes its room with a `hostkey` may leave and take the
  same room back with the same code and key within 20 s (`PARTY_GRACE`); the guests stay in it meanwhile, are told
  `peer joined id 0 back` when it returns, and the host is told who is there. A host that leaves for good says
  `{"t":"bye"}` and the room closes at once. A room made without a key (Dead Ink's) is as it was.
  `test/relay-party.test.mjs` (in the hub's `npm test`).
- **The game**: `Race.open` makes a room with a key; `Race.moveParty` keeps the code and key in this tab's
  sessionStorage (`runaway-party`, 15 s) and moves the page; `Race.takeBack` on the other page (`?party=1`) takes
  the room back. The guests follow by themselves (the room says it is now surf: `onWrongWay`) and say hello again.
  The host's room card has **Mode**: the run (race or tag) or Surf.
- `test/runaway-race.mjs`: after a race, the host picks Surf and both end up on the surf page in the same room.

**Next:** the lobby itself (runners on pads, mode cards, ready up); own maps as a mode of the party; building a map
together.

## The lobby: 0.75.0 (16 December 2026)

Shay asked for a whole lobby and main menu redesign (15:57, "like Fortnite, Call of Duty etc. but fit to the game").
Done: five tabs along the top, each with its pages; the Play tab is the lobby (`ui/racePage.ts`, `look/lobbyStage.ts`):
the party on pads, a mode card with mode cards to pick from (the run, surf, My maps alone; race, tag, surf race and
your own map with friends), one big button (Play, Start, Ready up), the party panel, and everyone back in the lobby
after a game. Changing mode moves the party with `Race.moveParty`; a page opened with `?host=<game>` hosts a room
for it, and `?party=1&game=<game>` takes one back. Not yet: building a map together and posting it as a group map.

## Cases and the skyline: 0.76.0 (16 December 2026)

Cases (Shay, 18:48): earned only, one to start and one a level (`game/cases.ts`, `ui/cases.ts`); a case gives a
thing not yet earned, owned for good through `Earned.own`. The lobby's backdrop is Shay's skyline
(`public/menu/lobby.jpg`, his own picture), moving: drift, fog, searchlight, camera sway.

## Knives and boosts: 0.78.0 (16 December 2026)

Shay's three knives (his makers' permission) are `game/knives.ts`, held on the arms' `Navaja` bone by
`Viewmodel.setKnife`; their moves are made in code (`moveKnife`). Camo and finish are still the butterfly's only.
Boosts are `game/boosts.ts`, won from cases (`BOOST_SHARE`), injected with BURNER's syringe arms (`Viewmodel.inject`)
and done in `main.ts` (search "Boosts"). Next: camos on the new knives; the others seeing your knife.

## Shay's list for the night (16 December 2026, 19:33): work through in rounds, one at a time

1. Done (0.80.0: machete-sized kukri, camos and finishes on all, fit checked in pictures). The new knives with everything: perfect moves, the right size (the kukri is a machete: bigger), a true fit in
   the hand; camos and finishes on them too.
2. Done (0.82.0: Double Diamonds, Glider, Air Walker, Bullet Time, Blink). More boosts (cool power-ups), each one doing something you feel.
3. Done (0.81.0: six special skins in look/specials.ts, drawn in code, with moving light). Knife skins that really look different (not only recoloured): new finishes/patterns.
4. Done (0.83.0: a tower-top stage under the pads, lit rims, a grid and a pool of light). The main menu modern and amazing: the pads should not look like they float in the sky (a stage under them).
5. Done (0.78.0): the menu jittered when the mouse went over the Runner tab's pages (hover widened the buttons).
6. Done (0.79.0). The Deep: a building stands on a ramp and you run through it; it should not be there.
7. Done (0.84.0: The Crossing, places.ts `layCrossing`, three ways by `Path.branch`). A tenth place, very different: huge, three ways to the end, turns, climbing, big jumps, wall runs; a crazy ride.

## The Crossing: 0.84.0 (16 December 2026)

The tenth place, the run's finale (Shay's friend's idea): `layCrossing` in `world/course/places.ts`. A roof as wide
as three ways splits into lanes laid by `Path.branch` (left wall runs, middle big jumps, right ledges and a cable),
which meet on one wide roof; the course checks ride all three. The run's layout is 17, but the nine places that were
there keep their boards and best times (`placeLayout` in `game/board.ts`, and the kept legs in `main.ts`). Jooka
still takes gold on nine places.

## More room to recover from a fall: 0.90.1 (18 December 2026)

A friend sliding down a ramp on The Crossing was put back as if fallen. `Mover.fallMost` is 36 m (was 24), and
sliding, or skimming down a slope too steep to stand on (air, falling, something solid within 2.6 m below), now
holds you up like a wall run or a surf ramp: the fall is counted from where you leave the slope.

## Knives held as the butterfly is, more camos and boosts: 0.91.0

Shay (18 December 2026): the knives were still not sitting in the hand; "get it exactly like the butterfly knife". Done:
the butterfly's handles (bones `Mango1`, `Mango2`) and blade are measured at rest once the arms are up
(`measureButterfly` in `look/viewmodel.ts`: the handles' middle and line, the blade's width), each fixed blade's
`hilt` is laid on that line (middle on middle, blade out of the same end, wide the same way), and `followKnife`
moves it with the two handles' middle every frame. `seat` is a nudge from there (zero would do now); `turn` is no
longer used while the handles are followed. 30 more camos (`MORE2` in `scripts/make-camos.py`) and six boosts
(Dash, Triple Diamonds, Rocket Jump, Moon Gravity, Flow State, Diamond Storm; done in `main.ts` with the others).
