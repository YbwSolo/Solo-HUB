import * as THREE from 'three'
import { Sky } from 'three/addons/objects/Sky.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { GradeShader } from './look/grade'
import { Atmosphere } from './look/atmosphere'
import { makeMaterials } from './look/materials'
import { Skyline } from './look/skyline'
import { Props } from './look/props'
import { Diamonds, type Gem } from './look/diamonds'
import { CourseLook } from './look/courseLook'
import { Weather } from './look/weather'
import { Rift } from './look/rift'
import { Viewmodel } from './look/viewmodel'
import { PLACES as RUN_PLACES, YARD_PLACE, blend } from './look/worlds'
import { YARD as YARD_SIZE, buildYard, inYard, nearestSpawn } from './world/arena/yard'
import type { Checkpoint, Course } from './world/course/monolith'
import { BUILDERS } from './world/course/places'
import { SURF_BUILDERS } from './world/surf/maps'
import { SURF_TOP, type SurfMap } from './world/surf/line'
import { CHALLENGE_KEY, board as challengeBoard, dayEnds, readBook, settle, tell, tellFriends, turn, weekEnds, type Event as Happening, type FriendEvent, type Stat } from './game/challenges'
import { TITLES, holds, titleName, worn } from './game/titles'
import { EMOTES } from './look/emotes'
import { TAG, TAG_KEY, TAG_POINTS, tagKept, tagPlayed } from './game/tag'
import { RIDE_POINTS, SURF_KEY, SURF_LAYOUT, SURF_MAPS, SURF_PAR, dayOf, rode, surfKept, surfProgress, type SurfKept } from './game/surf'
import { floorNear, nearSwing, nearZip, onVent, type Boost, type Hoop, type Swing, type Vent, type Zip } from './world/course/path'
import { Ropes } from './look/ropes'
import { deckSign, wallSign } from './look/signs'
import { SWING } from './movement/tuning'
import { GUARD, Guards, type Guard } from './game/guards'
import { GuardFigures } from './look/guardFigures'
import { Menu, syncRanges, type PlaceCard, type Results } from './ui/menu'
import { Studio } from './ui/studio'
import { Minimap } from './ui/minimap'
import { loadPrefs, nearestSkin, savePrefs } from './game/prefs'
import { TATTOOS } from './look/tattoos'
import { Run, DISTRICT_NAMES, formatTime, type RunEvent } from './game/run'
import { ParkourCamera, DEFAULT_SETTINGS, saveSettings, type CameraSettings } from './camera/camera'
import { Controls } from './input/input'
import { Mover, type MoveEvent } from './movement/mover'
import { CollisionWorld } from './world/collision'
import { Endless, type Section } from './world/endless/endless'
import { SPOTS, buildGreybox } from './world/greybox'
import { inWater, type Sharks } from './world/setpieces'
import type { Space } from './world/space'
import { Sound } from './audio/sound'
import { chunked } from './look/chunks'
import { OWN_LAYOUT, ghostKey, readGhost, writeGhost } from './game/ownghost'
import { ACTS, Recorder, actOf, ghostTimeAt, loadTape, sample, sampled, saveTape, type Tape } from './look/ghost'
import { RunnerFigure } from './look/runner'
import { RunnerPage, RunnerStage } from './ui/runnerPage'
import { LobbyStage } from './look/lobbyStage'
import { specialKey, specialLook } from './look/specials'
import { CasesPage } from './ui/cases'
import { design, designCanvas } from './look/designs'
import { bodyCanvas, bodyInk, bodyShape } from './look/bodyink'
import { artKey, shrink, type Art } from './look/art'
import { held, loadPed, pedTemplate } from './look/ped'
import { SLOTS, piece, type Slot } from './look/clothes'
import type { SkinPaint } from './look/skinpaint'
import { Photo } from './ui/photo'
import { Replay } from './ui/replay'
import { Stats } from './game/stats'
import { Editor, type EditHost } from './ui/editor'
import { isOwnId, isSolid, moversOf, solidsOf, type Added, type Edit, type Own, type PieceKind, type Vec } from './game/edit'
import { Worlds, intoPart, outOfPart, type Part } from './world/worlds'
import { TIMES_KEY, countable, printOf as courseOf, readTimes, record } from './game/mytimes'
import { drawMyMaps } from './ui/mymaps'
import { PlayCard } from './ui/ownroom'
import { CommunityPage, communityOn, thumbFrom } from './ui/community'
import { BLANK as BLANK_RULES, buildBlank } from './world/blank'
import { PLAY as EDIT_PLAY, boostOf, colourOf, doingOf, finishAt, moverAt, onPad, portalAt, reached, spinAt, through, touches, upFor, type Doing } from './game/edit-play'
import { frameOf, pieceGeometry, solidsGeometry } from './world/edit-solids'
const DOWNV = new THREE.Vector3(0, -1, 0), v3a = new THREE.Vector3(), v3b = new THREE.Vector3()
import { RACER_COLOURS, Race, type RaceRules } from './game/race'
import { RacePage, racerName } from './ui/racePage'
import { boardsHere, giveSurf, giveTime, readBoard, readSurf } from './game/board'
import { Earned } from './game/earned'
import { DEFAULT_KNIFE } from './game/knives'
import { camoLevel, OLD_SKIN } from './game/earn'
const CAMOS_KEPT = 'runaway-camos-kept'
import { FEATS, LEVELS, featId, featsOf, ledger, pointsFor } from './game/earn'
import { JOOKA_GIFT, JUMP } from './movement/tuning'
import { BOOST_KEY, boostOf as boostNamed, cleanBoosts, held as heldBoosts, nextBoost, type Boost as Upgrade } from './game/boosts'
/** A boost's gift of speed (game/boosts.ts; Perfect Run, Adrenaline), set by the stage each frame; and its higher jump. */
let boostGift: typeof JOOKA_GIFT | null = null, boostJump = 0
/** Rocket Jump is spent on one jump: set where the boost is kept. */
let boostRocketSpent = () => false
const FLOW_GIFT = { sprint: 0.6, flowMax: 4, flowGain: 1.3, flowDrain: 0, accel: 1.1, drag: 0.5 }, PERFECT_GIFT = { sprint: 4.6, flowMax: 7, flowGain: 2.5, flowDrain: 0.2, accel: 2.4, drag: 0.4 }, RUSH_GIFT = { sprint: 2.2, flowMax: 3, flowGain: 1.4, flowDrain: 0.6, accel: 1.5, drag: 0.7 }
import { outfits } from './look/outfits'
import { PAR as RUN_PARS, medalFor, nextMedal } from './game/medals'
import './style.css'

/** The simulation's step: 120 a second, whatever the screen's frame rate. */
const STEP = 1 / 120
/** How fast time is running (1, or less while locked onto a guard and at the moment of a takedown). */
let timeScale = 1
/** `?gym` opens the movement greybox instead of the city. */
const PARAMS = new URLSearchParams(location.search)
/** Ask for the pointer: refused without a click (a race's count, an unfocused window), and that is no error. */
const askLock = () => { try { (renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined)?.catch?.(() => {}) } catch { /* refused */ } }
const GYM = PARAMS.has('gym')
/** The run through the places is the game; `?mode=endless` opens the endless city (a preview). */
const COURSE = !GYM && PARAMS.get('mode') !== 'endless'
/** `?mode=surf`: the surf maps (world/surf), run by the same stage as the places, each map a run of its own. */
const SURF = COURSE && PARAMS.get('mode') === 'surf'
/**
 * `?edit`: the map editor (ui/editor.ts) over the run's places and The Yard. Nothing done on this page counts for
 * anything or is kept, but the edits themselves: every other thing the game would write down is refused here.
 */
const EDIT = COURSE && !SURF && PARAMS.has('edit')
/** `?edit&play=<id>`: a map of one's own, only to be run (from the menu's My maps); the editor is not shown. */
const MYPLAY = EDIT && isOwnId(PARAMS.get('play')) ? PARAMS.get('play')! : null
/** `?edit&join=<code>`: a friend's room on their own map (from 0.58.0): their map comes through the room, and is raced here. */
const MYJOIN = EDIT && /^[A-Za-z0-9]{4,8}$/.test(PARAMS.get('join') ?? '') ? PARAMS.get('join')! : null
if (EDIT) {
  const set = Storage.prototype.setItem, remove = Storage.prototype.removeItem
  Storage.prototype.setItem = function (key: string, value: string) { if (this !== localStorage || key.startsWith('runaway-edit')) set.call(this, key, value) }
  Storage.prototype.removeItem = function (key: string) { if (this !== localStorage || key.startsWith('runaway-edit')) remove.call(this, key) }
}

// (If the computer will not give the page its graphics, which a browser can do for a while after the graphics
// were lost, say so and offer to try again, rather than leave a black window.)
const renderer = (() => {
  try { return new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }) }
  catch (error) {
    const box = Object.assign(document.createElement('div'), { innerHTML: '<b>Runaway could not start its graphics.</b><span>Close other games or heavy tabs, then try again. If it keeps happening, restart Solo Hub.</span><button>Try again</button>' })
    box.style.cssText = 'position:fixed;inset:0;z-index:99;display:grid;place-content:center;justify-items:center;gap:12px;padding:24px;text-align:center;font:16px/1.4 system-ui,sans-serif;color:#f4f0f9;background:#07070b'
    box.querySelector('button')!.addEventListener('click', () => location.reload())
    document.body.append(box)
    throw error
  }
})()
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
renderer.setSize(innerWidth, innerHeight)
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = GYM ? 0.9 : COURSE ? 0.95 : 0.62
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
const worldPass = new RenderPass(scene, view.camera)
composer.addPass(worldPass)
// Ambient occlusion: the soft dark in every corner, under every lip and between every fin. (Graphics: Fast
// turns it off.)
const ao = new GTAOPass(scene, view.camera, innerWidth, innerHeight)
ao.updateGtaoMaterial({ radius: 1.4, distanceExponent: 1.5, thickness: 2, scale: 1.1, samples: 12 })
ao.blendIntensity = 0.9
// Only solid things cast occlusion: not sprites, glows, glass or light beams (they would leave dark boxes).
;(ao as unknown as { _overrideVisibility: () => void; _visibilityCache: THREE.Object3D[] })._overrideVisibility = function (this: { _visibilityCache: THREE.Object3D[] }) {
  const cache = this._visibilityCache
  scene.traverse(o => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined
    const skip = (o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite || (m && !Array.isArray(m) && m.transparent)
    if (skip && o.visible) { o.visible = false; cache.push(o) }
  })
}
composer.addPass(ao)
// Your arms, over everything, in their own little scene: never in a wall, never fogged, but bloomed and graded.
const arms = new Viewmodel(`${import.meta.env.BASE_URL}fps/arms.glb`)
arms.resize(innerWidth / innerHeight)
const armsPass = new RenderPass(arms.scene, arms.camera)
armsPass.clear = false; armsPass.clearDepth = true
composer.addPass(armsPass)
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.3, 0.55, 0.92)
composer.addPass(bloom)
composer.addPass(new OutputPass())
const grade = new ShaderPass(GradeShader)
composer.addPass(grade)
const QUALITY_KEY = 'parkour-graphics'
let quality = (() => { try { return localStorage.getItem(QUALITY_KEY) ?? 'high' } catch { return 'high' } })()
// High: ambient occlusion, a sharper picture on a dense screen. Fast: neither. Fastest: nor are edges smoothed
// (the picture is not drawn four samples a pixel), which is the dearest thing left on a slow graphics card.
// Low-spec (an older PC, a laptop's own graphics, a MacBook): all of that, and the picture is drawn at three
// quarters of the window's size and scaled up, nothing throws a shadow, and bright things do not bloom.
const applyQuality = () => {
  const low = quality === 'low'
  ao.enabled = quality === 'high'
  bloom.enabled = !low
  const ratio = quality === 'high' ? Math.min(devicePixelRatio, 1.5) : low ? 0.75 : 1
  renderer.setPixelRatio(ratio)
  const samples = quality === 'max' || low ? 0 : 4
  for (const t of [composer.renderTarget1, composer.renderTarget2]) if (t.samples !== samples) { t.samples = samples; t.dispose() }
  // (The composer keeps a ratio of its own, from when it was made: without this a dense screen, a MacBook's,
  // was still drawn at its full size on Fast and Fastest.)
  composer.setPixelRatio(ratio)
  scene.traverse(o => { const l = o as THREE.DirectionalLight; if (l.isDirectionalLight) { l.userData.shadows ??= l.castShadow; l.castShadow = !!l.userData.shadows && !low } })
}
applyQuality()
/** Graphics set by the game itself (never over a choice the player made): told once, in the game. */
let qualityChosen = (() => { try { return localStorage.getItem(QUALITY_KEY) !== null } catch { return true } })()

/** One world or the other: what the body runs in, what is drawn, where the sharks are, where the light goes. */
type Stage = { course?: boolean; feats?: () => string[]; legs?: () => (number | null | undefined)[]; bestRun?: () => number | undefined; inRace?: () => boolean; surf?: () => SurfKept; picked?: () => string; begin?: () => void; warm?: () => boolean; startAt?: (index: number) => void; places?: () => PlaceCard[]; bests?: () => [string, string][]; respawn?: () => boolean; restart?: () => void; running?: () => boolean; focus?: (held: boolean, realDt: number) => number; strike?: () => boolean; rush?: () => { charge: number; left: number }; boards?: () => string[]; board?: (i: number, jooka?: boolean) => Promise<import('./ui/menu').BoardView | string>; giveBests?: () => void; relook?: () => void; replayer?: Replay; canReplay?: (which: 'last' | 'best') => boolean; replay?: (which: 'last' | 'best') => boolean; edit?: EditHost; air?: () => { rain: number; snow: number; wind: number; embers: number; works: number }; fire?: () => void; boost?: () => void; nextBoost?: () => void; over?: () => boolean; runs?: () => { when: string; time: string; diamonds: string }[]; hud?: () => { top: string; sub?: string; progress?: number; gap?: { text: string; better: boolean } | null; right: string }; space: Space; start: THREE.Vector3; startYaw: number; sharks: () => Sharks[]; follow(at: THREE.Vector3): void; update(at: THREE.Vector3): void; metres(at: THREE.Vector3): number; tick(dt: number): RunEvent[] }

function cityStage(): Stage & { endless: Endless; goMetres(m: number): void } {
  const materials = makeMaterials(renderer)
  const atmosphere = new Atmosphere(scene, renderer)
  atmosphere.loadSky(`${import.meta.env.BASE_URL}sky/sky.hdr`, scene, renderer)
  const skyline = new Skyline(scene, materials)
  const props = new Props()
  // Diamonds over the lines; beacons, columns of light, one per district.
  const diamonds = new Diamonds(scene)
  const beamShape = new THREE.CylinderGeometry(1.1, 1.1, 600, 24, 1, true).translate(0, 300, 0)
  const beamLook = () => new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 0.9, 0.6), transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide })
  type Live = { section: Section; group: THREE.Group; gems: Gem[]; beams: { mesh: THREE.Mesh; lit: boolean }[] }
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
    // One in five is a rose diamond (worth more): which ones is fixed by where they are.
    const gems = section.sparks.map(p => { const g = diamonds.make(new THREE.Vector3(p.x, p.y, p.z), Math.abs(Math.round(p.z * 7)) % 5 === 0); group.add(g.root); return g })
    const beams = section.beacons.map(b => { const m = new THREE.Mesh(beamShape, beamLook()); m.position.set(b.x, b.y, b.z); group.add(m); return { mesh: m, lit: false } })
    live.push({ section, group, gems, beams })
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
      diamonds.update(dt)
      for (const l of live) {
        for (let i = l.gems.length - 1; i >= 0; i--) {
          const g = l.gems[i]
          diamonds.animate(g, clock, dt)
          if (g.root.position.distanceTo(body) < 1.5) {
            diamonds.burst(g)
            l.group.remove(g.root); l.gems.splice(i, 1)
            out.push(run.spark(mover.flow, g.rare))
            mover.flow = Math.min(1, mover.flow + 0.05)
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

/**
 * The run: place after place, each its own world with its own weather, joined by rifts. A timer from the start
 * line to the last rift, checkpoints in every place (a fall puts you back at the last one, facing on), diamonds to
 * collect, your best time and best haul kept. Coming through a rift you keep your speed.
 */
/** Tag: the whole rounds played that counted (the first of a day). */
const tagBook = tagKept(localStorage.getItem(TAG_KEY))
/** The run's places as they are laid now: a best time from an older layout is not one to race. */
const RUN_LAYOUT = 17, RUN_KEY = 'parkour-run', FEATS_KEY = 'runaway-feats'
/** Two solid geometries as one to collide with: their places, their triangles and what each is made of. */
function joined(a: THREE.BufferGeometry, b: THREE.BufferGeometry) {
  const pa = a.getAttribute('position'), pb = b.getAttribute('position'), sa = a.getAttribute('surface'), sb = b.getAttribute('surface'), ia = a.index!, ib = b.index!
  const position = new Float32Array((pa.count + pb.count) * 3), surface = new Float32Array(pa.count + pb.count), index = new Uint32Array(ia.count + ib.count)
  position.set(pa.array as Float32Array); position.set(pb.array as Float32Array, pa.count * 3)
  for (let i = 0; i < pa.count; i++) surface[i] = sa ? sa.getX(i) : 0
  for (let i = 0; i < pb.count; i++) surface[pa.count + i] = sb ? sb.getX(i) : 0
  for (let i = 0; i < ia.count; i++) index[i] = ia.getX(i)
  for (let i = 0; i < ib.count; i++) index[ia.count + i] = ib.getX(i) + pa.count
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(position, 3)); g.setAttribute('surface', new THREE.BufferAttribute(surface, 1)); g.setIndex(new THREE.BufferAttribute(index, 1))
  return g
}
function courseStage(): Stage {
  // The run through the ten places, or (SURF) the surf maps: the same stage, with a map for a place. On the
  // surf maps each map is a run of its own (its clock, its best, its ghost, its board), nothing is a race, and
  // there are no feats, guards or rush.
  const PLACES = SURF ? SURF_MAPS : RUN_PLACES, PAR = SURF ? SURF_PAR : RUN_PARS, RUN_PAR = PAR.reduce((a, b) => a + b, 0)
  const materials = makeMaterials(renderer)
  const look = new CourseLook(scene, renderer)
  const weather = new Weather(scene)
  const props = new Props()
  const diamonds = new Diamonds(scene)
  const courses: (Course & { vents?: Vent[]; zips?: Zip[]; boosts?: Boost[]; hoops?: Hoop[]; swings?: Swing[]; guards?: { at: THREE.Vector3; yaw: number }[] })[] = (SURF ? SURF_BUILDERS : BUILDERS).map(build => build())
  /** The Yard (world/arena/yard.ts): where tag is played. It is not one of the run's places: it stands after them, is made when a room first wants it, and nothing of the run (its places, its totals, its boards) knows of it. */
  const YARD = SURF ? -1 : PLACES.length
  /**
   * The blank base (world/blank.ts): what a map of one's own is built on. Only on the editor's page, after the
   * yard, made when first asked for, and (like the yard) unknown to the run. Its name and its look are those of
   * the map of one's own that is open.
   */
  const BLANK = EDIT ? PLACES.length + 1 : -2
  const blankMeta: typeof YARD_PLACE = { ...YARD_PLACE, key: 'blank', name: 'My map' }
  const meta = (i: number) => i === YARD ? YARD_PLACE : i === BLANK ? blankMeta : PLACES[i]
  const placeOf = (course: typeof courses[number], i: number) => {
    const group = new THREE.Group()
    const keys = course.geometry.userData.materials as string[]
    const solid = new THREE.Mesh(course.geometry, keys.map(k => materials.get(k) ?? materials.get('grey')!))
    solid.castShadow = solid.receiveShadow = true
    group.add(solid)
    for (const [key, g] of course.decor) {
      // (In pieces by where it is, so that only what a pass can see is drawn: look/chunks.ts.)
      for (const piece of chunked(g)) {
        const mesh = new THREE.Mesh(piece, materials.get(key) ?? materials.get('grey')!)
        // (Nothing lit from inside and nothing painted flat on the ground throws a shadow: window slits, lamps,
        // strips of light, pools of light, lane marks, pads.)
        mesh.castShadow = !/^(light|lamp|neon|gold|warn|ice|slit|pool|shaft)|Strip$/.test(key) && !['chevron', 'laneMark', 'boostPad', 'glassRoof'].includes(key)
        mesh.receiveShadow = true
        group.add(mesh)
      }
    }
    props.place(course.props, group)
    // The way on: a rift into the next place, or (in the last) back home, which ends the run.
    const f = course.finish, next = i === YARD || i === BLANK ? meta(i) : PLACES[SURF ? i : (i + 1) % PLACES.length]
    const rift = new Rift(!SURF && i === courses.length - 1 ? 0xffd9a0 : next.rift, { top: next.start.skyTop, horizon: next.start.skyHorizon, fog: next.start.fog })
    rift.root.position.set((f.x0 + f.x1) / 2, f.y + 6.6, f.z)
    const z0 = course.checkpoints[0].at.z
    // (The Yard has no way out and no number.)
    // (Its name is on the face of the block you start in front of.)
    if (i === YARD) { rift.root.visible = false; group.add(wallSign(YARD_PLACE.name, 'Tag · nobody leaves', new THREE.Vector3(0, 3.1, YARD_SIZE.mid + 0.03))) }
    else if (i === BLANK) rift.root.visible = false
    else { group.add(rift.root); group.add(deckSign(i, PLACES[i].key, PLACES[i].name, course.checkpoints[0].at)) }
    return { course, group, rift, world: new CollisionWorld(course.geometry), vents: course.vents ?? [], zips: course.zips ?? [], boosts: course.boosts ?? [], hoops: (course.hoops ?? []).map(h => ({ ...h, last: -9 })), swings: course.swings ?? [], posts: course.guards ?? [], z0 }
  }
  const places = courses.map(placeOf)
  let yard: ReturnType<typeof placeOf> | null = null
  /** (For looking at the yard without a room: the checks' pictures. Then nothing puts you back or takes you out of it.) */
  let yardVisit = false
  const theYard = () => yard ??= placeOf(buildYard(), YARD)
  let blank: ReturnType<typeof placeOf> | null = null
  const theBlank = () => blank ??= placeOf(buildBlank(), BLANK)
  /** How low the lowest thing built on the blank base is: a player well below it is put back at the start. */
  let blankLow = 0
  /** Where a race or a round is: the place its rules name, or the arena. */
  const whereOf = (rules: RaceRules) => rules.tag && rules.arena === 'yard' && YARD >= 0 ? YARD : rules.whole ? 0 : Math.max(0, Math.min(places.length - 1, Math.round(rules.place) || 0))
  const KEY = SURF ? SURF_KEY : RUN_KEY, LAYOUT = SURF ? SURF_LAYOUT : RUN_LAYOUT
  type Best = SurfKept & { time?: number; diamonds?: number; splits?: number[]; reached?: number; marks?: Record<string, number>; layout?: number; legs?: (number | null)[] }
  const best = SURF ? surfKept(localStorage.getItem(KEY)) as Best : (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Best } catch { return {} as Best } })()
  // (From layout 16 to 17 only a tenth place came: the nine places' own best times are kept.)
  if (best.layout !== LAYOUT) { const keepLegs = !SURF && best.layout === 16 && LAYOUT === 17; delete best.time; delete best.splits; delete best.marks; if (!keepLegs) delete best.legs; best.layout = LAYOUT }
  const badge = (m: { name: string; colour: number } | null) => m ? ` <u class="medal" style="--m: #${m.colour.toString(16).padStart(6, '0')}" title="${m.name}">◆</u>` : ''
  /** The ten best runs, quickest first. */
  type Kept = { when: string; time: number; diamonds: number; bonus: number; map?: number }
  const RUNS = SURF ? 'runaway-surf-runs' : 'runaway-runs'
  const runs = (() => { try { const r = JSON.parse(localStorage.getItem(RUNS) ?? '{}') as { layout?: number; list?: Kept[] }; return r.layout === LAYOUT && Array.isArray(r.list) ? r.list : [] } catch { return [] as Kept[] } })()
  /** This run's time at each checkpoint passed (place:checkpoint), and how it stands against the best run there. */
  let marks: Record<string, number> = {}, gap: { text: string; better: boolean } | null = null
  const against = (was: number | undefined) => { gap = was === undefined || practice ? null : { text: `${time <= was ? '−' : '+'}${Math.abs(time - was).toFixed(1)}`, better: time <= was }; return gap ? ` · ${gap.text} s` : '' }
  const keep_ = () => { try { localStorage.setItem(KEY, JSON.stringify(best)) } catch { /* not kept */ } }
  const minimap = new Minimap(document.body)
  // The guards: who is where in this place, the figures you see, the lock and the strike.
  const guards = new Guards(), figures = new GuardFigures()
  scene.add(figures.group)
  const guardTotal = courses.reduce((n, c) => n + (c.guards?.length ?? 0), 0)
  let locked: Guard | null = null, lockAge = 0, meter = 1, hitStop = 0, hitAt = Infinity, downs = 0
  // Feats (game/earn.ts): what this go at this place has in it so far, and the feats ever done.
  let legFalls = 0, legGot = 0, legDowns = 0
  const feats = new Set<string>((() => { try { const l = JSON.parse(localStorage.getItem(FEATS_KEY) ?? '[]') as unknown; return Array.isArray(l) ? l.filter((x): x is string => typeof x === 'string') : [] } catch { return [] } })())
  const lockMark = document.querySelector<HTMLElement>('#lock')!, focusBar = document.querySelector<HTMLElement>('#hud-focus')!
  const sight = new THREE.Vector3(), chest = new THREE.Vector3()
  const heading = new THREE.Vector3(), boostPad = materials.get('boostPad') as THREE.MeshBasicMaterial | undefined
  /** A run started from a later place is practice: it does not count for the best time. */
  let practice = false
  // ---- Boosts (from 0.78.0; game/boosts.ts): the book, the one picked, the one going in and the one working.
  let boostBook = (() => { try { return cleanBoosts(JSON.parse(localStorage.getItem(BOOST_KEY) ?? 'null')) } catch { return cleanBoosts(null) } })()
  let boostPick = '', boostIn: { b: Upgrade; wait: number } | null = null, boostOn: { b: Upgrade; left: number } | null = null, reaperWait = 0
  let boostSlow = 1
  boostRocketSpent = () => { if (boostOn?.b.key !== 'rocket') return false; boostOn = null; boostJump = 0; boostHud(); return true }
  const stood = new THREE.Vector3(), knocked = new Map<number, number>(), hudBoost = document.querySelector<HTMLElement>('#hud-boost')
  const boostHud = () => {
    if (!hudBoost) return
    // (Read again: a case opened in the menu may have given one.)
    try { boostBook = cleanBoosts(JSON.parse(localStorage.getItem(BOOST_KEY) ?? 'null')) } catch { /* as it was */ }
    const have = heldBoosts(boostBook)
    if (!have.some(b => b.key === boostPick)) boostPick = have[0]?.key ?? ''
    const on = boostOn ?? (boostIn ? { b: boostIn.b, left: boostIn.b.seconds } : null)
    hudBoost.hidden = !on && !have.length
    const pick = boostNamed(boostPick)
    hudBoost.innerHTML = on ? `<b>${on.b.name}</b><i><u style="width: ${(on.left / on.b.seconds * 100).toFixed(1)}%"></u></i>` : pick ? `<b><kbd>G</kbd> ${pick.name} ×${boostBook[pick.key]}</b><small>${have.length > 1 ? '<kbd>B</kbd> next · ' : ''}${pick.line}</small>` : ''
  }
  /** Back where you last stood (a boost's way of not falling). */
  const toStood = () => { mover.teleport(stood.clone().setY(stood.y + 0.3)); mover.vel.set(0, 0, 0); flashThrough(0x3dff8a) }
  /**
   * A run made (any of it) as Jooka, who is far faster: it is his own kind of run. Nothing of it counts for
   * your best, your medals or the usual boards (it is treated as practice); a whole run from the start goes
   * on Jooka's own board. `fromStart`: it began at the first place.
   */
  let asJooka = false, fromStart = false
  /** The player's points when this run began: what the run was worth is said at its end. */
  let pointsAt = 0, runFeats = 0
  const JBEST = 'runaway-jooka'
  const jbest = (() => { try { const b = JSON.parse(localStorage.getItem(JBEST) ?? '{}') as { layout?: number; time?: number }; return b.layout === LAYOUT ? b : {} } catch { return {} as { layout?: number; time?: number } } })()
  // The ghost: the best run's tape played back beside you, and this run written down in case it beats it.
  /** On the surf maps each map's best ride has a tape of its own. */
  const tapeKey = (i: number) => SURF ? `runaway-ghost-surf${i}` : undefined
  let tape = SURF ? null : best.time ? loadTape(LAYOUT) : null
  /** The surf map last picked: where Play and a restart begin. */
  let pick = SURF ? Math.max(0, Math.min(courses.length - 1, Number(localStorage.getItem('runaway-surf-map')) || 0)) : 0
  let rings = 0
  const recorder = new Recorder(), ghost = new RunnerFigure({ ...prefs.runner, trail: 'off' }, true), ghostAt = new THREE.Vector3(), ghostNext = new THREE.Vector3()
  ghost.dim = 0.75
  scene.add(ghost.root)
  // Watch it back: the run just finished (or the best one), played again from cameras that cut.
  let lastTape: Tape | null = null
  const replay = new Replay(scene, {
    enter: i => enter(i, false, true),
    blocked: (from, to) => { const d = to.clone().sub(from), len = d.length(); return len > 0.01 ? here().world.raycast(from, d.multiplyScalar(1 / len), len)?.distance ?? null : null },
    frame: (at, camera, dt) => {
      clock += dt
      progress = progressOf(at)
      look.apply(blend(meta(index).start, meta(index).end, progress))
      weather.update(look.look, camera.position, clock, dt)
    },
    name: i => PLACES[i].name,
    time: s => formatTime(s, true),
    photo: camera => { const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ'); photo.enter(camera, e.y, e.x) },
    photoOpen: () => photo.open,
    done: () => { enter(pick, false, true); mover.vel.set(0, 0, 0); mover.flow = 0; ghost.hide() },
  }, prefs.runner)
  let ghostHere: { x: number; z: number } | null = null, ghostCursor = 0, ghostTick = 0
  let mapAt = 0, primeGhost = 0.25
  // A race: the run in hand belongs to it from the count to the line; the others are runners of light.
  let racing: { rules: RaceRules; goAt: number; counted: number } | null = null
  const others = new Map<number, { fig: RunnerFigure; tag: THREE.Sprite; at: THREE.Vector3; to: THREE.Vector3; seen: boolean; look: string; cheered?: boolean }>()
  const raceHud = document.querySelector<HTMLElement>('#race-hud')!
  let raceHudAt = 0
  /** A name over a runner's head, and under it the title they wear (game/titles.ts), if any. */
  const nameTag = (name: string, colour: number, title = '') => {
    const c = Object.assign(document.createElement('canvas'), { width: 256, height: title ? 96 : 64 }), g = c.getContext('2d')!
    g.font = '600 34px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
    g.fillStyle = 'rgba(6,8,12,0.55)'; const w = Math.min(240, g.measureText(name).width + 28); g.fillRect(128 - w / 2, 12, w, 40)
    g.fillStyle = `#${colour.toString(16).padStart(6, '0')}`; g.fillRect(128 - w / 2, 48, w, 4); g.fillStyle = '#fff'; g.fillText(name, 128, 32)
    if (title) {
      g.font = 'italic 600 22px "Barlow Condensed", "Arial Narrow", sans-serif'
      const tw = Math.min(240, g.measureText(title.toUpperCase()).width + 22)
      g.fillStyle = 'rgba(6,8,12,0.55)'; g.fillRect(128 - tw / 2, 56, tw, 30); g.fillStyle = '#ffd36a'; g.fillText(title.toUpperCase(), 128, 72)
    }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false }))
    // (Taller with a title, and its middle moved so that the name stays where it was.)
    s.scale.set(2.2, title ? 0.825 : 0.55, 1); if (title) s.center.set(0.5, 2 / 3); s.renderOrder = 6
    return s
  }
  const dropOthers = () => { for (const o of others.values()) { scene.remove(o.fig.root, o.tag) } others.clear(); raceHud.hidden = true; itMark.visible = false; document.body.classList.remove('it') }
  // Tag (game/tag.ts): a red mark over whoever is it, a red edge to your own picture when it is you.
  const itMark = (() => {
    const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), g = c.getContext('2d')!
    g.translate(64, 64); g.rotate(Math.PI / 4); g.fillStyle = '#ff2038'; g.fillRect(-34, -34, 68, 68); g.rotate(-Math.PI / 4)
    g.fillStyle = '#fff'; g.font = 'italic 800 46px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('IT', 0, 3)
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, depthTest: false, fog: false }))
    sp.scale.set(0.9, 0.9, 1); sp.renderOrder = 7; sp.visible = false
    return sp
  })()
  scene.add(itMark)
  let touchWait = 0, chalWait = 0
  const nameOf = (id: number) => race.racers.get(id)?.name.replace(/[&<>]/g, '') ?? 'Someone'
  // Someone's Shoulder Charge (game/boosts.ts): thrown the way they hit you, and up.
  race.onKnock = (x, z) => { mover.shove(new THREE.Vector3(x * 15, 0, z * 15), 0.15); mover.launch(6); flashThrough(0xff3a2a); sound.hit(); say('Knocked', 'Shoulder Charge', 'Someone slid into you', 1400) }
  race.onTag = (it, was) => {
    document.body.classList.toggle('it', it === race.id && race.live)
    if (!racing?.rules.tag) return
    if (it === race.id) { say('Tag', 'You are it', was >= 0 ? `${nameOf(was)} got you. Catch someone` : 'Count to four, then catch someone', 2400); flashThrough(0xff2030); sound.hit() }
    else if (was === race.id) { say('Tag', 'Tagged', `${nameOf(it)} is it. Run`, 1800); sound.checkpoint() }
    else if (was >= 0) say('Tag', `${nameOf(it)} is it`, '', 1400)
  }
  // The hanging lines you swing on.
  const ropes = new Ropes()
  scene.add(ropes.group)
  // Hints: a line the first time you come up to each kind of thing, never twice.
  const HINTS = 'runaway-hints', hintEl = document.querySelector<HTMLElement>('#hint')!
  const told = new Set<string>((() => { try { return JSON.parse(localStorage.getItem(HINTS) ?? '[]') as string[] } catch { return [] } })())
  const LINES: Record<string, [string, string]> = {
    start: ['Run', '<kbd>W</kbd> run · <kbd>Shift</kbd> sprint · <kbd>Space</kbd> jump. The clock starts at the first line.'],
    jump: ['Double jump', 'Press <kbd>Space</kbd> again in the air: more height, and it turns you the way you steer.'],
    wall: ['Wall-run', 'Jump at the wall and keep <kbd>W</kbd> held. You run along it. <kbd>Space</kbd> kicks you off.'],
    wallup: ['Run up it', 'On a wall, <b>look up</b>: you run up it. Jump across to the next and climb that.'],
    walljump: ['Wall to wall', '<kbd>Space</kbd> on a wall throws you to the one facing it. You keep your speed.'],
    slide: ['Slide', 'Hold <kbd>C</kbd> to slide: under a beam, or down a slope, where it pulls you faster. Jump out of it to keep the speed.'],
    surf: ['Surf', 'Land on the slope and steer <b>into</b> it. It carries you, faster and faster.'],
    zip: ['Zip line', 'Jump at the cable. You catch it and ride it down. <kbd>Space</kbd> lets go early.'],
    swing: ['Hanging line', 'Jump out towards the line. You catch it, swing under the hook and it throws you on. Hold on: <kbd>Space</kbd> only lets go once you are past the bottom and on the way up, so it never drops you.'],
    grind: ['Rail', 'Jump onto the rail and you grind down it. <kbd>Space</kbd> hops off.'],
    vent: ['Vent', 'Run over it and it throws you. Steer in the air.'],
    boost: ['Boost strip', 'Run over the lit strip for a kick of speed that carries.'],
    hoop: ['Ring', 'Go through the ring in the air for a burst.'],
    guard: ['Guard', '<kbd>Click</kbd> when he is in front of you to go through him. Hold <kbd>Q</kbd> to slow time and lock on.'],
    surfmap: ['Surf', 'Run off the deck and come down onto the ramp. <b>Steer into it</b>: <kbd>A</kbd> or <kbd>D</kbd>, towards the ramp. It carries you.'],
    surfface: ['The face', '<b>Look down</b> and you drop down the face and gain speed. <b>Look up</b> and you climb it. Leave a ramp high: come over the start of the next one.'],
    rush: ['Rush is charged', 'Press <kbd>E</kbd>: a kick, then a higher top speed for a few seconds. Diamonds charge it.'],
    flow: ['Flow', 'The bar under your speed. Chain moves without stopping and your top speed climbs.'],
  }
  let hintUntil = 0, hintNext = 0
  const hint = (key: string) => {
    if (!prefs.hints || told.has(key) || clock < hintNext) return
    told.add(key); try { localStorage.setItem(HINTS, JSON.stringify([...told])) } catch { /* not kept */ }
    const [title, line] = LINES[key]
    hintEl.innerHTML = `<b>${title}</b><span>${line}</span>`
    hintEl.classList.remove('on'); void hintEl.offsetWidth; hintEl.classList.add('on')
    hintUntil = clock + 4.6; hintNext = clock + 5
    sound.menu('tab')
  }
  /** What is coming up, for the hints: looked for a few times a second, and only while there is still something to teach. */
  const ahead = new THREE.Vector3()
  const coach = (feet: THREE.Vector3) => {
    if (hintUntil && clock > hintUntil) { hintEl.classList.remove('on'); hintUntil = 0 }
    if (!prefs.hints || told.size >= Object.keys(LINES).length || clock < hintNext) return
    const p = here(), fwd = heading.set(-Math.sin(view.yaw), 0, -Math.cos(view.yaw))
    const near = (at: THREE.Vector3, within: number) => { ahead.subVectors(at, feet); const d = Math.hypot(ahead.x, ahead.z); return d < within && ahead.x * fwd.x + ahead.z * fwd.z > d * 0.5 && Math.abs(ahead.y) < 14 }
    if (SURF) {
      // A surf map teaches three things: how to ride, how to go up and down a face, and the rings.
      if (!started) return hint('surfmap')
      if (mover.state === 'surf' && mover.timer > 1.2 && !told.has('surfface')) return hint('surfface')
      if (p.hoops.some(h => near(h.at, 40)) && !told.has('hoop')) hint('hoop')
      return
    }
    if (!started && index === 0) return hint('start')
    // What you have to do something about comes first; what works by itself can wait for another time.
    const want = (key: string, is: boolean) => { if (is && !told.has(key)) { hint(key); return true } return false }
    for (const r of p.course.route) if (r.act && r.act !== 'stand' && r.act !== 'jump' && !told.has(r.act) && near(r.at, 18)) return hint(r.act)
    for (const z of p.zips) if (!z.express && !told.has(z.grind ? 'grind' : 'zip') && near(z.a, 22)) return hint(z.grind ? 'grind' : 'zip')
    if (want('swing', p.swings.some(s => near(s.at, 30)))) return
    if (want('guard', guards.list.some(g => g.state === 'stand' && near(g.at, 26)))) return
    if (want('rush', charge >= 1)) return
    if (want('vent', p.vents.some(v => near(v.at, 14))) || want('boost', p.boosts.some(b => near(b.at, 12))) || want('hoop', p.hoops.some(h => near(h.at, 22)))) return
    if (want('jump', p.course.route.some(r => r.act === 'jump' && near(r.at, 9)))) return
    want('flow', mover.flow > 0.5)
  }
  let index = 0, gems: Gem[] = [], checkpoint: Checkpoint = courses[0].checkpoints[0], started = false, finished = false, time = 0, got = 0, clock = 0, progress = 0
  const splits: number[] = []
  const total = courses.reduce((n, c) => n + c.diamonds.length, 0)
  /** Diamonds on the bonus lines: how many there are, and how many this run has. */
  const bonusTotal = courses.reduce((n, c) => n + c.diamonds.filter(d => d.bonus).length, 0)
  let bonusGot = 0
  /** Rush: diamonds charge it (0 to 1); full, E sets it off. */
  let charge = 0
  /** Charge the rush; a sound when it is ready. */
  const fill = (by: number) => { if (SURF) return; const was = charge; charge = Math.min(1, charge + by); if (was < 1 && charge >= 1) sound.rushReady() }
  const placeAt = (i: number) => i === YARD ? theYard() : i === BLANK ? theBlank() : places[i]
  /** The editor: the diamonds an edit adds (only while it is played), and where playing from it began. */
  let editGems: { at: THREE.Vector3; rare: boolean; bonus?: boolean }[] = [], editStart: Checkpoint | null = null
  const here = () => placeAt(index)
  const placeGems = () => {
    for (const g of gems) scene.remove(g.root)
    gems = [...here().course.diamonds, ...editGems].map(d => { const g = diamonds.make(d.at, d.rare); g.bonus = d.bonus; scene.add(g.root); return g })
  }
  const toCheckpoint = (c: Checkpoint) => { mover.teleport(c.at.clone()); view.yaw = c.yaw; view.pitch = 0; if (c.go) mover.vel.set(-Math.sin(c.yaw) * c.go, 0, -Math.cos(c.yaw) * c.go) }
  /** Into place `i`: its world, its look, its lamps and diamonds; at its start, keeping your speed if you have any. */
  const enter = (i: number, keep = false, quiet = false) => {
    scene.remove(here().group)
    index = i
    const p = here()
    scene.add(p.group)
    mover.world = p.world
    look.setLamps(p.course.lights)
    guards.set(p.posts); figures.set(guards.list); locked = null; hitAt = Infinity
    legFalls = 0; legGot = 0; legDowns = 0
    ghostCursor = 0
    ropes.set(p.swings)
    progress = 0
    // A surf map: its ramps run their own ways, and its best ride's ghost is its own.
    mover.surfing = SURF ? { top: SURF_TOP, run: (p.course as SurfMap).run } : null
    if (SURF) { tape = best.legs?.[i] ? loadTape(LAYOUT, tapeKey(i)) : null; rings = 0 }
    look.apply(meta(i).start)
    placeGems()
    checkpoint = p.course.checkpoints[0]
    const vel = mover.vel.clone(), flow = mover.flow
    toCheckpoint(checkpoint)
    if (keep) { mover.vel.copy(vel); mover.flow = flow }
    if (!quiet) arms.draw()
    if (!SURF && !EDIT && !quiet && i !== YARD && i > (best.reached ?? 0)) { best.reached = i; keep_() }
    minimap.setPlace(p.course.geometry, marksOf(i))
  }
  const marksOf = (i: number) => {
    const c = placeAt(i).course, f = c.finish
    return { route: c.route.map(r => r.at), checkpoints: i === YARD || i === BLANK ? [] : c.checkpoints.slice(1).map(q => q.at), rift: new THREE.Vector3((f.x0 + f.x1) / 2, f.y, f.z), colour: `#${(i === YARD || i === BLANK ? YARD_PLACE : PLACES[SURF ? i : (i + 1) % PLACES.length]).rift.toString(16).padStart(6, '0')}` }
  }
  /**
   * Get place `i` ready before it is needed, so stepping through a rift into it is instant: its shaders compiled,
   * its meshes and textures sent to the graphics card (by drawing it once, small, from above), its sky baked,
   * its map drawn. One place a call; true when every place is ready.
   */
  const warmed = new Set<number>()
  const eye = new THREE.OrthographicCamera(-400, 400, 400, -400, 1, 2000), small = new THREE.WebGLRenderTarget(32, 32)
  // The place you are standing in comes first, so that pressing Play has nothing left to make. A few of its
  // things at a time (each call draws the next few once, small, from above, the rest out of sight), then your
  // hands, then one whole picture as the game draws it: on a slow machine each shader is a moment's work, and
  // all of a place's at once held the page still for seconds.
  let warmHere: { things: THREE.Object3D[]; at: number; step: number } | null = { things: [], at: -1, step: 0 }
  const SLICE = 6
  const warm = () => {
    const w = warmHere
    if (w && w.step === 0) {
      const p = here()
      if (w.at < 0) {
        w.things = p.group.children.slice(); w.at = 0
        // (With the diamonds set out, a shard, your own body and the ghost, if they are ready to be drawn.)
        diamonds.update(0); for (const g of gems) diamonds.animate(g, clock, 0)
      }
      const mid = p.course.route[Math.floor(p.course.route.length / 2)].at, unculled: THREE.Object3D[] = [], hidden: THREE.Object3D[] = []
      w.things.forEach((o, k) => { if (o.visible && o.parent === p.group && (k < w.at || k >= w.at + SLICE)) { o.visible = false; hidden.push(o) } })
      p.group.traverse(o => { if (o.frustumCulled) { o.frustumCulled = false; unculled.push(o) } })
      if (w.at === 0) {
        if (prefs.body && prefs.runner.figure === 'ped') ownBody.own(mover.feet, view.yaw, view.pitch, 0, 1 / 60, doing(), null)
        ghostAt.copy(mover.feet).setY(mover.feet.y - 60); ghostNext.copy(ghostAt).setZ(ghostAt.z - 1); ghost.set(ghostAt, ghostNext, 1 / 60, null)
      }
      eye.position.set(mid.x, mid.y + 600, mid.z); eye.lookAt(mid)
      const target = renderer.getRenderTarget()
      renderer.setRenderTarget(small); renderer.render(scene, eye); renderer.setRenderTarget(target)
      for (const o of unculled) o.frustumCulled = true
      for (const o of hidden) o.visible = true
      if (w.at === 0) ghost.hide()
      w.at += SLICE
      if (w.at >= w.things.length) w.step = 1
      return false
    }
    if (w && w.step === 1) {
      w.step = 2
      arms.scene.environment = scene.environment
      const target = renderer.getRenderTarget()
      renderer.setRenderTarget(small); renderer.render(arms.scene, arms.camera); renderer.setRenderTarget(target)
      return false
    }
    // (Behind the menu's cover, where it is not seen: the ambient shadow, the bloom and the grade are made by
    // being drawn once.)
    if (w && w.step === 2) {
      warmHere = null
      diamonds.update(0); for (const g of gems) diamonds.animate(g, clock, 0)
      // (Your body and the ghost again: their clothes may not have been in yet the first time.)
      if (prefs.body && prefs.runner.figure === 'ped') ownBody.own(mover.feet, view.yaw, view.pitch, 0, 1 / 60, doing(), null)
      ghostAt.copy(mover.feet).setY(mover.feet.y - 60); ghostNext.copy(ghostAt).setZ(ghostAt.z - 1); ghost.set(ghostAt, ghostNext, 1 / 60, null)
      worldPass.scene = scene; worldPass.camera = view.camera; armsPass.enabled = true; armsPass.scene = arms.scene; armsPass.camera = arms.camera; ao.enabled = quality === 'high'
      composer.render()
      ghost.hide()
      return false
    }
    const i = places.findIndex((_, k) => !warmed.has(k) && k !== index)
    if (i < 0) return true
    warmed.add(i)
    const p = places[i], was = look.look, mid = p.course.route[Math.floor(p.course.route.length / 2)].at
    // Only that place in the scene, as when you are in it: the same lights, so the very same shaders.
    scene.remove(here().group); scene.add(p.group)
    const posted = guards.list
    guards.set(p.posts.length ? p.posts : [{ at: mid.clone(), yaw: 0 }]); figures.set(guards.list)
    const unculled: THREE.Object3D[] = []
    p.group.traverse(o => { if (o.frustumCulled) { o.frustumCulled = false; unculled.push(o) } })
    for (const t of [0, 0.2, 0.4, 0.6, 0.8, 1]) look.apply(blend(PLACES[i].start, PLACES[i].end, t))
    weather.update(look.look, eye.position, clock, 0)
    eye.position.set(mid.x, mid.y + 600, mid.z); eye.lookAt(mid)
    renderer.compile(scene, eye)
    const target = renderer.getRenderTarget()
    renderer.setRenderTarget(small); renderer.render(scene, eye); renderer.setRenderTarget(target)
    for (const o of unculled) o.frustumCulled = true
    scene.remove(p.group); scene.add(here().group)
    guards.list = posted; figures.set(posted)
    if (was) look.apply(was)
    minimap.setPlace(p.course.geometry, marksOf(i)); minimap.setPlace(here().course.geometry, marksOf(index))
    return false
  }
  const progressOf = (feet: THREE.Vector3) => { const p = here(); return THREE.MathUtils.clamp((p.z0 - feet.z) / (p.z0 - p.course.finish.z), 0, 1) }
  // ---- The editor's side of the game (ui/editor.ts): going to a map, what an edit adds to it, playing from it.
  const baseWorld = new Map<object, CollisionWorld>()
  /** A material with a tint laid over it: one made for each pair, the first time it is asked for. */
  const tints = new Map<string, THREE.Material>()
  const tinted = (key: string, tint?: number) => {
    const base = materials.get(key) ?? materials.get('grey')!
    if (tint === undefined) return base
    const id = `${key}:${tint}`
    let m = tints.get(id)
    if (!m) { m = base.clone(); (m as THREE.MeshStandardMaterial).color.multiply(new THREE.Color(tint)); tints.set(id, m) }
    return m
  }
  let editSolids = '', editLamps = ''
  /**
   * What the open edit has that does something (game/edit-play.ts), and how the play from the editor stands:
   * against the clock or not (from its start, or from where the camera was), the checkpoint held, when a portal
   * last took the player.
   */
  let editRun: { id: string; print: string } | null = null
  /** The ghost of your best run on this map of your own, as it is now (game/ownghost.ts). */
  let editTape: Tape | null = null
  /** Every diamond before the finish (`Edit.all`), how many there are, and when the finish last said so. */
  let editAll = false, editTotal = 0, editShort = -9
  // The edit's pieces that move (from 0.60.0): each a small collision world of its own, set where it is now each
  // step (world/worlds.ts); `editClock` is how long the map has been played (a race's own clock in a race).
  let editMovers: { a: Added; part: Part }[] = [], editMoverSig = '', editClock = 0
  const moverNow: Vec = [0, 0, 0]
  const standOn = () => { mover.world = editMovers.length ? new Worlds(here().world, editMovers.map(m => m.part)) : here().world }
  let editDoes: Doing | null = null, editTimed = false, editHeld: string | null = null, portalLast = -9, editDrop = 24, editStood = 0
  /** The blank base takes the name and the look of the map of one's own that is open. */
  const wear = (own: Own) => {
    const from = own.look === 'yard' ? YARD_PLACE : RUN_PLACES.find(p => p.key === own.look) ?? RUN_PLACES[0]
    blankMeta.name = own.name; blankMeta.weather = from.weather
    if (blankMeta.start !== from.start) { blankMeta.start = blankMeta.end = from.start; if (index === BLANK) look.apply(from.start) }
  }
  const editHost: EditHost = {
    maps: [...RUN_PLACES.map(p => ({ key: p.key, name: p.name })), { key: 'yard', name: YARD_PLACE.name }],
    // (The skies a map of one's own can have: each place's own, named by its weather.)
    looks: [...RUN_PLACES, YARD_PLACE].map(p => ({ key: p.key, name: `${p.weather} (${p.name})` })),
    enter(map, own) {
      const i = map === 'blank' ? BLANK : map === 'yard' ? YARD : Math.max(0, RUN_PLACES.findIndex(p => p.key === map))
      if (own) wear(own)
      yardVisit = true; racing = null; started = false; finished = false; practice = true; editGems = []; editSolids = ''; editLamps = ''
      enter(i, false, true); mover.vel.set(0, 0, 0); mover.flow = 0; ghost.hide()
      const p = here()
      if (!baseWorld.has(p)) baseWorld.set(p, p.world)
      const c = p.course.checkpoints[0]
      return { given: p.course.props, group: p.group, start: { at: c.at.clone(), yaw: c.yaw } }
    },
    frame(camera, dt) {
      clock += dt
      look.apply(blend(meta(index).start, meta(index).end, index === YARD || index === BLANK ? 0 : progressOf(camera.position)))
      weather.update(look.look, camera.position, clock, dt)
      diamonds.update(dt); here().rift.update(clock)
    },
    snap(camera) { renderer.setRenderTarget(null); renderer.render(scene, camera); return thumbFrom(renderer.domElement) },
    ground(from, dir, far) { return here().world.raycast(from, dir.clone().normalize(), far)?.point ?? null },
    model: (name, then) => props.one(name, then),
    piece(piece, skin) {
      const g = pieceGeometry(piece, skin), mesh = new THREE.Mesh(g, (g.userData.materials as string[]).map(k => tinted(k, piece.tint)))
      mesh.castShadow = mesh.receiveShadow = true
      return mesh
    },
    changed(edit: Edit) {
      const p = here()
      editDoes = doingOf(edit); editDrop = edit.drop ?? 24
      // (A map of one's own: its name and its sky may have changed; and how low it now goes.)
      if (edit.own && index === BLANK) { wear(edit.own); blankLow = Math.min(0, ...edit.added.map(a => a.at[1] - (a.size && a.tilt ? Math.max(...a.size) : 0))) }
      // (Its lamps are only lit again when one of them has changed: lighting them all again shows.)
      const lamps = edit.added.filter(a => a.kind === 'lamp'), lit = `${index}${JSON.stringify(lamps)}`
      if (lit !== editLamps) { editLamps = lit; look.setLamps([...p.course.lights, ...lamps.map(a => ({ at: new THREE.Vector3(...a.at), colour: a.colour ?? 0xffe0b0, power: a.power ?? 14 }))]) }
      // What there is to stand on: the map's own ground and the edit's blocks and ramps, as one world (made again
      // only when a block or a ramp has changed).
      // (A model made solid is a box its own size; one that has not come yet is left out until it has.)
      const waiting = new Set<string>()
      const solids = solidsOf(edit), sig = JSON.stringify(solids.map(s => [s.kind, s.at, s.turn, s.tilt, s.size, s.mat, s.name, s.scale, s.name ? !!props.bounds(s.name) : 0])) + (edit.own?.look ?? '')
      // (The pieces that move: made again only when one of them has changed.)
      const movers = moversOf(edit), msig = JSON.stringify(movers) + (edit.own?.look ?? '')
      if (msig !== editMoverSig) {
        editMoverSig = msig
        editMovers = movers.map(a => {
          const g = pieceGeometry({ kind: a.kind as PieceKind, size: a.size, mat: a.mat }, edit.own?.look ?? edit.map)
          g.applyMatrix4(frameOf({ at: [0, 0, 0], turn: a.turn, tilt: a.tilt }))
          return { a, part: { world: new CollisionWorld(g), at: new THREE.Vector3(...a.at) } }
        })
      }
      if (sig === editSolids) { standOn(); return }
      editSolids = sig
      const base = baseWorld.get(p) ?? p.world, extra = solidsGeometry(solids, edit.own?.look ?? edit.map, name => props.bounds(name), name => waiting.add(name))
      for (const name of waiting) props.one(name, () => { if (editor && editor.edit === edit) editHost.changed(edit) })
      p.world = extra ? new CollisionWorld(joined(base.geometry, extra)) : base
      standOn()
    },
    play(at, yaw, edit, timed) {
      // (Falls are the editor's own to judge while a map is played from it: see the step, below.)
      editTimed = timed; editHeld = null; portalLast = -9; mover.fallMost = 1e6; editStood = at.y; editClock = 0
      // (A time is kept for a map of one's own run from its start, as the map is now.)
      editRun = timed && edit.own && countable(edit) ? { id: edit.own.id, print: courseOf(edit) } : null
      editTape = editRun ? readGhost((() => { try { return localStorage.getItem(ghostKey(editRun.id)) } catch { return null } })(), editRun.print) : null
      racing = null; recorder.reset(); ghost.hide(); downs = 0; meter = 1; marks = {}; gap = null; charge = 0; started = false; practice = true; asJooka = false; finished = false; time = 0; got = 0; bonusGot = 0; splits.length = 0
      editStart = { at: at.clone(), yaw, name: 'Editor', quiet: true }; checkpoint = editStart
      editGems = edit.added.filter(a => a.kind === 'diamond').map(a => ({ at: new THREE.Vector3(a.at[0], a.at[1] + 0.9, a.at[2]), rare: !!a.rare }))
      placeGems(); editAll = !!edit.all; editTotal = gems.length; editShort = -9; toCheckpoint(editStart); mover.vel.set(0, 0, 0); mover.flow = 0; arms.draw()
    },
    stop() {
      const was = { at: mover.feet.clone(), yaw: view.yaw }
      editGems = []; placeGems(); mover.vel.set(0, 0, 0); mover.flow = 0; mover.fallMost = 36; started = false; finished = false; time = 0
      // (The pieces that move go back to where they were put.)
      for (const m of editMovers) m.part.at.set(...m.a.at)
      return was
    },
  }
  ;(window as unknown as { __course: unknown }).__course = { places, enter, toCheckpoint, warm, guards, ghost, replay, others, here, visitYard: () => { if (YARD >= 0) { yardVisit = true; enter(YARD, false, true) } }, watch: (t: Tape) => replay.start(t, prefs.runner), strike: () => stage.strike?.(), focus: (held: boolean, dt: number) => stage.focus?.(held, dt), get index() { return index }, get course() { return here().course } }
  race.onGo = (rules, goAt) => {
    if (SURF !== (rules.surf === true)) return
    // A race on a map of one's own: on the editor's page, the map that is open, from its start.
    if (rules.own) {
      if (!EDIT || !editor) return
      const e = editor.edit
      if (!e.own || courseOf(e) !== rules.own.print) { say('Race', 'Not ready', 'The map is still on its way', 2500); return }
      const card = document.querySelector<HTMLElement>('#myplay'); if (card) card.hidden = true
      editor.run()
      racing = { rules, goAt, counted: 99 }; editRun = null
      return
    }
    // Everybody to the start of what is raced; nothing of it counts for bests, the ghost or the boards.
    recorder.reset(); ghost.hide(); downs = 0; meter = 1; marks = {}; gap = null; charge = 0; started = false; practice = true; asJooka = false; pointsAt = Earned.standing.points; runFeats = 0; finished = false; time = 0; got = 0; bonusGot = 0; splits.length = 0
    mover.vel.set(0, 0, 0); mover.flow = 0
    enter(whereOf(rules))
    racing = { rules, goAt, counted: 99 }
  }

  return {
    course: true,
    begin: () => enter(pick),
    warm,
    space: places[0].world, start: courses[0].checkpoints[0].at.clone(), startYaw: 0, sharks: () => [],
    follow: at => {
      look.flash = weather.flash * (prefs.calm ? 0.2 : 1)
      look.follow(at, clock)
      // (The map is drawn some seventy times a second at most, however fast the game itself is drawn.)
      const mapNow = performance.now()
      if (prefs.minimap && mapNow - mapAt >= 12) {
        mapAt = mapNow
        const cps = here().course.checkpoints, n = cps.indexOf(checkpoint) + 1, f = here().course.finish
        // (Where there is no way out, as in the yard and on a map of one's own, there is nothing to point at.)
        const next = n < cps.length ? cps[n].at : f.z < -1e5 ? null : new THREE.Vector3((f.x0 + f.x1) / 2, f.y, f.z)
        minimap.draw(mover.feet, view.yaw, gems.map(g => ({ x: g.root.position.x, z: g.root.position.z, rare: g.rare, bonus: g.bonus })), next, guards.list.filter(g => g.state === 'stand').map(g => g.at), ghostHere, [...others].filter(([, o]) => o.seen).map(([id, o]) => ({ x: o.at.x, z: o.at.z, colour: race.tag?.it === id && race.live ? '#ff2038' : `#${o.fig.colour.toString(16).padStart(6, '0')}` })))
      }
      // The mark on the guard you are locked onto (or one close enough to strike): where he is on the screen.
      view.camera.getWorldDirection(sight)
      const marked = locked ?? guards.target(view.camera.position, sight, here().world, GUARD.strike)
      lockMark.hidden = !marked
      if (marked) {
        chest.copy(marked.at).setY(marked.at.y + 1.25).project(view.camera)
        lockMark.style.transform = `translate(${((chest.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - chest.y) / 2 * innerHeight).toFixed(1)}px)`
        lockMark.style.setProperty('--s', String(locked ? Math.max(1, 3.2 - lockAge * 11) : 1))
        lockMark.classList.toggle('locked', !!locked)
      }
      focusBar.style.setProperty('--p', `${Math.round(meter * 100)}%`); focusBar.classList.toggle('on', !!locked); focusBar.classList.toggle('show', guards.list.some(g => g.state === 'stand'))
    },
    startAt(i) { racing = null; recorder.reset(); ghost.hide(); downs = 0; meter = 1; marks = {}; gap = null; charge = 0; started = SURF ? false : i > 0; practice = !SURF && i > 0; if (SURF) { pick = i; try { localStorage.setItem('runaway-surf-map', String(i)) } catch { /* not kept */ } } asJooka = false; pointsAt = Earned.standing.points; runFeats = 0; finished = false; time = 0; got = 0; bonusGot = 0; splits.length = 0; mover.vel.set(0, 0, 0); mover.flow = 0; enter(i) },
    places: () => PLACES.map((p, i) => {
      const leg = best.legs?.[i] ?? undefined, medal = medalFor(leg, PAR[i]), next = nextMedal(leg, PAR[i])
      return { key: p.key, name: p.name, weather: p.weather, colour: i === 0 ? 0xffd9a0 : p.rift, reached: SURF || i <= (best.reached ?? 0), leg, medal, feats: SURF ? [] : FEATS.filter(f => f.key !== 'guards' || places[i].posts.length > 0).map(f => ({ name: f.name, what: f.what, points: f.points, done: feats.has(featId(f.key, i)) })), next: next ? { name: next.medal.name, colour: next.medal.colour, time: next.time } : null }
    }),
    runs: () => runs.map(r => ({ when: new Date(r.when).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), time: formatTime(r.time, true), diamonds: SURF ? `${r.diamonds} · ${PLACES[r.map ?? 0]?.name ?? ''}` : `${r.diamonds} / ${total}` })),
    bests: () => SURF ? [[`Best on ${PLACES[pick].name}`, best.legs?.[pick] ? `${formatTime(best.legs[pick]!, true)}${badge(medalFor(best.legs[pick]!, PAR[pick]))}` : '–'], ['Maps ridden', `${(best.legs ?? []).filter(l => l).length} / ${places.length}`], ['Rides that counted', String(best.rides ?? 0)]] : [['Best time', best.time ? `${formatTime(best.time, true)}${badge(medalFor(best.time, RUN_PAR))}` : '–'], ['Diamonds', best.diamonds ? `${best.diamonds} / ${total}` : `– / ${total}`], ['Places reached', `${(best.reached ?? 0) + 1} / ${places.length}`]],
    update: () => {},
    metres: () => 0,
    respawn() { toCheckpoint(checkpoint); legFalls++; return true },
    restart() { if (EDIT) { if (editStart) { recorder.reset(); ghost.hide(); placeGems(); got = 0; bonusGot = 0; checkpoint = editStart; editHeld = null; toCheckpoint(editStart); mover.vel.set(0, 0, 0); mover.flow = 0; started = false; finished = false; time = 0 } return } if (racing) { enter(whereOf(racing.rules)); mover.vel.set(0, 0, 0); return } recorder.reset(); ghost.hide(); downs = 0; meter = 1; marks = {}; gap = null; charge = 0; started = false; practice = false; asJooka = false; pointsAt = Earned.standing.points; runFeats = 0; finished = false; time = 0; got = 0; bonusGot = 0; splits.length = 0; mover.vel.set(0, 0, 0); mover.flow = 0; enter(pick) },
    running: () => started && !finished,
    edit: EDIT ? editHost : undefined,
    legs: () => best.legs ?? [], bestRun: () => best.time, inRace: () => !!racing, feats: () => [...feats], surf: () => best, picked: () => PLACES[pick].name,
    /** Holding the lock: slows time while a guard is in sight and there is focus left. Returns how fast time should run. */
    focus(held, realDt) {
      if (hitStop > 0) { hitStop -= realDt; return 0.05 }
      view.camera.getWorldDirection(sight)
      const want = held && meter > 0.02 ? (locked && locked.state === 'stand' ? locked : guards.target(view.camera.position, sight, here().world)) : null
      if (want !== locked) { locked = want; lockAge = 0 }
      if (!locked) { if (!held) meter = Math.min(1, meter + realDt / GUARD.recover); return boostSlow }
      meter = Math.max(0, meter - realDt / GUARD.hold); lockAge += realDt
      // Your eyes go to him.
      chest.copy(locked.at).setY(locked.at.y + 1.3).sub(view.camera.position)
      const yawTo = Math.atan2(-chest.x, -chest.z), pitchTo = Math.atan2(chest.y, Math.hypot(chest.x, chest.z)), k = Math.min(1, realDt * 10)
      view.yaw += Math.atan2(Math.sin(yawTo - view.yaw), Math.cos(yawTo - view.yaw)) * k; view.pitch += (pitchTo - view.pitch) * k
      return GUARD.slow
    },
    /** A strike: at the guard you are locked onto, or one right in front of you. False if there is no one to hit. */
    strike() {
      view.camera.getWorldDirection(sight)
      const g = locked ?? guards.target(view.camera.position, sight, here().world, GUARD.strike)
      if (!g || g.state !== 'stand') return false
      guards.takedown(g, mover)
      hitAt = g.fell; locked = null
      arms.attack(true)
      return true
    },
    rush: () => ({ charge, left: mover.rush }),
    // The leaderboards: the whole run, then each place.
    boards: () => SURF ? PLACES.map(p => p.name) : ['Whole run', ...PLACES.map(p => p.name)],
    board: async (i: number, jooka = false) => {
      if (!boardsHere()) return 'The leaderboard lives on Solo Hub: open Runaway from Solo Hub 1.0.13 or newer to see everyone\'s times.'
      // (Jooka's boards have no medals: he is too fast for the pars.)
      const place = SURF ? i : i === 0 ? undefined : i - 1, got = SURF ? await readSurf(LAYOUT, i) : await readBoard(LAYOUT, place, jooka), par = jooka && !SURF ? 0 : place === undefined ? RUN_PAR : PAR[place]
      if (!got) return 'The leaderboard did not answer. Check that Solo Hub is online and try again.'
      const when = (at: number) => at ? new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : ''
      return { rows: got.rows.map(r => ({ rank: r.rank, name: r.name, time: formatTime(r.v, true), when: when(r.at), you: r.you, friend: r.friend, medal: medalFor(r.v, par) })), you: got.you ? { rank: got.you.rank, time: formatTime(got.you.v, true) } : null, with: got.with, accounts: got.accounts }
    },
    /** The times kept on this computer, given to the boards again (the relay keeps the best: a new account, a new relay). */
    giveBests: () => { if (SURF) { (best.legs ?? []).forEach((leg, i) => { if (leg) giveSurf(LAYOUT, i, leg, __VERSION__) }); return } if (jbest.time) giveTime(LAYOUT, undefined, jbest.time, __VERSION__, true); if (best.time) giveTime(LAYOUT, undefined, best.time, __VERSION__); (best.legs ?? []).forEach((leg, i) => { if (leg) giveTime(LAYOUT, i, leg, __VERSION__) }) },
    /** Your runner's look changed: your ghost wears it (without the trail). */
    relook: () => ghost.apply({ ...prefs.runner, trail: 'off' }),
    air: () => ({ rain: look.look.rain, snow: look.look.snow, wind: Math.hypot(look.look.wind[0], look.look.wind[1]), embers: meta(index).key === 'ember' ? 1 : 0, works: meta(index).key === 'deep' ? 1 : 0 }),
    boost() {
      const b = boostNamed(boostPick)
      if (!b || !(boostBook[b.key] > 0) || boostIn || boostOn || EDIT || arms.busyInjecting) return
      const wait = arms.inject()
      boostBook[b.key]--; if (!boostBook[b.key]) delete boostBook[b.key]
      try { localStorage.setItem(BOOST_KEY, JSON.stringify(boostBook)) } catch { /* not kept */ }
      boostIn = { b, wait: wait || 0.3 }
      // (A boosted run is only itself: no best, no board, as a run as Jooka.)
      if (started && !finished && !racing) { practice = true; ghost.hide() }
      boostHud()
    },
    nextBoost() { boostPick = nextBoost(boostBook, boostPick); boostHud() },
    fire() { if (charge >= 1 && mover.rush <= 0) { charge = 0; mover.rushNow(); say('Rush', 'Go', '', 900) } },
    over: () => finished,
    replayer: replay,
    canReplay: which => !racing && (!started || finished) && !!(which === 'best' ? tape : lastTape),
    replay(which) { const t = which === 'best' ? tape : lastTape; if (!t || racing || (started && !finished)) return false; ghost.hide(); return replay.start(t, prefs.runner) },
    hud: () => EDIT ? { sub: `${MYPLAY || MYJOIN ? 'My maps' : 'Editor'} · ${meta(index).name.replace(/[&<>"]/g, '')}`, top: editTimed && (started || finished) ? formatTime(time, true) : editTimed ? 'Ready' : 'Testing', gap: null, progress: 0, right: `<em>◆</em> ${got}<span>Esc: ${MYPLAY || MYJOIN ? 'stop' : 'back to the editor'}</span>` } : ({
      sub: racing?.rules.tag || index === YARD ? `Tag · ${meta(index).name}` : `${asJooka ? 'Jooka · ' : practice ? 'Practice · ' : ''}${String(index + 1).padStart(2, '0')} · ${PLACES[index].name}`,
      top: racing?.rules.tag ? formatTime(Math.max(0, (race.tag?.round ?? TAG.round) - Math.max(0, time)), true) : started || finished ? formatTime(time, true) : (SURF ? best.legs?.[index] : best.time) ? `Best ${formatTime((SURF ? best.legs![index] : best.time)!, true)}` : 'Ready',
      gap: started ? gap : null,
      progress,
      right: racing?.rules.tag ? `<em>◆</em> ${got}<span>${race.tag?.it === race.id ? 'you are it' : `${nameOf(race.tag?.it ?? -1)} is it`} · you ${race.held(race.id).toFixed(0)} s</span>` : SURF ? `<em>◆</em> ${got}<small> / ${here().course.diamonds.length}</small><span>rings ${rings} / ${here().hoops.length} · falls ${legFalls}</span>` : `<em>◆</em> ${got}<small> / ${total}</small><span>bonus ${bonusGot} / ${bonusTotal} · guards ${downs} / ${guardTotal}</span>`,
    }),
    tick(dt) {
      clock += dt
      // (Challenges: looked at about once a second; the fastest you have been today is one of the things counted.)
      // (A top speed in a race is not the challenge's: a race counts for nobody's challenges, as nothing else in one does.)
      if (!EDIT && (chalWait -= dt) <= 0) { chalWait = 1; if (!racing && mover.speed < 80 && mover.speed > (book.day?.ev.speed ?? 0)) tell(book, 'speed', Math.floor(mover.speed * 10) / 10); challenges() }
      // The guards: a shove if you run into one; the blow landing when a dash reaches its man.
      for (const _g of guards.update(dt, mover)) { say('Shoved', 'Strike first', 'Click when he is in front of you, or hold Q to lock on', 1700); flashThrough(0xff3a2a) }
      if (guards.clock >= hitAt) {
        hitAt = Infinity; hitStop = 0.09; downs++; legDowns++
        fill(0.34); sound.hit(); stats.add('takedowns')
        flashThrough(0xffffff); say('Takedown', `${downs} / ${guardTotal}`, '', 1200); popRight()
      }
      figures.update(guards.list, guards.clock, dt, mover.feet)
      coach(mover.feet)
      diamonds.update(dt)
      here().rift.update(clock)
      const feet = mover.feet, body = feet.clone().setY(feet.y + 0.9), p = here()
      if (!started && (SURF || index === 0) && feet.z < p.course.checkpoints[0].at.z - 2) { started = true; stats.add('runs') }
      // The clock is not slowed with the world.
      if (started && !finished) time += dt / Math.max(0.05, timeScale)
      // In a race: held at the start through the count, then the clock is the one everybody shares.
      if (racing && !race.on) { racing = null; dropOthers() }
      // The room names the yard: have it made now, in the room, not as the round starts.
      if (race.on && !yard && race.rules.tag && race.rules.arena === 'yard' && YARD >= 0) theYard()
      // Out of the room while standing in the yard: back to the run, as it was left.
      if (index === YARD && !race.on && !yardVisit) { racing = null; started = false; finished = false; practice = false; time = 0; mover.vel.set(0, 0, 0); mover.flow = 0; enter(pick, false, true) }
      if (racing) {
        const left = (racing.goAt - performance.now()) / 1000
        if (left > 0) {
          const c = racing.rules.own && editStart ? editStart : here().course.checkpoints[0], kind = racing.rules.tag ? 'Tag' : 'Race'
          // (In tag everyone starts side by side and out of reach, so that nobody starts inside the one who is it.)
          mover.feet.copy(c.at); if (racing.rules.tag || SURF || racing.rules.own) mover.feet.x += (race.id - 1.5) * 2.3
          mover.vel.set(0, 0, 0)
          const n = Math.ceil(left)
          if (n !== racing.counted) { racing.counted = n; if (n <= 3) { say(kind, String(n), racing.rules.whole ? 'The whole run' : racing.rules.own ? racing.rules.own.name : meta(whereOf(racing.rules)).name, 950); sound.menu('tab') } else say(kind, 'Get ready', controls.live ? '' : 'Click the game to take control', 1900) }
        } else {
          if (!started) { started = true; if (!racing.rules.tag) say('Race', 'Go', '', 1100); else if (race.tag?.it !== race.id) say('Tag', 'Run', `${nameOf(race.tag?.it ?? -1)} is it`, 1600); else say('Tag', 'You are it', 'Count to four, then catch someone', TAG.head * 1000 - 200); sound.checkpoint() }
          if (!finished) time = -left
        }
      }
      // Tag: the one who is it stands still at the start; a touch is theirs to claim; the round ends for everyone at once.
      if (racing?.rules.tag && started && !finished) {
        const it = race.tag?.it === race.id
        if (it && time < TAG.head) { const c = racing.rules.own && editStart ? editStart : here().course.checkpoints[0]; mover.feet.copy(c.at); mover.feet.x += (race.id - 1.5) * 2.3; mover.vel.set(0, 0, 0) }
        else if (it && race.phase === 'racing' && (touchWait -= dt) <= 0) {
          for (const [id, o] of others) if (o.seen && Math.hypot(o.at.x - feet.x, o.at.z - feet.z) < TAG.reach && Math.abs(o.at.y - feet.y) < 2.4) { race.touch(id); touchWait = 0.25; break }
        }
        if (race.phase === 'done') {
          finished = true
          const order = race.standings(), mine = order.find(r => r.id === race.id), won = order.length > 1 && order[0].id === race.id && (order[1].time ?? 0) > (order[0].time ?? 0)
          if (won) stats.add('wins')
          // (On the editor's page nothing is kept: a round on someone's own map is not the round of the day.)
          const counted = !EDIT && race.tagEnded && tagPlayed(tagBook, dayOf(new Date()), order.length)
          if (counted) try { localStorage.setItem(TAG_KEY, JSON.stringify(tagBook)) } catch { /* not kept */ }
          // (A whole round with someone, not one the host ended early: done together.)
          if (race.tagEnded && order.length > 1) together('tagged', ...(racing.rules.arena === 'yard' ? ['yard' as const] : []), ...(won ? ['won' as const] : []))
          sound.finish(won); flashThrough(0xffffff)
          say('Tag', won ? 'You win' : `${order[0]?.name ?? 'Nobody'} wins`, `You were it for ${(mine?.time ?? 0).toFixed(1)} s${counted ? ` · round of the day +${TAG_POINTS}` : ''} · Esc for the standings`, 8000)
          document.body.classList.remove('it'); itMark.visible = false
          racing = null
        }
      }
      if (race.on) {
        // Where you are, for the others; where they are, for you.
        const route = here().course.route
        let near = 0, least = Infinity
        for (let i = 0; i < route.length; i++) { const d = route[i].at.distanceToSquared(feet); if (d < least) { least = d; near = i } }
        race.me = { place: index, x: feet.x, y: feet.y, z: feet.z, g: finished ? 99 : index + near / route.length, a: doing() }
        const now = performance.now()
        let marked = false
        // (Tag is won by the one who was it least, and only outright.)
        const board = race.tag && race.phase === 'done' ? race.standings() : null
        const tagWinner = board && board.length > 1 && (board[1].time ?? 0) > (board[0].time ?? 0) ? board[0].id : -1
        for (const r of race.racers.values()) {
          if (r.id === race.id) continue
          let o = others.get(r.id)
          const lookKey = `${r.name}|${JSON.stringify(r.look)}|${r.artV}`
          if (o && o.look !== lookKey) { scene.remove(o.fig.root, o.tag); others.delete(r.id); o = undefined }
          if (!o) { o = { fig: new RunnerFigure(r.look, false, r.art), tag: nameTag(r.name, r.look.body, titleName(r.look.title)), at: new THREE.Vector3(), to: new THREE.Vector3(), seen: false, look: lookKey }; others.set(r.id, o); scene.add(o.fig.root, o.tag) }
          const here_ = race.live || race.phase === 'done' ? r.place === index && now - r.heard < 3000 : false
          if (!here_) { o.fig.hide(); o.tag.visible = false; o.seen = false; continue }
          o.to.set(r.x, r.y, r.z)
          if (!o.seen || o.at.distanceTo(o.to) > 20) o.at.copy(o.to); else o.at.lerp(o.to, Math.min(1, dt * 12))
          o.seen = true
          // Over the line (or, in tag, the round won): their emote, once.
          const theirs = race.tag ? race.phase === 'done' && tagWinner === r.id : r.time !== null
          if (!theirs) o.cheered = false
          else if (!o.cheered) { o.cheered = true; o.fig.cheer(r.look.emote) }
          o.fig.set(o.at, o.to, dt, view.camera.position, r.a)
          o.tag.visible = true; o.tag.position.set(o.at.x, o.at.y + 2.25, o.at.z)
          if (race.tag?.it === r.id && race.live) { marked = true; itMark.position.set(o.at.x, o.at.y + 2.85 + Math.sin(clock * 5) * 0.08, o.at.z) }
        }
        itMark.visible = marked
        for (const [id, o] of others) if (!race.racers.has(id)) { scene.remove(o.fig.root, o.tag); others.delete(id) }
        if ((raceHudAt -= dt) <= 0) {
          raceHudAt = 0.3
          raceHud.hidden = !(race.live || race.phase === 'done')
          raceHud.innerHTML = race.standings().map((r, i) => `<div class="${r.id === race.id ? 'you' : ''}"><i style="background: #${RACER_COLOURS[r.id % 4].toString(16).padStart(6, '0')}"></i><b>${i + 1}. ${r.name.replace(/[&<>]/g, '')}</b><span>${race.tag ? `${race.tag.it === r.id && race.live ? '<u class="it">it</u> ' : ''}${(r.time ?? race.held(r.id)).toFixed(0)} s` : r.time !== null ? formatTime(r.time, true) : r.g >= 99 ? '' : SURF ? `${Math.round((r.g % 1) * 100)}%` : `${String(Math.min(PLACES.length, Math.floor(r.g) + 1)).padStart(2, '0')}`}</span></div>`).join('')
        }
      } else if (others.size || !raceHud.hidden) dropOthers()
      // What you are doing goes on the tape and to the others: a double jump is a flip for a moment.
      if (started && !finished && !asJooka && mover.gift === JOOKA_GIFT) { asJooka = true; fromStart = !practice; practice = true; ghost.hide() }
      // (On a map of one's own run against the clock, the run is written down too, and its best's ghost runs beside you.)
      const ownRun = EDIT && !!editRun && !racing, raceTape = EDIT ? (ownRun ? editTape : null) : practice ? null : tape
      if (started && !finished && (!practice || ownRun)) recorder.add(index, time, feet, doing())
      if (prefs.ghost && raceTape && started && !finished && sample(raceTape, index, time, ghostAt, ghostNext)) { ghost.set(ghostAt, ghostNext, dt / Math.max(0.05, timeScale), view.camera.position, sampled.act); ghostHere = { x: ghostAt.x, z: ghostAt.z } }
      // (In the first moments of the game the ghost is drawn once, far under you, so that what it takes to draw
      // it is made then and not as you cross the start line.)
      else if (primeGhost > 0) { if (ghost.drawn) primeGhost -= dt; ghostAt.copy(feet).setY(feet.y - 60); ghostNext.copy(ghostAt).setZ(ghostAt.z - 1); ghost.set(ghostAt, ghostNext, dt, null); ghostHere = null }
      else { ghost.hide(); ghostHere = null }
      // Ahead of the ghost or behind it, where you are now (a few times a second).
      if (prefs.ghost && tape && started && !finished && !practice && (ghostTick += dt) > 0.25) {
        ghostTick = 0
        const g = ghostTimeAt(tape, index, feet, ghostCursor)
        if (g) { ghostCursor = g.index; const d = time - g.time; gap = { text: `${d <= 0 ? '−' : '+'}${Math.abs(d).toFixed(1)}`, better: d <= 0 } }
      }
      // The weather turns as you go: from the place's start look to its end look.
      progress += (progressOf(feet) - progress) * Math.min(1, dt * 0.8)
      look.apply(blend(meta(index).start, meta(index).end, progress))
      weather.update(look.look, view.camera.position, clock, dt)
      if (weather.struck) { weather.struck = false; sound.thunder() }
      // Wind leans on you in the air.
      const wind = look.look.wind
      if (mover.state === 'air') { mover.vel.x += wind[0] * 0.1 * dt; mover.vel.z += wind[1] * 0.1 * dt }
      for (const v of p.vents) if (onVent(v, feet)) mover.launch(v.up)
      // Played from the editor: what the edit has that does something (game/edit-play.ts says what; the mover does it).
      // Pieces that move: where they are now (from the race's clock in a race, else from when play began), and
      // whoever stands on one is carried with it.
      if (EDIT && editor?.playing) editClock += dt
      if (EDIT && editor?.playing && editMovers.length) {
        const t = racing?.rules.own ? Math.max(0, race.clock) : editClock
        for (const m of editMovers) {
          // (Where your feet are on it, in its frame as it was; then where that is now. A piece that spins turns you with it.)
          const on = mover.state === 'ground' && !!m.part.world.raycast(intoPart(m.part, v3a.copy(feet)).setY(v3a.y + 0.3), DOWNV, 0.45)
          const yawWas = m.part.yaw ?? 0
          if (on) intoPart(m.part, v3b.copy(feet))
          moverAt(m.a, t, moverNow)
          m.part.at.set(m.a.at[0] + moverNow[0], m.a.at[1] + moverNow[1], m.a.at[2] + moverNow[2])
          if (m.a.spin) m.part.yaw = spinAt(m.a, t)
          if (on) { feet.copy(outOfPart(m.part, v3b)); view.yaw += (m.part.yaw ?? 0) - yawWas }
          editor.moveThing(m.a.id, m.part.at, (m.part.yaw ?? 0))
        }
      }
      if (EDIT && editDoes && editStart) {
        const at: [number, number, number] = [feet.x, feet.y, feet.z], mid: [number, number, number] = [body.x, body.y, body.z]
        // A fall: further below where you last stood (or were held: a wall, a cable) than the map allows. Back to the
        // checkpoint held, or where play began. (The mover's own rule, which puts you back where you last stood,
        // is set aside while a map is played from the editor: a checkpoint is where a fall puts you back.)
        if (mover.state !== 'air') editStood = feet.y
        else if (mover.vel.y < 0 && feet.y < editStood - editDrop) { toCheckpoint(checkpoint); mover.flow = 0; editStood = checkpoint.at.y }
        // Something deadly touched (lava, a laser, a crusher): back to the checkpoint held, as a fall is.
        if (editDoes.deadly.length) {
          const t = racing?.rules.own ? Math.max(0, race.clock) : editClock
          for (const a of editDoes.deadly) {
            if (a.go) moverAt(a, t, moverNow); else moverNow[0] = moverNow[1] = moverNow[2] = 0
            // (One that is not stood on is not among the movers above: it is shown where it is here.)
            if ((a.go || a.spin) && !isSolid(a)) editor?.moveThing(a.id, v3b.set(a.at[0] + moverNow[0], a.at[1] + moverNow[1], a.at[2] + moverNow[2]), spinAt(a, t))
            if (touches(a, moverNow, at, spinAt(a, t))) { toCheckpoint(checkpoint); mover.vel.set(0, 0, 0); mover.flow = 0; editStood = checkpoint.at.y; flashThrough(0xff3a1a); sound.hit(); break }
          }
        }
        // (Against the clock, the clock starts when you first move off the start.)
        if (editTimed && !racing && !started && !finished && feet.distanceTo(editStart.at) > 0.6) started = true
        for (const pad of editDoes.bounces) if (onPad(pad, at)) mover.launch(upFor(pad.lift ?? 6))
        for (const pad of editDoes.boosts) if (onPad(pad, at)) {
          const b = boostOf(pad)
          mover.boost(heading.set(b.dir[0], 0, b.dir[2]), b.speed)
          if (b.up > 0) mover.launch(b.up)
        }
        const gate = clock - portalLast > EDIT_PLAY.again ? portalAt(editDoes, mid) : null
        if (gate) {
          const out = through(gate.out, [mover.vel.x, mover.vel.y, mover.vel.z])
          mover.teleport(heading.set(out.at[0], out.at[1], out.at[2])); mover.vel.set(out.vel[0], out.vel[1], out.vel[2])
          view.yaw = out.yaw; portalLast = clock; editStood = out.at[1]
          flashThrough(colourOf(gate.way)); sound.rift()
        }
        const cp = reached(editDoes, editHeld, at)
        if (cp) {
          editHeld = cp.id; editStood = feet.y; checkpoint = { at: new THREE.Vector3(cp.at[0], cp.at[1] + 0.05, cp.at[2]), yaw: cp.turn, name: cp.label ?? 'Checkpoint' }
          sound.checkpoint()
          say('Checkpoint', (cp.label ?? 'Checkpoint').replace(/[&<>"]/g, ''), editTimed && started ? formatTime(time, true) : '', 1800)
        }
        // (A map that wants every diamond first: its finish lets nobody through who is short, and says so.)
        const short = editAll && gems.length > 0 && !finished && !racing?.rules.tag
        if (short && finishAt(editDoes, mid)) { if (clock - editShort > 2) { editShort = clock; sound.hit(); say('Finish', `${editTotal - gems.length} / ${editTotal}`, 'Every diamond first', 1800) } }
        else if (!finished && racing?.rules.own && !racing.rules.tag && started && race.live && finishAt(editDoes, mid)) {
          // A race on a map of one's own: your time by the clock everyone shares, and you stop here. Not kept as a best.
          finished = true
          const t = race.finish() || time, order = race.standings(), first = order.length > 1 && order[0].id === race.id
          if (order.length > 1) together('raced', ...(first ? ['won' as const] : []))
          sound.finish(false); flashThrough(0xffffff)
          say('Race', formatTime(t, true), 'You are through. Esc for the standings.', 8000)
        }
        if (!short && !finished && !racing && finishAt(editDoes, mid)) {
          const timed = editTimed && started
          finished = true; sound.finish(false); flashThrough(0xffffff)
          let best = ''
          if (timed && editRun) {
            const kept = record(readTimes((() => { try { return localStorage.getItem(TIMES_KEY) } catch { return null } })()), editRun.id, editRun.print, time)
            if (kept.best) {
              try { localStorage.setItem(TIMES_KEY, JSON.stringify(kept.times)) } catch { /* not kept */ }
              // (And its ghost, to run against next time.)
              const text = writeGhost(recorder.tape(OWN_LAYOUT, time), editRun.print)
              if (text) { try { localStorage.setItem(ghostKey(editRun.id), text) } catch { /* not kept */ } editTape = readGhost(text, editRun.print) }
            }
            best = kept.best ? kept.was !== null ? `New best, by ${(kept.was - time).toFixed(1)} s. ` : 'Your first time on it. ' : kept.was !== null ? `Best ${formatTime(kept.was, true)}. ` : ''
          }
          const gemLine = editTotal ? `${editTotal - gems.length} / ${editTotal} diamonds. ` : ''
          say('Finish', timed ? formatTime(time, true) : 'Through', timed ? `${gemLine}${best}Hold R to run it again. Esc: ${MYPLAY || MYJOIN ? 'stop' : 'back to the editor'}` : 'Play from the start to run it against the clock', 6000)
        }
      }
      for (const b of p.boosts) if (onVent(b, feet)) mover.boost(heading.set(-Math.sin(b.yaw), 0, -Math.cos(b.yaw)))
      if (boostPad?.map) boostPad.map.offset.y = -(clock * 1.6) % 1
      if (mover.state === 'air') { const z = nearZip(p.zips, feet); if (z && mover.zip(z.zip.a, z.zip.b, z.t, z.zip.express, z.zip.grind ? 0 : undefined) && z.zip.express) { say('Secret line', 'Express', '', 1400); sound.secret() } }
      if (mover.state === 'air') { const s = nearSwing(p.swings, feet, SWING.reach); if (s) mover.swing(s.at) }
      // (The line is drawn into your hands, where you are seen to hold it: `Mover.ropeHold`, where the body's hands go.)
      ropes.update(dt, mover.rope?.pivot ?? null, mover.rope ? mover.ropeHold : mover.hands)
      for (const h of p.hoops) if (clock - h.last > 1.5 && h.at.distanceTo(body) < h.r) { h.last = clock; mover.hoop(); popRight(); rings++; if (SURF) { sound.checkpoint(); if (!racing) happened('rings') } }
      // Boosts: the needle goes in, then the boost works for its time.
      if (boostIn && (boostIn.wait -= dt) <= 0) { boostOn = { b: boostIn.b, left: boostIn.b.seconds }; boostIn = null; sound.checkpoint(); flashThrough(0x3dff8a); say('Boost', boostOn.b.name, boostOn.b.line, 1800) }
      if (boostOn && (boostOn.left -= dt) <= 0) boostOn = null
      const bk = boostOn?.b.key ?? ''
      boostGift = bk === 'perfect' ? PERFECT_GIFT : bk === 'rush' ? RUSH_GIFT : bk === 'flow' ? FLOW_GIFT : null
      boostJump = bk === 'feather' ? 3.2 : bk === 'rocket' ? 11 : 0
      // (Moon Gravity: half the pull, in the air.)
      if (bk === 'moon' && mover.state === 'air') mover.vel.y += (mover.vel.y > 0 ? JUMP.gravityUp : JUMP.gravityDown) * 0.5 * dt
      // (Dash: once, a burst along the way you look, as soon as it goes in.)
      if (bk === 'dash' && boostOn && boostOn.left > 0.45) {
        const fwd = new THREE.Vector3(-Math.sin(view.yaw), 0, -Math.cos(view.yaw))
        const along = mover.vel.x * fwd.x + mover.vel.z * fwd.z
        mover.vel.addScaledVector(fwd, Math.max(0, 22 - along)); mover.vel.y = Math.max(mover.vel.y, 2.5)
        flashThrough(0x3dd8ff); sound.checkpoint(); boostOn.left = 0.4
      }
      mover.airMore = bk === 'airwalk' ? 3 : 0
      // (Bullet Time: everything at half speed, the clock too: time to line up the hard jump.)
      boostSlow = bk === 'slowmo' ? 0.5 : 1
      // (Glider: a slow fall.)
      if (bk === 'glide' && mover.state === 'air' && mover.vel.y < -3) mover.vel.y = -3
      // (Blink: once, through to twenty metres on along the way, as you were going.)
      if (bk === 'blink' && boostOn && boostOn.left > 0.45) {
        const route = p.course.route
        let near = 0, least = Infinity
        for (let i = 0; i < route.length; i++) { const d = route[i].at.distanceToSquared(feet); if (d < least) { least = d; near = i } }
        let j = near, gone = 0
        while (j < route.length - 1 && gone < 20) { gone += route[j].at.distanceTo(route[j + 1].at); j++ }
        if (j > near) { const to = route[j].at.clone(); to.y += 0.4; const keep = mover.vel.clone(); mover.teleport(to); mover.vel.copy(keep); flashThrough(0xb080ff); sound.checkpoint() }
        boostOn.left = 0.4
      }
      if (mover.state === 'ground' || mover.state === 'surf') stood.copy(feet)
      if (bk === 'reaper' && (reaperWait -= dt) <= 0) for (const g of guards.list) if (g.state === 'stand' && g.at.distanceTo(feet) < 3.4) {
        // (Reaper: he drops as you pass, without a blow; it counts as a takedown.)
        g.state = 'down'; g.fell = guards.clock + 0.05; g.thrown.set(g.at.x - feet.x, 0, g.at.z - feet.z).normalize(); hitAt = Math.min(hitAt, g.fell); reaperWait = 0.2; break
      }
      if (bk === 'charge' && race.live && mover.state === 'slide') for (const [id, o] of others) {
        if (!o.seen || o.at.distanceTo(feet) > 1.8 || performance.now() - (knocked.get(id) ?? 0) < 1200) continue
        knocked.set(id, performance.now()); const d = new THREE.Vector3(o.at.x - feet.x, 0, o.at.z - feet.z).normalize()
        race.knock(id, d.x, d.z); sound.hit(); flashThrough(0xffffff); say('Shoulder Charge', 'Knocked', nameOf(id), 1200)
      }
      if ((clock * 4 | 0) !== (((clock - dt) * 4) | 0)) boostHud()
      for (let i = gems.length - 1; i >= 0; i--) {
        const g = gems[i]
        diamonds.animate(g, clock, dt)
        // (Magnet: from much further off.)
        if ((bk === 'magnet' && g.root.position.distanceTo(body) < 9) || (bk === 'storm' && g.root.position.distanceTo(body) < 22)) g.root.position.lerp(body, Math.min(1, dt * (bk === 'storm' ? 4 : 6)))
        if (g.root.position.distanceTo(body) < 1.5) { diamonds.burst(g); scene.remove(g.root); gems.splice(i, 1); got++; if (!g.bonus) legGot++; fill(g.bonus ? 0.34 : g.rare ? 0.2 : 0.1); sound.diamond(g.bonus ? 'bonus' : g.rare ? 'rare' : 'plain'); stats.add('diamonds'); if (bk === 'double' || bk === 'storm') stats.add('diamonds'); if (bk === 'triple') { stats.add('diamonds'); stats.add('diamonds') } if (g.bonus) { bonusGot++; say('Bonus', `${bonusGot} / ${bonusTotal}`, '', 1400) } mover.flow = Math.min(1, mover.flow + 0.05); popRight() }
      }
      const cps = p.course.checkpoints
      // (On a surf map the checkpoint is the last ramp you held: a fall puts you back on it, moving.)
      const held = SURF && mover.state === 'surf' ? (p.course as SurfMap).near(feet) : null
      if (index === YARD) { if (!inYard(feet) && !yardVisit) { checkpoint = nearestSpawn(feet); toCheckpoint(checkpoint); mover.vel.set(0, 0, 0); mover.flow = 0; say('The Yard', 'Back inside', 'Nobody leaves the yard', 1600) } }
      else for (const c of cps) if (cps.indexOf(c) > cps.indexOf(checkpoint) && (SURF ? held?.ramp === cps.indexOf(c) : c.at.distanceTo(feet) < 4)) {
        checkpoint = c
        if (c.quiet) continue
        const key = `${index}:${cps.indexOf(c)}`
        if (started && !practice) marks[key] = time
        sound.checkpoint()
        say('Checkpoint', c.name, started ? `${formatTime(time, true)}${against(best.marks?.[key])}` : '', 1800)
      }
      // A fall: well below the course hereabouts and still going down.
      // (On the blank base: below everything that has been built on it.)
      if (mover.vel.y < 0 && mover.state === 'air' && feet.y < (index === BLANK ? blankLow - BLANK_RULES.drop : floorNear(p.course.route, feet) - 10)) {
        // (Perfect Run, Second Wind: back where you last stood, and it is not a fall.)
        if (bk === 'perfect' || bk === 'secondwind') { toStood(); if (bk === 'secondwind') boostOn = null }
        else { toCheckpoint(checkpoint); mover.flow = 0; stats.add('falls'); legFalls++ }
      }
      const f = p.course.finish
      // (Played from the editor, the way out only puts you back where you began.)
      if (EDIT && index !== YARD && index !== BLANK && feet.z < f.z && feet.x > f.x0 && feet.x < f.x1 && feet.y > f.y - 1) { checkpoint = editStart ?? checkpoint; toCheckpoint(checkpoint); mover.vel.set(0, 0, 0); mover.flow = 0; say('Editor', 'The way out', 'From the editor it puts you back where you began', 2200) }
      if (!EDIT && !finished && feet.z < f.z && feet.x > f.x0 && feet.x < f.x1 && feet.y > f.y - 1) {
        // Tag: the place goes round. Through the rift you are at its start again, with your speed.
        if (racing?.rules.tag) { enter(index, true, true); return [] }
        splits.push(time)
        // A surf map is a run of its own: its time, its best, its ghost, its board; the first ride of the day on it counts.
        // (Not in a race: that is the room's, below, and counts for none of these.)
        if (SURF && !racing) {
          finished = true
          const map = PLACES[index], par = PAR[index], gemsHere = p.course.diamonds.length
          const { record, counts, was } = rode(best, index, time, dayOf(new Date()))
          happened('surf')
          best.gems ??= []; best.gems[index] = Math.max(best.gems[index] ?? 0, got)
          keep_(); giveSurf(LAYOUT, index, time, __VERSION__)
          sound.finish(record); flashThrough(map.rift)
          lastTape = recorder.tape(LAYOUT, time)
          if (record) { tape = lastTape; saveTape(tape, tapeKey(index)) }
          const now = Earned.standing, worth = Math.max(0, now.points - pointsAt), medal = medalFor(time, par), next = nextMedal(time, par)
          onResults({
            kicker: record ? (was ? 'New best' : 'First ride in the book') : 'Ride complete', time: formatTime(time, true), seconds: time,
            bar: next ? (from => Math.max(0.03, Math.min(1, (from - time) / (from - next.time))))(medal ? par * medal.factor : par * 2.2) : 1,
            medal, next: next ? `${next.medal.name} at ${formatTime(next.time, true)}` : 'The top medal. Nothing left but your own time.',
            line: `${map.name}. ${record && was ? `${(was - time).toFixed(2)} s off your best. ` : !record && was ? `Your best is ${formatTime(was, true)}. ` : ''}${counts ? `The first ride of the day here: +${RIDE_POINTS} points.` : 'Already ridden today: the next ride that counts here is tomorrow.'}`,
            cells: [['Diamonds', `${got} / ${gemsHere}`], ['Rings', `${rings} / ${p.hoops.length}`], ['Falls', String(legFalls)], ['Best', formatTime(best.legs![index]!, true)], ['Points', `+${worth.toLocaleString()}`], ['Level', now.next ? `${now.level} · ${now.next.toLocaleString()} to go` : `${now.level}`]],
            splits: [],
            share: `Runaway surf · ${map.name} ${formatTime(time, true)} · ◆ ${got}/${gemsHere} · v${__VERSION__}`,
          })
          runs.push({ when: new Date().toISOString(), time, diamonds: got, bonus: 0, map: index })
          runs.sort((a, b) => a.time - b.time); runs.length = Math.min(10, runs.length)
          try { localStorage.setItem(RUNS, JSON.stringify({ layout: LAYOUT, list: runs })) } catch { /* not kept */ }
          say(record ? 'New best' : map.name, formatTime(time, true), `◆ ${got} of ${gemsHere}${medal ? ` · ${medal.name}` : ''} · R to ride it again`, 9000)
          enter(index, true)
          return []
        }
        // The line of a race: your time by the shared clock, and you stop here.
        if (racing && (!racing.rules.whole || index === places.length - 1)) {
          finished = true
          const t = race.finish() || time
          // First over the line with someone to beat: a race won.
          const order = race.standings(), first = order.length > 1 && order[0].id === race.id
          if (first) stats.add('wins')
          // (With a friend in the room, it is something done together: today's optional challenge may be counting it.)
          if (order.length > 1) together('raced', ...(SURF ? ['surfraced' as const] : []), ...(first ? ['won' as const] : []))
          sound.finish(false); flashThrough(0xffffff)
          say('Race', formatTime(t, true), 'You are through. Esc for the standings.', 8000)
          racing = null
          return []
        }
        // This place's own time: a medal for it, and your best ever kept.
        const legTime = time - (splits.length > 1 ? splits[splits.length - 2] : 0), legMedal = practice ? null : medalFor(legTime, PAR[index])
        // (For the challenges, as for the feats: never as Jooka, never in a race.)
        if (!asJooka && !racing) { if (legFalls === 0) happened('clean'); const m = medalFor(legTime, PAR[index]); if (m && m.key !== 'bronze') happened('medal') }
        if (!practice) { best.legs ??= []; const was = best.legs[index]; if (was == null || legTime < was) { best.legs[index] = legTime; keep_() }; giveTime(LAYOUT, index, legTime, __VERSION__) }
        // (As Jooka, in a whole run from the start: the place's time goes on his board for it.)
        else if (asJooka && fromStart) giveTime(LAYOUT, index, legTime, __VERSION__, true)
        // The feats this go at the place earned (never as Jooka, never in a race): new ones are kept and said.
        const fresh = asJooka || racing ? [] : featsOf({ falls: legFalls, got: legGot, diamonds: p.course.diamonds.filter(d => !d.bonus).length, downs: legDowns, guards: p.posts.length }).filter(k => !feats.has(featId(k, index)))
        for (const k of fresh) feats.add(featId(k, index))
        runFeats += fresh.length
        if (fresh.length) try { localStorage.setItem(FEATS_KEY, JSON.stringify([...feats])) } catch { /* not kept */ }
        const featLine = fresh.length ? ` · ${fresh.map(k => FEATS.find(f => f.key === k)!.name).join(', ')} +${fresh.reduce((n, k) => n + FEATS.find(f => f.key === k)!.points, 0)}` : ''
        flashThrough(PLACES[(index + 1) % PLACES.length].rift)
        if (index < places.length - 1) sound.rift()
        stats.add('rifts')
        if (index < places.length - 1) {
          enter(index + 1, true)
          const pl = PLACES[index], was = best.splits?.[index - 1]
          say(`${String(index + 1).padStart(2, '0')} · ${pl.weather}`, pl.name, `${formatTime(time, true)}${against(was)}${legMedal ? ` · ${legMedal.name} for ${PLACES[index - 1].name}` : ''}${featLine}`, 4200)
        } else {
          finished = true
          const record = !practice && (!best.time || time < best.time), was = best.splits ? [...best.splits] : null, wasTime = best.time
          // Jooka's whole run: his own best and his own board.
          const jooka = asJooka && fromStart, jwas = jbest.time, jrecord = jooka && (!jwas || time < jwas)
          if (jooka) { giveTime(LAYOUT, undefined, time, __VERSION__, true); if (jrecord) { jbest.time = time; jbest.layout = LAYOUT; try { localStorage.setItem(JBEST, JSON.stringify(jbest)) } catch { /* not kept */ } } }
          sound.finish(record || jrecord)
          if (!practice) { stats.add('finished'); giveTime(LAYOUT, undefined, time, __VERSION__) }
          // Each place's own time, against the same place in the best run.
          const legs = splits.map((t, i) => {
            const leg = t - (i ? splits[i - 1] : 0), old = was && was.length === splits.length ? was[i] - (i ? was[i - 1] : 0) : null
            return { name: PLACES[i].name, colour: i === 0 ? 0xffd9a0 : PLACES[i].rift, medal: medalFor(leg, PAR[i]), time: formatTime(leg, true), delta: practice || old === null ? '' : `${leg <= old ? '−' : '+'}${Math.abs(leg - old).toFixed(1)} s`, better: practice || old === null ? null : leg <= old }
          })
          if (!practice) lastTape = recorder.tape(LAYOUT, time)
          if (record) { best.time = time; best.splits = [...splits]; best.marks = { ...marks }; tape = recorder.tape(LAYOUT, time); saveTape(tape) }
          // What the run was worth: the points now (this run's best time and medals counted) less the points it began with.
          const now = Earned.standing, worth = Math.max(0, now.points - pointsAt)
          onResults({
            kicker: jooka ? (jrecord && jwas ? 'Jooka: new best' : 'Jooka run') : practice ? 'Practice run' : record ? (wasTime ? 'New best' : 'First run in the book') : 'Run complete', time: formatTime(time, true),
            seconds: time, bar: practice ? 0 : (n => { if (!n) return 1; const have = medalFor(time, RUN_PAR), from = have ? RUN_PAR * have.factor : RUN_PAR * 2.2; return Math.max(0.03, Math.min(1, (from - time) / (from - n.time))) })(nextMedal(time, RUN_PAR)),
            medal: practice ? null : medalFor(time, RUN_PAR), next: practice ? null : (n => n ? `${n.medal.name} at ${formatTime(n.time, true)}` : 'The top medal. Nothing left but your own time.')(nextMedal(time, RUN_PAR)),
            line: jooka ? `Jooka's runs have a leaderboard of their own: they do not count for your best or your medals.${jwas && !jrecord ? ` His best is ${formatTime(jwas, true)}.` : ''}` : asJooka ? 'Part of it as Jooka: it does not count for your best.' : practice ? 'Started part-way: it does not count for your best.' : record && wasTime ? `${(wasTime - time).toFixed(1)} s off your best.` : wasTime ? `Your best is ${formatTime(wasTime, true)}.` : 'That is the time to beat.',
            cells: [['Diamonds', `${got} / ${total}`], ['Bonus', `${bonusGot} / ${bonusTotal}`], ['Guards', `${downs} / ${guardTotal}`], ['Best', formatTime(record ? time : wasTime ?? time, true)], ['Points', `+${worth.toLocaleString()}`], ['Level', now.next ? `${now.level} · ${now.next.toLocaleString()} to go` : `${now.level}`], ...(runFeats ? [['Feats', `${runFeats} new`] as [string, string]] : [])],
            splits: practice ? [] : legs,
            share: `Runaway ${jooka ? '(as Jooka) ' : practice ? '(practice) ' : ''}${formatTime(time, true)} · ◆ ${got}/${total} · bonus ${bonusGot}/${bonusTotal} · v${__VERSION__}`,
          })
          if (!practice) {
            runs.push({ when: new Date().toISOString(), time, diamonds: got, bonus: bonusGot })
            runs.sort((a, b) => a.time - b.time); runs.length = Math.min(10, runs.length)
            try { localStorage.setItem(RUNS, JSON.stringify({ layout: LAYOUT, list: runs })) } catch { /* not kept */ }
          }
          if (!practice) best.diamonds = Math.max(best.diamonds ?? 0, got)
          keep_()
          say(jooka ? 'Jooka run' : practice ? 'Practice run' : record ? 'New best' : 'Through all ten', formatTime(time, true), `◆ ${got} of ${total}${best.time ? ` · best ${formatTime(best.time, true)}` : ''} · R to run it again`, 9000)
          enter(0, true)
        }
      }
      return []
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

/** The player's choices: the knife's camo, their skin, what is on the screen. */
const prefs = loadPrefs()
/** Set once the menu is up: a run has ended. */
let onResults: (r: Results) => void = () => {}
const stats = new Stats()
stats.frozen = EDIT
// Challenges (game/challenges.ts): today's three and this week's one. The book is kept on this computer, and is
// the same book whichever way the game is being played.
const book = readBook((() => { try { return localStorage.getItem(CHALLENGE_KEY) } catch { return null } })())
const totalsNow = () => stats.t as unknown as Record<Stat, number>
const keepBook = () => { try { localStorage.setItem(CHALLENGE_KEY, JSON.stringify(book)) } catch { /* not kept */ } }
const toast = document.querySelector<HTMLElement>('#chal-toast')!
let toastUntil = 0
/** The day turns, and whatever has just been finished is said (a line of its own, off to the side) and kept. */
function challenges() {
  let changed = turn(book, Date.now(), totalsNow())
  for (const c of settle(book, totalsNow())) {
    changed = true
    toast.innerHTML = `<small>Challenge done</small><b>${c.text}</b><span>+${c.points} points</span>`
    toast.classList.remove('on'); void toast.offsetWidth; toast.classList.add('on'); toastUntil = performance.now() + 4200
    sound.checkpoint()
  }
  if (toastUntil && performance.now() > toastUntil) { toast.classList.remove('on'); toastUntil = 0 }
  if (changed) keepBook()
}
/** Something a challenge may be counting has happened. */
function happened(what: Happening, by = 1) { if (EDIT) return; turn(book, Date.now(), totalsNow()); tell(book, what, by); challenges(); keepBook() }
/** Something was done with friends, in a room of two or more (today's optional one may be counting it). */
function together(...what: FriendEvent[]) { if (EDIT) return; turn(book, Date.now(), totalsNow()); for (const w of what) tellFriends(book, w); challenges(); keepBook() }
// The first time earning is met: what a player who was here before it has on is theirs for good (their runner's
// clothes and hair, their saved outfits, their knife's camo and finish, their sleeve, what they are made of,
// their trail). A new player starts with the starter set and nothing owned.
/** Had this player met earning before this visit (so what they had can be kept when the rules change)? */
const wasEarning = Earned.begun
if (!Earned.begun) {
  const r = prefs.runner, had = prefs.made ? [
    ...Object.entries(r.wear).filter(([, key]) => key).map(([slot, key]) => `wear:${slot}-${key}`),
    ...outfits().flatMap(o => Object.entries(o.wear).filter(([, key]) => key).map(([slot, key]) => `wear:${slot}-${key}`)),
    `camo:${prefs.camo}`, `finish:${prefs.finishKey}`, `tattoo:${prefs.tattoo}`, `style:${r.style}`, `trail:${r.trail}`,
  ] : []
  Earned.own(had)
}
let levelKnown = Infinity, levelTick = 0
/** Is the player running as Jooka just now (who is far faster)? Never in a race: there everyone runs alike. */
const asJookaNow = () => !SURF && prefs.runner.figure === 'ped' && prefs.runner.who === 'jooka' && Earned.has('runner', 'jooka') && !stage.inRace?.()
// A race with friends through the hub (off until the Race page starts or joins one).
const race = new Race(racerName, __VERSION__, () => ({ ...prefs.runner, level: Earned.standing.level, title: worn(prefs.title, Earned.progress), emote: Earned.has('emote', prefs.runner.emote) ? prefs.runner.emote : '' }), SURF)
// A room that is the other way of playing's: the page is opened that way, into the same room.
race.onWrongWay = (surf, code, own) => { location.search = `${own ? '?edit&' : surf ? '?mode=surf&' : '?'}join=${encodeURIComponent(code)}` }
// What you have made goes to the room with you: each designed piece you are wearing, and your body if it is inked.
race.myArt = () => {
  const art: Art = {}, look = prefs.runner
  if (look.figure !== 'ped' || look.who) return art
  for (const slot of SLOTS) { const key = look.wear[slot], c = key && slot !== 'hair' ? designCanvas(slot, key) : null; if (c) { const src = shrink(c, 256); if (src) art[artKey(slot, key)] = src } }
  const body = bodyCanvas(); if (body) { const src = shrink(body, 512); if (src) art.body = src }
  return art
}
// The pictures may not be ready the moment a room is joined (they are made when the runner is dressed): again a little later.
setInterval(() => { if (race.phase === 'room') race.tellArt() }, 4000)
addEventListener('beforeunload', () => stats.save())
// Sound: made on the first key or click (a page may not make any before), then it follows the game.
const sound = new Sound(prefs.volumes)
for (const type of ['pointerdown', 'keydown'] as const) addEventListener(type, () => sound.unlock(), { capture: true })
document.addEventListener('visibilitychange', () => { const c = sound.ctx as AudioContext | null; if (c?.state === 'running' && document.hidden) void c.suspend(); else if (c && !document.hidden) void c.resume() })
sound.bindUi()
function applyPrefs() {
  sound.setVolumes(prefs.volumes)
  arms.setSkin(prefs.runner.skin)
  // (A knife not earned, such as the butterfly before a case gives it, is put back to the one everyone has.)
  arms.setKnife(Earned.has('knife', prefs.knife ?? DEFAULT_KNIFE) ? prefs.knife ?? DEFAULT_KNIFE : DEFAULT_KNIFE)
  // (A special skin, look/specials.ts: its picture as a camo, and its moving light.)
  const sp = specialKey(prefs.camo)
  arms.setSpecial(sp || null)
  arms.setCamo(sp ? specialLook(sp).url : prefs.camo === 'steel' ? 'steel' : prefs.camo ? `${import.meta.env.BASE_URL}camos/${prefs.camo}.jpg` : null, prefs.wrap === 'full')
  arms.setFinish(prefs.finish)
  arms.shown = prefs.arms
  arms.setTattoo(TATTOOS.find(t => t.key === prefs.tattoo) ?? null)
  document.body.classList.toggle('no-minimap', !prefs.minimap)
  document.body.classList.toggle('no-speed', !prefs.speed)
  document.body.classList.toggle('no-crosshair', !prefs.crosshair)
  document.body.classList.toggle('show-fps', prefs.fps)
}
applyPrefs()

const run = new Run()
const city = GYM || COURSE ? null : cityStage()
const stage: Stage = COURSE ? courseStage() : city ?? gymStage()
applyQuality()
// Earning (game/earn.ts): what the player has done is what the game already keeps.
setTimeout(() => { levelKnown = Earned.standing.level }, 0)
// (What the other way to play has kept counts all the same: the run's bests while surfing, the surf maps' on the run.)
const keptRun = (() => { try { const b = JSON.parse(localStorage.getItem(RUN_KEY) ?? '{}') as { layout?: number; legs?: (number | null)[]; time?: number }, ok = b.layout === RUN_LAYOUT; return { legs: ok ? b.legs ?? [] : [], time: ok ? b.time : undefined } } catch { return { legs: [] as (number | null)[], time: undefined } } })()
const keptSurf = surfKept(localStorage.getItem(SURF_KEY))
Earned.from(() => ({ diamonds: stats.t.diamonds, finished: stats.t.finished, metres: stats.t.metres, rifts: stats.t.rifts, takedowns: stats.t.takedowns, wins: stats.t.wins, legs: SURF ? keptRun.legs : stage.legs?.() ?? [], run: SURF ? keptRun.time : stage.bestRun?.(), feats: stage.feats?.() ?? [], surf: surfProgress(SURF ? stage.surf?.() ?? keptSurf : keptSurf), tag: { rounds: tagBook.rounds ?? 0 }, challenges: book.points }))

// ---- Play.
const mover = new Mover(stage.space, stage.start.clone())
view.yaw = stage.startYaw
stage.begin?.()
const controls = new Controls(renderer.domElement)
controls.onLook = (dx, dy) => view.look(dx, prefs.invertY ? -dy : dy)
controls.onPadStart = () => { if (stage.over?.()) restart(); sound.unlock() }
const goTo = (index: number) => {
  const spot = SPOTS[index]
  if (!spot || !GYM) return
  mover.teleport(spot.at.clone().setY(spot.at.y + 0.05)); view.yaw = spot.yaw; view.pitch = 0
}
const restart = () => { if (stage.restart) stage.restart(); else if (GYM) goTo(0); else { mover.teleport(stage.start.clone()); view.yaw = stage.startYaw; view.pitch = 0; city!.endless.update(12) } }
// R let go quickly is the last checkpoint; held for half a second it is the whole thing again. (`armedR`: it was
// pressed in the game, not typed into a box on a page.)
let holdR: ReturnType<typeof setTimeout> | undefined, heldR = false, armedR = false, downR = 0
addEventListener('keyup', e => {
  if (e.code !== 'KeyR' || !armedR) return
  clearTimeout(holdR); armedR = false
  // (Held long enough is held, whether or not its timer has run: a page out of sight runs its timers late.)
  if (!heldR) { if (performance.now() - downR >= 550) restart(); else if (stage.respawn) stage.respawn(); else restart() }
  heldR = false
})
controls.onKey = code => {
  if (editor?.open) return
  if (GYM) {
    const digit = /^Digit([0-9])$/.exec(code)
    if (digit) goTo(digit[1] === '0' ? 9 : Number(digit[1]) - 1)
    if (code === 'Minus') goTo(10)
    if (code === 'Equal') goTo(11)
  }
  // R: back to the last checkpoint (the clock still running); held, the whole thing again. T is the checkpoint too.
  if (code === 'KeyR' && !(document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement)) {
    clearTimeout(holdR); heldR = false; armedR = true; downR = performance.now()
    holdR = setTimeout(() => { if (armedR) { heldR = true; restart() } }, 550)
  }
  if (code === 'KeyT') stage.respawn?.()
  // The right button: a flip. The jump is the input's; the view goes over, and the others see the flip.
  if (code === 'MouseRight' && (mover.state === 'ground' || mover.state === 'air' || mover.state === 'wallrun')) { flipUntil = performance.now() + 750; view.flip() }
  if (code === 'KeyF') arms.inspect()
  if (code === 'KeyG') stage.boost?.()
  if (code === 'KeyB') stage.nextBoost?.()
  if (code === 'KeyE') stage.fire?.()
  if (code === 'PadStrike' && !stage.strike?.()) arms.attack()
  // A photograph of where you are (only out on a run, never over the menu's pages).
  if (code === 'KeyP' && COURSE && !EDIT && !photo.open && race.phase === 'off' && (controls.live || menu?.mode() === 'pause')) enterPhoto()
}
function enterPhoto() {
  if (document.pointerLockElement) document.exitPointerLock()
  controls.padDriving = false
  photoRunner.apply({ ...prefs.runner }); photoRunner.pose(mover.feet, view.yaw)
  scene.add(photoRunner.root)
  photo.enter(view.camera, view.yaw, view.pitch)
}
;(window as unknown as { __photo: unknown }).__photo = enterPhoto
const photoRunner = new RunnerFigure(prefs.runner, true)
// Your own body under the camera (look down): the runner you made, without its head and arms.
const ownLook = (): typeof prefs.runner => ({ ...prefs.runner, trail: 'off', aura: 0 })
let ownFor = prefs.runner
const ownBody = new RunnerFigure(ownLook(), true)
ownBody.hide(); scene.add(ownBody.root)
// Your shadow. The body above is mostly not drawn and has no head, so the shadow is cast by a plain figure that
// is never seen itself: it writes nothing to the picture, and it stands a hundred metres up the sun's line from
// you, where the same shadow falls from (the sun's rays are parallel) and nothing of it can cross your view.
const shadowMan = new RunnerFigure({ ...prefs.runner, figure: 'light', head: 'bare', trail: 'off', aura: 0 })
{
  const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
  shadowMan.root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.material = unseen; m.castShadow = true; m.frustumCulled = false } else if ((o as THREE.Sprite).isSprite) o.visible = false })
  shadowMan.hide(); scene.add(shadowMan.root)
}
const shadowAhead = new THREE.Vector3()
let sunLight: THREE.DirectionalLight | null = null, sunLooked = 0
/** The light that casts the shadows where you are now (each stage has its own), looked for again now and then. */
// The place's light on your arms (look/viewmodel.ts): its sky light and its sun, the sun less when something
// stands between you and it (looked for a few times a second, and eased).
let skyLight: THREE.HemisphereLight | null = null, skyLooked = 0, sunlit = 1, sunlitWant = 1, sunlitTick = 0
const toSun = new THREE.Vector3()
function lightArms() {
  if (!skyLight?.parent) { skyLight = null; if (skyLooked-- <= 0) { skyLooked = 90; scene.traverse(o => { const l = o as THREE.HemisphereLight; if (!skyLight && l.isHemisphereLight && l.visible) skyLight = l }) } }
  const sun = theSun()
  if (sun && ++sunlitTick % 6 === 0) { toSun.subVectors(sun.position, sun.target.position).normalize(); sunlitWant = toSun.y > 0.02 && mover.world.raycast(view.camera.position, toSun, 400) ? 0 : 1 }
  sunlit += (sunlitWant - sunlit) * Math.min(1, Math.max(frameDt, 1 / 240) * 8)
  arms.light(skyLight, sun, view.camera, sunlit, scene.environmentIntensity)
}
function theSun() {
  if (sunLight?.parent && sunLight.castShadow && sunLight.visible) return sunLight
  sunLight = null
  if (sunLooked-- > 0) return null
  sunLooked = 90
  scene.traverse(o => { const l = o as THREE.DirectionalLight; if (!sunLight && l.isDirectionalLight && l.castShadow && l.visible) sunLight = l })
  return sunLight
}
const photo = new Photo(renderer.domElement, () => composer.render())
photo.onClose = () => { scene.remove(photoRunner.root); if (stage.replayer?.open) stage.replayer.figure.root.visible = true }
photo.onRunner = shown => { photoRunner.root.visible = shown; if (stage.replayer?.open) stage.replayer.figure.root.visible = shown }
/** A double jump just made: for this long the runner is flipping (for the tape and the race). */
let flipUntil = 0
const doing = () => performance.now() < flipUntil ? ACTS.indexOf('flip') : actOf(mover)
let runnerStage: RunnerStage | null = null
/** The lobby's rooftop and the party on it (from 0.75.0), made the first time it is shown. */
let lobbyStage: LobbyStage | null = null
let lobbyPage: RacePage | null = null
const lobbyTags = () => document.querySelector<HTMLElement>('#lobby-tags')
;(window as unknown as { __runner: () => RunnerStage | null }).__runner = () => runnerStage
document.addEventListener('mousedown', e => { if (controls.locked && e.button === 0 && !stage.strike?.()) arms.attack() })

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
  let t = 0
  for (; t < most; t += STEP) {
    const want = drive(mover)
    if (!want) break
    previous.copy(mover.feet)
    mover.gift = asJookaNow() ? JOOKA_GIFT : boostGift
    mover.step(STEP, { forward: 0, right: 0, jump: false, slide: false, ...want, yaw: view.yaw, pitch: view.pitch })
    hazards()
    stage.update(mover.feet)
    announce(stage.tick(STEP))
    const events = mover.drain()
    view.update(STEP, mover, mover.feet, events, want.right ?? 0)
  }
  view.update(0, mover, mover.feet, [], 0)
  for (const s of stage.sharks()) s.update(mover.clock)
  frameDt = t
  drawFrame()
  return { state: mover.state, speed: mover.speed, feet: mover.feet.toArray() }
}
const probe = { emotes: EMOTES, earned: Earned, renderer, arms, body: ownBody, shadow: shadowMan, mover, view, spots: SPOTS, goTo, advance, goMetres: (m: number) => city?.goMetres(m), endless: city?.endless, setInput: (input: typeof scripted) => { scripted = input } }
;(window as unknown as { __parkour: typeof probe }).__parkour = probe
;(window as unknown as { __sound: unknown }).__sound = { sound, Sound }
;(window as unknown as { __race: unknown }).__race = race

const hud = {
  state: document.querySelector<HTMLElement>('#hud-state')!, speed: document.querySelector<HTMLElement>('#hud-speed')!,
  distance: document.querySelector<HTMLElement>('#hud-distance')!, overlay: document.querySelector<HTMLElement>('#overlay')!,
  sparks: document.querySelector<HTMLElement>('#hud-sparks')!, flow: document.querySelector<HTMLElement>('#hud-flow i')!,
  banner: document.querySelector<HTMLElement>('#banner')!, rush: document.querySelector<HTMLElement>('#hud-rush')!, records: document.querySelector<HTMLElement>('#records')!,
}
let bannerUntil = 0
const shownHud = { state: '', speed: '', right: '', flow: -1, rush: -1 }
let primeBody = true
const speedFx = document.querySelector<HTMLElement>('#speed-fx')!
let streaked = 0
/** A message across the top: a small line, a big one, a line under. */
function say(small: string, big: string, under: string, ms: number) {
  hud.banner.innerHTML = `<small>${small}</small><b>${big}</b><span>${under}</span>`
  hud.banner.classList.add('on'); bannerUntil = performance.now() + ms
}
/** Coming through a rift: the screen fills with its colour and clears. */
function flashThrough(colour: number) {
  const el = document.querySelector<HTMLElement>('#flash')!
  el.style.setProperty('--most', prefs.calm ? '0.25' : '1')
  el.style.background = `radial-gradient(circle, #fff 0%, #${colour.toString(16).padStart(6, '0')} 45%, #000 120%)`
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on')
}
/** The count at the top right jumps as it goes up. (Started as an animation of its own: taking the class off and putting it back on made the page lay itself out again in the middle of a frame.) */
const POP: Keyframe[] = [{ transform: 'scale(1.25)', color: '#8fe6ff' }, { transform: 'scale(1)' }]
function popRight() { hud.sparks.animate(POP, { duration: 350, easing: 'ease-out' }) }
/** What the run says back: a spark's worth, a beacon's split against your best. */
function announce(events: RunEvent[]) {
  for (const e of events) {
    if (e.type === 'spark') popRight()
    if (e.type === 'beacon') {
      const versus = e.best === null ? 'first time' : e.split <= e.best ? `best by ${(e.best - e.split).toFixed(1)} s` : `best ${formatTime(e.best)}`
      hud.banner.innerHTML = `<small>Beacon ${e.index} lit</small><b>${DISTRICT_NAMES[e.district]}</b><span>${formatTime(e.split)} · ${versus}</span>`
      hud.banner.classList.add('on'); bannerUntil = performance.now() + 4200
    }
  }
}
function showRecords() {
  const r = run.records
  hud.records.textContent = r.furthest > 0 ? `Furthest ${(r.furthest / 1000).toFixed(2)} km · top speed ${r.topSpeed.toFixed(1)} m/s · ${r.beacons} beacons lit · ${r.sparks} diamonds · best score ${r.bestGlow}` : ''
}
showRecords()
addEventListener('beforeunload', () => run.save())
const previous = new THREE.Vector3(), shown = new THREE.Vector3()
let carried: MoveEvent[] = [], accumulator = 0, last = performance.now(), furthest = 0

let frameDt = 0, realDt = 0, headWas = '', allWarm = false, warmTick = 0
/** Pictures and models still coming in (a place is only made ready once they all have). */
let loading = true
THREE.DefaultLoadingManager.onStart = () => { loading = true }
THREE.DefaultLoadingManager.onLoad = () => { loading = false }
const STILL = { x: 0, y: 0 }
/** The menu is up: the game waits. */
const paused = () => !controls.live && !scripted && !manual && race.phase !== 'count'
const STILL_AIR = { rain: 0, snow: 0, wind: 1.5, embers: 0, works: 0 }
arms.onPlay = (name, seconds) => {
  if (name.startsWith('attack')) sound.swish()
  else if (name === 'draw') sound.drawKnife()
  else if (name.startsWith('inspect') || name.startsWith('trick') || name === 'look') sound.flips(Math.max(2, Math.round(seconds * 2.6)), seconds * 0.9)
}
let menu: Menu | null = null, studio: Studio | null = null
/** The map editor, on its own page (?edit). */
let editor: Editor | null = null
// Behind your hands in the loadout and the arms in the studio: a dark room with a little light in it.
const backdrop = new THREE.Scene(), backdropCamera = new THREE.PerspectiveCamera(50, 1, 0.1, 10)
{
  const c = Object.assign(document.createElement('canvas'), { width: 512, height: 512 }), g = c.getContext('2d')!
  g.fillStyle = '#08080d'; g.fillRect(0, 0, 512, 512)
  const glow = (x: number, y: number, r: number, colour: string) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, colour); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 512, 512) }
  glow(330, 300, 300, 'rgba(70, 40, 90, 0.75)'); glow(410, 190, 190, 'rgba(255, 42, 160, 0.2)'); glow(250, 400, 220, 'rgba(42, 216, 255, 0.14)')
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  backdrop.background = t
}
// And what shines in polished steel there: a room with a few bright panels, made the first time it is needed.
let roomEnv: THREE.Texture | null = null
const room = () => roomEnv ??= (() => { const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(new RoomEnvironment(), 0.03).texture; p.dispose(); return t })()
function drawFrame() {
  stage.follow(view.camera.position)
  // (What is written on the screen is only written when it has changed: writing the same words again every
  // frame still has the page work them out again.)
  const state = mover.grinding ? 'grind' : mover.state, speed = mover.speed.toFixed(1)
  if (state !== shownHud.state) hud.state.textContent = shownHud.state = state
  if (speed !== shownHud.speed) hud.speed.textContent = shownHud.speed = speed
  furthest = Math.max(furthest, stage.metres(mover.feet))
  const own = stage.hud?.()
  const top = own ? own.top : GYM ? '' : furthest < 1000 ? `${Math.floor(furthest)} m` : `${(furthest / 1000).toFixed(2)} km`
  const head = top ? `<small>${own?.sub ?? 'Distance'}</small><b>${top}</b>${own?.gap ? `<em class="${own.gap.better ? 'up' : 'down'}">${own.gap.text}</em>` : ''}<i style="--p: ${Math.round((own?.progress ?? 0) * 100)}%"></i>` : ''
  if (head !== headWas) { hud.distance.innerHTML = head; headWas = head }
  const right = own ? own.right : GYM ? '' : `<em>◆</em> ${run.sparks}<span>${run.glow}</span>`
  if (right !== shownHud.right) hud.sparks.innerHTML = shownHud.right = right
  const flow = Math.round(mover.flow * 100)
  if (flow !== shownHud.flow) { shownHud.flow = flow; hud.flow.style.transform = `scaleX(${flow / 100})` }
  // Past any plain sprint (16 m/s and up: Jooka, a rush, a cable): streaks at the edges of the view.
  const streak = Math.max(0, Math.min(1, (mover.speed - 16) / 11)) * (prefs.calm ? 0.35 : 1)
  if (Math.abs(streak - streaked) > 0.02 || (streak === 0 && streaked !== 0)) { streaked = streak; speedFx.style.setProperty('--k', streak.toFixed(2)) }
  const rush = stage.rush?.()
  if (rush) {
    const p = Math.round((rush.left > 0 ? rush.left / 3.2 : rush.charge) * 100)
    if (p !== shownHud.rush) { shownHud.rush = p; hud.rush.style.setProperty('--p', `${p}%`) }
    hud.rush.classList.toggle('full', rush.charge >= 1 && rush.left <= 0); hud.rush.classList.toggle('on', rush.left > 0)
  }
  if (bannerUntil && performance.now() > bannerUntil) { hud.banner.classList.remove('on'); bannerUntil = 0 }
  if (!controls.live) showRecords()
  const open = paused(), rp = stage.replayer?.open ? stage.replayer : null
  hud.overlay.hidden = !open || photo.open || !!rp || EDIT
  document.body.classList.toggle('menu-open', open && !photo.open && !rp)
  // What is drawn: the game, or (behind the menu) nothing at all, the game held still, your hands, or the studio.
  const ed = editor?.open ? editor : null
  const mode = open ? EDIT ? 'pause' : menu?.mode() ?? 'cover' : 'game'
  grade.uniforms.speed.value = mode === 'game' ? Math.max(0, Math.min(1, (mover.speed - 9) / 12)) : 0
  grade.uniforms.time.value = (grade.uniforms.time.value + 0.37) % 100
  arms.followFov(view.settings.fov)
  const sunNow = mode === 'game' && !photo.open && !rp && !ed ? theSun() : null
  if (sunNow) {
    const up = shadowMan.root.position.subVectors(sunNow.position, sunNow.target.position), far = up.length()
    up.multiplyScalar(Math.min(100, far * 0.8) / Math.max(far, 1e-3))
    shadowMan.set(mover.feet, shadowAhead.set(mover.feet.x - Math.sin(view.yaw), mover.feet.y, mover.feet.z - Math.cos(view.yaw)), Math.max(frameDt, 1e-3), null, mover.state === 'ground' || mover.state === 'slide' ? 0 : 1)
  } else if ((mode !== 'pause' || ed) && shadowMan.root.visible) shadowMan.hide()
  // Your own body: only in the game itself (the photographer and the replay have their own runner).
  if (prefs.body && prefs.runner.figure === 'ped' && !photo.open && !rp && !ed && (mode === 'game' || mode === 'pause')) {
    if (ownFor !== prefs.runner) { ownFor = prefs.runner; ownBody.apply(ownLook()) }
    // Running and looking ahead it is never in sight, so it is not drawn at all: only when you look down, or
    // your legs come up (a slide, a vault, the air, a wall).
    // (And in the first frame of the game it can be drawn in, whatever you are doing: so that what it takes to
    // draw it is made then, not at your first jump.)
    if (mode === 'game') { if (primeBody && ownBody.drawn) primeBody = false; if (!view.turningOver && (primeBody || view.pitch < -0.4 || mover.state !== 'ground' || ownBody.gripping > 0.04)) ownBody.own(mover.feet, view.yaw, view.pitch, mover.speed, frameDt, doing(), mover.grip); else if (ownBody.root.visible) ownBody.hide() }
  } else if (ownBody.root.visible) ownBody.hide()
  // Photo mode: the world as it stands, through the photographer's camera, nothing over it.
  armsPass.enabled = !photo.open && !ed
  // The editor: the map as it stands, through the editor's own camera.
  if (ed) {
    ed.update(realDt, innerWidth / innerHeight)
    stage.follow(ed.camera.position)
    // (The soft dark in the corners is worked out from the camera the map is drawn through.)
    worldPass.scene = scene; worldPass.camera = ed.camera; ao.camera = ed.camera; ao.enabled = quality === 'high'; grade.uniforms.speed.value = 0
    composer.render()
    return
  }
  if (photo.open) {
    worldPass.scene = scene; worldPass.camera = photo.camera; ao.enabled = quality === 'high'; grade.uniforms.speed.value = 0
    photo.update(realDt, innerWidth / innerHeight)
    composer.render()
    return
  }
  // Watching a run back: the world through the replay's cameras.
  if (rp) {
    armsPass.enabled = false
    rp.update(realDt, innerWidth / innerHeight)
    stage.follow(rp.camera.position)
    worldPass.scene = scene; worldPass.camera = rp.camera; ao.enabled = quality === 'high'; grade.uniforms.speed.value = 0
    composer.render()
    return
  }
  const stand = mode === 'show' || mode === 'studio' || mode === 'runner' || mode === 'lobby'
  worldPass.scene = stand ? backdrop : scene; worldPass.camera = stand ? backdropCamera : view.camera
  if (EDIT) ao.camera = view.camera
  ao.enabled = quality === 'high' && !stand
  const onStand = mode === 'studio' && studio && !studio.hands
  if (mode === 'runner') runnerStage ??= new RunnerStage(prefs.runner)
  if (mode === 'lobby') lobbyStage ??= new LobbyStage(import.meta.env.BASE_URL)
  armsPass.scene = mode === 'runner' ? runnerStage!.scene : mode === 'lobby' ? lobbyStage!.scene : onStand ? studio!.scene : arms.scene; armsPass.camera = mode === 'runner' ? runnerStage!.camera : mode === 'lobby' ? lobbyStage!.camera : onStand ? studio!.camera : arms.camera
  if (mode === 'runner') runnerStage!.update(realDt, room(), innerWidth, innerHeight)
  // (The name tags are in the menu, which is zoomed by --ui on a big screen: they are placed in its own units.)
  if (mode === 'lobby') lobbyStage!.update(realDt, room(), innerWidth / uiScale, innerHeight / uiScale, lobbyPage?.members() ?? [{ key: 'me', look: prefs.runner, art: null, artV: 0, colour: 0x8fe6ff, ready: false, cheer: false }], lobbyTags())
  if (mode === 'show' || (mode === 'studio' && !onStand)) {
    // Your hands, shown off: clear of the menu's panel, or in the middle of the studio.
    arms.showAt(mode === 'show' ? { of: [0.7, 0.72], at: [0.74, 0.56], scale: 1.05 } : { of: [0.5, 0.7], at: [0.5 + 160 / innerWidth, 0.56], scale: 0.8 }, innerWidth, innerHeight)
    arms.present(realDt, room(), mode === 'show' && menu ? menu.turn : STILL)
  } else {
    arms.showAt(null)
    if (mode === 'game') { lightArms(); arms.update(frameDt, mover, view.yaw, view.pitch, scene.environment, ownBody.leftOnly ? 0 : ownBody.gripping, ownBody.leftOnly ? ownBody.gripping : 0) }
  }
  if (onStand) studio!.update(realDt, room())
  if (mode === 'cover') return
  if (GYM && !stand) renderer.render(scene, view.camera); else composer.render()
}

// The frame rate, for those who ask to see it: how many frames in the last half second, and the slowest of them.
const fpsEl = document.querySelector<HTMLElement>('#fps')!
let fpsFrames = 0, fpsSince = 0, fpsWorst = 0
// A player who never chose their graphics and whose game is crawling (under 24 frames a second over five
// seconds of play) is given Low-spec, and told where to change it.
let slowFrames = 0, slowSince = 0
function frame(now: number) {
  if (!qualityChosen && controls.live && !manual) {
    if (!slowSince || now - last > 1000) { slowSince = now; slowFrames = 0 }
    slowFrames++
    if (now - slowSince >= 5000) {
      if (slowFrames / 5 < 24) { quality = 'low'; qualityChosen = true; try { localStorage.setItem(QUALITY_KEY, quality) } catch { /* not kept */ } applyQuality(); document.querySelectorAll<HTMLButtonElement>('#graphics button').forEach(b => b.classList.toggle('on', b.dataset.q === quality)); say('Graphics', 'Low-spec', 'It was running slowly, so the game is drawn lighter now. Settings changes it back.', 6000) }
      else if (slowFrames / 5 >= 50) qualityChosen = true
      slowSince = now; slowFrames = 0
    }
  }
  if (prefs.fps) {
    fpsFrames++; fpsWorst = Math.max(fpsWorst, now - last)
    if (now - fpsSince >= 500) { const each = (now - fpsSince) / fpsFrames; fpsEl.textContent = `${Math.round(1000 / each)} fps\n${each.toFixed(1)} ms · slowest ${fpsWorst.toFixed(1)}`; fpsFrames = 0; fpsSince = now; fpsWorst = 0 }
  }
  // (Never less than nothing: a frame can be handed a time from before the last one was.)
  let dt = Math.max(0, Math.min(0.1, (now - last) / 1000))
  last = now
  realDt = dt
  if (manual) { requestAnimationFrame(frame); return }
  controls.poll(dt)
  // Behind the menu, and in the first moments of a run, the places still to come are made ready one at a time.
  if (!allWarm && arms.loaded && !loading && ++warmTick % 4 === 0) allWarm = stage.warm?.() ?? true
  if (paused()) { accumulator = 0; frameDt = 0; sound.update({ dt, state: 'ground', speed: 0, grinding: false, side: 0, rush: 0, slow: false, paused: true, ...(stage.air?.() ?? STILL_AIR) }); drawFrame(); requestAnimationFrame(frame); return }
  // Time runs slow while you are locked onto a guard, and all but stops for a moment as a blow lands.
  const wantScale = stage.focus?.(controls.held('KeyQ'), dt) ?? 1
  timeScale = wantScale < 0.1 ? wantScale : timeScale + (wantScale - timeScale) * Math.min(1, dt * 14)
  document.body.classList.toggle('focus', timeScale < 0.8)
  dt *= timeScale
  accumulator += dt
  const keys = controls.state(), input = { ...keys, ...(scripted ?? {}), yaw: view.yaw, pitch: view.pitch }
  while (accumulator >= STEP) {
    previous.copy(mover.feet)
    mover.gift = asJookaNow() ? JOOKA_GIFT : boostGift
    mover.step(STEP, input)
    hazards()
    const fresh = mover.drain()
    // (Featherweight: a higher jump.)
    if (boostJump) for (const e of fresh) if (e.type === 'jump' || e.type === 'doublejump' || e.type === 'walljump') {
      mover.vel.y += boostJump
      // (Rocket Jump is one jump: spent on it.)
      if (boostRocketSpent()) break
    }
    carried.push(...fresh)
    accumulator -= STEP
  }
  stage.update(mover.feet)
  announce(stage.tick(dt))
  // Draw between the last two steps, so motion is smooth at any refresh rate.
  shown.lerpVectors(previous, mover.feet, accumulator / STEP)
  if (mover.feet.distanceTo(previous) > 3) shown.copy(mover.feet)
  for (const s of stage.sharks()) s.update(mover.clock)
  view.update(dt, mover, shown, carried, input.right)
  sound.moves(carried)
  stats.frame(dt, mover.speed, mover.state === 'wallrun')
  // A level gained while playing: said across the top, with what it opened.
  if ((levelTick += dt) > 0.7) {
    levelTick = 0
    const now = Earned.standing.level
    // (Not over another line that is still up: a place's name, a feat. It waits its turn.)
    if (now > levelKnown && !bannerUntil) { const opened = Earned.opens(now); say('Level up', `Level ${now}`, opened.length ? `New: ${opened.slice(0, 3).join(', ')}${opened.length > 3 ? ` and ${opened.length - 3} more` : ''}` : 'Keep running', 6500); levelKnown = now }
  }
  for (const e of carried) { if (e.type === 'swing') stats.add('swings'); else if (e.type === 'doublejump') { stats.add('doubleJumps'); flipUntil = performance.now() + 160 } else if (e.type === 'rush') stats.add('rushes') }
  sound.update({ dt: realDt, state: mover.state, speed: mover.speed, grinding: mover.grinding, side: mover.wallSide, rush: mover.rush, slow: timeScale < 0.8, paused: false, ...(stage.air?.() ?? STILL_AIR) })
  carried = []
  frameDt = dt
  drawFrame()
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

// The menu and the HUD scale with the window: 1 at 1440 x 860, never smaller, up to 1.6.
let uiScale = 1
function fitUi() {
  const s = Math.max(1, Math.min(1.6, innerWidth / 1440, innerHeight / 860))
  uiScale = Number(s.toFixed(3))
  document.documentElement.style.setProperty('--ui', s.toFixed(3))
  // (The rail has one more door than it had, Modes: it is drawn closer a little sooner.)
  document.body.classList.toggle('short', innerHeight / s < 850)
  document.body.classList.toggle('tiny', innerHeight / s < 720)
}
fitUi()
addEventListener('resize', fitUi)
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight)
  composer.setSize(innerWidth, innerHeight)
  bloom.resolution.set(innerWidth / 2, innerHeight / 2)
  view.camera.aspect = innerWidth / innerHeight; view.camera.updateProjectionMatrix()
  arms.resize(innerWidth / innerHeight)
  studio?.resize(innerWidth, innerHeight)
})

// ---- The pause card: what the keys do, the camera settings, and (in the gym) the test lanes.
{
  document.body.classList.toggle('gym', GYM)
  document.body.classList.toggle('course', COURSE)
  document.body.classList.toggle('surf', SURF)
  const lanes = document.querySelector('#lanes')!
  if (GYM) SPOTS.forEach((spot, i) => {
    const button = Object.assign(document.createElement('button'), { textContent: `${'1234567890-='[i] ?? ''} · ${spot.name}` })
    button.addEventListener('click', () => { goTo(i); askLock() })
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
  syncRanges(box)
  document.querySelector('#reset')!.addEventListener('click', () => {
    view.settings = { ...DEFAULT_SETTINGS }; saveSettings(view.settings)
    box.querySelectorAll('input').forEach((input, i) => { input.value = String(view.settings[sliders[i][0]]); (input.nextElementSibling as HTMLElement).textContent = input.value })
    syncRanges(box)
  })
  const graphics = [...document.querySelectorAll<HTMLButtonElement>('#graphics button')]
  const markGraphics = () => graphics.forEach(b => b.classList.toggle('on', b.dataset.q === quality))
  graphics.forEach(b => b.addEventListener('click', () => { qualityChosen = true; quality = b.dataset.q!; try { localStorage.setItem(QUALITY_KEY, quality) } catch { /* not kept */ } applyQuality(); markGraphics() }))
  markGraphics()
  // The menu: play, places, loadout, the tattoo studio, settings.
  // Nobody plays before they have made their runner.
  let making = COURSE && !prefs.made
  const lock = () => { if (!making) askLock() }
  if (EDIT && stage.edit) {
    making = false
    controls.clickLocks = false
    editor = new Editor(stage.edit, scene, renderer.domElement, () => askLock())
    editor.onMenu = () => { location.search = '' }
    // Esc while playing from the editor lets the pointer go: back to editing. (And if the pointer cannot be taken.)
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && editor!.playing && !manual) editor!.back() })
    // (Not in a race: there the count goes on, and a click on the game takes the pointer.)
    document.addEventListener('pointerlockerror', () => { if (editor!.playing && !manual && !race.on) editor!.back() })
    renderer.domElement.addEventListener('click', () => { if (editor!.playing && !document.pointerLockElement) askLock() })
    if (MYPLAY || MYJOIN) {
      // My maps: the map alone, to be run, or raced in a room with friends (ui/ownroom.ts). A card says which;
      // Play runs it, Esc comes back to the card. A friend's room (`?edit&join=`) brings its map with it.
      editor.only = true
      const card = new PlayCard({ race, open: id => { editor!.start(`own:${id}`); card.draw() }, run: () => editor!.run(), time: t => formatTime(t, true) })
      ;(window as unknown as { __playCard: PlayCard }).__playCard = card
      editor.onAway = () => { card.el.hidden = false; card.draw() }
      editor.onMenu = () => { location.search = '?mymaps' }
      race.ownPage = true
      if (MYPLAY) {
        editor.start(`own:${MYPLAY}`); card.show(MYPLAY)
        // (From the lobby, 0.75.0: a party moved here by its host, or a room to host on this map.)
        if (PARAMS.has('party') || PARAMS.has('host')) { if (!race.takeBack()) race.open() }
      } else { editor.start('yard'); card.show(null); card.join(MYJOIN!) }
      card.el.hidden = false
    } else editor.start()
    ;(window as unknown as { __editor: Editor }).__editor = editor
  }
  document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement && making) document.exitPointerLock() })
  // The studio's stand holds the arms (tattoos) or a piece of clothing; what to do when it is left.
  let afterStudio: (() => void) | null = null
  let clothMat: THREE.MeshStandardMaterial | null = null
  const stand = (paint: SkinPaint, material: THREE.Material) => studio ??= new Studio(paint, material, { onClose: () => { afterStudio?.(); afterStudio = null } })
  let bodyMat: THREE.MeshStandardMaterial | null = null
  const openStudio = (part: 'arms' | 'body' = 'arms'): boolean => {
    if (part === 'body') {
      // The runner itself: its skin, in the colour chosen for it.
      const template = pedTemplate()
      if (!template) { void loadPed().then(t => { if (t) openStudio('body') }); return false }
      const d = bodyInk(template, prefs.runner.skin)
      bodyMat ??= new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, envMapIntensity: 0.3 })
      bodyMat.map = d.texture; bodyMat.needsUpdate = true
      const st = stand(d, bodyMat)
      const eyes = bodyShape(template, n => n.includes('eye'))
      st.use(d, bodyMat, 'body', '', 0xffffff, eyes ? [{ geometry: eyes, colour: held(0x1d1512), rough: 0.25 }] : [])
      st.onPart = openStudio
      afterStudio = () => { d.keep(); runnerStage?.apply(prefs.runner); stage.relook?.() }
      st.resize(innerWidth, innerHeight); st.show()
      return true
    }
    if (!arms.paint || !arms.skinMaterial) return false
    const st = stand(arms.paint, arms.skinMaterial)
    st.use(arms.paint, arms.skinMaterial, 'arms')
    st.onPart = openStudio
    st.resize(innerWidth, innerHeight)
    st.show()
    return true
  }
  /** The clothes studio: the piece the runner wears in `slot`, to draw on, with images and words. */
  /** What the runner has on that can be drawn on (not the hair). */
  const drawable = (page: RunnerPage) => SLOTS.filter(s => s !== 'hair' && !!page.current.wear[s] && !!piece(s, page.current.wear[s]))
  const openClothStudio = (slot: Slot, page: RunnerPage): boolean => {
    const look = page.current, key = look.wear[slot], geometry = runnerStage?.figure.clothGeometry(slot)
    if (!key || !geometry) return false
    const d = design(slot, key, geometry, look.dye[slot]), about = piece(slot, key)
    clothMat ??= new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, envMapIntensity: 0.3 })
    clothMat.map = d.texture; clothMat.side = about?.side === 'front' ? THREE.FrontSide : THREE.DoubleSide; clothMat.needsUpdate = true
    const st = stand(d, clothMat)
    // It stands on the runner's body: the parts of it this piece does not cover (not painted on here).
    const template = pedTemplate(), hidden = about?.covers ?? []
    const NEAR: Record<Slot, string[]> = { hair: ['RW_skin'], top: ['RW_skin', 'RW_upperarms', 'RW_forearms', 'RW_hands'], legs: ['RW_shins', 'RW_feet'], feet: ['RW_shins'], socks: ['RW_shins', 'RW_feet'], mask: ['RW_skin'], neck: ['RW_skin', 'RW_torso', 'RW_upperarms', 'RW_forearms', 'RW_hands'], wrist: ['RW_upperarms', 'RW_forearms', 'RW_hands'] }
    const near = NEAR[slot]
    const body = template ? bodyShape(template, n => near.includes(n) && !hidden.includes(n)) : null
    st.use(d, clothMat, 'cloth', about?.name ?? '', look.dye[slot], body ? [{ geometry: body, colour: held(look.skin), rough: 0.62 }] : [])
    st.onBase = colour => page.dye(slot, colour)
    // (Another piece from the studio itself: this one is kept, and the other goes on the stand.)
    st.pieces(drawable(page).map(s => ({ slot: s, name: piece(s, look.wear[s])?.name ?? s })), slot)
    st.onPiece = other => { d.keep(); openClothStudio(other as Slot, page) }
    // Left: kept, and the runner (here, as your ghost, in photographs) wears it.
    afterStudio = () => { d.keep(); page.again(); stage.relook?.() }
    st.resize(innerWidth, innerHeight)
    st.show()
    return true
  }
  fetch(`${import.meta.env.BASE_URL}camos/camos.json`).then(r => r.ok ? r.json() : []).catch(() => []).then((camos: { key: string; name: string }[]) => {
    Earned.camos(camos)
    // From 0.90.0 every camo and special skin comes only from a case: what a player had already earned by levels
    // is kept for good, once. A new player starts with Factory red alone.
    try {
      if (!localStorage.getItem(CAMOS_KEPT)) {
        if (wasEarning) {
          const lvl = Earned.standing.level, keep = ['camo:steel', ...camos.filter((_, i) => lvl >= camoLevel(i)).map(c => `camo:${c.key}`), ...Object.entries(OLD_SKIN).filter(([, l]) => lvl >= l).map(([k]) => `skin:${k}`)]
          Earned.own(keep)
        }
        localStorage.setItem(CAMOS_KEPT, '1')
      }
    } catch { /* not kept: tried again next time */ }
    const m = new Menu({
      prefs, camos, base: import.meta.env.BASE_URL, version: __VERSION__, boards: stage.boards, board: stage.board, surf: SURF ? () => stage.picked?.() ?? '' : undefined,
      onPlay: () => { if (stage.over?.()) restart(); lock() }, onPlace: i => { stage.startAt?.(i); lock() }, onPrefs: applyPrefs, onAgain: () => { restart(); lock() }, onSkin: colour => { runnerPage.skin(colour); runnerStage?.apply(prefs.runner) },
      onMove: name => { if (name === 'attack') arms.attack(); else if (name === 'draw') arms.draw(); else arms.inspect() },
      onStudio: () => openStudio(), running: () => stage.running?.() ?? furthest > 5, now: () => { const h = stage.hud?.(); return h?.sub ? `${h.sub} · ${h.top}` : '' }, studioOpen: () => !!studio?.open,
    })
    menu = m
    // The times already on this computer go to the leaderboards once the hub is listening.
    setTimeout(() => stage.giveBests?.(), 5000)
    const runnerPage: RunnerPage = new RunnerPage(prefs.runner, look => { prefs.runner = look; prefs.skin = nearestSkin(look.skin); savePrefs(prefs); arms.setSkin(look.skin); m.skinIs(look.skin); stage.relook?.(); race.relook() }, () => runnerStage ??= new RunnerStage(prefs.runner))
    runnerPage.onDesign = slot => { openClothStudio(slot, runnerPage) }
    // The menu's own way into the clothes studio: the Runner page (so the runner is there and dressed), then
    // the studio on the top worn, or the first thing worn that can be drawn on.
    document.querySelector('#menu [data-act="clothes"]')?.addEventListener('click', () => {
      m.show('runner')
      runnerStage ??= new RunnerStage(prefs.runner)
      let tries = 0
      const go = () => {
        const all = drawable(runnerPage), slot = all.includes('top') ? 'top' : all[0]
        if (!slot || m.tab !== 'runner') return
        if (!openClothStudio(slot, runnerPage) && tries++ < 60) setTimeout(go, 150)
      }
      go()
    })
    // And into the map editor: the page opened another way.
    document.querySelector('#menu [data-act="editor"]')?.addEventListener('click', () => { location.search = '?edit' })
    // My maps: drawn each time it is opened (the maps are made on the editor's page).
    const skies = Object.fromEntries([...RUN_PLACES, YARD_PLACE].map(p => [p.key, p.weather]))
    const myMapsPage = () => { const box = document.querySelector<HTMLElement>('#mymaps'); if (box) drawMyMaps(box, skies, id => { location.search = `?edit&play=${id}` }, id => { try { localStorage.setItem('runaway-edit-map', `own:${id}`) } catch { /* the last one */ } location.search = '?edit' }, () => { location.search = '?edit' }) }
    document.querySelector('#menu .rail [data-tab="mymaps"]')?.addEventListener('click', myMapsPage)
    myMapsPage()
    if (PARAMS.has('mymaps') && !EDIT) m.show('mymaps')
    // Community maps: only where it has been turned on (see ui/community.ts).
    const communityBox = document.querySelector<HTMLElement>('#community'), communityTab = document.querySelector<HTMLElement>('#menu .rail [data-tab="community"]')
    if (communityOn() && communityBox && communityTab && !EDIT) {
      communityTab.hidden = false
      const cp = new CommunityPage(communityBox, id => { location.search = `?edit&play=${id}` })
      communityTab.addEventListener('click', () => void cp.open())
      ;(window as unknown as { __community: CommunityPage }).__community = cp
    }
    runnerPage.onInk = () => { openStudio('body'); const was = afterStudio; afterStudio = () => { was?.(); runnerPage.again() } }
    // (The editor's page has a room of its own, on its card: ui/ownroom.ts.)
    if (!EDIT && COURSE) new CasesPage(import.meta.env.BASE_URL, () => m.show('cases'))
    if (!EDIT) lobbyPage = new RacePage(race, SURF ? SURF_MAPS : RUN_PLACES, sec => formatTime(sec, true), () => lock(), SURF, {
      base: import.meta.env.BASE_URL, me: () => prefs.runner,
      tab: name => { m.show(name); if (name === 'mymaps') myMapsPage() },
      toLobby: () => { m.show('race'); if (document.pointerLockElement) document.exitPointerLock() },
      playing: () => SURF ? stage.picked?.() ?? '' : '',
    })
    const joining = lobbyPage ? lobbyPage.joinFromLink() : false
    if (joining) m.show('race')
    // The first time in (the course only): make your runner, then the menu.
    if (making) {
      document.body.classList.add('making'); m.show('runner')
      runnerPage.create(() => { making = false; prefs.made = true; savePrefs(prefs); document.body.classList.remove('making'); m.show(joining ? 'race' : 'home') })
    }
    const level = document.querySelector<HTMLElement>('#level')
    const chalBox = document.querySelector<HTMLElement>('#challenges')
    const drawChallenges = () => {
      if (!chalBox) return
      challenges()
      const b = challengeBoard(book, totalsNow()), now = Date.now()
      const span = (ms: number) => { const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60; return h >= 48 ? `${Math.floor(h / 24)} days` : h >= 1 ? `${h} h ${m} min` : `${Math.max(1, m)} min` }
      const amount = (c: { kind: string; goal: number; at: number }) => c.kind === 'metres' ? `${(c.at / 1000).toFixed(1)} / ${c.goal / 1000} km` : `${Math.floor(c.at)} / ${c.goal}${c.kind === 'wallMetres' ? ' m' : c.kind === 'speed' ? ' m/s' : ''}`
      const row = (c: { kind: string; goal: number; points: number; text: string; at: number; done: boolean }, cls: string) => `<div class="${cls}${c.done ? ' done' : ''}"><b>${c.text}</b><em>+${c.points}</em><i><u style="width: ${Math.round(c.at / c.goal * 100)}%"></u></i><span>${c.done ? 'Done' : amount(c)}</span></div>`
      chalBox.innerHTML = `<p class="kicker">Today<small>new in ${span(dayEnds(now) - now)}</small></p>${b.day.map(c => row(c, 'day')).join('')}<p class="kicker">This week<small>${span(weekEnds(now) - now)} left</small></p>${b.week ? row(b.week, 'week') : ''}${b.friend ? `<p class="kicker friends">With friends<small>optional</small></p>${row(b.friend, 'friend')}` : ''}`
    }
    // Titles (game/titles.ts), on the Unlocks page: those held can be worn, one at a time; the rest say what they take.
    const titleBox = document.querySelector<HTMLElement>('#titles')
    const drawTitles = () => {
      if (!titleBox) return
      const p = Earned.progress, on = worn(prefs.title, p)
      titleBox.innerHTML = `<button data-title="" class="${on ? '' : 'on'}"><b>No title</b><small>Just your name</small></button>` + TITLES.map(t => { const has = t.has(p); return `<button data-title="${t.key}" class="${on === t.key ? 'on' : ''}${has ? '' : ' locked'}" ${has ? '' : 'disabled'}><b>${t.name}</b><small>${has ? (on === t.key ? 'Worn' : 'Yours: click to wear') : t.how}</small></button>` }).join('')
    }
    titleBox?.addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-title]')
      if (!b || b.disabled) return
      const key = b.dataset.title ?? ''
      if (key && !holds(key, Earned.progress)) return
      prefs.title = key; savePrefs(prefs); race.relook(); refresh()
    })
    const refresh = () => {
      drawChallenges(); drawTitles()
      const st = Earned.standing
      // Your level, how far to the next, and what the next one opens.
      const opens = st.next ? Earned.opens(st.level + 1) : []
      const wearing = titleName(worn(prefs.title, Earned.progress))
      if (level) level.innerHTML = `<b>Level ${st.level}${wearing ? `<span class="ttl">${wearing}</span>` : ''}</b><i><u style="width: ${Math.round(st.into * 100)}%"></u></i><small>${st.next ? `${st.next} to level ${st.level + 1}` : 'The top level'}</small>${opens.length ? `<em>Next: ${opens.slice(0, 2).join(', ')}${opens.length > 2 ? ` and ${opens.length - 2} more` : ''}</em>` : ''}`
      const progress = Earned.progress
      m.setUnlocks(ledger(progress), [
        ...Array.from({ length: LEVELS }, (_, k) => k + 1).map(n => ({ level: `Level ${n}`, opens: Earned.opens(n).join(' · ') || 'Nothing new: keep going', note: n === st.level + 1 ? `${st.next} points to go` : n <= st.level ? '' : `${pointsFor(n).toLocaleString()} points`, state: n <= st.level ? 'have' as const : n === st.level + 1 ? 'next' as const : '' as const })),
        { level: 'Jooka', opens: 'The rarest runner: his crow over his head, and far faster', note: Earned.wants('runner', 'jooka') || 'Yours', state: 'rare' as const },
      ])
      m.locks(); stats.save(); m.setStats(stats.cells()); if (stage.places) m.setPlaces(stage.places(), s => formatTime(s, true)); if (stage.bests) m.setBests(stage.bests()); if (stage.runs) m.setRuns(stage.runs())
    }
    refresh()
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) refresh() })
    // A run ends: out of the game and onto its result.
    const watch = () => { for (const [id, which] of [['#res-watch', 'last'], ['#rec-watch', 'best']] as const) { const b = document.querySelector<HTMLElement>(id); if (b) b.hidden = !stage.canReplay?.(which) } }
    for (const [id, which] of [['#res-watch', 'last'], ['#rec-watch', 'best']] as const) document.querySelector(id)?.addEventListener('click', () => { stage.replay?.(which) })
    document.querySelector('#menu .rail')?.addEventListener('click', watch); watch()
    onResults = r => { m.showResults(r); watch(); refresh(); if (document.pointerLockElement) document.exitPointerLock() }
  })
  // Modes: each is the page opened another way.
  const modeNow = GYM ? 'gym' : SURF ? 'surf' : COURSE ? 'run' : 'endless'
  document.querySelectorAll<HTMLButtonElement>('#modes button').forEach(b => {
    b.classList.toggle('on', b.dataset.mode === modeNow)
    b.addEventListener('click', () => { if (b.dataset.mode !== modeNow) location.search = b.dataset.mode === 'run' ? '' : b.dataset.mode === 'gym' ? '?gym' : b.dataset.mode === 'edit' ? '?edit' : `?mode=${b.dataset.mode}` })
  })
  ;(window as unknown as { __menu: unknown }).__menu = { open: openStudio, get studio() { return studio }, get menu() { return menu } }
}
