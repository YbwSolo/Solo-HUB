/**
 * Every number the movement's feel depends on, in metres, seconds and radians. Tuning the game means changing
 * these, not the code: the checks (scripts/movement-checks.ts) say whether the course is still runnable.
 */
export const BODY = {
  radius: 0.34,
  stand: 1.8,
  low: 1.0,
  eyeStand: 1.64,
  eyeLow: 0.86,
}

export const RUN = {
  /** Top running speed, reached from a standstill in about a second, quickest at first. */
  top: 8.2,
  /** Acceleration below `easy`, and from `easy` up to `top`. */
  accelLow: 22, accelHigh: 9, easy: 5.0,
  /** Slowing with no input, and with input pointing the other way. */
  stop: 16, brake: 28,
  /** Above top speed (from a slide, a fall, a wall jump) speed bleeds away slowly: momentum. */
  overDrag: 2.2,
  /** How fast a run turns towards where you steer at speed (radians a second); slower the faster you go. */
  turn: 9, turnAtSpeed: 4.5,
  /** Small steps (kerbs, stairs) are walked up without a jump. */
  step: 0.42,
}

export const JUMP = {
  speed: 6.3,
  /** Running jumps carry you further: a little extra along the run above this speed. */
  longFrom: 6.5, longBoost: 0.9,
  /** Gravity going up with jump held, going up without it (a short hop), and coming down. */
  gravityUp: 19, gravityCut: 34, gravityDown: 26,
  fallMax: 34,
  /** Jump a moment after running off an edge, or press it a moment before landing: both count. */
  coyote: 0.13, buffer: 0.15,
}

export const AIR = {
  accel: 11,
  /** Air steering never takes you above whichever is bigger: this, or how fast you were already going. */
  cap: 6.5,
}

export const SLIDE = {
  minSpeed: 4.2,
  boost: 2.2,
  boostCooldown: 0.9,
  friction: 2.4,
  /** Downhill pulls you along: this share of gravity along the slope. */
  slopePull: 0.8,
  endSpeed: 2.6,
  minTime: 0.3,
  steer: 1.6,
  maxSpeed: 15,
  /** Jumping out of a slide: a touch lower than a normal jump, keeps the speed. */
  jumpScale: 0.92,
  /** Landing with slide held turns the fall into speed: this much, plus the boost. */
  diveCarry: 0.25,
}

export const WALL = {
  /** A wall-run needs this much speed along the wall, a wall within `reach` to one side, and forward held. */
  minSpeed: 4.6,
  reach: 0.75,
  runSpeed: 8.6,
  /** Upward kick on starting a run, and the light gravity while on the wall. */
  lift: 2.6, gravity: 7.5, sinkMax: 3.5,
  duration: 1.9,
  /** Off the wall: away, up, and along. */
  jumpOut: 5.2, jumpUp: 6.4, jumpAlong: 0.92,
  /** Where you look turns a wall jump by up to this much. */
  aimTurn: 0.75,
  /** The same wall again only after this long (or after touching the ground). */
  sameWallAfter: 0.45,
  /** Running straight at a wall runs you up it: this fast, for this long. */
  climbSpeed: 6.4, climbTime: 0.5, climbGravity: 9,
  /** A wall right in front: looking within this of straight at it. */
  facing: 0.82,
}

export const LEDGE = {
  /** Vaulted (on the run, without stopping): obstacle tops this high above your feet, this deep at most. */
  vaultLow: 0.45, vaultHigh: 1.3, vaultDepth: 1.8, vaultMinSpeed: 3.2,
  /** Mantled (climbed onto): tops up to this high. Higher, up to `grab`, you catch the ledge and hang. */
  mantleHigh: 1.75, grab: 2.45,
  /** Time to vault, and to mantle per metre climbed (plus a little). */
  vaultTime: 0.34, mantleBase: 0.22, mantlePerMetre: 0.16,
  /** How far ahead the probes look for a wall to vault or climb. */
  probe: 0.95,
}

export const LAND = {
  /** Landing this hard without slide held costs speed (and shakes the camera a little more). */
  hard: 13.5,
  keep: 0.7,
}

export const KILL_Y = -40
