import * as THREE from 'three'
import type { CollisionWorld } from '../../../player/collision'

/**
 * London weather (ThaStreetsOfLondon, our own): rain coming down round whoever is looking, and a moon. Drawn
 * only: nothing here is solid, none of it is in the map's fingerprint, and each screen has its own.
 * Under a roof the rain is not drawn (it would come through the ceiling).
 * `localStorage['streets-rain'] = '0'` turns the rain off.
 */
const DROPS = 520, REACH = 15, TOP = 13, FALL = 17, SLANT = 2.2, LENGTH = 0.55
const UP = new THREE.Vector3(0, 1, 0)

export class Weather {
  private rain: THREE.LineSegments
  private drops = new Float32Array(DROPS * 3)
  private moon = new THREE.Group()
  private wet = 0
  private look = 0
  private covered = false
  private on = true

  constructor(scene: THREE.Scene, private world: CollisionWorld) {
    try { this.on = localStorage.getItem('streets-rain') !== '0' } catch { /* raining */ }
    for (let i = 0; i < DROPS; i++) { this.drops[i * 3] = (Math.random() * 2 - 1) * REACH; this.drops[i * 3 + 1] = Math.random() * TOP; this.drops[i * 3 + 2] = (Math.random() * 2 - 1) * REACH }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * 6), 3))
    this.rain = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0x9fb4c8, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }))
    this.rain.name = 'Rain'; this.rain.userData.noCollision = true; this.rain.frustumCulled = false; this.rain.visible = false
    scene.add(this.rain)
    const disc = new THREE.Mesh(new THREE.CircleGeometry(11, 40), new THREE.MeshBasicMaterial({ color: 0xe9e4cf, toneMapped: false, depthWrite: false, fog: false }))
    const halo = new THREE.Mesh(new THREE.CircleGeometry(26, 40), new THREE.MeshBasicMaterial({ color: 0x8fa3c4, transparent: true, opacity: 0.12, toneMapped: false, depthWrite: false, fog: false }))
    halo.position.z = -0.5
    this.moon.add(halo, disc)
    this.moon.name = 'Moon'; this.moon.userData.noCollision = true; this.moon.visible = false
    this.moon.traverse(part => { part.userData.noCollision = true; part.frustumCulled = false; part.renderOrder = -5 })
    scene.add(this.moon)
  }

  /** Every frame the game is on: `shown` false puts it all away (the menu, a game of something else). */
  update(dt: number, camera: THREE.Camera, shown: boolean) {
    this.moon.visible = shown
    if (shown) {
      // Low in the south-east, the same place whichever way you face, and a long way off.
      this.moon.position.copy(camera.position).add(new THREE.Vector3(260, 190, 210))
      this.moon.lookAt(camera.position)
    }
    if (!shown || !this.on) { this.rain.visible = false; this.wet = 0; return }
    // Is there a roof over whoever is looking? Asked a few times a second.
    if ((this.look -= dt) <= 0) { this.look = 0.25; this.covered = this.world.rayDistance(camera.position, UP, 16) < 15.5 }
    this.wet = THREE.MathUtils.damp(this.wet, this.covered ? 0 : 1, 5, dt)
    this.rain.visible = this.wet > 0.02
    if (!this.rain.visible) return
    ;(this.rain.material as THREE.LineBasicMaterial).opacity = 0.34 * this.wet
    const out = (this.rain.geometry.getAttribute('position') as THREE.BufferAttribute), array = out.array as Float32Array
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z, step = Math.min(dt, 0.1)
    for (let i = 0; i < DROPS; i++) {
      let y = this.drops[i * 3 + 1] - FALL * step
      let x = this.drops[i * 3] + SLANT * step
      if (y < -2) { y += TOP + 2; x = (Math.random() * 2 - 1) * REACH; this.drops[i * 3 + 2] = (Math.random() * 2 - 1) * REACH }
      if (x > REACH) x -= REACH * 2
      this.drops[i * 3] = x; this.drops[i * 3 + 1] = y
      const z = this.drops[i * 3 + 2], o = i * 6
      array[o] = cx + x; array[o + 1] = cy - 2 + y; array[o + 2] = cz + z
      array[o + 3] = cx + x - SLANT / FALL * LENGTH; array[o + 4] = cy - 2 + y + LENGTH; array[o + 5] = cz + z
    }
    out.needsUpdate = true
  }

  dispose() {
    this.rain.removeFromParent(); this.rain.geometry.dispose(); (this.rain.material as THREE.Material).dispose()
    this.moon.removeFromParent()
  }
}
