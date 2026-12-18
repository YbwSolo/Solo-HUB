# The pose kit

Shay poses the artist's hands and the machine in Blender; the game uses that pose.

1. The game makes the kit: open `?play=session` (any design), put the machine in hand, then run
   `window.__kit()` in the page: it returns the artist as he sits (rig, body, clothes), the machine on the right
   hand bone and the client's forearm as a tube, as a .glb (base64). Strip the three.js custom attributes
   (`_FACEUVW`, `_HIDDEN`, `_GLOVEW`) and the morph targets before Blender reads it (its importer refuses them).
2. `build_kit.py` (in Blender, in the background: `blender -b --python build_kit.py -- <folder>`) imports
   `pose_kit.glb` from that folder with the bind pose as rest, keeps the starting pose for "Fingers back to how
   they came", puts `tattoo_pose_tool.py` in the file as a text block that registers itself, and saves
   `TattooPoseKit.blend` there.
3. In `TattooPoseKit.blend`, the sidebar's Tattoo tab: pose fingers and hands in Pose Mode, move or turn the
   object `Machine` (it rides on the right hand bone), press "Export to game". It writes `grip_pose.json` next
   to the file: for each hand and finger bone its turn from rest in the body's own space (Y up) and where it is,
   and where the machine is.
4. Copy that file to `public/assets/poses/grip_pose.json`. The session reads it (`look/posefile.ts`): each
   finger's own turn, and where the hand sits round the machine; the arm is then brought to that hand.
   Without the file the session falls back to the procedural grip.
