import * as THREE from 'three'

// Our own rotary pen machine, made in code. Its origin is the needle's point; +y runs up the barrel.
export function penMachine(body = 0x18191c, grip = 0x2a2c31) {
  const g = new THREE.Group()
  const metal = new THREE.MeshStandardMaterial({ color: body, roughness: 0.32, metalness: 0.85 })
  const chrome = new THREE.MeshStandardMaterial({ color: 0xc8ccd2, roughness: 0.18, metalness: 1 })
  const rubber = new THREE.MeshStandardMaterial({ color: grip, roughness: 0.9 })
  const clear = new THREE.MeshStandardMaterial({ color: 0xdfe6ea, roughness: 0.25, transparent: true, opacity: 0.55 })
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; g.add(m); return m }
  add(new THREE.ConeGeometry(0.0009, 0.004, 8).rotateX(Math.PI), chrome, 0.002)              // the needle's point
  add(new THREE.CylinderGeometry(0.0032, 0.0016, 0.012, 16), clear, 0.01)                    // cartridge tip
  add(new THREE.CylinderGeometry(0.0048, 0.0034, 0.016, 20), clear, 0.024)                   // cartridge
  // the grip: a soft tube with rings to hold
  add(new THREE.CylinderGeometry(0.0125, 0.0105, 0.055, 28), rubber, 0.0595)
  for (let i = 0; i < 9; i++) add(new THREE.TorusGeometry(0.0118 + i * 0.00022, 0.0011, 6, 28).rotateX(Math.PI / 2), rubber, 0.039 + i * 0.0055)
  add(new THREE.CylinderGeometry(0.0128, 0.0128, 0.004, 28), chrome, 0.089)                  // collar
  add(new THREE.CylinderGeometry(0.0145, 0.0135, 0.07, 32), metal, 0.126)                    // motor body
  add(new THREE.CylinderGeometry(0.0146, 0.0146, 0.003, 32), chrome, 0.112)
  add(new THREE.CylinderGeometry(0.009, 0.0135, 0.012, 24), metal, 0.167)                    // cap
  add(new THREE.CylinderGeometry(0.0035, 0.0035, 0.012, 12), chrome, 0.178)                  // jack
  // the cable, curving off over the back of the hand
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.182, 0), new THREE.Vector3(0, 0.21, -0.006), new THREE.Vector3(0.01, 0.25, -0.04), new THREE.Vector3(0.04, 0.27, -0.12), new THREE.Vector3(0.09, 0.25, -0.3)])
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.0022, 8, false), new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.6 })))
  g.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true } })
  return g
}
