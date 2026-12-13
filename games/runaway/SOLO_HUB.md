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
