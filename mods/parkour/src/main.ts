import * as THREE from 'three'
import { Sky } from 'three/addons/objects/Sky.js'
import { ParkourCamera, DEFAULT_SETTINGS, saveSettings, type CameraSettings } from './camera/camera'
import { Controls } from './input/input'
import { Mover, type MoveEvent } from './movement/mover'
import { CollisionWorld } from './world/collision'
import { SPOTS, buildGreybox } from './world/greybox'
import { inWater } from './world/setpieces'
import './style.css'

/** The simulation's step: 120 a second, whatever the screen's frame rate. */
const STEP = 1 / 120

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
renderer.setSize(innerWidth, innerHeight)
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.9
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
document.querySelector('#game')!.append(renderer.domElement)

const scene = new THREE.Scene()
const view = new ParkourCamera(innerWidth / innerHeight)

// ---- The sky: an afternoon sun behind you as you run the course (so its faces are lit and read), haze far off.
const sky = new Sky()
sky.scale.setScalar(4000)
const sun = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(58), THREE.MathUtils.degToRad(30))
sky.material.uniforms.turbidity.value = 6
sky.material.uniforms.rayleigh.value = 2.2
sky.material.uniforms.mieCoefficient.value = 0.006
sky.material.uniforms.mieDirectionalG.value = 0.86
sky.material.uniforms.sunPosition.value.copy(sun)
scene.add(sky)
scene.fog = new THREE.Fog(0xaebdd0, 90, 950)
scene.add(new THREE.HemisphereLight(0xd6e2ff, 0x6a5e62, 1.6))
const light = new THREE.DirectionalLight(0xffe2c4, 3.0)
light.position.copy(sun).multiplyScalar(120)
light.castShadow = true
light.shadow.mapSize.set(2048, 2048)
light.shadow.camera.left = -45; light.shadow.camera.right = 45; light.shadow.camera.top = 45; light.shadow.camera.bottom = -45
light.shadow.camera.near = 1; light.shadow.camera.far = 300
light.shadow.bias = -0.0004; light.shadow.normalBias = 0.03
scene.add(light, light.target)

// ---- The greybox: one mesh, drawn with a 1 m grid on everything so distances and speed read at a glance.
function gridTexture() {
  const size = 256, canvas = Object.assign(document.createElement('canvas'), { width: size, height: size })
  const g = canvas.getContext('2d')!
  g.fillStyle = '#d9d9d9'; g.fillRect(0, 0, size, size)
  g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2
  for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(i * size / 4, 0); g.lineTo(i * size / 4, size); g.moveTo(0, i * size / 4); g.lineTo(size, i * size / 4); g.stroke() }
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 4; g.strokeRect(0, 0, size, size)
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy()
  return texture
}
const { geometry, decor, sharks } = buildGreybox()
scene.add(decor)
const world = new CollisionWorld(geometry)
const course = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: gridTexture(), vertexColors: true, roughness: 0.82, metalness: 0.02, side: THREE.DoubleSide }))
course.castShadow = course.receiveShadow = true
scene.add(course)

// ---- Far off: a city of towers in the haze, so the roofs feel high up and somewhere.
{
  const towers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x8a8f9c, roughness: 0.9 }), 260)
  const m = new THREE.Matrix4(), q = new THREE.Quaternion()
  let seed = 11
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < towers.count; i++) {
    const angle = random() * Math.PI * 2, distance = 180 + random() * 650
    const w = 18 + random() * 40, h = 40 + random() * random() * 260
    m.compose(new THREE.Vector3(Math.cos(angle) * distance, h / 2 - 70, Math.sin(angle) * distance - 80), q, new THREE.Vector3(w, h, w * (0.6 + random() * 0.8)))
    towers.setMatrixAt(i, m)
  }
  scene.add(towers)
}

// ---- Play.
const mover = new Mover(world, SPOTS[0].at.clone())
const controls = new Controls(renderer.domElement)
controls.onLook = (dx, dy) => view.look(dx, dy)
const goTo = (index: number) => {
  const spot = SPOTS[index]
  if (!spot) return
  mover.teleport(spot.at.clone().setY(spot.at.y + 0.05)); view.yaw = spot.yaw; view.pitch = 0
}
controls.onKey = code => {
  const digit = /^Digit([0-9])$/.exec(code)
  if (digit) goTo(digit[1] === '0' ? 9 : Number(digit[1]) - 1)
  if (code === 'Minus') goTo(10)
  if (code === 'Equal') goTo(11)
  if (code === 'KeyR') goTo(0)
}

/** After each step: the sharks, and the water. */
function hazards() {
  if (sharks.bites(mover.clock, mover.feet, mover.height, 0.34)) mover.knock('bitten')
  else if (inWater(mover.feet)) mover.knock('splash')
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
    const events = mover.drain()
    view.update(STEP, mover, mover.feet, events, want.right ?? 0)
  }
  view.update(0, mover, mover.feet, [], 0)
  sharks.update(mover.clock)
  drawFrame()
  return { state: mover.state, speed: mover.speed, feet: mover.feet.toArray() }
}
const probe = { mover, view, spots: SPOTS, goTo, advance, setInput: (input: typeof scripted) => { scripted = input } }
;(window as unknown as { __parkour: typeof probe }).__parkour = probe

const hud = { state: document.querySelector<HTMLElement>('#hud-state')!, speed: document.querySelector<HTMLElement>('#hud-speed')!, overlay: document.querySelector<HTMLElement>('#overlay')! }
const previous = new THREE.Vector3(), shown = new THREE.Vector3()
let carried: MoveEvent[] = [], accumulator = 0, last = performance.now()

function drawFrame() {
  light.position.copy(view.camera.position).addScaledVector(sun, 120); light.target.position.copy(view.camera.position)
  hud.state.textContent = mover.state
  hud.speed.textContent = `${mover.speed.toFixed(1)} m/s`
  hud.overlay.hidden = controls.locked || !!scripted || manual
  renderer.render(scene, view.camera)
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
  // Draw between the last two steps, so motion is smooth at any refresh rate.
  shown.lerpVectors(previous, mover.feet, accumulator / STEP)
  if (mover.feet.distanceTo(previous) > 3) shown.copy(mover.feet)
  sharks.update(mover.clock)
  view.update(dt, mover, shown, carried, input.right)
  carried = []
  drawFrame()
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight)
  view.camera.aspect = innerWidth / innerHeight; view.camera.updateProjectionMatrix()
})

// ---- The pause card: what the keys do, the test lanes, and the camera settings.
{
  const lanes = document.querySelector('#lanes')!
  SPOTS.forEach((spot, i) => {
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
