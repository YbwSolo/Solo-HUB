# The people

How the bodies, hair, brows and clothes in `public/assets/h-*.glb` and `public/assets/people/` are made.

1. `build_humans.py` runs in Blender (5.1, with MPFB 2 and the MakeHuman system assets pack installed), in the
   background: `blender -b --python build_humans.py`. For each body it makes the human (with the joint helpers,
   so the rig is fitted to the body), adds the Mixamo-named rig, eyes, lashes, teeth and skin, makes the face
   controls as shape keys (each control is two keys, `name-` and `name+`, plus `x-blink`, `x-smile`, `x-wince`,
   `x-talk`), fits every hair, brow and outfit with the same keys, and exports one glb per piece.
2. `prep.mjs` (gltf-transform) joins the body's material slots into one, sets cut-out hair and opaque skin, and
   paints printed marks out of three tees and a pair of jeans (`inpaint.py`).
3. `opt.mjs` compresses with meshopt but keeps positions in metres (the game measures bones against vertices).
   `batch.sh` does 2 and 3 for every piece.
