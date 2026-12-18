import * as THREE from 'three'
import type { App, Stage } from '../engine/app'
import { gltf, B } from '../engine/assets'
import * as sfx from '../engine/audio'
import { Ped, type Look } from '../look/ped'
import { applyHair } from '../look/hair'
import { applyClothes } from '../look/clothes'
import { twoBone, orient, turn, spreadTwist } from '../look/ik'
import { SkinArt, SIZE, skinPatch } from '../game/skinart'
import { INKS, type Design } from '../game/designs'
import { MACHINES, quality, stars, tip, repChange, hygieneScore, type Hygiene, infects, CARRIER_CHANCE } from '../game/rules'
import type { Shop } from './shop'
import { el, hud } from '../ui/dom'
import { penMachine } from '../look/machine'
import { readPose, setFingers, type HandPoses, type PoseFile } from '../look/posefile'

// The machine hand's grip, found on the bench page (?lab=grip): the fingers' pose ([bend1, bend2, bend3,
// spread, roll]), where the machine's grip sits in the hand's frame (x to the fingers, y out of the palm, z to
// the thumb) and which way its barrel runs there, how far up the machine that point is, and how the machine
// leans and the palm faces, as seen from the artist's eyes (right, up, back towards you).
const GRIP = {
  pose: { Thumb: [0.291, 0.128, 0.543, -0.639, 1.947], Index: [0.35, 0.45, 0.25, 0], Middle: [0.614, 0.559, 0.363, 0.31, 0], Ring: [1.25, 1.2, 0.85, -0.1], Pinky: [1.35, 1.15, 0.85, -0.15] },
  g: new THREE.Vector3(0.1409, 0.0679, 0.0326), dir: new THREE.Vector3(-0.618, -0.785, -0.047).normalize(), at: 0.05,
  lean: new THREE.Vector3(0.6, 0.5, 0.6), palm: new THREE.Vector3(-0.5, -0.8, 0.3),
}
;(globalThis as { __grip?: unknown }).__grip = GRIP

export type Client = { name: string; look: Look; design: Design; price: number; carrier: boolean; chat: string[] }
export type SessionResult = { q: number; stars: number; tip: number; rep: number; hygiene: Hygiene; infected: boolean; photo: HTMLCanvasElement; lines: number; fill: number }
export type Kit = { machine: string; needleFresh: boolean; stationClean: boolean; lastCarrier: boolean; upgrades: string[] }

type Tool = 'hand' | 'machine' | 'spray' | 'towel' | 'paper' | 'cream' | 'wrap'
type Step = { id: string; text: string; done: () => boolean; hygiene?: boolean }

const CAP_INKS = ['black', 'grey', 'red', 'green', 'yellow', 'blue', 'purple', 'orange']

// The booth, from the shop file: bed 1 runs along x; you sit to the south of it.
const BED_TOP = -4.06
const ARM0 = { elbow: B(7.14, -0.34, BED_TOP + 0.098), wrist: B(6.87, -0.36, BED_TOP + 0.09) }

const OUCH = ['Ooh. That bit stings.', 'Breathe. Breathe.', 'You are doing great, honestly.', 'Is that the outline? Feels like a cat scratching.', 'Keep going, I am fine.', 'That bit is right on the bone, init.', 'Can we have a little break after this line?']

export class Session implements Stage {
  private group = new THREE.Group()
  // The working area (arm board, stool, tray, light, camera) is laid out for one reach and moved to fit each client's arm.
  private shiftV = new THREE.Vector3()
  private logged = false
  private boundsFresh = false
  private restBoard: THREE.Object3D | null = null
  private arm = { elbow: ARM0.elbow.clone(), wrist: ARM0.wrist.clone() }
  private W(x: number, y: number, z: number) { return B(x, y, z).add(this.shiftV) }
  private client!: Ped
  private artist!: Ped
  private art!: SkinArt
  private patch = new THREE.Matrix4()       // world -> patch space
  private patchLocal = new THREE.Matrix4()  // the patch's frame, in the forearm bone's space
  private patchSize = 0.11
  private patchSet = false
  private paperAngle = 0
  private proxy!: THREE.Mesh
  private gun!: THREE.Object3D
  private tip = new THREE.Vector3()         // where the needle is, smoothed
  private tipTarget = new THREE.Vector3()
  private hovering: THREE.Object3D | null = null
  private items = new Map<string, THREE.Object3D>()
  private tool: Tool = 'hand'
  private needle: 'liner' | 'shader' = 'liner'
  private ink = { colour: '', load: 0, mud: 0 }
  private lastPatchPx: THREE.Vector2 | null = null
  private down = false
  private mouse = new THREE.Vector2()
  private ray = new THREE.Raycaster()
  private hum = new sfx.MachineHum(118, 0.1)
  private hyg: Hygiene = { gloves: false, wrapped: false, newNeedle: false, skinCleaned: false, stationWiped: false }
  private cleanSkin = 0
  private soapOnSkin = 0
  private stationWipe = 0
  private stationSprayed = false
  private needleBinned = false
  private creamed = false
  private wrapped = false
  private hudBox!: HTMLElement
  private stepsEl!: HTMLElement
  private hintEl!: HTMLElement
  private chatEl!: HTMLElement
  private inkEl!: HTMLElement
  private stepList: Step[] = []
  private finished = false
  private camBase = new THREE.Vector3()
  private stoolAt = new THREE.Vector3()
  private trayShift = new THREE.Vector3()
  private glance = 0
  private glanceOn = false
  // a puff of spray: fine droplets thrown from the nozzle, settling and fading. Made once, reused.
  private mistPts: THREE.Points | null = null
  private mistV = new Float32Array(160 * 3)
  private mistAge = 9
  private mist(at: THREE.Vector3, colour: number) {
    if (!this.mistPts) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(160 * 3), 3))
      const dot = document.createElement('canvas'); dot.width = dot.height = 32
      const dg = dot.getContext('2d')!, gr = dg.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); dg.fillStyle = gr; dg.fillRect(0, 0, 32, 32)
      this.mistPts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.007, map: new THREE.CanvasTexture(dot), transparent: true, opacity: 0.7, depthWrite: false, color: colour, blending: THREE.AdditiveBlending }))
      this.mistPts.frustumCulled = false; this.group.add(this.mistPts)
    }
    ;(this.mistPts.material as THREE.PointsMaterial).color.setHex(colour)
    const P = this.mistPts.geometry.attributes.position as THREE.BufferAttribute
    const from = at.clone().add(new THREE.Vector3(0.02, 0.16, 0.1)), dir = at.clone().sub(from).normalize()
    for (let i = 0; i < 160; i++) {
      P.setXYZ(i, from.x, from.y, from.z)
      const spread = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.55)
      const v = dir.clone().add(spread).normalize().multiplyScalar(0.6 + Math.random() * 0.6)
      this.mistV.set([v.x, v.y, v.z], i * 3)
    }
    P.needsUpdate = true; this.mistAge = 0; this.mistPts.visible = true
  }
  // The lifted paper: what has been peeled rolls up off the skin from the fold, then stands back over the rest.
  private flap: THREE.Mesh | null = null
  private flapAt = -1
  private flapStep() {
    const peel = this.art.paper.placed ? this.art.paper.peel : 0
    if (peel <= 0 || peel >= 1) { if (this.flap) this.flap.visible = false; return }
    const N = 16
    if (!this.flap) {
      const g = new THREE.PlaneGeometry(1, 1, N, N)
      const map = new THREE.CanvasTexture(this.art.paperCv); map.colorSpace = THREE.SRGBColorSpace
      this.flap = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, color: 0x9c9893, side: THREE.DoubleSide, roughness: 0.95, transparent: true, opacity: 0.94 }))
      this.flap.frustumCulled = false; this.app.scene.add(this.flap)
    }
    this.flap.visible = true
    if (Math.abs(peel - this.flapAt) < 0.002) return
    this.flapAt = peel
    const inv = this.patch.clone().invert()
    const U = new THREE.Vector3(), V = new THREE.Vector3(), Nn = new THREE.Vector3(); inv.extractBasis(U, V, Nn)
    const size = U.length(); Nn.normalize()
    const dW = U.clone().sub(V).normalize()                 // across the fold, towards the paper still on
    const K = peel * 2, R = 0.007, TMAX = 2.75
    const pos = this.flap.geometry.attributes.position as THREE.BufferAttribute, uvs = this.flap.geometry.attributes.uv as THREE.BufferAttribute
    const ray = new THREE.Raycaster(), foot = new THREE.Vector3(), out = new THREE.Vector3()
    // laid out along the fold (p) and back from it (q), so its edges are straight: a = (q + p) / 2 across, b = (q - p) / 2 down
    const pm = Math.min(K, 1)
    for (let i = 0; i <= N; i++) {
      const pp = -pm + 2 * pm * i / N
      const qTop = Math.min(K, 2 - Math.abs(pp)), qLow = Math.abs(pp)
      const fa = (K + pp) / 2, fb = (K - pp) / 2
      const F = new THREE.Vector3(fa, 1 - fb, 0).applyMatrix4(inv)
      ray.set(F.clone().addScaledVector(Nn, 0.04), Nn.clone().negate())
      const h = ray.intersectObject(this.proxy, false)[0]
      if (h) F.copy(h.point)
      F.addScaledVector(Nn, 0.0015)
      for (let j = 0; j <= N; j++) {
        const q = qTop + (qLow - qTop) * j / N, a = (q + pp) / 2, b = (q - pp) / 2
        const s = (K - q) / Math.SQRT2 * size, th = Math.min(s / R, TMAX)
        foot.copy(F).addScaledVector(dW, -R * Math.sin(th)).addScaledVector(Nn, R * (1 - Math.cos(th)))
        if (s > R * TMAX) foot.addScaledVector(out.copy(dW).multiplyScalar(-Math.cos(TMAX)).addScaledVector(Nn, Math.sin(TMAX)), s - R * TMAX)
        const k = j * (N + 1) + i
        pos.setXYZ(k, foot.x, foot.y, foot.z); uvs.setXY(k, a, 1 - b)
      }
    }
    uvs.needsUpdate = true
    pos.needsUpdate = true; this.flap.geometry.computeVertexNormals()
    ;(this.flap.material as THREE.MeshStandardMaterial).map!.needsUpdate = true
  }
  private mistStep(dt: number) {
    if (!this.mistPts || this.mistAge > 1.2) { if (this.mistPts) this.mistPts.visible = false; return }
    this.mistAge += dt
    const P = this.mistPts.geometry.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < 160; i++) {
      this.mistV[i * 3] *= 1 - dt * 3; this.mistV[i * 3 + 2] *= 1 - dt * 3; this.mistV[i * 3 + 1] = this.mistV[i * 3 + 1] * (1 - dt * 3) - dt * 0.6
      P.setXYZ(i, P.getX(i) + this.mistV[i * 3] * dt, Math.max(P.getY(i) + this.mistV[i * 3 + 1] * dt, BED_TOP + 0.05), P.getZ(i) + this.mistV[i * 3 + 2] * dt)
    }
    P.needsUpdate = true
    ;(this.mistPts.material as THREE.PointsMaterial).opacity = 0.8 * Math.max(0, 1 - this.mistAge / 1.2)
  }
  // the client's face: blinking, talking, wincing while the needle is in
  private inSkin = false
  private pain = 0
  private talkLeft = 0
  private blinkIn = 2
  private ouchIn = 6
  private face(dt: number, t: number) {
    const c = this.client
    this.pain += ((this.inSkin ? 1 : 0) - this.pain) * Math.min(1, dt * (this.inSkin ? 1.2 : 2.5))
    this.inSkin = false
    this.blinkIn -= dt
    let blink = 0
    if (this.blinkIn < 0) { blink = Math.sin(Math.min(1, -this.blinkIn / 0.15) * Math.PI); if (this.blinkIn < -0.15) this.blinkIn = 1.5 + Math.random() * 3.5 }
    c.setExpr('blink', Math.max(blink, this.pain * 0.35))
    c.setExpr('wince', this.pain * (0.45 + 0.1 * Math.sin(t * 7)))
    this.talkLeft -= dt
    c.setExpr('talk', this.talkLeft > 0 ? 0.25 + 0.25 * Math.abs(Math.sin(t * 13)) * Math.abs(Math.sin(t * 3.1)) : 0)
    c.setExpr('smile', this.talkLeft > 0 && this.pain < 0.2 ? 0.25 : 0)
    // now and then, a word about it
    if (this.pain > 0.7) { this.ouchIn -= dt; if (this.ouchIn < 0) { this.ouchIn = 14 + Math.random() * 12; this.say(OUCH[Math.floor(Math.random() * OUCH.length)]) } }
  }
  private look = new THREE.Vector2()
  private startTime = 0
  private chatAt = 8
  private highlightKey = false
  private unsub: (() => void)[] = []
  private machine = MACHINES[0]
  // a dip: the machine goes over to the cap, the needle down into the ink, and back (t runs 0 to 1)
  // putting gloves on: -1 not doing it, else 0 to 1 through it
  private gloving = -1
  private poses: HandPoses | null = null
  private dipAnim: { t: number, at: THREE.Vector3, ink: string | null, done: boolean } | null = null
  private side: 'Left' | 'Right' = 'Right'
  private hidden: THREE.Object3D[] = []

  constructor(private app: App, private shop: Shop, private me: Look, private who: Client, private kit: Kit, private done: (r: SessionResult) => void) {}

  async enter() {
    const app = this.app
    // close work under a bright lamp: a little less exposure and glow, so skin and ink read true
    app.renderer.toneMappingExposure = 0.82; app.bloom.strength = 0.25
    this.machine = MACHINES.find(m => m.id === this.kit.machine) ?? MACHINES[0]
    app.scene.add(this.group)
    this.shop.night(false)
    // clear the booth: the second bed and the little table step aside while you work
    this.shop.root.traverse(o => { if (/tattooliege02|tattoowiertischchen/.test(o.name) && !/_b_/.test(o.name) && o.visible) { o.visible = false; this.hidden.push(o) } })
    // the client, lying on the bed
    this.client = await new Ped(this.who.look).load()
    await Promise.all([applyHair(this.client), applyClothes(this.client)])
    this.group.add(this.client.root)
    this.client.play('Laying Idle', 0)
    this.client.update(0.01)
    this.layOnBed()
    { const l = this.client.bone('LeftArm').getWorldPosition(new THREE.Vector3()).distanceTo(this.arm.elbow), r = this.client.bone('RightArm').getWorldPosition(new THREE.Vector3()).distanceTo(this.arm.elbow); this.side = l < r ? 'Left' : 'Right' }
    this.fitBooth()
    this.client.rollSleeve(this.side)
    { const c = this.client; const hp = c.bone('Hips').getWorldPosition(new THREE.Vector3()), hd = c.bone('Head').getWorldPosition(new THREE.Vector3()), ft = c.bone('LeftFoot').getWorldPosition(new THREE.Vector3())
      console.log('LOG client hips ' + hp.toArray().map(v => v.toFixed(2)) + ' head ' + hd.toArray().map(v => v.toFixed(2)) + ' foot ' + ft.toArray().map(v => v.toFixed(2)) + ' bed ' + B(6.62, 0.4, -4.0).toArray().map(v => v.toFixed(2))) }
    // you, on the stool, from your own eyes
    this.artist = await new Ped(this.me).load()
    // the hands as posed in Blender, when there is a pose (assets/poses/grip_pose.json)
    try { const r = await fetch('assets/poses/grip_pose.json'); if (r.ok) this.poses = readPose(this.artist, await r.json() as PoseFile) } catch { this.poses = null }
    await applyClothes(this.artist)
    this.group.add(this.artist.root)
    this.artist.play('Sitting', 0)
    this.artist.update(0.01)
    // sit close enough to reach: hips a little over half a metre from the middle of the forearm
    const work = this.arm.elbow.clone().lerp(this.arm.wrist, 0.5)
    this.artist.root.position.set(work.x, B(0, 0, -4.72).y, work.z + 0.6); this.artist.root.rotation.y = Math.PI
    this.artist.root.updateMatrixWorld(true)
    const seat = this.artist.bone('Hips').getWorldPosition(new THREE.Vector3())
    this.artist.root.position.add(new THREE.Vector3(work.x + 0.04 - seat.x, B(0, 0, -4.27).y - seat.y, work.z + 0.58 - seat.z))
    this.artist.root.updateMatrixWorld(true)
    this.stoolAt.copy(this.artist.bone('Hips').getWorldPosition(new THREE.Vector3()))
    // the head is you: hide it
    this.artist.bone('Head').scale.setScalar(0.001)
    await this.buildBooth()
    this.art = new SkinArt(this.who.design)
    const { hook } = skinPatch(this.art, this.patch)
    this.client.extraShader = hook
    ;(this.client.mesh.material as THREE.Material).needsUpdate = true
    this.buildProxy()
    // your eyes: above the hips, leaning in over the work
    this.camBase.copy(this.stoolAt).add(new THREE.Vector3(-0.17, 0.8, 0.0))
    app.camera.fov = 34; app.camera.updateProjectionMatrix()
    this.placeCamera(0)
    this.buildHud()
    this.input()
    this.startTime = app.clock.elapsedTime
    this.tip.copy(this.arm.wrist.clone().lerp(this.arm.elbow, 0.5)).add(new THREE.Vector3(0, 0.05, 0))
    sfx.music(true)
    this.say(this.who.chat[0] ?? 'Hiya. First time getting this done here.')
  }

  // Put the client on the bed: lying pose, turned so the spine runs along it, then the right arm out on the rest.
  private layOnBed() {
    const c = this.client
    c.root.position.set(0, 0, 0); c.root.rotation.set(0, 0, 0); c.root.updateMatrixWorld(true)
    const hips = c.bone('Hips').getWorldPosition(new THREE.Vector3()), head = c.bone('Head').getWorldPosition(new THREE.Vector3())
    const along = head.clone().sub(hips); along.y = 0
    const want = B(1, 0, 0).sub(B(0, 0, 0)).normalize()   // head towards +x of the bed (the window end)
    const yaw = Math.atan2(want.x, want.z) - Math.atan2(along.x, along.z)
    c.root.rotation.y = yaw; c.root.updateMatrixWorld(true)
    const h2 = c.bone('Hips').getWorldPosition(new THREE.Vector3())
    const spot = B(6.62, 0.4, BED_TOP + 0.1)
    c.root.position.add(spot.sub(h2)); c.root.updateMatrixWorld(true)
  }
  // Move the working area to where this client's arm naturally rests: out from the shoulder, a little towards the feet.
  private fitBooth() {
    const c = this.client, S = this.side
    c.root.updateMatrixWorld(true)
    const sh = c.bone(S + 'Arm').getWorldPosition(new THREE.Vector3()), el = c.bone(S + 'ForeArm').getWorldPosition(new THREE.Vector3())
    const upper = sh.distanceTo(el)
    const out = B(0, -1, 0).sub(B(0, 0, 0)).normalize(), feet = B(-1, 0, 0).sub(B(0, 0, 0)).normalize()
    const elbow = sh.clone().addScaledVector(out, upper * 0.86).addScaledVector(feet, upper * 0.35)
    this.shiftV.copy(elbow.sub(ARM0.elbow)).setY(0)
    const fore = el.distanceTo(c.bone(S + 'Hand').getWorldPosition(new THREE.Vector3()))
    this.arm.elbow.copy(ARM0.elbow).add(this.shiftV)
    this.arm.wrist.copy(this.arm.elbow).addScaledVector(ARM0.wrist.clone().sub(ARM0.elbow).normalize(), fore * 0.97)
  }
  // Legs out flat along the bed, knees a touch bent: the lying clip lifts them.
  private flatLegs() {
    const c = this.client
    const feet = B(-1, 0, 0).sub(B(0, 0, 0)).normalize()
    for (const S of ['Left', 'Right']) {
      const up = c.bone(S + 'UpLeg'), leg = c.bone(S + 'Leg'), foot = c.bone(S + 'Foot')
      const hip = up.getWorldPosition(new THREE.Vector3()), kn = leg.getWorldPosition(new THREE.Vector3()), an = foot.getWorldPosition(new THREE.Vector3())
      const l1 = hip.distanceTo(kn), l2 = kn.distanceTo(an)
      const side = S === 'Left' ? 1 : -1, across = B(0, 1, 0).sub(B(0, 0, 0)).normalize().multiplyScalar(0.03 * side)
      const target = hip.clone().addScaledVector(feet, (l1 + l2) * 0.985).add(across); target.y = Math.min(target.y, BED_TOP + 0.1)
      twoBone(up, leg, foot, target, kn.clone().add(new THREE.Vector3(0, 0.5, 0)))
    }
  }
  private poseClientArm(t: number) {
    const c = this.client
    this.flatLegs()
    const breathe = Math.sin(t * 1.3) * 0.002
    const wrist = this.arm.wrist.clone(); wrist.y += breathe
    const S = this.side
    c.rest(S + 'Arm', S + 'ForeArm', S + 'Hand')
    twoBone(c.bone(S + 'Arm'), c.bone(S + 'ForeArm'), c.bone(S + 'Hand'), wrist, this.arm.elbow.clone().add(new THREE.Vector3(0, 0.06, 0)).addScaledVector(this.arm.elbow.clone().sub(c.bone(S + 'Arm').getWorldPosition(new THREE.Vector3())).setY(0).normalize(), 0.3))
    // palm up, fingers relaxed along the rest
    const dir = this.arm.wrist.clone().sub(this.arm.elbow).normalize()
    orient(c.bone(S + 'Hand'), c.handAxis[S], dir.clone().add(new THREE.Vector3(0, -0.15, 0)), c.palm[S], new THREE.Vector3(0, 1, 0))
    spreadTwist(c.bone(S + 'ForeArm'), c.bone(S + 'Hand'))
  }

  private async buildBooth() {
    const G = this.group
    const mat = (c: number, r = 0.6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m })
    // the arm rest: a padded board on a stand
    const rest = new THREE.Group()
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.2).translate(0, 0, 0), mat(0x111114, 0.5)); rest.add(pad)
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.62), mat(0xb8bcc2, 0.25, 1)); pole.position.y = -0.33; rest.add(pole)
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.03, 24), mat(0x222, 0.4, 0.6)); foot.position.y = -0.64; rest.add(foot)
    rest.position.copy(this.arm.elbow.clone().lerp(this.arm.wrist, 0.45)); rest.position.y = BED_TOP + 0.025
    rest.lookAt(rest.position.clone().add(this.arm.wrist.clone().sub(this.arm.elbow).setY(0))); rest.rotateY(Math.PI / 2)
    G.add(rest); this.restBoard = rest
    // the stool
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 28), mat(0x0d0d0f, 0.45)); stool.position.set(this.stoolAt.x, B(0, 0, -4.31).y, this.stoolAt.z); G.add(stool)
    // the tray: a rolling table at your right
    const table = new THREE.Group()
    const tTop = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.025, 0.42), mat(0x8d9197, 0.35, 0.8)); tTop.position.y = 0.84
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.02, 0.44), mat(0x9a9da2, 0.3, 1)); lip.position.y = 0.825
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.8), mat(0xb8bcc2, 0.25, 1)); leg.position.y = 0.42
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.025, 5), mat(0x222226, 0.4, 0.6)); base.position.y = 0.04
    table.add(tTop, lip, leg, base)
    // at your right hand, wherever you sit
    const old = this.W(7.55, -0.48, -4.72), want = new THREE.Vector3(this.stoolAt.x + 0.55, old.y, this.stoolAt.z - 0.28)
    this.trayShift.copy(want).sub(old)
    table.position.copy(want); G.add(table); table.updateMatrixWorld(true)
    const top = new THREE.Box3().setFromObject(tTop).max.y + 0.002
    const at = (bx: number, by: number) => { const p = this.W(bx - 0.05, by + 0.5, 0).add(this.trayShift); p.y = top; return p }
    // ink caps in a holder, the rinse cup
    const holder = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.09), mat(0x1a1a1c, 0.4, 0.3)); holder.position.copy(at(7.42, -0.86)); G.add(holder)
    CAP_INKS.forEach((ink, i) => {
      const cap = new THREE.Group()
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.007, 0.016, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.3, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }))
      const fill = new THREE.Mesh(new THREE.CircleGeometry(0.0085, 16).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: INKS[ink].hex, roughness: 0.15 }))
      fill.position.y = 0.005; cap.add(cup, fill)
      cap.position.copy(holder.position).add(new THREE.Vector3(-0.06 + (i % 4) * 0.04, 0.014, -0.022 + Math.floor(i / 4) * 0.044).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0))
      cap.userData = { item: 'cap', ink }; G.add(cap); this.items.set('cap-' + ink, cap)
    })
    const rinse = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.026, 0.07, 24, 1, true), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transmission: 0, transparent: true, opacity: 0.35, side: THREE.DoubleSide }))
    const water = new THREE.Mesh(new THREE.CircleGeometry(0.028, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9ec6d6, roughness: 0.05, transparent: true, opacity: 0.7 }))
    water.position.y = 0.01; rinse.add(water)
    rinse.position.copy(at(7.6, -0.86)); rinse.position.y += 0.035; rinse.userData = { item: 'rinse' }; G.add(rinse); this.items.set('rinse', rinse)
    // the green-soap spray: the pump bottle; the cream jar; paper towels; transfer paper; needle box; gloves; cling film; sharps bin
    const place = async (url: string, height: number, p: THREE.Vector3, item: string, tint?: number) => {
      const g = (await gltf(url)).scene.clone(true)
      const b = new THREE.Box3().setFromObject(g), s = height / (b.max.y - b.min.y)
      g.scale.setScalar(s); g.updateMatrixWorld(true)
      const b2 = new THREE.Box3().setFromObject(g); g.position.add(p).sub(new THREE.Vector3((b2.min.x + b2.max.x) / 2, b2.min.y, (b2.min.z + b2.max.z) / 2))
      if (tint !== undefined) g.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.material = (m.material as THREE.MeshStandardMaterial).clone(); (m.material as THREE.MeshStandardMaterial).color.set(tint) } })
      const wrap = new THREE.Group(); wrap.add(g); wrap.userData = { item }; G.add(wrap); this.items.set(item, wrap); return wrap
    }
    await place('assets/pump.glb', 0.2, at(7.78, -0.8), 'spray', 0x3f9b5f)
    await place('assets/jar.glb', 0.06, at(7.78, -1.12), 'cream', 0xf0efe8)
    const towels = new THREE.Group()
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.1, 24), mat(0xcfcac0, 0.95)); roll.rotation.z = Math.PI / 2; towels.add(roll)
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.1).rotateX(-Math.PI / 2), mat(0xf6f4ef, 0.95)); sheet.position.set(0, -0.043, 0.06); towels.add(sheet)
    towels.position.copy(at(7.42, -1.1)); towels.position.y += 0.045; towels.userData = { item: 'towel' }; G.add(towels); this.items.set('towel', towels)
    const paperSheet = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.11).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xfaf8f2, roughness: 0.9 }))
    paperSheet.position.copy(at(7.6, -1.14)); paperSheet.position.y += 0.002; paperSheet.userData = { item: 'paper' }; G.add(paperSheet); this.items.set('paper', paperSheet)
    const box = (w: number, h: number, d: number, c: number, p: THREE.Vector3, item: string, label?: string) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c, 0.7)); m.position.copy(p); m.position.y += h / 2; m.userData = { item }
      if (label) { const t = labelTex(label); const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.9, h * 0.6), new THREE.MeshBasicMaterial({ map: t, transparent: true })); face.position.z = d / 2 + 0.001; face.rotation.y = 0; m.add(face) }
      this.group.add(m); this.items.set(item, m); return m
    }
    box(0.12, 0.07, 0.065, 0x1c2a44, at(7.95, -1.0), 'gloves', 'NITRILE')
    box(0.07, 0.045, 0.05, 0xeeeeee, at(7.25, -1.18), 'needles', 'NEEDLES')
    const wrapRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 20), new THREE.MeshStandardMaterial({ color: 0xbfe6ff, roughness: 0.1, transparent: true, opacity: 0.7 }))
    wrapRoll.rotation.z = Math.PI / 2; wrapRoll.position.copy(at(7.95, -1.18)); wrapRoll.position.y += 0.022; wrapRoll.userData = { item: 'wrap' }; this.group.add(wrapRoll); this.items.set('wrap', wrapRoll)
    const sharps = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.12), mat(0xc4161c, 0.5)); sharps.position.copy(this.W(7.62, -1.55, -4.62)).add(this.trayShift); sharps.userData = { item: 'sharps' }
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.02, 0.13), mat(0xf2d21b, 0.5)); lid.position.y = 0.1; sharps.add(lid)
    this.group.add(sharps); this.items.set('sharps', sharps)
    // the table top itself, for wiping down
    const tableTop = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.42).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ visible: false })); tableTop.position.copy(at(7.6, -0.98)); tableTop.userData = { item: 'table' }; this.group.add(tableTop); this.items.set('table', tableTop)
    // the machine
    // the machine: our own rotary pen, its origin the needle's point
    const holderG = new THREE.Group(); holderG.add(penMachine())
    this.gun = holderG; this.gun.userData = { item: 'machine' }; this.group.add(this.gun); this.items.set('machine', this.gun)
    // a warm light over the arm
    const lamp = new THREE.SpotLight(0xfff1dc, 2.6, 3, 0.55, 0.6, 1.2); lamp.position.copy(this.W(6.95, -0.5, -2.6)); lamp.target.position.copy(this.arm.wrist.clone().lerp(this.arm.elbow, 0.5)); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -0.0005
    this.group.add(lamp, lamp.target)
  }

  // A hit-test copy of the client's forearm in its pose, carried by the forearm bone.
  private buildProxy() {
    const c = this.client, m = c.mesh
    this.poseClientArm(0); c.root.updateMatrixWorld(true); m.skeleton.update()
    const fore = c.bone(this.side + 'ForeArm'), hand = c.bone(this.side + 'Hand'), arm = c.bone(this.side + 'Arm')
    const bones = m.skeleton.bones, want = new Set([bones.indexOf(fore), bones.indexOf(hand), bones.indexOf(arm)])
    const geo = m.geometry, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, idx = geo.index!
    const keep = new Uint8Array(geo.attributes.position.count)
    for (let i = 0; i < keep.length; i++) { let w = 0; for (let k = 0; k < 4; k++) if (want.has(si.getComponent(i, k))) w += sw.getComponent(i, k); keep[i] = w > 0.5 ? 1 : 0 }
    const pos: number[] = [], v = new THREE.Vector3(), inv = fore.matrixWorld.clone().invert()
    for (let t = 0; t < idx.count; t += 3) {
      const a = idx.getX(t), b = idx.getX(t + 1), cc = idx.getX(t + 2)
      if (!keep[a] || !keep[b] || !keep[cc]) continue
      for (const i of [a, b, cc]) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld).applyMatrix4(inv); pos.push(v.x, v.y, v.z) }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals()
    this.proxy = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }))
    this.proxy.userData = { item: 'skin' }
    fore.add(this.proxy)
  }

  // The patch frame: centred at `p` on the skin, x along the forearm, z the skin's normal.
  private setPatch(p: THREE.Vector3, n: THREE.Vector3) {
    const fore = this.client.bone(this.side + 'ForeArm')
    const along = this.arm.wrist.clone().sub(this.arm.elbow).normalize()
    const N = n.clone().normalize()
    const U = along.sub(N.clone().multiplyScalar(along.dot(N))).normalize().applyAxisAngle(N, this.paperAngle)
    const V = new THREE.Vector3().crossVectors(N, U).normalize()
    const s = this.patchSize
    const O = p.clone().addScaledVector(U, -s / 2).addScaledVector(V, -s / 2)
    const frame = new THREE.Matrix4().makeBasis(U.multiplyScalar(s), V.multiplyScalar(s), N.multiplyScalar(s * 0.5)).setPosition(O)
    this.patchLocal.copy(fore.matrixWorld).invert().multiply(frame)
  }
  private updatePatch() {
    const fore = this.client.bone(this.side + 'ForeArm')
    this.patch.copy(fore.matrixWorld).multiply(this.patchLocal).invert()
  }
  private toPatchPx(world: THREE.Vector3) {
    const p = world.clone().applyMatrix4(this.patch)
    return new THREE.Vector2(p.x * SIZE, (1 - p.y) * SIZE)
  }

  private placeCamera(t: number) {
    const c = this.app.camera
    const dbg = new URLSearchParams(location.search).get('cam')
    if (dbg) { const v = dbg.split(',').map(Number); c.position.copy(B(v[0], v[1], v[2])); c.lookAt(B(v[3], v[4], v[5])); return }
    // the view follows the mouse a little, easing
    this.look.lerp(this.mouse, 0.08)
    c.position.copy(this.camBase)
    // (held still while you look at the tray, so what you reach for stays under the cursor)
    const sway = 1 - this.glance
    c.position.x += Math.sin(t * 0.4) * 0.003 + this.look.x * 0.06 * sway
    c.position.y += Math.sin(t * 0.55) * 0.002 + this.look.y * 0.03 * sway
    const a = this.client.bone(this.side + 'ForeArm').getWorldPosition(new THREE.Vector3()), b = this.client.bone(this.side + 'Hand').getWorldPosition(new THREE.Vector3())
    const focus = a.lerp(b, 0.45)
    focus.x += this.look.x * 0.12 * sway; focus.y += this.look.y * 0.08 * sway
    // glance at the tray: the mouse at the right edge turns your head to it and it stays there while you pick
    // things up; the left edge (or a finished dip) brings you back to the arm
    if (this.mouse.x > 0.88) this.glanceOn = true; else if (this.mouse.x < -0.7) this.glanceOn = false
    const want = this.glanceOn ? 1 : 0
    this.glance += (want - this.glance) * 0.12
    const tray = this.items.get('table')?.position
    if (tray) focus.lerp(tray.clone().add(new THREE.Vector3(0, 0.06, 0)), this.glance * 0.9)
    c.position.x += this.glance * 0.05
    c.lookAt(focus)
  }

  // --- the screen ---
  private buildHud() {
    this.hudBox = hud('session')
    const top = el('div', 'sess-top', this.hudBox)
    el('div', 'sess-client', top).innerHTML = `<b>${this.who.name}</b> · ${this.who.design.name} · £${this.who.price}`
    this.stepsEl = el('div', 'sess-steps', this.hudBox)
    this.hintEl = el('div', 'sess-hint', this.hudBox)
    this.chatEl = el('div', 'sess-chat', this.hudBox)
    this.inkEl = el('div', 'sess-ink', this.hudBox)
    const ref = el('div', 'sess-ref', this.hudBox)
    const rc = document.createElement('canvas'); rc.width = rc.height = 180; ref.appendChild(rc)
    const g = rc.getContext('2d')!; g.fillStyle = '#efe6d2'; g.fillRect(0, 0, 180, 180); g.setTransform(1.5, 0, 0, 1.5, 15, 15)
    for (const f of this.who.design.fills) { g.fillStyle = INKS[f.ink].hex; g.fill(new Path2D(f.d), 'evenodd') }
    g.lineWidth = 1.6; g.strokeStyle = '#111'; g.lineJoin = 'round'; for (const d of this.who.design.lines) g.stroke(new Path2D(d))
    el('div', 'sess-ref-label', ref).textContent = 'The design'
    this.stepList = [
      { id: 'gloves', text: 'Put on fresh gloves', done: () => this.hyg.gloves, hygiene: true },
      { id: 'needle', text: 'Open a new needle cartridge', done: () => this.hyg.newNeedle, hygiene: true },
      { id: 'wrap', text: 'Wrap the machine in film', done: () => this.hyg.wrapped, hygiene: true },
      { id: 'clean', text: 'Spray and wipe the skin clean', done: () => this.hyg.skinCleaned, hygiene: true },
      { id: 'place', text: 'Place the transfer paper', done: () => this.art.paper.placed },
      { id: 'wet', text: 'Spray the paper', done: () => this.art.paper.wet > 0.6 },
      { id: 'peel', text: 'Peel the paper off', done: () => this.art.paper.peel >= 1 },
      { id: 'line', text: 'Dip in black and trace the lines', done: () => this.art.lineCoverage() > 0.9 },
      { id: 'shade', text: 'Rinse, dip each colour, shade it in', done: () => this.art.fillCoverage() > 0.85 },
      { id: 'wipe', text: 'Wipe the excess ink away', done: () => this.art.lineCoverage() > 0.9 && this.art.smudgeLeft() < 0.02 },
      { id: 'cream', text: 'Cream and wrap the piece', done: () => this.creamed && this.wrapped },
      { id: 'bin', text: 'Needle in the sharps bin', done: () => this.needleBinned, hygiene: true },
      { id: 'station', text: 'Spray and wipe down the station', done: () => this.hyg.stationWiped, hygiene: true },
    ]
    const fin = el('button', 'sess-finish', this.hudBox); fin.textContent = 'Finish up'
    fin.onclick = () => this.finish()
  }
  private refreshHud() {
    const first = this.stepList.findIndex(s => !s.done())
    this.stepsEl.innerHTML = this.stepList.map((s, i) => `<div class="step ${s.done() ? 'done' : i === first ? 'now' : ''} ${s.hygiene ? 'hyg' : ''}"><span class="tick">${s.done() ? '✓' : i === first ? '›' : '·'}</span>${s.text}</div>`).join('')
    const lc = Math.round(this.art.lineCoverage() * 100), fc = Math.round(this.art.fillCoverage() * 100)
    const loadPct = Math.round(Math.min(1, this.ink.load / this.machine.load) * 100)
    this.inkEl.innerHTML = `<div class="needle">${this.tool === 'machine' ? (this.needle === 'liner' ? 'Liner needle' : 'Shader (magnum)') : toolName(this.tool)}</div>
      <div class="inkdot" style="background:${this.ink.colour ? INKS[this.ink.colour].hex : 'transparent'}"></div>
      <div class="bar"><i style="width:${this.tool === 'machine' ? loadPct : 0}%"></i></div>
      <div class="prog">Lines ${lc}% · Shading ${fc}%</div>`
  }
  private hint(t: string) { this.hintEl.textContent = t }
  private say(t: string) { this.talkLeft = Math.min(3, 0.5 + t.length * 0.055); this.chatEl.textContent = t; this.chatEl.classList.remove('show'); void this.chatEl.offsetWidth; this.chatEl.classList.add('show') }

  // --- input ---
  private input() {
    const c = this.app.renderer.domElement
    const move = (e: PointerEvent) => { this.mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1) }
    const down = (e: PointerEvent) => { if (e.button === 0) { this.down = true; this.click() } if (e.button === 2) this.putDown() }
    const up = (e: PointerEvent) => { if (e.button === 0) { this.down = false; this.lastPatchPx = null; this.hum.set(0) } }
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Tab') { e.preventDefault(); this.highlightKey = e.type === 'keydown' }
      if (e.type !== 'keydown') return
      if (e.code === 'Digit1') { this.needle = 'liner'; sfx.tap(0.3) }
      if (e.code === 'Digit2') { this.needle = 'shader'; sfx.tap(0.3) }
      if (e.code === 'KeyQ') this.putDown()
    }
    const wheel = (e: WheelEvent) => { if (this.tool === 'paper' && !this.art.paper.placed) this.paperAngle += Math.sign(e.deltaY) * 0.08 }
    const ctx = (e: Event) => e.preventDefault()
    c.addEventListener('pointermove', move); c.addEventListener('pointerdown', down); addEventListener('pointerup', up)
    addEventListener('keydown', key); addEventListener('keyup', key); c.addEventListener('wheel', wheel); c.addEventListener('contextmenu', ctx)
    this.unsub.push(() => { c.removeEventListener('pointermove', move); c.removeEventListener('pointerdown', down); removeEventListener('pointerup', up); removeEventListener('keydown', key); removeEventListener('keyup', key); c.removeEventListener('wheel', wheel); c.removeEventListener('contextmenu', ctx) })
  }

  private pick(): { obj: THREE.Object3D; point: THREE.Vector3; normal: THREE.Vector3 } | null {
    this.ray.setFromCamera(this.mouse, this.app.camera)
    return this.pickRay(this.ray)
  }
  // Hits on the client's own skin count as the work area only near the forearm.
  private onForearm(p: THREE.Vector3) {
    const a = this.client.bone(this.side + 'ForeArm').getWorldPosition(new THREE.Vector3()), b = this.client.bone(this.side + 'Hand').getWorldPosition(new THREE.Vector3())
    const ab = b.clone().sub(a), t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / ab.lengthSq(), -0.1, 1.05)
    return a.addScaledVector(ab, t).distanceTo(p) < 0.07
  }
  private pickRay(ray: THREE.Raycaster): { obj: THREE.Object3D; point: THREE.Vector3; normal: THREE.Vector3 } | null {
    // the body's bounds are measured once, in its lying pose (three keeps the first ones it measures)
    if (!this.boundsFresh) { const m = this.client.mesh; m.computeBoundingSphere(); m.computeBoundingBox(); this.boundsFresh = true }
    const targets = [this.client.mesh, ...this.items.values()]
    const hits = ray.intersectObjects(targets, true)
    for (const h of hits) {
      if (h.object === this.client.mesh) {
        if (!this.onForearm(h.point)) return null
        const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new THREE.Vector3(0, 1, 0)
        if (n.dot(ray.ray.direction) > 0) n.negate()
        return { obj: this.proxy, point: h.point, normal: n }
      }
      let o: THREE.Object3D | null = h.object
      while (o && !o.userData.item) o = o.parent
      if (!o) continue
      const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new THREE.Vector3(0, 1, 0)
      if (n.dot(ray.ray.direction) > 0) n.negate()
      return { obj: o, point: h.point, normal: n }
    }
    return null
  }

  private click() {
    const hit = this.pick()
    const item = hit?.obj.userData.item as string | undefined
    if (!hit || !item) return
    switch (item) {
      case 'gloves': if (!this.hyg.gloves && this.gloving < 0) { this.gloving = 0; this.putDown(); sfx.peel(0.35); this.hint('Pulling on a fresh pair.') } return
      case 'needles':
        this.hyg.newNeedle = true; this.kit.needleFresh = true; sfx.peel(0.5); this.hint('A new sealed cartridge, clicked into the machine.'); return
      case 'wrap': if (this.tool === 'hand' && !this.wrapped && this.art.fillCoverage() > 0.85) { this.wrapped = true; sfx.peel(0.6); this.hint('Wrapped. Keep it on for a few hours.'); return }
        if (!this.hyg.wrapped) { this.hyg.wrapped = true; sfx.peel(0.8); this.hint('Machine wrapped in film.') } return
      case 'sharps':
        if (this.tool === 'machine' || this.tool === 'hand') { if (!this.needleBinned && this.art.fillCoverage() > 0.5) { this.needleBinned = true; this.kit.needleFresh = false; sfx.tap(0.5); this.hint('Needle in the sharps bin. Never twice.') } }
        return
      case 'machine': this.take('machine'); return
      case 'spray': this.take('spray'); return
      case 'towel': this.take('towel'); return
      case 'cream': this.take('cream'); return
      case 'paper': if (!this.art.paper.placed) this.take('paper'); return
      case 'cap': if (this.tool === 'machine' && !this.dipAnim) { let o: THREE.Object3D | null = hit.obj; while (o && o.userData.item !== 'cap') o = o.parent; const at = (o ?? hit.obj).getWorldPosition(new THREE.Vector3()); at.y += 0.003; this.dipAnim = { t: 0, at, ink: hit.obj.userData.ink ?? o?.userData.ink, done: false } } return
      case 'rinse': if (this.tool === 'machine' && !this.dipAnim) { const at = hit.obj.getWorldPosition(new THREE.Vector3()); at.y -= 0.02; this.dipAnim = { t: 0, at, ink: null, done: false } } return
      case 'table':
        if (this.tool === 'spray' && this.needleBinned) { this.stationSprayed = true; sfx.spray(); this.mist(hit.point, 0x9fe0b0); this.hint('Now wipe it down with a towel.') }
        return
      case 'skin':
        if (this.tool === 'paper' && !this.art.paper.placed) { this.setPatch(hit.point, hit.normal); this.patchSet = true; this.updatePatch(); this.art.place(); sfx.tap(0.4); this.tool = 'hand'; this.hint('Now spray the paper to set the stencil.') }
        if (this.tool === 'spray') { sfx.spray(); this.mist(hit.point, this.art.paper.placed ? 0xdfeeff : 0x9fe0b0); if (!this.art.paper.placed) { this.soapOnSkin = 1; this.hint('Soap on. Wipe it with a towel.') } else if (this.art.paper.peel < 1) { this.art.spray(0.35); this.hint(this.art.paper.wet > 0.6 ? 'Wet through. Peel it from the corner: drag across it.' : 'A bit more.') } else this.hint('Spray as you go keeps it clean.') }
        if (this.tool === 'cream' && this.art.fillCoverage() > 0.85) { this.creamed = true; sfx.tap(0.3); this.hint('A thin layer. Then wrap it: the film roll.') }
        return
    }
  }
  private take(t: Tool) {
    if (this.tool === t) { this.putDown(); return }
    if (t === 'machine' && !this.hyg.gloves) this.hint('No gloves on. Your call.')
    this.tool = t; sfx.tap(0.25)
    const hints: Record<string, string> = { machine: 'Right edge to look at the tray, dip in a cap. 1 liner, 2 shader, hold left mouse to run it. Tab shows the lines.', spray: 'Click the skin, or the paper, to spray.', towel: 'Hold and drag to wipe.', paper: 'Click the forearm to place it. Scroll to turn it.', cream: 'Click the piece to put cream on.' }
    this.hint(hints[t] ?? '')
  }
  private putDown() { if (this.tool !== 'hand') { this.tool = 'hand'; this.hum.stop(); sfx.tap(0.2) } }
  private dip(ink: string) {
    const prev = this.ink.colour
    const mud = prev && prev !== ink && this.ink.load > 0.1 ? 0.6 : prev && prev !== ink ? 0.35 : 0
    this.ink = { colour: ink, load: this.machine.load, mud }
    sfx.plip(1 + CAP_INKS.indexOf(ink) * 0.04)
    const fill = this.items.get('cap-' + ink)?.children[1]; if (fill && fill.position.y > 0.0015) fill.position.y -= 0.00025
    this.hint(mud ? `${INKS[ink].name} — muddied with ${INKS[prev].name}. Rinse between colours.` : `${INKS[ink].name} loaded.`)
  }

  update(dt: number, t: number) {
    this.client.update(dt); this.artist.update(dt)
    this.poseClientArm(t)
    this.face(dt, t)
    this.mistStep(dt)
    this.flapStep()
    this.client.root.updateMatrixWorld(true)
    if (location.search.includes('noartist')) this.artist.root.visible = false
    if (location.search.includes('noclient')) this.client.root.visible = false
    if (!this.logged) { this.logged = true; const c = this.client, S = this.side, f = (v: THREE.Vector3) => v.toArray().map(x => x.toFixed(2)).join(',')
      console.log('LOG arm side ' + S + ' sh ' + f(c.bone(S + 'Arm').getWorldPosition(new THREE.Vector3())) + ' el ' + f(c.bone(S + 'ForeArm').getWorldPosition(new THREE.Vector3())) + ' hand ' + f(c.bone(S + 'Hand').getWorldPosition(new THREE.Vector3())) + ' wantEl ' + f(this.arm.elbow) + ' wantWr ' + f(this.arm.wrist) + ' shift ' + f(this.shiftV) + ' cam ' + f(this.app.camera.position) + ' rest ' + f(this.restBoard!.position)) }
    if (this.patchSet || this.art.paper.placed) this.updatePatch()
    this.placeCamera(t)
    const hit = this.pick()
    this.hovering = hit?.obj ?? null
    // the paper follows the cursor before it's placed
    if (this.tool === 'paper' && !this.art.paper.placed && hit?.obj.userData.item === 'skin') { this.setPatch(hit.point, hit.normal); this.updatePatch(); this.art.paper.placed = true; this.art.compose(true); this.art.paper.placed = false }
    // where the tool's working end goes
    if (hit) this.tipTarget.copy(hit.point).addScaledVector(hit.normal, 0.002)
    const steady = this.tool === 'machine' ? this.machine.steady : 0.2
    let target = this.tipTarget.clone()
    // the soft pull to the stencil while lining
    if (this.tool === 'machine' && this.needle === 'liner' && hit?.obj.userData.item === 'skin' && this.art.paper.peel > 0.5) {
      const px = this.toPatchPx(target); const ix = Math.round(px.x), iy = Math.round(px.y)
      if (ix >= 0 && iy >= 0 && ix < SIZE && iy < SIZE) {
        const d = this.art.dist[iy * SIZE + ix], n = this.art.near[iy * SIZE + ix]
        if (n >= 0 && d < 26) {
          const nx = n % SIZE, ny = Math.floor(n / SIZE), k = this.machine.pull * (1 - d / 26)
          const want = new THREE.Vector2(px.x + (nx - px.x) * k, px.y + (ny - px.y) * k)
          const inv = this.patch.clone().invert()
          const w = new THREE.Vector3(want.x / SIZE, 1 - want.y / SIZE, target.clone().applyMatrix4(this.patch).z).applyMatrix4(inv)
          target = w
        }
      }
    }
    this.tip.lerp(target, 1 - Math.pow(1 - (1 - steady * 0.85), dt * 60))
    // the tools
    const onSkin = hit?.obj.userData.item === 'skin' && this.tip.distanceTo(this.tipTarget) < 0.03
    if (this.tool === 'machine') {
      if (this.down && this.ink.load > 0 && onSkin && this.art.paper.placed && !this.dipAnim) {
        this.hum.start(); this.hum.set(1); this.inSkin = true
        const px = this.toPatchPx(this.tip)
        if (this.lastPatchPx && px.distanceTo(this.lastPatchPx) > 0.6) {
          let used: number
          if (this.needle === 'liner') used = this.art.line(this.lastPatchPx, px, 7, this.ink.colour, this.ink.mud)
          else used = this.art.shade(px, 26, this.ink.colour, 1, this.ink.mud)
          this.ink.load -= used / SIZE * this.patchSize * 10
          this.ink.mud = Math.max(0, this.ink.mud - used / SIZE * 0.8)
          if (this.ink.load <= 0) { this.ink.load = 0; this.hint('Out of ink. Dip again.') }
        }
        this.lastPatchPx = px
      } else if (this.down) { this.hum.start(); this.hum.set(0); this.lastPatchPx = null } else { this.hum.stop(); this.lastPatchPx = null }
    } else this.hum.stop()
    if (this.tool === 'towel' && this.down && hit) {
      if (hit.obj.userData.item === 'skin') {
        const px = this.toPatchPx(hit.point)
        if (!this.art.paper.placed) { if (this.soapOnSkin > 0) { this.cleanSkin += dt * 0.9; if (this.cleanSkin > 1) { this.hyg.skinCleaned = true; this.soapOnSkin = 0; this.hint('Clean. Now the transfer paper.') } } }
        else this.art.wipe(px, 70)
        if (Math.random() < dt * 6) sfx.tap(0.05)
      }
      if (hit.obj.userData.item === 'table' && this.stationSprayed) { this.stationWipe += dt * 0.8; if (this.stationWipe > 1 && !this.hyg.stationWiped) { this.hyg.stationWiped = true; this.kit.stationClean = true; sfx.chime(); this.hint('Station clean. All done.') } }
    }
    // peeling: drag over the paper after it's wet
    if (this.art.paper.placed && this.art.paper.peel < 1 && this.art.paper.wet > 0.6 && this.down && this.tool === 'hand' && hit?.obj.userData.item === 'skin') {
      const p = this.toPatchPx(hit.point); const k = (p.x + p.y) / (2 * SIZE)
      if (k > this.art.paper.peel) { this.art.peelTo(k + 0.02); if (Math.random() < 0.3) sfx.peel(0.25) }
      if (this.art.paper.peel >= 1) { sfx.chime(); this.hint('There it is. Take the machine, dip in black, start lining.') }
    }
    this.art.setHighlight(this.highlightKey ? 1 : 0)
    this.art.compose()
    // the machine: in your hand, or resting on the tray
    this.poseArtist(t, dt)
    if (this.gloving >= 0) {
      const was = this.gloving; this.gloving += dt / 2.2
      if (was < 0.42 && this.gloving >= 0.42) sfx.tap(0.5)        // the snap at the right wrist
      if (was < 0.8 && this.gloving >= 0.8) sfx.tap(0.55)         // and the left
      if (this.gloving >= 1) { this.gloving = -1; this.hyg.gloves = true; this.hint('Gloves on. Fresh pair for every client.') }
    }
    if (this.dipAnim) {
      const d = this.dipAnim; d.t += dt / 1.1
      if (!d.done && d.t > 0.5) { d.done = true; if (d.ink) this.dip(d.ink); else { this.ink = { colour: '', load: 0, mud: 0 }; sfx.plip(0.6); this.hint('Rinsed clean.') } }
      if (d.t >= 1 || this.tool !== 'machine') { this.dipAnim = null; if (d.ink) this.glanceOn = false }
    }
    // chat now and then
    if (t - this.startTime > this.chatAt && this.who.chat.length > 1) { this.say(this.who.chat[1 + Math.floor(Math.random() * (this.who.chat.length - 1))]); this.chatAt += 25 + Math.random() * 20 }
    // hover outline
    this.app.renderer.domElement.style.cursor = this.hovering && this.hovering.userData.item !== 'skin' ? 'pointer' : this.tool === 'hand' ? 'default' : 'none'
    this.refreshHud()
  }

  private get restPos() { const t = this.items.get('table')?.position; return t ? t.clone().add(new THREE.Vector3(-0.22, 0, 0.16)) : this.W(7.31, -0.55, 0) }
  private poseArtist(t: number, _dt: number) {
    const a = this.artist
    a.root.updateMatrixWorld(true)
    const table = this.items.get('table')!.position
    // right hand: holds whatever tool, the tool's working end at the tip
    const inHand = this.tool !== 'hand'
    const work = inHand ? this.tip.clone() : this.restPos.clone().setY(table.y + 0.02)
    const pen = this.gun
    if (this.tool === 'machine') {
      // the pen leans back towards you, needle on the skin; a dip lowers it into the cap
      const lean = this.viewFrame(GRIP.lean)
      pen.position.copy(work)
      if (this.dipAnim) {
        // over to the cap, the needle down into the ink, a moment there, and back to the skin
        const k = this.dipAnim.t, ss = THREE.MathUtils.smoothstep
        const go = ss(k, 0, 0.32) * (1 - ss(k, 0.72, 1)), sink = ss(k, 0.3, 0.45) * (1 - ss(k, 0.6, 0.72))
        const over = this.dipAnim.at.clone(); over.y += 0.04 - 0.038 * sink
        pen.position.lerp(over, go)
        lean.lerp(new THREE.Vector3(0.2, 0.96, 0.18), go).normalize()
      }
      pen.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lean)
      if (this.poses) {
        // held at the angle Shay set in Blender, turned with the artist; a dip stands it up over the cap
        const rq = this.artist.root.getWorldQuaternion(new THREE.Quaternion())
        const posed = rq.clone().multiply(this.poses.machineQ)
        pen.quaternion.slerp(posed, 1 - (this.dipAnim ? THREE.MathUtils.smoothstep(this.dipAnim.t, 0, 0.32) * (1 - THREE.MathUtils.smoothstep(this.dipAnim.t, 0.72, 1)) : 0))
      }
      if (this.down && this.ink.load > 0) pen.position.x += Math.sin(t * 90) * 0.0004
    } else {
      pen.position.copy(table).add(B(-0.12, 0.05, 0).sub(B(0, 0, 0))); pen.position.y = table.y + 0.015
      pen.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0))
    }
    pen.updateMatrixWorld(true)
    a.rest('RightArm', 'RightForeArm', 'RightHand', 'LeftArm', 'LeftForeArm', 'LeftHand', 'Spine1', 'Spine2')
    // leaning in over the work
    turn(a.bone('Spine1'), new THREE.Vector3(1, 0, 0), -0.22); turn(a.bone('Spine2'), new THREE.Vector3(1, 0, 0), -0.12)
    // right hand: wrapped round whatever it holds. The hand lies across the tool, palm to it, fingers round it.
    const right = new THREE.Vector3(1, 0, 0), up = new THREE.Vector3(0, 1, 0), toMe = new THREE.Vector3(0, 0, 1)
    const holding = this.tool !== 'hand'
    const grip = this.tool === 'machine' ? pen.localToWorld(new THREE.Vector3(0, 0.06, 0)) : work.clone().add(new THREE.Vector3(0, 0.04, 0))
    const along = this.tool === 'machine' ? new THREE.Vector3(0, 1, 0).applyQuaternion(pen.quaternion).normalize() : up.clone()
    // a pen grip: the hand sits back up the tool, palm turned in to it and fingers wrapped under, so the
    // needle and the skin stay in view past the fingertips
    const H = along.clone().multiplyScalar(-0.85).addScaledVector(right, -0.15).addScaledVector(toMe, -0.25).normalize()
    const P0 = right.clone().negate().addScaledVector(up, -0.6).addScaledVector(toMe, -0.6)
    const P = P0.sub(H.clone().multiplyScalar(P0.dot(H))).normalize()
    const rsh = a.bone('RightArm').getWorldPosition(new THREE.Vector3())
    const pole = rsh.clone().add(new THREE.Vector3(0.45, -0.4, 0.1))
    const hand = a.bone('RightHand')
    if (this.tool === 'machine' && this.poses) {
      // the grip as Shay posed it in Blender (TattooPoseKit.blend): the hand is where it sits round the machine
      const hw = pen.matrixWorld.clone().multiply(this.poses.handInMachine)
      const hp = new THREE.Vector3().setFromMatrixPosition(hw), hq = new THREE.Quaternion().setFromRotationMatrix(hw)
      let elbowPole = pole.clone()
      for (let it = 0; it < 4; it++) {
        twoBone(a.bone('RightArm'), a.bone('RightForeArm'), hand, hp, elbowPole)
        hand.quaternion.copy(hand.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(hq)); hand.updateMatrixWorld(true)
        elbowPole = hp.clone().addScaledVector(a.handAxisWorld('Right'), -0.3).add(new THREE.Vector3(0, -0.12, 0))
      }
      spreadTwist(a.bone('RightForeArm'), hand)
      setFingers(a, this.poses, 'Right')
    } else if (this.tool === 'machine') {
      // the pen grip, as posed on the bench (?lab=grip): the hand's fingers set first, the machine sitting
      // under the index finger's pad and back across the web of the thumb; then the arm brings that hand to
      // where the needle is
      a.handPose('Right', GRIP.pose)
      const hx = a.handAxis.Right.clone(), hy = a.palm.Right.clone().sub(hx.clone().multiplyScalar(a.palm.Right.dot(hx))).normalize(), hz = new THREE.Vector3().crossVectors(hx, hy)
      const dB = hx.clone().multiplyScalar(GRIP.dir.x).addScaledVector(hy, GRIP.dir.y).addScaledVector(hz, GRIP.dir.z).normalize()
      const palmW = this.viewFrame(GRIP.palm)
      const hold = pen.localToWorld(new THREE.Vector3(0, GRIP.at, 0))
      const target = hold.clone()
      // the elbow goes where the forearm can run straight on into the hand, so the wrist isn't bent hard
      let elbowPole = pole.clone()
      for (let it = 0; it < 5; it++) {
        twoBone(a.bone('RightArm'), a.bone('RightForeArm'), hand, target, elbowPole)
        orient(hand, dB, along, hy, palmW); hand.updateMatrixWorld(true)
        const f = a.handFrame('Right'), gW = GRIP.g.clone().applyMatrix4(f.m).add(f.o)
        target.add(hold.clone().sub(gW))
        const hdir = new THREE.Vector3().setFromMatrixColumn(f.m, 0)
        elbowPole = f.o.clone().addScaledVector(hdir, -0.3).add(new THREE.Vector3(0, -0.12, 0))
      }
      spreadTwist(a.bone('RightForeArm'), hand)
    } else {
      const wrist = grip.clone().addScaledVector(H, -0.125).addScaledVector(P, -0.04)
      twoBone(a.bone('RightArm'), a.bone('RightForeArm'), hand, wrist, pole)
      orient(hand, a.handAxis.Right, H, a.palm.Right, P)
      spreadTwist(a.bone('RightForeArm'), hand)
      if (holding) a.curl('Right', { Thumb: [0.5, 0.5, 0.35], Index: [0.7, 0.9, 0.6], Middle: [1.0, 1.1, 0.7], Ring: [1.25, 1.2, 0.8], Pinky: [1.35, 1.2, 0.8] })
      else a.curl('Right', { Thumb: [0.1, 0.1, 0.05], Index: [0.2, 0.15, 0.1], Middle: [0.25, 0.2, 0.1], Ring: [0.3, 0.25, 0.12], Pinky: [0.35, 0.25, 0.12] })
    }
    // left hand: flat on the forearm just to the wrist side of the needle (the machine's hand is on the elbow side), fingers spread across the arm,
    // stretching the skin; it follows the work, and keeps off the spot being worked on
    const foreDir = this.arm.wrist.clone().sub(this.arm.elbow).normalize()
    const across = new THREE.Vector3().crossVectors(foreDir, up).normalize()            // across the arm, flat
    if (across.dot(toMe) > 0) across.negate()                                         // pointing away from you
    const spot = this.tool === 'machine' && !this.dipAnim ? this.tip.clone() : this.arm.wrist.clone().lerp(this.arm.elbow, 0.45)
    const onArm = spot.clone().sub(this.arm.elbow).dot(foreDir)
    const len = this.arm.wrist.distanceTo(this.arm.elbow)
    const at = this.arm.elbow.clone().addScaledVector(foreDir, THREE.MathUtils.clamp(onArm + 0.055, 0.06, len - 0.03))
    at.y = Math.max(at.y, spot.y - 0.01) + 0.03
    at.addScaledVector(across, -0.01)
    const LH = across.clone().addScaledVector(foreDir, -0.35).addScaledVector(up, -0.12).normalize()
    const lwrist = at.clone().addScaledVector(LH, -0.07)
    const lsh = a.bone('LeftArm').getWorldPosition(new THREE.Vector3())
    const lHand = a.bone('LeftHand')
    if (this.poses?.left && this.tool === 'machine') {
      // where Shay put it in Blender, kept the same way from the needle as it moves
      const rq = a.root.getWorldQuaternion(new THREE.Quaternion())
      const lp = this.tip.clone().add(this.poses.left.fromTip.clone().applyQuaternion(rq)), lq = rq.clone().multiply(this.poses.left.q)
      let lpole = lsh.clone().add(new THREE.Vector3(-0.45, -0.4, 0.1))
      for (let it = 0; it < 3; it++) {
        twoBone(a.bone('LeftArm'), a.bone('LeftForeArm'), lHand, lp, lpole)
        lHand.quaternion.copy(lHand.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(lq)); lHand.updateMatrixWorld(true)
        lpole = lp.clone().addScaledVector(a.handAxisWorld('Left'), -0.3).add(new THREE.Vector3(0, -0.12, 0))
      }
    } else {
      twoBone(a.bone('LeftArm'), a.bone('LeftForeArm'), lHand, lwrist, lsh.clone().add(new THREE.Vector3(-0.45, -0.4, 0.1)))
      orient(lHand, a.handAxis.Left, LH, a.palm.Left, up.clone().negate())
    }
    spreadTwist(a.bone('LeftForeArm'), lHand)
    // flat, fingers spread round the spot, the thumb opened wide: stretching it
    if (this.poses) setFingers(a, this.poses, 'Left')
    else a.handPose('Left', { Thumb: [0, 0.05, 0, 0.65, 0], Index: [0.1, 0.12, 0.06, 0.22], Middle: [0.1, 0.12, 0.06, 0.05], Ring: [0.14, 0.12, 0.06, -0.1], Pinky: [0.18, 0.12, 0.06, -0.26] })
    if (this.gloving >= 0) this.poseGloving(this.gloving)
    a.gloves(this.gloving >= 0 ? THREE.MathUtils.smoothstep(this.gloving, 0.12, 0.8) : this.hyg.gloves)
    // tools other than the machine float in the hand as simple shapes
    for (const k of ['spray', 'towel', 'cream'] as const) {
      const o = this.items.get(k)!
      if (!o.userData.home) o.userData.home = o.position.clone()
      if (this.tool === k) o.position.copy(this.tip).add(new THREE.Vector3(0, k === 'spray' ? 0.09 : 0.03, 0.02))
      else o.position.copy(o.userData.home)
    }
    // gloves: black hands
    void t
  }

  // A direction given as (to the right of the view, up, back towards you), in the world; flat, so the view's own
  // tilt doesn't change it.
  private viewFrame(v: THREE.Vector3) {
    const c = this.app.camera, f = c.getWorldDirection(new THREE.Vector3()).setY(0).normalize()
    const r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize()
    return r.multiplyScalar(v.x).addScaledVector(new THREE.Vector3(0, 1, 0), v.y).addScaledVector(f, -v.z).normalize()
  }

  // Pulling gloves on: both hands up in front of you, the left tugs the right glove on at the wrist, then the
  // right does the left, and they go back down.
  private poseGloving(k: number) {
    const a = this.artist, c = this.app.camera, ss = THREE.MathUtils.smoothstep
    const fwd = c.getWorldDirection(new THREE.Vector3()), cr = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize(), cu = new THREE.Vector3().crossVectors(cr, fwd)
    const lift = ss(k, 0, 0.15) * (1 - ss(k, 0.88, 1))
    const centre = c.position.clone().addScaledVector(fwd, 0.36).addScaledVector(cu, -0.13)
    const first = k < 0.5, tug = Math.sin(((first ? k - 0.15 : k - 0.5) / 0.33) * Math.PI * 2) * 0.012 * (k > 0.15 ? 1 : 0)
    const pose = (held: 'Left' | 'Right', side: number) => {
      const other = held === 'Right' ? 'Left' : 'Right'
      // the hand being gloved: fingers up and in, palm to the other hand
      const wH = centre.clone().addScaledVector(cr, 0.05 * side).addScaledVector(cu, -0.03)
      const Hh = cu.clone().multiplyScalar(0.8).addScaledVector(fwd, 0.4).addScaledVector(cr, -0.25 * side).normalize()
      const sh = a.bone(held + 'Arm').getWorldPosition(new THREE.Vector3())
      const handNow = a.bone(held + 'Hand').getWorldPosition(new THREE.Vector3())
      const want = handNow.clone().lerp(wH, lift)
      twoBone(a.bone(held + 'Arm'), a.bone(held + 'ForeArm'), a.bone(held + 'Hand'), want, sh.clone().add(new THREE.Vector3(0.4 * side, -0.4, 0)))
      orient(a.bone(held + 'Hand'), a.handAxis[held], Hh, a.palm[held], cr.clone().multiplyScalar(-side))
      spreadTwist(a.bone(held + 'ForeArm'), a.bone(held + 'Hand'))
      a.curl(held, { Thumb: [0.1, 0.1, 0.05], Index: [0.1, 0.1, 0.05], Middle: [0.1, 0.1, 0.05], Ring: [0.12, 0.1, 0.05], Pinky: [0.15, 0.1, 0.05] }, 0.1)
      // the other pinches the cuff at that wrist and pulls it down the arm
      const wrist = a.bone(held + 'Hand').getWorldPosition(new THREE.Vector3())
      const pinch = wrist.clone().addScaledVector(cr, -0.02 * side).addScaledVector(Hh, -0.02 - tug)
      const Ho = cr.clone().multiplyScalar(side).addScaledVector(cu, 0.3).normalize()
      const oWrist = pinch.clone().addScaledVector(Ho, -0.075)
      const osh = a.bone(other + 'Arm').getWorldPosition(new THREE.Vector3())
      const oNow = a.bone(other + 'Hand').getWorldPosition(new THREE.Vector3())
      twoBone(a.bone(other + 'Arm'), a.bone(other + 'ForeArm'), a.bone(other + 'Hand'), oNow.clone().lerp(oWrist, lift), osh.clone().add(new THREE.Vector3(-0.4 * side, -0.4, 0)))
      orient(a.bone(other + 'Hand'), a.handAxis[other], Ho, a.palm[other], cu.clone().negate())
      spreadTwist(a.bone(other + 'ForeArm'), a.bone(other + 'Hand'))
      a.curl(other, { Thumb: [0.4, 0.4, 0.3], Index: [0.6, 0.7, 0.5], Middle: [1.0, 1.1, 0.7], Ring: [1.2, 1.2, 0.8], Pinky: [1.3, 1.2, 0.8] })
    }
    if (first) pose('Right', 1); else pose('Left', -1)
  }

  // For checks: do the whole job without a mouse, `upto` of the way through.
  autoplay(upto = 1) {
    const mid = this.arm.wrist.clone().lerp(this.arm.elbow, 0.5)
    const fore = this.client.bone(this.side + 'ForeArm')
    this.hyg.gloves = this.hyg.newNeedle = this.hyg.wrapped = this.hyg.skinCleaned = true
    const s = SIZE * 0.8 / 100
    this.proxy.updateMatrixWorld(true)
    const pb = new THREE.Box3().setFromObject(this.proxy)
    console.log('LOG proxy ' + pb.min.toArray().map(v => v.toFixed(2)) + ' / ' + pb.max.toArray().map(v => v.toFixed(2)) + ' mid ' + mid.toArray().map(v => v.toFixed(2)) + ' tris ' + (this.proxy.geometry.attributes.position.count / 3))
    mid.copy(pb.getCenter(new THREE.Vector3()))
    // place the paper on the top of the forearm: cast down onto the proxy
    let h: THREE.Intersection | undefined
    for (let k = 0.35; k <= 0.75 && !h; k += 0.05) {
      const p = this.arm.elbow.clone().lerp(this.arm.wrist, k)
      const a = this.client.bone(this.side + 'ForeArm').getWorldPosition(new THREE.Vector3()), b = this.client.bone(this.side + 'Hand').getWorldPosition(new THREE.Vector3())
      p.copy(a.lerp(b, k))
      const got = this.pickRay(new THREE.Raycaster(p.clone().add(new THREE.Vector3(0, 0.3, 0)), new THREE.Vector3(0, -1, 0)))
      if (got) h = { point: got.point, face: { normal: got.normal.clone().transformDirection(this.proxy.matrixWorld.clone().invert()) } } as unknown as THREE.Intersection
    }
    void fore
    if (!h) { console.log('LOG no skin under the mid point'); return }
    this.setPatch(h.point, h.face!.normal.clone().transformDirection(this.proxy.matrixWorld)); this.patchSet = true; this.updatePatch(); this.art.place()
    this.art.spray(1); this.art.press(1); this.art.peelTo(upto >= 0.3 ? 1 : 0.5)
    if (upto >= 0.6) {
      // trace every line by its path, with a little hand wobble
      const g = document.createElement('canvas').getContext('2d')!
      for (const d of this.who.design.lines) {
        const path = new Path2D(d); void path
        const pts = samplePath(d)
        for (let i = 1; i < pts.length; i++) if (!isNaN(pts[i][0]) && !isNaN(pts[i - 1][0])) this.art.line(new THREE.Vector2(pts[i - 1][0] * s + SIZE * 0.1 + (Math.random() - .5) * 3, pts[i - 1][1] * s + SIZE * 0.1), new THREE.Vector2(pts[i][0] * s + SIZE * 0.1, pts[i][1] * s + SIZE * 0.1 + (Math.random() - .5) * 3), 5, 'black')
      }
      void g
    }
    if (upto >= 0.9) {
      for (const f of this.who.design.fills) {
        const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; g.setTransform(1.28, 0, 0, 1.28, 0, 0); g.fill(new Path2D(f.d), 'evenodd')
        const px = g.getImageData(0, 0, 128, 128).data
        for (let y = 0; y < 128; y += 2) for (let x = 0; x < 128; x += 2) if (px[(y * 128 + x) * 4 + 3] > 128) this.art.shade(new THREE.Vector2((x / 1.28) * s + SIZE * 0.1, (y / 1.28) * s + SIZE * 0.1), 22, f.ink, 1.4)
      }
      for (let k = 0; k < 40; k++) this.art.wipe(new THREE.Vector2(Math.random() * SIZE, Math.random() * SIZE), 120)
    }
    this.art.compose(true)
    console.log('LOG auto lines ' + this.art.lineCoverage().toFixed(2) + ' wander ' + this.art.wander().toFixed(2) + ' fill ' + this.art.fillCoverage().toFixed(2) + ' bleed ' + this.art.bleed().toFixed(2))
  }

  private finish() {
    if (this.finished) return
    this.finished = true
    const work = { lines: this.art.lineCoverage(), wander: this.art.wander(), fill: this.art.fillCoverage(), bleed: this.art.bleed(), minutes: (this.app.clock.elapsedTime - this.startTime) / 60 }
    // the parts of care that happen within the session
    const reused = !this.hyg.newNeedle
    const h: Hygiene = { ...this.hyg }
    const q = quality(work)
    const infected = infects({ reusedNeedle: reused, dirtyStation: !this.kit.stationClean, lastClientCarrier: this.kit.lastCarrier }, Math.random())
    if (!this.hyg.stationWiped) this.kit.stationClean = false
    if (!this.needleBinned && !this.hyg.newNeedle) this.kit.needleFresh = false
    this.kit.lastCarrier = this.who.carrier
    sfx.chime()
    this.done({ q, stars: stars(q), tip: tip(this.who.price, q, h, this.kit.upgrades.includes('chair')), rep: repChange(q, h), hygiene: h, infected, photo: this.art.photo(), lines: work.lines, fill: work.fill })
    void hygieneScore; void CARRIER_CHANCE
  }

  exit() {
    if (this.flap) { this.app.scene.remove(this.flap); this.flap.geometry.dispose() }
    this.app.renderer.toneMappingExposure = 1.0; this.app.bloom.strength = 0.5
    this.hum.stop()
    this.unsub.forEach(f => f())
    this.hudBox?.remove()
    this.app.scene.remove(this.group)
    this.hidden.forEach(o => o.visible = true)
    this.app.renderer.domElement.style.cursor = 'default'
  }
}

// Points along an SVG path string (M, L, C, Z only), in design units.
function samplePath(d: string): [number, number][] {
  const tok = d.match(/[MLCZ]|-?\d*\.?\d+/g) ?? []
  const out: [number, number][] = []; let i = 0, cmd = '', cx = 0, cy = 0, sx = 0, sy = 0
  const num = () => parseFloat(tok[i++])
  while (i < tok.length) {
    if (/[MLCZ]/.test(tok[i])) cmd = tok[i++]
    if (cmd === 'M') { cx = num(); cy = num(); sx = cx; sy = cy; out.push([NaN, NaN], [cx, cy]); cmd = 'L' }
    else if (cmd === 'L') { const x = num(), y = num(); for (let k = 1; k <= 8; k++) out.push([cx + (x - cx) * k / 8, cy + (y - cy) * k / 8]); cx = x; cy = y }
    else if (cmd === 'C') { const x1 = num(), y1 = num(), x2 = num(), y2 = num(), x = num(), y = num(); for (let k = 1; k <= 16; k++) { const t = k / 16, u = 1 - t; out.push([u*u*u*cx + 3*u*u*t*x1 + 3*u*t*t*x2 + t*t*t*x, u*u*u*cy + 3*u*u*t*y1 + 3*u*t*t*y2 + t*t*t*y]) } cx = x; cy = y }
    else if (cmd === 'Z') { for (let k = 1; k <= 8; k++) out.push([cx + (sx - cx) * k / 8, cy + (sy - cy) * k / 8]); cx = sx; cy = sy; cmd = '' }
    else i++
  }
  // break the line at every move: NaN pairs split it
  const res: [number, number][] = []
  for (const p of out) { if (isNaN(p[0])) { res.push([NaN, NaN]); continue } res.push(p) }
  return res.filter((p, k) => !(isNaN(p[0]) && k === 0))
}

function toolName(t: Tool) { return { hand: 'Hands free', machine: 'Machine', spray: 'Spray bottle', towel: 'Paper towel', paper: 'Transfer paper', cream: 'Aftercare cream', wrap: 'Film' }[t] }
function labelTex(text: string) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 96
  const g = c.getContext('2d')!; g.fillStyle = 'rgba(255,255,255,0.0)'; g.fillRect(0, 0, 256, 96)
  g.fillStyle = '#fff'; g.font = '600 40px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 50)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}
