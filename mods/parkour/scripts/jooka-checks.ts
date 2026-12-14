// Jooka on the nine places: the checks' bot with his gift of speed, from the start and from every checkpoint.
// The bot jumps where the route says, as the plain runner does, so a fall here is a place where his speed
// carries him past what the route expects. None may: every place must still be runnable as him. Run: npm test
// (or tsx scripts/jooka-checks.ts [scale], to try a bigger gift).
import assert from 'node:assert/strict'
import { CollisionWorld } from '../src/world/collision'
import { buildBlueHour, buildDeep, buildEmber, buildEye, buildGolden, buildHarbour, buildMonolith, buildNeon, buildWhiteout } from '../src/world/course/places'
import { ride } from './course-bot'
import { JOOKA_GIFT } from '../src/movement/tuning'
import { PAR } from '../src/game/medals'

const places = [['monolith', buildMonolith], ['neon', buildNeon], ['whiteout', buildWhiteout], ['eye', buildEye], ['harbour', buildHarbour], ['deep', buildDeep], ['ember', buildEmber], ['golden', buildGolden], ['bluehour', buildBlueHour]] as const
const scale = Number(process.argv[2] ?? 1)
const gift = { ...JOOKA_GIFT, sprint: JOOKA_GIFT.sprint * scale, flowMax: JOOKA_GIFT.flowMax * scale }
let through = 0, legs = 0
places.forEach(([name, build], n) => {
  const course = build(), world = new CollisionWorld(course.geometry)
  const out: string[] = []
  for (let from = 0; from < course.checkpoints.length; from++) {
    const r = ride(course, world, { from, each: (_t, m) => { m.gift = gift } })
    legs++; if (r.finished) through++
    const last = r.log.at(-1) ?? ''
    out.push(r.finished ? `${from === 0 ? `${r.time.toFixed(1)} s (par ${PAR[n]})` : 'ok'} top ${r.top.toFixed(0)}` : `FELL ${last.slice(0, 64)}`)
  }
  console.log(`${name.padEnd(9)} ${out.map((o, i) => `[${i}] ${o}`).join('  ')}`)
})
assert.equal(through, legs, 'as Jooka the bot falls somewhere: see the lines above')
console.log(`Jooka checks: ok (${legs}: every place from every checkpoint at his speed)`)
