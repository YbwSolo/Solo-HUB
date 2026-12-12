/**
 * How a moped rides (ThaStreetsOfLondon, our own). Numbers and arithmetic only, so they can be checked without a
 * screen (scripts/bike-checks.ts). The scene, the sound and whose moped is whose are bikes.ts.
 *
 * The moped's heading is which way it points; its course is which way it is going. With grip the course follows
 * the heading at once. On the back brake at speed the grip goes, the two come apart, and that is a drift.
 */
export const BIKE = {
  top: 15, accel: 7.5, brake: 13, drag: 0.5, air: 0.018, reverse: 2,
  turn: 2.4, grip: 9, lean: 0.62,
  slide: { from: 3.5, grip: 1.1, turn: 1.7, slow: 3.2, slip: 0.22, out: 1.5 },
  wheelie: { from: 1.5, lift: 6.2, weight: 5, damp: 2.2, brake: 14, on: 0.16, over: 1.45, steer: 0.3 },
  burn: { below: 1.6, spin: 3.1 },
  crash: { speed: 7, lost: 0.5, hurt: 12 },
  wheelbase: 1.25, radius: 0.24, seat: 0.28,
} as const

export type BikeState = { heading: number; course: number; speed: number; pitch: number; pitchSpeed: number; lean: number; steer: number; spin: number }
export type BikeInput = { throttle: boolean; brake: boolean; steer: number; lift: boolean; rear: boolean }
export type BikeStep = { vx: number; vz: number; wheelie: boolean; drifting: boolean; burning: boolean; fell: 'loop' | 'spin' | null }

export const newBike = (heading = 0): BikeState => ({ heading, course: heading, speed: 0, pitch: 0, pitchSpeed: 0, lean: 0, steer: 0, spin: 0 })
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
/** How fast it turns at a speed, flat out on the bars: tight at a crawl, wide at the top. */
export const turnRate = (speed: number) => { const v = Math.abs(speed); return BIKE.turn * (v / (v + 3)) / (1 + v / 14) }

/** One step of riding. Returns the speed over the ground to carry the rider at, and what the moped is doing. */
export function stepBike(s: BikeState, input: BikeInput, dt: number): BikeStep {
  const steer = Math.max(-1, Math.min(1, input.steer))
  const burning = input.throttle && input.brake && Math.abs(s.speed) < BIKE.burn.below
  let sliding = false
  if (burning) {
    // Front brake on, throttle open: the back wheel spins where it stands, and the bars turn it round the front.
    s.speed *= Math.exp(-6 * dt)
    s.heading = wrap(s.heading - steer * BIKE.burn.spin * dt)
    s.course = s.heading
    s.spin += 42 * dt
  } else {
    if (input.throttle) s.speed += BIKE.accel * (1 - Math.max(0, s.speed) / BIKE.top) * dt
    if (input.brake) s.speed = s.speed > 0.3 ? Math.max(0, s.speed - BIKE.brake * dt) : Math.max(-BIKE.reverse, s.speed - 4 * dt)
    if (!input.throttle && !input.brake) {
      const slow = (BIKE.drag + BIKE.air * s.speed * s.speed) * dt
      s.speed = Math.abs(s.speed) <= slow ? 0 : s.speed - Math.sign(s.speed) * slow
    }
    sliding = input.rear && s.speed > BIKE.slide.from
    if (input.rear) s.speed = Math.max(0, s.speed - (sliding ? BIKE.slide.slow : BIKE.brake * 0.7) * dt)
    const rate = turnRate(s.speed) * (sliding ? BIKE.slide.turn : 1) * (s.pitch > BIKE.wheelie.on ? BIKE.wheelie.steer : 1)
    s.heading = wrap(s.heading - steer * rate * dt * (s.speed < 0 ? -1 : 1))
    s.course = wrap(s.course + wrap(s.heading - s.course) * (1 - Math.exp(-(sliding ? BIKE.slide.grip : BIKE.grip) * dt)))
    s.spin += s.speed / BIKE.radius * dt
  }
  // The front wheel: Shift with the throttle lifts it, its own weight brings it down, and either brake drops it.
  const lifting = input.lift && input.throttle && s.speed > BIKE.wheelie.from && !burning
  const up = s.pitch > 0 || lifting
  const torque = (lifting ? BIKE.wheelie.lift : 0) - (up ? BIKE.wheelie.weight * Math.cos(s.pitch) : 0) - BIKE.wheelie.damp * s.pitchSpeed - (s.pitch > 0 && (input.rear || input.brake) ? BIKE.wheelie.brake : 0)
  s.pitchSpeed += torque * dt
  s.pitch += s.pitchSpeed * dt
  if (s.pitch <= 0) { s.pitch = 0; if (s.pitchSpeed < 0) s.pitchSpeed = 0 }
  const slip = Math.abs(wrap(s.heading - s.course))
  // It leans into a turn, and further when the back steps out.
  const want = steer * Math.min(BIKE.lean, Math.atan(Math.abs(s.speed) * turnRate(s.speed) / 9.81) + (sliding ? 0.18 : 0))
  s.lean += (want - s.lean) * (1 - Math.exp(-8 * dt))
  s.steer += (steer - s.steer) * (1 - Math.exp(-12 * dt))
  const fell = s.pitch > BIKE.wheelie.over ? 'loop' : slip > BIKE.slide.out && s.speed > 5 ? 'spin' : null
  return { vx: Math.sin(s.course) * s.speed, vz: Math.cos(s.course) * s.speed, wheelie: s.pitch > BIKE.wheelie.on, drifting: sliding && slip > BIKE.slide.slip, burning, fell }
}

/** After the rider was carried: how far they really got. A wall takes the speed off; hit hard, it throws you. */
export function settleBike(s: BikeState, movedX: number, movedZ: number, dt: number) {
  if (dt <= 0 || Math.abs(s.speed) < 0.2) return false
  const along = (movedX * Math.sin(s.course) + movedZ * Math.cos(s.course)) / dt
  if (s.speed > 0 && along < s.speed * 0.97) {
    const hard = s.speed > BIKE.crash.speed && along < s.speed * BIKE.crash.lost
    s.speed = Math.max(0, along)
    return hard
  }
  if (s.speed < 0 && along > s.speed * 0.97) s.speed = Math.min(0, along)
  return false
}

/** What is said about a bit of riding when it ends, and whether it beat the best. */
export type BikeBests = { wheelie: number; drift: number; spins: number }
export const noBests = (): BikeBests => ({ wheelie: 0, drift: 0, spins: 0 })
export function readBests(raw: unknown): BikeBests {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const number = (value: unknown, most: number) => Number.isFinite(value) ? Math.max(0, Math.min(most, Number(value))) : 0
  return { wheelie: number(data.wheelie, 100000), drift: number(data.drift, 3600), spins: number(data.spins, 10000) }
}
/** The moped as it goes to the other players: where, which way, how far up and over, and whether it is ridden. */
export function packBike(x: number, y: number, z: number, s: BikeState, ridden: boolean, down: boolean) {
  const r = (value: number) => Math.round(value * 100) / 100
  return [r(x), r(y), r(z), r(s.heading), r(s.pitch), r(down ? 1.35 : s.lean), ridden ? 1 : 0, r(s.steer)]
}
export function readBike(raw: unknown) {
  if (!Array.isArray(raw) || raw.length < 7 || !raw.every(value => Number.isFinite(value))) return null
  const [x, y, z, heading, pitch, lean, ridden, steer] = raw as number[]
  return { x, y, z, heading, pitch: Math.max(0, Math.min(1.6, pitch)), lean: Math.max(-1.4, Math.min(1.4, lean)), ridden: ridden === 1, steer: Math.max(-1, Math.min(1, steer ?? 0)) }
}
