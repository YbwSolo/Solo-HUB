import { CollisionWorld } from '../src/world/collision'
import { Path } from '../src/world/course/path'
import { CONCRETE } from '../src/world/course/kit'
import { ride } from './course-bot'
const rise = Number(process.argv[2] ?? 4.6), stage = Number(process.argv[3] ?? 11), walls = Number(process.argv[4] ?? 3)
const p = new Path(CONCRETE)
p.spire(1, walls, { rise, stage })
const fin = p.end()
const c = p.finish(fin)
const r = ride(c, new CollisionWorld(c.geometry), { trace: true })
console.log(r.log.filter((_l, i) => i % 6 === 0).slice(-70).join('\n'))
console.log('finished', r.finished, 'falls', r.falls, 'time', r.time.toFixed(1), 'roof y', (rise * walls + 0.8).toFixed(1))
