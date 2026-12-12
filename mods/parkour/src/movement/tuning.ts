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
  /** An easy jog by default; Shift is a full sprint. Each is reached quickly, quickest at first. */
  top: 6.0,
  sprint: 9.4,
  /** Acceleration below `easy`, and from `easy` up to `top`. */
  accelLow: 20, accelHigh: 8, easy: 4.5,
  /** Slowing with no input, and with input pointing the other way. */
  stop: 16, brake: 28,
  /** Above top speed (from a slide, a fall, a wall jump) speed bleeds away slowly: momentum. */
  overDrag: 2.2,
  /** How fast a run turns towards where you steer at speed (radians a second); slower the faster you go. */
  turn: 10, turnAtSpeed: 5.5,
  /** Small steps (kerbs, stairs) are walked up without a jump. */
  step: 0.42,
}

export const JUMP = {
  speed: 6.3,
  /** Running jumps carry you further: a little extra along the run above this speed. */
  longFrom: 7.5, longBoost: 0.8,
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
  minSpeed: 4.2,
  reach: 0.8,
  runSpeed: 8.8,
  /** How quickly the run swings round onto the wall (a rate, not a snap), and how far off the wall you hold. */
  ease: 9, gap: 0.08,
  /** Upward kick on starting a run, and the light gravity while on the wall. */
  lift: 2.4, gravity: 6.0, sinkMax: 3.0,
  duration: 2.3,
  /** Off the wall: away, up, and along. */
  jumpOut: 5.2, jumpUp: 6.4, jumpAlong: 0.92,
  /** Where you look turns a wall jump by up to this much. */
  aimTurn: 0.75,
  /** The same wall again only after this long (or after touching the ground). */
  sameWallAfter: 0.45,
  /** Jump just after leaving a wall and it still counts as a wall jump. */
  grace: 0.18,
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
  /** Quickest vault; mantles take a base time plus a little per metre climbed. Quick: they are part of a run. */
  vaultTime: 0.2, mantleBase: 0.13, mantlePerMetre: 0.09,
  /** A waist-high block too deep to vault over: a run carries you up onto it (no jump needed) up to this high. */
  climbOn: 1.3,
  /** Moves start this far from the obstacle, plus a little more the faster you go, so you never bump it first. */
  reach: 0.35, reachPerSpeed: 0.07,
  /** How far ahead the probes look for a wall to vault or climb. */
  probe: 0.95,
}

export const LAND = {
  /** Landing this hard without slide held costs speed (and shakes the camera a little more). */
  hard: 15.5,
  keep: 0.85,
}

export const KILL_Y = -40
