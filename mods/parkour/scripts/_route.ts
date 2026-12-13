import { buildEye, buildGolden, buildNeon, buildWhiteout } from '../src/world/course/places'
const b = { neon: buildNeon, whiteout: buildWhiteout, eye: buildEye, golden: buildGolden }[process.argv[2] as 'neon']()
b.route.forEach((p, i) => console.log(i, p.at.toArray().map(v => v.toFixed(1)).join(' '), p.act ?? '', p.side ?? ''))
console.log(b.checkpoints.map(c => `${c.name} ${c.at.toArray().map(v => v.toFixed(1)).join(' ')}`).join('\n'))
