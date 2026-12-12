// How a moped rides: scripts/check-player.mjs scripts/bike-checks.ts
import assert from 'node:assert/strict'
import { BIKE, newBike, packBike, readBests, readBike, settleBike, stepBike, turnRate, type BikeInput } from '../src/game/zombies/story/bike-rules'

const idle: BikeInput = { throttle: false, brake: false, steer: 0, lift: false, rear: false }
const run = (state = newBike(), input: Partial<BikeInput>, seconds: number, each?: (step: ReturnType<typeof stepBike>) => void) => {
  let last = stepBike(state, { ...idle, ...input }, 0)
  for (let t = 0; t < seconds; t += 1 / 120) { last = stepBike(state, { ...idle, ...input }, 1 / 120); each?.(last) }
  return last
}

// The throttle: off the line quickly, and no faster than the top.
let bike = newBike()
run(bike, { throttle: true }, 2)
assert(bike.speed > 8 && bike.speed < BIKE.top, `two seconds of throttle is brisk (${bike.speed.toFixed(1)} m/s)`)
run(bike, { throttle: true }, 20)
assert(bike.speed > BIKE.top - 0.5 && bike.speed <= BIKE.top, `flat out is the top speed (${bike.speed.toFixed(2)})`)
assert(Math.abs(bike.heading) < 1e-9 && Math.abs(bike.course) < 1e-9 && bike.pitch === 0, 'in a straight line, with both wheels down')
// Rolling off it slows; the brake stops it in a few lengths; held, it backs up at a walk.
run(bike, {}, 3)
assert(bike.speed < BIKE.top - 3 && bike.speed > 0, `off the throttle it rolls down (${bike.speed.toFixed(1)})`)
run(bike, { brake: true }, 1.2)
assert(bike.speed <= 0, 'the brake stops it in about a second')
run(bike, { brake: true }, 3)
assert(Math.abs(bike.speed + BIKE.reverse) < 0.01, 'and held on, it backs up at a walk and no faster')

// Steering: D turns right (the heading falls), tighter at a crawl than flat out, and it leans the way it turns.
bike = newBike(); bike.speed = 6
run(bike, { throttle: true, steer: 1 }, 0.5)
assert(bike.heading < -0.3 && bike.lean > 0.2 && Math.abs(bike.heading - bike.course) < 0.2, `right turns right, leaning into it, the course following (${bike.heading.toFixed(2)}, lean ${bike.lean.toFixed(2)})`)
assert(turnRate(4) / 4 > turnRate(14) / 14 * 2, 'the turn is far tighter at a crawl than at speed')
assert(turnRate(0) === 0, 'and standing still it does not turn at all')

// A wheelie: Shift with the throttle lifts the front; let go and it comes down; hold it and you go over.
bike = newBike(); bike.speed = 6
let step = run(bike, { throttle: true, lift: true }, 0.7)
assert(step.wheelie && bike.pitch > BIKE.wheelie.on && bike.pitch < BIKE.wheelie.over && !step.fell, `the front comes up (${bike.pitch.toFixed(2)} rad after 0.7 s)`)
step = run(bike, { throttle: true }, 1.5)
assert(bike.pitch === 0 && !step.wheelie, 'let go of Shift and it comes back down')
bike = newBike(); bike.speed = 6
let fell: string | null = null, after = 0
run(bike, { throttle: true, lift: true }, 4, s => { if (!fell) { after += 1 / 120; fell = s.fell } })
assert.equal(fell, 'loop', 'hold it and it goes over backwards')
assert(after > 0.9 && after < 2.5, `but not at once: there is time to catch it (${after.toFixed(2)} s)`)
// It can be held up by feathering Shift: on below a mark, off above it.
bike = newBike(); bike.speed = 6
let held = 0
for (let t = 0; t < 8; t += 1 / 120) { const s = stepBike(bike, { ...idle, throttle: true, lift: bike.pitch < 0.8 }, 1 / 120); assert(!s.fell, 'feathering never throws you'); if (s.wheelie) held += 1 / 120 }
assert(held > 6.5, `feathered, the front stays up (${held.toFixed(1)} of 8 s)`)
// A brake drops it sharply; no wheelie from a standstill.
bike = newBike(); bike.speed = 6
run(bike, { throttle: true, lift: true }, 0.8)
const high = bike.pitch
run(bike, { rear: true }, 0.25)
assert(bike.pitch < high * 0.5, 'the back brake brings the front straight down')
bike = newBike()
run(bike, { lift: true }, 1)
assert(bike.pitch === 0, 'Shift alone, standing still, does nothing')

// The back brake at speed: the back steps out, the course lags the heading, and it scrubs speed.
bike = newBike(); bike.speed = 12
let drifted = 0
step = run(bike, { rear: true, steer: 1 }, 0.9, s => { if (s.drifting) drifted += 1 / 120 })
assert(drifted > 0.4 && bike.speed < 12 && bike.speed > 3, `a slide: ${drifted.toFixed(2)} s of it, down to ${bike.speed.toFixed(1)} m/s`)
bike = newBike(); bike.speed = 12
fell = null
run(bike, { rear: true, steer: 1, throttle: true }, 4, s => { fell ??= s.fell })
assert.equal(fell, 'spin', 'keep it on full lock with the throttle open and it spins out from under you')
bike = newBike(); bike.speed = 2
step = run(bike, { rear: true, steer: 1 }, 0.5)
assert(!step.drifting && bike.speed === 0, 'at a crawl the back brake just stops it')

// A burnout: front brake and throttle from a standstill. It stays put, the wheel spins, and the bars make a doughnut.
bike = newBike()
const spunFrom = bike.spin
step = run(bike, { throttle: true, brake: true, steer: -1 }, 2.1)
assert(step.burning && Math.abs(bike.speed) < 0.1 && bike.spin - spunFrom > 60, 'the back wheel spins and the moped stays where it is')
assert(Math.abs(step.vx) < 0.1 && Math.abs(step.vz) < 0.1, 'going nowhere')
bike = newBike(); let turned = 0, was = bike.heading
for (let t = 0; t < 2.1; t += 1 / 120) { stepBike(bike, { ...idle, throttle: true, brake: true, steer: -1 }, 1 / 120); turned += Math.atan2(Math.sin(bike.heading - was), Math.cos(bike.heading - was)); was = bike.heading }
assert(turned > Math.PI * 2, `two seconds on the bars is a full doughnut (${(turned / Math.PI / 2).toFixed(2)} turns)`)

// Walls: carried less far than it meant to go, it loses the speed; hit hard, it throws you.
bike = newBike(); bike.speed = 5
assert.equal(settleBike(bike, 0, 0.01, 0.05), false, 'a bump at low speed is only a stop')
assert(bike.speed < 0.5, 'which takes the speed off')
bike = newBike(); bike.speed = 12
assert.equal(settleBike(bike, 0, 0.1, 0.05), true, 'into a wall at speed throws the rider')
bike = newBike(); bike.speed = 12
assert.equal(settleBike(bike, 0, 0.6, 0.05), false, 'and a clear road does not')
assert.equal(bike.speed, 12, 'nor does it slow it')

// What goes to the other players, and what comes back from a save someone has edited.
bike = newBike(1.234567); bike.pitch = 0.5; bike.lean = -0.3
assert.deepEqual(readBike(packBike(1.111, 0, -2.222, bike, true, false)), { x: 1.11, y: 0, z: -2.22, heading: 1.23, pitch: 0.5, lean: -0.3, ridden: true, steer: 0 }, 'a moped survives the wire')
assert.equal(readBike(packBike(0, 0, 0, bike, false, true))!.lean, 1.35, 'a dropped one lies on its side')
for (const junk of [null, 'x', [1, 2], [1, 2, 3, 'a', 5, 6, 7], [NaN, 0, 0, 0, 0, 0, 0]]) assert.equal(readBike(junk), null, 'nonsense is no moped')
assert.equal(readBike([0, 0, 0, 0, 99, -99, 1])!.pitch, 1.6, 'and what is out of range is brought in')
assert.deepEqual(readBests({ wheelie: 40.5, drift: 'x', spins: -3 }), { wheelie: 40.5, drift: 0, spins: 0 }, 'bests are read with care')
console.log('bike checks: ok')
