// The checks' bot runs every place and its run is written down as a tape the game can replay (for looking at the
// runner's moves on a real run). Run: tsx scripts/bot-tape.ts <out.json>
import fs from 'node:fs'
import { CollisionWorld } from '../src/world/collision'
import { buildBlueHour, buildDeep, buildEmber, buildEye, buildGolden, buildHarbour, buildMonolith, buildNeon, buildWhiteout } from '../src/world/course/places'
import { ACTS, Recorder, actOf } from '../src/look/ghost'
import { ride } from './course-bot'

const builds = [buildMonolith, buildNeon, buildWhiteout, buildEye, buildHarbour, buildDeep, buildEmber, buildGolden, buildBlueHour]
const rec = new Recorder()
let total = 0
builds.forEach((build, place) => {
  const course = build(), r = ride(course, new CollisionWorld(course.geometry), { each: (t, m) => rec.add(place, total + t, m.feet, actOf(m as never)) })
  total += r.time
})
const tape = rec.tape(0, total)
fs.writeFileSync(process.argv[2] ?? 'tape.json', JSON.stringify(tape))
// What it did, place by place: each stretch of an act longer than a blink.
tape.places.forEach((d, place) => {
  const runs: string[] = []; let a = -1, from = 0
  for (let k = 0; k <= d.length; k += 5) { const act = k < d.length ? d[k + 4] : -2; if (act !== a) { if (a > 0 && d[k - 5] - from >= 0.2) runs.push(`${ACTS[a]} ${from.toFixed(1)}-${d[k - 5].toFixed(1)}`); a = act; from = d[k] ?? 0 } }
  console.log(place, runs.join(', '))
})
