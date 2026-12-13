// Finds where a secret express zip could go in each place: from the side of one roof to a later roof, with
// the line (cable, body and feet) clear of everything and falling all the way. Run: tsx scripts/secret-scout.ts [place]
import * as THREE from 'three'
import { CollisionWorld } from '../src/world/collision'
import { Path } from '../src/world/course/path'
import { LAYOUTS } from '../src/world/course/places'

const only = process.argv[2]
for (const [name, lay] of Object.entries(LAYOUTS)) {
  if (only && only !== name) continue
  const p: Path = lay()
  const finish = p.end()
  const roofs = p.roofs, c = p.finish(finish), world = new CollisionWorld(c.geometry)
  const along = (at: THREE.Vector3) => { let best = 0, d = Infinity, run = 0; const runs = [0]; for (let i = 1; i < c.route.length; i++) { run += c.route[i].at.distanceTo(c.route[i - 1].at); runs.push(run) } c.route.forEach((r, i) => { const k = Math.hypot(r.at.x - at.x, r.at.z - at.z); if (k < d) { d = k; best = i } }); return runs[best] }
  console.log(`${name}: ${roofs.length} roofs`)
  const found: string[] = []
  for (let i = 0; i < roofs.length - 1; i++) for (let j = i + 2; j < roofs.length - 1; j++) for (const side of [-1, 1]) for (const across of [0, -3, 3]) {
    const f = roofs[i], t = roofs[j]
    if (f.w < 8 || t.w < 8 || t.z0 - t.z1 < 20) continue
    const px = f.x + side * (f.w / 2 - 1.2), pz = (f.z0 + f.z1) / 2, top = f.y + 2.4
    const perch = new THREE.Vector3(px, top, pz).applyMatrix4(f.frame), lands = new THREE.Vector3(t.x + across, t.y, t.z0 - Math.min(8, (t.z0 - t.z1) / 2)).applyMatrix4(t.frame)
    const out = lands.clone().sub(perch).setY(0).normalize()
    const a = perch.clone().addScaledVector(out, 1.7).setY(top + 3.3), b = lands.clone().setY(lands.y + 3.2), len = a.distanceTo(b)
    if (b.y > a.y - 1 || len < 45 || len > 190) continue
    const dir = b.clone().sub(a).normalize()
    let clear = true
    for (const [down, t0, t1] of [[0, 0, 1], [1, 0.01, 0.99], [2.05, 0.02, 0.985]] as const) {
      const from = a.clone().addScaledVector(dir, len * t0).setY(a.y + (b.y - a.y) * t0 - down)
      if (world.raycast(from, dir, len * (t1 - t0))) clear = false
    }
    // And room on the perch itself (nothing standing where its blocks go).
    if (world.raycast(perch.clone().setY(top + 2.2), new THREE.Vector3(0, -1, 0), 4.5 - 0.02)) clear = false
    if (!clear) continue
    const saved = along(lands) - along(perch)
    if (saved > len * 0.85 && saved > 70 && across === 0) found.push(`  roof ${i} (y ${f.y.toFixed(1)}) ${side > 0 ? 'right' : 'left'} -> roof ${j} (y ${t.y.toFixed(1)}) across ${across}: line ${len.toFixed(0)} m for ${saved.toFixed(0)} m of the course, drop ${(a.y - b.y).toFixed(1)}`)
  }
  console.log(found.join('\n') || '  none')
}
