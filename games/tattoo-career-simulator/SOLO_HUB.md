# Tattoo Career Simulator in Solo Hub

Our own game. Its source is `mods/tattoo/` (three.js, Vite); `mods/tattoo/solo-build.sh` builds it into this
folder. `mods/tattoo/ROADMAP.md` says what it is to become and what is done.

Not on `main` yet: it is built on the `tattoo` branch. Before it goes to everyone, Shay is to confirm three things
are his to ship: the tattoo machine model (its mesh is named "VictorPortugal_Arte"), the chairs and side table
(their mesh and material names look like GTA's tattoo props), and the ink bottle, pump bottle and cream jar
(they look like stock mockups).

Third-party pieces: bodies, eyes, teeth, hair, brows, clothes, shoes and skin textures from MakeHuman's system
assets through MPFB 2 (CC0, `assets/people/CREDITS.txt`; the MakeHuman logo printed on three tees and a word on a
pair of jeans were painted out); plants and seating in the shop from BlenderKit and Poly Haven (listed in the shop
file's `CREDITS_tattoo_shop` text); fonts Bebas Neue, Inter and Caveat (OFL).

- 0.1.0: the first build. A night-time intro over the street, a 3D menu on a table in the shop, a character
  creator (MakeHuman's own face controls, a brush that moulds the face, hair, brows, painted beards, fitted
  outfits), career days with walk-in clients, the full ritual on the client's arm (gloves, a fresh needle, wrap
  the machine, clean the skin, place, spray and peel the stencil, line, shade, wipe, cream and wrap, sharps,
  wipe the station), tips and reputation, a laptop shop for machines and upgrades, letters, a portfolio of
  Polaroids, and the risk of passing on an illness with a used needle.
- 0.1.1: the machine is held in a proper pen grip, back up the barrel with the fingers wrapped under, so the needle and the lines stay in view.
- 0.1.2: the mouse reaches the game again in a session (the screen's overlay was catching it); dipping takes the machine over to the cap and the needle into the ink; looking at the tray stays put until you move to the left edge or finish a dip.
- 0.1.3: the transfer paper peels off in 3D, rolling up from the corner and back over itself with the stencil showing through.
- 0.1.4: the machine sits in a real pen grip (hand posed first, the machine placed in its pinch); the free hand rests on the forearm beside the work, not on the client's hand; gloves are pulled on, hand by hand; forearms take part of a hand's turn so wrists no longer wring; skin under clothes is only hidden where cloth is right over it, so a pushed-up sleeve leaves no holes.
- 0.1.5: our own rotary pen machine in place of the old model; the machine hand posed on a bench page (?lab=grip) to the references, the fingers set first and the machine laid in under the index finger and across the web, leaning back towards you; the free hand flat beside the needle, fingers spread, stretching the skin.
- 0.1.6: matte nitrile gloves that stop just past the wrist; the machine arm's elbow is placed so the forearm runs straight into the hand (the wrist no longer bends hard); the view sits a little further back over the work.
- 0.1.7: the free hand lies across the top of the forearm beside the needle (found on the skin each frame), palm down, fingers spread over the far side, forearm running straight into it; the machine sits lower in the grip hand, the fingers on its grip.
- 0.1.8: the machine turned in the grip hand so its body runs out over the web of the thumb, clear of the hand (checked: no skin of the hand inside the motor).
- 0.1.9: the machine turned back a little and drawn into the hand, so it sits in the curl of the fingers with no gap (still clear of the hand).
- 0.1.10: the grip hand's fingers re-solved for where the machine now sits: thumb, index and middle each bent until they rest on the grip, ring and little finger tucked.
- 0.1.11: the hands put back as they were in 0.1.6 (Shay's pick), to be adjusted by hand from here.
- 0.1.12: the hands can be posed in Blender: the game reads assets/poses/grip_pose.json, made with TattooPoseKit.blend's "Export to game" (scripts/posekit). The pose shipped is 0.1.6's, round-tripped through the kit.
- 0.1.13: Shay's own hand pose from TattooPoseKit.blend: the machine hand's grip and both hands' fingers.
- 0.1.14: Shay's second pose; the game now also takes from it the machine's angle and where the stretching hand sits from the needle (both turned with the artist).
- 0.1.15: the machine as Shay moved it in the kit (he moved its pieces rather than the Machine object; the kit now finds that move from the pieces themselves).
