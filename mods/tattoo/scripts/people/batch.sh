#!/bin/bash
# prep every MPFB export not yet in the game's people folder
cd /tmp/tcs
OUT=/home/claude/solo-hub/mods/tattoo/public/assets/people
for f in /mnt/user-data/uploads/SoloHubParkour/tattoo/mpfb/*-*-*.glb; do
  b=$(basename $f); [ -f $OUT/$b ] && [ $OUT/$b -nt $f ] && continue
  node prep.mjs $f /tmp/tcs/p-$b >/dev/null 2>&1 && node opt.mjs /tmp/tcs/p-$b $OUT/$b 1024 >/dev/null 2>&1 && echo "$b $(stat -c%s $OUT/$b)"
  rm -f /tmp/tcs/p-$b
done
