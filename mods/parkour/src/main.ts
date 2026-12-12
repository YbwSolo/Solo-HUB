import * as THREE from 'three'
import { Sky } from 'three/addons/objects/Sky.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { Atmosphere } from './look/atmosphere'
import { makeMaterials } from './look/materials'
import { Skyline } from './look/skyline'
import { Props } from './look/props'
import { Run, DISTRICT_NAMES, formatTime, type RunEvent } from './game/run'
import { ParkourCamera, DEFAULT_SETTINGS, saveSettings, type CameraSettings } from './camera/camera'
import { Controls } from './input/input'
import { Mover, type MoveEvent } from './movement/mover'
import { CollisionWorld } from './world/collision'
import { Endless, type Section } from './world/endless/endless'
import { SPOTS, buildGreybox } from './world/greybox'
import { inWater, type Sharks } from './world/setpieces'
import type { Space } from './world/space'
import './style.css'

/** The simulation's step: 120 a second, whatever the screen's frame rate. */
const STEP = 1 / 120
/** `?gym` opens the movement greybox instead of the city. */
const GYM = new URLSearchParams(location.search).has('gym')

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
renderer.setSize(innerWidth, innerHeight)
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = GYM ? 0.9 : 0.62
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
document.querySelector('#game')!.append(renderer.domElement)

const scene = new THREE.Scene()
const view = new ParkourCamera(innerWidth / innerHeight)
view.camera.far = 6000; view.camera.updateProjectionMatrix()

// ---- Drawing: the scene into a multisampled HDR target, a soft bloom on the bright things (the sun's glow, the
// lights, lit windows), then tone mapping.
const target = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 })
const composer = new EffectComposer(renderer, target)
composer.addPass(new RenderPass(scene, view.camera))
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.32, 0.55, 0.92)
composer.addPass(bloom)
composer.addPass(new OutputPass())

/** One world or the other: what the body runs in, what is drawn, where the sharks are, where the light goes. */
type Stage = { space: Space; start: THREE.Vector3; startYaw: number; sharks: () => Sharks[]; follow(at: THREE.Vector3): void; update(at: THREE.Vector3): void; metres(at: THREE.Vector3): number; tick(dt: number): RunEvent[] }

function cityStage(): Stage & { endless: Endless; goMetres(m: number): void } {
  const materials = makeMaterials(renderer)
  const atmosphere = new Atmosphere(scene, renderer)
  atmosphere.loadSky(`${import.meta.env.BASE_URL}sky/sky.hdr`, scene, renderer)
  const skyline = new Skyline(scene, materials)
  const props = new Props()
  // Sparks: little lights over the harder lines. Beacons: columns of light, one per district.
  const sparkShape = new THREE.OctahedronGeometry(0.24, 0), sparkLook = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 3.2, 1.1) })
  const halo = (() => {
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), g = c.getContext('2d')!
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    grad.addColorStop(0, 'rgba(255,220,150,0.9)'); grad.addColorStop(0.35, 'rgba(255,180,90,0.35)'); grad.addColorStop(1, 'rgba(255,160,60,0)')
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64)
    return new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
  })()
  const beamShape = new THREE.CylinderGeometry(1.1, 1.1, 600, 24, 1, true).translate(0, 300, 0)
  const beamLook = () => new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 0.9, 0.6), transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide })
  type Live = { section: Section; group: THREE.Group; sparks: THREE.Mesh[]; beams: { mesh: THREE.Mesh; lit: boolean }[] }
  const live: Live[] = []
  const seed = Number(new URLSearchParams(location.search).get('seed')) || 1 + Math.floor(Math.random() * 1e6)
  const endless = new Endless(seed)
  const drawn = new Map<Section, THREE.Group>()
  const add = (section: Section) => {
    const group = new THREE.Group()
    const keys = section.geometry.userData.materials as string[]
    const solid = new THREE.Mesh(section.geometry, keys.map(k => materials.get(k) ?? materials.get('grey')!))
    solid.castShadow = solid.receiveShadow = true
    group.add(solid)
    for (const [key, g] of section.decor) {
      const mesh = new THREE.Mesh(g, materials.get(key) ?? materials.get('grey')!)
      mesh.castShadow = !key.startsWith('light') && key !== 'water' && key !== 'chevron'
      mesh.receiveShadow = true
      group.add(mesh)
    }
    const sharks = (section as Section & { sharkGroup?: THREE.Group }).sharkGroup
    if (sharks) group.add(sharks)
    props.place(section.props, group)
    const sparks = section.sparks.map(p => {
      const m = new THREE.Mesh(sparkShape, sparkLook); m.position.set(p.x, p.y, p.z)
      const glowSprite = new THREE.Sprite(halo); glowSprite.scale.setScalar(1.6); m.add(glowSprite)
      group.add(m); return m
    })
    const beams = section.beacons.map(b => { const m = new THREE.Mesh(beamShape, beamLook()); m.position.set(b.x, b.y, b.z); group.add(m); return { mesh: m, lit: false } })
    live.push({ section, group, sparks, beams })
    drawn.set(section, group)
    scene.add(group)
  }
  endless.onAdd = add
  for (const s of endless.sections) add(s)
  endless.onRemove = section => {
    const g = drawn.get(section)
    if (g) { scene.remove(g); props.drop(g) }
    drawn.delete(section)
    const i = live.findIndex(l => l.section === section)
    if (i >= 0) { for (const b of live[i].beams) (b.mesh.material as THREE.Material).dispose(); live.splice(i, 1) }
  }
  let clock = 0
  endless.update(12)
  return {
    endless, space: endless.chunks, start: new THREE.Vector3(0, 0.05, 6), startYaw: 0,
    sharks: () => endless.sections.flatMap(s => s.sharks),
    follow: at => { atmosphere.follow(at); skyline.follow(at.z) },
    update: at => endless.update(at.z),
    metres: at => endless.metres(at.z),
    tick(dt) {
      clock += dt
      const out: RunEvent[] = [], body = mover.feet.clone().setY(mover.feet.y + 0.9)
      run.tick(dt)
      run.distance(endless.metres(mover.feet.z), mover.speed)
      for (const l of live) {
        for (let i = l.sparks.length - 1; i >= 0; i--) {
          const m = l.sparks[i]
          m.rotation.y += dt * 2.2; m.position.y += Math.sin(clock * 2.4 + m.position.z) * 0.12 * dt
          if (m.position.distanceTo(body) < 1.4) {
            l.group.remove(m); l.sparks.splice(i, 1)
            out.push(run.spark(mover.flow))
            mover.flow = Math.min(1, mover.flow + 0.04)
          }
        }
        for (const b of l.beams) {
          const p = b.mesh.position, mat = b.mesh.material as THREE.MeshBasicMaterial
          if (!b.lit && Math.abs(mover.feet.x - p.x) < 1.8 && Math.abs(mover.feet.z - p.z) < 1.8 && Math.abs(mover.feet.y - p.y) < 3) {
            b.lit = true
            mat.color.setRGB(3.2, 2.2, 0.9); mat.opacity = 0.42
            out.push(run.beacon(l.section.district, l.section.theme))
          }
          mat.opacity = (b.lit ? 0.42 : 0.18) + Math.sin(clock * 1.7) * 0.03
        }
      }
      return out
    },
    goMetres(m: number) {
      endless.update(12 - m)
      const s = endless.at(12 - m)
      if (s) mover.teleport(new THREE.Vector3(s.from.x, s.from.y + 0.05, Math.min(s.from.z - 2, 12 - m)))
      endless.update(mover.feet.z)
    },
  }
}

function gymStage(): Stage {
  const sky = new Sky()
  sky.scale.setScalar(4000)
  const sun = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(58), THREE.MathUtils.degToRad(30))
  const u = sky.material.uniforms
  u.turbidity.value = 6; u.rayleigh.value = 2.2; u.mieCoefficient.value = 0.006; u.mieDirectionalG.value = 0.86
  u.sunPosition.value.copy(sun)
  scene.add(sky)
  scene.fog = new THREE.Fog(0xaebdd0, 90, 950)
  scene.add(new THREE.HemisphereLight(0xd6e2ff, 0x6a5e62, 1.6))
  const light = new THREE.DirectionalLight(0xffe2c4, 3.0)
  light.castShadow = true
  light.shadow.mapSize.set(2048, 2048)
  light.shadow.camera.left = -45; light.shadow.camera.right = 45; light.shadow.camera.top = 45; light.shadow.camera.bottom = -45
  light.shadow.camera.near = 1; light.shadow.camera.far = 300
  light.shadow.bias = -0.0004; light.shadow.normalBias = 0.03
  scene.add(light, light.target)
  // A 1 m grid on everything so distances and speed read at a glance.
  const size = 256, canvas = Object.assign(document.createElement('canvas'), { width: size, height: size })
  const g = canvas.getContext('2d')!
  g.fillStyle = '#d9d9d9'; g.fillRect(0, 0, size, size)
  g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2
  for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(i * size / 4, 0); g.lineTo(i * size / 4, size); g.moveTo(0, i * size / 4); g.lineTo(size, i * size / 4); g.stroke() }
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 4; g.strokeRect(0, 0, size, size)
  const grid = new THREE.CanvasTexture(canvas)
  grid.wrapS = grid.wrapT = THREE.RepeatWrapping; grid.colorSpace = THREE.SRGBColorSpace
  const { geometry, decor, sharks } = buildGreybox()
  scene.add(decor)
  const course = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: grid, vertexColors: true, roughness: 0.82, side: THREE.DoubleSide }))
  course.castShadow = course.receiveShadow = true
  scene.add(course)
  return {
    space: new CollisionWorld(geometry), start: SPOTS[0].at.clone(), startYaw: 0, sharks: () => [sharks],
    follow: at => { light.position.copy(at).addScaledVector(sun, 120); light.target.position.copy(at) },
    update: () => {}, metres: () => 0, tick: () => [],
  }
}

const run = new Run()
const city = GYM ? null : cityStage()
const stage: Stage = city ?? gymStage()

// ---- Play.
const mover = new Mover(stage.space, stage.start.clone())
view.yaw = stage.startYaw
const controls = new Controls(renderer.domElement)
controls.onLook = (dx, dy) => view.look(dx, dy)
const goTo = (index: number) => {
  const spot = SPOTS[index]
  if (!spot || !GYM) return
  mover.teleport(spot.at.clone().setY(spot.at.y + 0.05)); view.yaw = spot.yaw; view.pitch = 0
}
const restart = () => { if (GYM) goTo(0); else { mover.teleport(stage.start.clone()); view.yaw = stage.startYaw; view.pitch = 0; city!.endless.update(12) } }
controls.onKey = code => {
  if (GYM) {
    const digit = /^Digit([0-9])$/.exec(code)
    if (digit) goTo(digit[1] === '0' ? 9 : Number(digit[1]) - 1)
    if (code === 'Minus') goTo(10)
    if (code === 'Equal') goTo(11)
  }
  if (code === 'KeyR') restart()
}

/** After each step: the sharks, and the water. */
function hazards() {
  for (const sharks of stage.sharks()) {
    if (sharks.bites(mover.clock, mover.feet, mover.height, 0.34)) { mover.knock('bitten'); return }
    if (GYM ? inWater(mover.feet) : sharks.inWater(mover.feet)) { mover.knock('splash'); return }
  }
}

/** For the checks: drive the game with scripted input instead of the keys. */
let scripted: Partial<ReturnType<Controls['state']>> | null = null
let manual = false
/**
 * Step the game by hand: `drive` gives the input for each 1/120 s step until it returns null (or `most` seconds
 * pass), then one frame is drawn. Used by the checks, which cannot keep up with real time on a slow machine.
 */
function advance(drive: (m: Mover) => Partial<ReturnType<Controls['state']>> | null, most = 10) {
  manual = true
  for (let t = 0; t < most; t += STEP) {
    const want = drive(mover)
    if (!want) break
    previous.copy(mover.feet)
    mover.step(STEP, { forward: 0, right: 0, jump: false, slide: false, ...want, yaw: view.yaw, pitch: view.pitch })
    hazards()
    stage.update(mover.feet)
    announce(stage.tick(STEP))
    const events = mover.drain()
    view.update(STEP, mover, mover.feet, events, want.right ?? 0)
  }
  view.update(0, mover, mover.feet, [], 0)
  for (const s of stage.sharks()) s.update(mover.clock)
  drawFrame()
  return { state: mover.state, speed: mover.speed, feet: mover.feet.toArray() }
}
const probe = { mover, view, spots: SPOTS, goTo, advance, goMetres: (m: number) => city?.goMetres(m), endless: city?.endless, setInput: (input: typeof scripted) => { scripted = input } }
;(window as unknown as { __parkour: typeof probe }).__parkour = probe

const hud = {
  state: document.querySelector<HTMLElement>('#hud-state')!, speed: document.querySelector<HTMLElement>('#hud-speed')!,
  distance: document.querySelector<HTMLElement>('#hud-distance')!, overlay: document.querySelector<HTMLElement>('#overlay')!,
  sparks: document.querySelector<HTMLElement>('#hud-sparks')!, flow: document.querySelector<HTMLElement>('#hud-flow i')!,
  banner: document.querySelector<HTMLElement>('#banner')!, records: document.querySelector<HTMLElement>('#records')!,
}
let bannerUntil = 0
/** What the run says back: a spark's worth, a beacon's split against your best. */
function announce(events: RunEvent[]) {
  for (const e of events) {
    if (e.type === 'spark') { hud.sparks.classList.remove('pop'); void hud.sparks.offsetWidth; hud.sparks.classList.add('pop') }
    if (e.type === 'beacon') {
      const versus = e.best === null ? 'first time' : e.split <= e.best ? `best by ${(e.best - e.split).toFixed(1)} s` : `best ${formatTime(e.best)}`
      hud.banner.innerHTML = `<small>Beacon ${e.index} lit</small><b>${DISTRICT_NAMES[e.district]}</b><span>${formatTime(e.split)} · ${versus}</span>`
      hud.banner.classList.add('on'); bannerUntil = performance.now() + 4200
    }
  }
}
function showRecords() {
  const r = run.records
  hud.records.textContent = r.furthest > 0 ? `Furthest ${(r.furthest / 1000).toFixed(2)} km · top speed ${r.topSpeed.toFixed(1)} m/s · ${r.beacons} beacons lit · ${r.sparks} sparks · best glow ${r.bestGlow}` : ''
}
showRecords()
addEventListener('beforeunload', () => run.save())
const previous = new THREE.Vector3(), shown = new THREE.Vector3()
let carried: MoveEvent[] = [], accumulator = 0, last = performance.now(), furthest = 0

function drawFrame() {
  stage.follow(view.camera.position)
  hud.state.textContent = mover.state
  hud.speed.textContent = `${mover.speed.toFixed(1)} m/s`
  furthest = Math.max(furthest, stage.metres(mover.feet))
  hud.distance.textContent = GYM ? '' : furthest < 1000 ? `${Math.floor(furthest)} m` : `${(furthest / 1000).toFixed(2)} km`
  hud.sparks.textContent = GYM ? '' : `✦ ${run.sparks}   ${run.glow} glow`
  hud.flow.style.width = `${Math.round(mover.flow * 100)}%`
  if (bannerUntil && performance.now() > bannerUntil) { hud.banner.classList.remove('on'); bannerUntil = 0 }
  if (!controls.locked) showRecords()
  hud.overlay.hidden = controls.locked || !!scripted || manual
  if (GYM) renderer.render(scene, view.camera); else composer.render()
}

function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  if (manual) { requestAnimationFrame(frame); return }
  accumulator += dt
  const keys = controls.state(), input = { ...keys, ...(scripted ?? {}), yaw: view.yaw, pitch: view.pitch }
  while (accumulator >= STEP) {
    previous.copy(mover.feet)
    mover.step(STEP, input)
    hazards()
    carried.push(...mover.drain())
    accumulator -= STEP
  }
  stage.update(mover.feet)
  announce(stage.tick(dt))
  // Draw between the last two steps, so motion is smooth at any refresh rate.
  shown.lerpVectors(previous, mover.feet, accumulator / STEP)
  if (mover.feet.distanceTo(previous) > 3) shown.copy(mover.feet)
  for (const s of stage.sharks()) s.update(mover.clock)
  view.update(dt, mover, shown, carried, input.right)
  carried = []
  drawFrame()
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight)
  composer.setSize(innerWidth, innerHeight)
  bloom.resolution.set(innerWidth / 2, innerHeight / 2)
  view.camera.aspect = innerWidth / innerHeight; view.camera.updateProjectionMatrix()
})

// ---- The pause card: what the keys do, the camera settings, and (in the gym) the test lanes.
{
  document.body.classList.toggle('gym', GYM)
  const lanes = document.querySelector('#lanes')!
  if (GYM) SPOTS.forEach((spot, i) => {
    const button = Object.assign(document.createElement('button'), { textContent: `${'1234567890-='[i] ?? ''} · ${spot.name}` })
    button.addEventListener('click', e => { e.stopPropagation(); goTo(i); renderer.domElement.requestPointerLock?.() })
    lanes.append(button)
  })
  const sliders: [keyof CameraSettings, string, number, number, number][] = [
    ['fov', 'Field of view', 70, 110, 1], ['sensitivity', 'Mouse sensitivity', 0.2, 3, 0.05], ['bob', 'Head bob', 0, 1.5, 0.05],
    ['speedFov', 'Wider view at speed', 0, 1.5, 0.05], ['tilt', 'Wall-run tilt', 0, 1.5, 0.05], ['landing', 'Landing dip', 0, 1.5, 0.05],
  ]
  const box = document.querySelector('#settings')!
  for (const [key, label, min, max, step] of sliders) {
    const row = document.createElement('label')
    const input = Object.assign(document.createElement('input'), { type: 'range', min: String(min), max: String(max), step: String(step), value: String(view.settings[key]) })
    const value = Object.assign(document.createElement('span'), { textContent: String(view.settings[key]) })
    input.addEventListener('input', () => { view.settings[key] = Number(input.value); value.textContent = input.value; saveSettings(view.settings) })
    row.append(Object.assign(document.createElement('b'), { textContent: label }), input, value)
    box.append(row)
  }
  document.querySelector('#reset')!.addEventListener('click', e => {
    e.stopPropagation(); view.settings = { ...DEFAULT_SETTINGS }; saveSettings(view.settings)
    box.querySelectorAll('input').forEach((input, i) => { input.value = String(view.settings[sliders[i][0]]); (input.nextElementSibling as HTMLElement).textContent = input.value })
  })
  document.querySelector('#overlay')!.addEventListener('click', () => renderer.domElement.requestPointerLock?.())
}
