import './style.css'
import * as THREE from 'three'
import { twoBone, orient, spreadTwist } from './look/ik'
import { App } from './engine/app'
import { loadShop } from './scenes/shop'
import { Ped, DEFAULT_LOOK } from './look/ped'
import { applyHair } from './look/hair'
import { applyClothes } from './look/clothes'
import { Session } from './scenes/session'
import { designById } from './game/designs'
import { Intro } from './scenes/intro'
import { Menu, type MenuAction } from './scenes/menu'
import { Day } from './scenes/day'
import { Creator } from './scenes/creator'
import { load, newCareer, save, type Career } from './game/career'
import * as sfx from './engine/audio'
import { el } from './ui/dom'

const app = new App(document.getElementById('view') as HTMLCanvasElement)
;(window as unknown as { __app: unknown }).__app = app
;(window as unknown as { __tcs: unknown }).__tcs = { app, THREE }
const q = new URLSearchParams(location.search)

async function boot(): Promise<void> {
  if (q.get('play') === 'session') {
    const shop = await loadShop(app.scene)
    const me = { ...DEFAULT_LOOK, hair: 'fade', beard: 'short', top: 'tee', topColour: '#121214' }
    const client = { name: 'Jas', look: { ...DEFAULT_LOOK, body: (q.get('cbody') || 'female') as 'female', skin: 0.2, hair: q.get('chair') || 'ponytail01', beard: 'none', outfit: q.get('coutfit') || 'none', top: 'tank', topColour: '#c9c2b5', bottom: 'jeans', bottomColour: '#2d3d5c', shoes: 'trainers' }, design: designById(q.get('design') || 'heart'), price: 60, carrier: false, chat: ['First tattoo. Be gentle, yeah?', 'Is it meant to sting like that?', 'My mum is going to lose it.', 'That actually looks sick.'] }
    const s = new Session(app, shop, me, client, { machine: 'starter', needleFresh: false, stationClean: true, lastCarrier: false, upgrades: [] }, r => console.log('LOG result ' + JSON.stringify({ ...r, photo: 0 })))
    await app.go(s)
    ;(window as unknown as { __ready: boolean; __s: unknown }).__ready = true
    ;(window as unknown as { __s: unknown }).__s = s
    // the pose kit: the artist as he sits now, the machine on his right hand bone, the client's forearm as a
    // guide, all about the artist's own origin; returned as a .glb (base64) for Blender
    ;(window as unknown as { __kit: () => Promise<string> }).__kit = async () => {
      const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js')
      const ss = s as unknown as { artist: Ped; gun: THREE.Object3D; arm: { elbow: THREE.Vector3; wrist: THREE.Vector3 } }
      const a = ss.artist, root = a.root
      root.updateMatrixWorld(true)
      const rootInv = root.matrixWorld.clone().invert()
      const hand = a.bone('RightHand')
      const machine = ss.gun.clone(true); machine.name = 'Machine'
      const local = hand.matrixWorld.clone().invert().multiply(ss.gun.matrixWorld)
      local.decompose(machine.position, machine.quaternion, machine.scale)
      hand.add(machine)
      // the client's forearm, as a plain tube
      const el = ss.arm.elbow.clone().applyMatrix4(rootInv), wr = ss.arm.wrist.clone().applyMatrix4(rootInv)
      const len = el.distanceTo(wr)
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.03, len, 20), new THREE.MeshStandardMaterial({ color: 0xd9a585 }))
      fore.name = 'ClientForearm'; fore.position.copy(el).lerp(wr, 0.5); fore.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), wr.clone().sub(el).normalize())
      const keep = { p: root.position.clone(), q: root.quaternion.clone(), parent: root.parent }
      const holder = new THREE.Group(); holder.name = 'TattooPoseKit'
      root.position.set(0, 0, 0); root.quaternion.identity(); holder.add(root, fore); holder.updateMatrixWorld(true)
      const glb = await new GLTFExporter().parseAsync(holder, { binary: true, onlyVisible: true }) as ArrayBuffer
      hand.remove(machine); keep.parent!.add(root); root.position.copy(keep.p); root.quaternion.copy(keep.q); root.updateMatrixWorld(true)
      let bin = ''; const u8 = new Uint8Array(glb); for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000))
      return btoa(bin)
    }
    return
  }
  if (q.get('lab') === 'grip') {
    // A bench for posing hands: the artist's right hand holding the machine, the left flat stretching a pad.
    const look = { ...DEFAULT_LOOK, body: 'male' as const, hair: 'fade', beard: 'short', outfit: 'tee' }
    const ped = await new Ped(look).load(); app.scene.add(ped.root); await applyHair(ped); await applyClothes(ped)
    ped.gloves(true)
    app.scene.add(new THREE.HemisphereLight(0xffffff, 0x333333, 1.3)); const d = new THREE.DirectionalLight(0xffffff, 2.2); d.position.set(1, 2, 3); app.scene.add(d)
    app.scene.background = new THREE.Color(0x30333a)
    const { penMachine } = await import('./look/machine')
    const machine = penMachine(); app.scene.add(machine)
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.4, 32).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd9a585, roughness: 0.7 })); app.scene.add(pad)
    ped.root.updateMatrixWorld(true)
    const sh = ped.bone('RightArm').getWorldPosition(new THREE.Vector3()), lsh = ped.bone('LeftArm').getWorldPosition(new THREE.Vector3())
    // the arm being worked on, across in front of the chest
    const mid = sh.clone().lerp(lsh, 0.5).add(new THREE.Vector3(0, -0.32, 0.42))
    pad.position.copy(mid)
    const lab = {
      pose: { Thumb: [0.3, 0.25, 0.35, 0.2, 0.6], Index: [0.45, 0.55, 0.3, 0], Middle: [0.8, 0.85, 0.5, -0.05], Ring: [1.2, 1.15, 0.8, -0.1], Pinky: [1.35, 1.1, 0.8, -0.15] } as Record<string, number[]>,
      lpose: { Thumb: [0, 0, 0, 0.5, 0], Index: [0.1, 0.1, 0.05, 0.15], Middle: [0.1, 0.1, 0.05, 0], Ring: [0.15, 0.1, 0.05, -0.12], Pinky: [0.2, 0.1, 0.05, -0.25] } as Record<string, number[]>,
      g: [0.085, 0.03, 0.01], dir: [-0.55, -0.35, 0.75], roll: 0,
      lean: [-0.35, 0.8, -0.45], palmW: [0.5, -0.8, 0.2], at: 0.0, left: true, zoom: 1, hold: 0.06,
      apply() {
        ped.rest('RightArm', 'RightForeArm', 'RightHand', 'LeftArm', 'LeftForeArm', 'LeftHand')
        ped.handPose('Right', lab.pose); ped.handPose('Left', lab.lpose)
        ped.root.updateMatrixWorld(true)
        // where the needle goes, and how the machine leans
        const tip = mid.clone().add(new THREE.Vector3(lab.at, 0.045, 0.0))
        const lean = new THREE.Vector3(...lab.lean as [number, number, number]).normalize()
        // the machine in the hand's frame: its grip point and its barrel's direction
        const gL = new THREE.Vector3(...lab.g as [number, number, number]), dL = new THREE.Vector3(...lab.dir as [number, number, number]).normalize()
        // solve: hand frame R such that R*dL = lean, roll about lean picks the rest; then the wrist from the grip
        // the hand's frame vectors, in the hand bone's own space
        const hx = ped.handAxis.Right.clone(), hy = ped.palm.Right.clone().sub(hx.clone().multiplyScalar(ped.palm.Right.dot(hx))).normalize(), hz = new THREE.Vector3().crossVectors(hx, hy)
        const dB = hx.clone().multiplyScalar(dL.x).addScaledVector(hy, dL.y).addScaledVector(hz, dL.z).normalize()
        const palmW = new THREE.Vector3(...lab.palmW as [number, number, number]).normalize().applyAxisAngle(lean, lab.roll)
        const solve = () => { orient(ped.bone('RightHand'), dB, lean, hy, palmW); ped.bone('RightHand').updateMatrixWorld(true) }
        const grip = tip.clone().addScaledVector(lean, lab.hold)
        let target = grip.clone().add(new THREE.Vector3(0.05, -0.05, 0.05))
        for (let i = 0; i < 4; i++) {
          twoBone(ped.bone('RightArm'), ped.bone('RightForeArm'), ped.bone('RightHand'), target, sh.clone().add(new THREE.Vector3(0.45, -0.4, -0.1)))
          solve()
          const f = ped.handFrame('Right'); const gW = gL.clone().applyMatrix4(f.m).add(f.o)
          target.add(grip.clone().sub(gW))
        }
        spreadTwist(ped.bone('RightForeArm'), ped.bone('RightHand'))
        // machine: tip at the tip, leaning
        machine.position.copy(tip); machine.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lean)
        if (!lab.left) return
        // left hand flat on the pad beside the needle, fingers spread round it
        const lt = tip.clone().add(new THREE.Vector3(-0.07, -0.005, 0.0))
        const LH = new THREE.Vector3(0.6, -0.25, -0.75).normalize()
        twoBone(ped.bone('LeftArm'), ped.bone('LeftForeArm'), ped.bone('LeftHand'), lt.clone().addScaledVector(LH, -0.07), lsh.clone().add(new THREE.Vector3(-0.45, -0.4, -0.1)))
        orient(ped.bone('LeftHand'), ped.handAxis.Left, LH, ped.palm.Left, new THREE.Vector3(0, -1, 0))
        spreadTwist(ped.bone('LeftForeArm'), ped.bone('LeftHand'))
        ped.handPose('Left', lab.lpose)
      },
      // Fingers onto the grip: each of thumb, index and middle is bent (and opened) until its tip rests on its own
      // spot on the grip's surface; ring and little finger stay tucked. Prints the pose it finds.
      contacts: { Index: [0.03, -1], Thumb: [0.022, 105], Middle: [0.014, -1] } as Record<string, [number, number]>,
      // Put the machine where a pen sits in this hand: under the index finger's pad, back across the web of the thumb.
      fromIndex() {
        ped.handPose('Right', lab.pose); ped.root.updateMatrixWorld(true)
        const f = ped.handFrame('Right'), mi = f.m.clone().transpose()
        const toL = (p: THREE.Vector3) => p.clone().sub(f.o).applyMatrix4(mi)
        const Y = new THREE.Vector3().setFromMatrixColumn(f.m, 1)
        const b3 = ped.bone('RightHandIndex3'), b2 = ped.bone('RightHandIndex2')
        const p3 = b3.getWorldPosition(new THREE.Vector3()), p2 = b2.getWorldPosition(new THREE.Vector3())
        const pad = p3.clone().addScaledVector(p3.clone().sub(p2), 0.45).addScaledVector(Y, 0.009 + 0.0125)
        const web = ped.bone('RightHandThumb1').getWorldPosition(new THREE.Vector3()).lerp(ped.bone('RightHandIndex1').getWorldPosition(new THREE.Vector3()), 0.6).addScaledVector(Y, -0.006)
        const dirW = web.clone().sub(pad).normalize()
        const gW = pad.clone().addScaledVector(dirW, 0.015)
        lab.g = toL(gW).toArray().map(x => Math.round(x * 10000) / 10000)
        lab.dir = dirW.clone().applyMatrix4(mi).toArray().map(x => Math.round(x * 1000) / 1000)
        console.log('LOG pen g ' + JSON.stringify(lab.g) + ' dir ' + JSON.stringify(lab.dir))
      },
      fingers() {
        lab.apply()
        const r = 0.0125 + 0.0085
        const A = machine.localToWorld(new THREE.Vector3(0, 0.034, 0)), u = new THREE.Vector3(0, 1, 0).applyQuaternion(machine.quaternion)
        const f = ped.handFrame('Right'); const back = new THREE.Vector3().setFromMatrixColumn(f.m, 1).negate()
        const e1 = back.sub(u.clone().multiplyScalar(back.dot(u))).normalize(), e2 = new THREE.Vector3().crossVectors(u, e1)
        const tipOf = (fn: string) => { const b3 = ped.bone('RightHand' + fn + '3'), b2 = ped.bone('RightHand' + fn + '2'); const p3 = b3.getWorldPosition(new THREE.Vector3()), p2 = b2.getWorldPosition(new THREE.Vector3()); return p3.clone().addScaledVector(p3.clone().sub(p2), 0.75) }
        const out: Record<string, number[]> = {}
        for (const [fn, [t, deg]] of Object.entries(lab.contacts)) {
          const ph = deg * Math.PI / 180
          const target = A.clone().addScaledVector(u, t).addScaledVector(e1, Math.cos(ph) * r).addScaledVector(e2, Math.sin(ph) * r)
          // deg < 0: any side of the grip will do, the nearest point of its surface at that height
          const onGrip = (p: THREE.Vector3) => { const q = p.clone().sub(A), h = q.dot(u), rad = q.clone().sub(u.clone().multiplyScalar(h)); const n = rad.length() || 1e-6; return A.clone().addScaledVector(u, THREE.MathUtils.clamp(h, t - 0.012, t + 0.012)).addScaledVector(rad, r / n) }
          const v = (lab.pose[fn] ?? [0.3, 0.3, 0.2, 0, 0]).slice(); while (v.length < 5) v.push(0)
          const free = fn === 'Thumb' ? [0, 1, 2, 3, 4] : [0, 1, 2, 3]
          const cost = () => {
            ped.handPose('Right', { ...lab.pose, [fn]: v } as never)
            const tp = tipOf(fn), d = tp.distanceTo(deg < 0 ? onGrip(tp) : target)
            // keep the joints in a natural ratio, and inside what a finger can do
            const ratio = fn === 'Thumb' ? 0 : (v[1] - 1.1 * v[0]) ** 2 * 0.0004 + (v[2] - 0.65 * v[1]) ** 2 * 0.0004
            const lim = v.slice(0, 3).reduce((s2, x) => s2 + (x < -0.05 ? (x + 0.05) ** 2 : 0) + (x > 1.7 ? (x - 1.7) ** 2 : 0), 0) * 0.01
            return d * d + ratio + lim
          }
          let step = 0.2, best = cost()
          for (let it = 0; it < 400 && step > 0.002; it++) {
            let moved = false
            for (const k of free) for (const sgn of [1, -1]) { v[k] += sgn * step; const c = cost(); if (c < best) { best = c; moved = true } else v[k] -= sgn * step }
            if (!moved) step *= 0.6
          }
          lab.pose[fn] = v.map(x => Math.round(x * 1000) / 1000); out[fn] = lab.pose[fn]
          ped.handPose('Right', lab.pose)
          console.log('LOG finger ' + fn + ' miss ' + (Math.sqrt(best) * 1000).toFixed(1) + 'mm ' + JSON.stringify(lab.pose[fn]))
        }
        ped.handPose('Right', lab.pose)
        return out
      },
      view(i: number) {
        const c = machine.localToWorld(new THREE.Vector3(0, 0.05, 0))
        const vs = [[0, 0.1, 0.3], [0.3, 0.08, 0], [-0.3, 0.08, 0], [0.02, 0.3, -0.18], [0, 0.32, 0.05], [-0.15, 0.1, -0.25]]
        const v = vs[i]; app.camera.position.copy(c).add(new THREE.Vector3(v[0], v[1], v[2]).multiplyScalar(lab.zoom)); app.camera.lookAt(c)
        app.camera.updateMatrixWorld()
      },
    }
    lab.apply(); lab.view(0)
    ;(window as unknown as { __lab: unknown; __ped: unknown; __ready: boolean }).__lab = lab
    ;(window as unknown as { __ped: unknown }).__ped = ped
    ;(window as unknown as { __ready: boolean }).__ready = true
    return
  }
  if (q.get('view') === 'ped') {
    (globalThis as { __rtcheck?: boolean }).__rtcheck = true
    const look = { ...DEFAULT_LOOK, body: (q.get('body') || 'male') as 'male', hair: q.get('hair') || 'short', beard: q.get('beard') || 'short', face: JSON.parse(q.get('face') || '{}') }
    const ped = await new Ped(look).load(); app.scene.add(ped.root); if (q.get('brows')) look.brows = ped.look.brows = q.get('brows')!; await applyHair(ped); if (q.get('outfit')) ped.look.outfit = q.get('outfit')!; if (q.get('shoes')) ped.look.shoes = q.get('shoes')!; if (!q.has('bare')) await applyClothes(ped)
    if (q.get('skin')) { ped.look.skin = Number(q.get('skin')); ped.apply() }
    if (q.get('expr')) for (const e of q.get('expr')!.split(',')) { const [k, v] = e.split(':'); ped.setExpr(k, Number(v)) }
    if (q.get('anim')) { ped.play(q.get('anim')!, 0); ped.update(Number(q.get('t') || 0.5)) }
    ;(window as unknown as { __ped: unknown }).__ped = ped
    if (q.has('handcam')) { const h = ped.bone('LeftHand').getWorldPosition(new THREE.Vector3()); app.camera.position.set(h.x + 0.25, h.y + 0.1, h.z + 0.35); app.camera.lookAt(h) }
    if (q.get('turn')) { ped.root.rotation.y = Number(q.get('turn')); ped.root.position.set(3, 1, 2) }
    app.scene.add(new THREE.HemisphereLight(0xffffff, 0x333333, 1.2)); const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(1, 2, 3); app.scene.add(d)
    app.scene.background = new THREE.Color(0x30333a)
    ped.root.updateMatrixWorld(true)
    const hb = ped.bone('Head'); const hp = hb.getWorldPosition(new THREE.Vector3())
    const box = new THREE.Box3().setFromObject(ped.mesh)
    console.log('LOG head ' + hp.toArray().map(v=>v.toFixed(2)) + ' box ' + box.min.toArray().map(v=>v.toFixed(2)) + ' / ' + box.max.toArray().map(v=>v.toFixed(2)) + ' front ' + ped.head.front + ' headsize ' + ped.head.size.toArray().map(v=>v.toFixed(3)) + ' verts ' + ped.head.verts.length + ' nose ' + ped.head.nose.toFixed(3))
    ped.mesh.geometry.computeBoundingBox()
    console.log('LOG k ' + ped.bindK.toFixed(3) + ' centre ' + ped.head.centre.toArray().map(v=>v.toFixed(2)) + ' size ' + ped.head.size.toArray().map(v=>v.toFixed(2)) + ' bind head ' + ped.bindPos('Head').toArray().map(v=>v.toFixed(2)) + ' foot ' + ped.bindPos('LeftFoot').toArray().map(v=>v.toFixed(2)) + ' hips ' + ped.bindPos('Hips').toArray().map(v=>v.toFixed(2)) + ' geo ' + ped.mesh.geometry.boundingBox!.min.toArray().map(v=>v.toFixed(2)) + '/' + ped.mesh.geometry.boundingBox!.max.toArray().map(v=>v.toFixed(2)) + ' bindM ' + ped.mesh.bindMatrix.elements.map(v=>v.toFixed(2)).join(','))
    const close = q.has('close')
    app.camera.position.set(hp.x, hp.y + (close ? 0.02 : -0.4), hp.z + (close ? 0.55 : 2.6) * (q.has('back') ? -1 : 1))
    app.camera.lookAt(hp.x, hp.y - (close ? 0 : 0.5), hp.z)
    ;(window as unknown as { __ready: boolean }).__ready = true
    return
  }
  if (q.has('view')) {
    const shop = await loadShop(app.scene); shop.night(true)
    const c = (q.get('cam') || '6,-9,-3,40,-5').split(',').map(Number)
    app.camera.position.set(c[0], c[2], -c[1])
    app.camera.rotation.order = 'YXZ'; app.camera.rotation.set(THREE.MathUtils.degToRad(c[4]), THREE.MathUtils.degToRad(c[3]), 0)
    ;(window as unknown as { __ready: boolean }).__ready = true
    return
  }
}
// --- the game's flow: intro, menu, career ---
let career: Career | null = load()
// once the player has gone somewhere, the intro ending must not pull them back to the menu
let movedOn = false
let shopP: ReturnType<typeof loadShop> | null = null
const shop = () => (shopP ??= loadShop(app.scene))
addEventListener('pointerdown', () => sfx.resume(), { once: true })
addEventListener('keydown', () => sfx.resume(), { once: true })

function toMenu() {
  shop().then(s => app.go(new Menu(app, s, !!career, onMenu)))
}
function onMenu(a: MenuAction) {
  movedOn = true
  if (a === 'continue') { if (career) shop().then(s => app.go(new Day(app, s, career!, toMenu))); else newGame(); return }
  if (a === 'new') { newGame(); return }
  if (a === 'character') { openCreator(career?.look ?? { ...DEFAULT_LOOK }, look => { if (look && career) { career.look = look; save(career) } toMenu() }); return }
  if (a === 'settings') { settings(); return }
  if (a === 'quit') { window.close() }
}
(window as unknown as { __menu: (a: MenuAction) => void }).__menu = (a: MenuAction) => onMenu(a)
function openCreator(look: typeof DEFAULT_LOOK, then: (l: typeof DEFAULT_LOOK | null) => void) {
  movedOn = true
  shop().then(() => app.go(new Creator(app, look, then)))
}
function dialog(title: string) {
  const ov = el('div', 'overlay', document.getElementById('ui')!)
  const p = el('div', 'panel', ov); const h = el('div', 'panel-h', p); h.innerHTML = `<span>${title}</span>`
  const x = el('button', 'panel-x', h); x.textContent = '×'; x.onclick = () => ov.remove()
  return { ov, body: el('div', 'panel-body', p) }
}
function newGame() {
  const { ov, body } = dialog('A new career')
  const f = el('label', 'field', body); f.textContent = 'Your name, for the shop door'
  const inp = el('input', '', f); inp.type = 'text'; inp.maxLength = 18; inp.value = career?.name ?? ''
  inp.placeholder = 'Your name'
  if (career) el('div', 'hyg-warn', body).textContent = 'This starts again from day one. Your old career will be gone.'
  const go = el('button', 'pill gold', body); go.textContent = 'Open the shop'
  go.onclick = () => {
    const name = inp.value.trim().slice(0, 18) || 'The Artist'
    ov.remove()
    // who you are first, then the shop
    openCreator(career?.look ?? { ...DEFAULT_LOOK }, look => {
      if (!look) { toMenu(); return }
      career = newCareer(name, look); save(career)
      sfx.doorBell()
      shop().then(s => app.go(new Day(app, s, career!, toMenu)))
    })
  }
  setTimeout(() => inp.focus(), 50)
}
function settings() {
  const { body } = dialog('Settings')
  for (const [k, label] of [['master', 'Volume'], ['music', 'Music'], ['sfx', 'Sounds'], ['amb', 'Rain and room']] as const) {
    const f = el('label', 'field', body); f.textContent = label
    const r = el('input', '', f); r.type = 'range'; r.min = '0'; r.max = '1'; r.step = '0.05'; r.value = String(sfx.volumes[k])
    r.oninput = () => { sfx.volumes[k] = Number(r.value); sfx.setVolumes() }
  }
  const f = el('label', 'field', body); f.textContent = 'Glow'
  const r = el('input', '', f); r.type = 'range'; r.min = '0'; r.max = '1.2'; r.step = '0.05'; r.value = String(app.bloom.strength); r.oninput = () => { app.bloom.strength = Number(r.value) }
}

boot().then(() => {
  if (q.has('view') || q.has('play') || q.has('lab')) return
  if (q.get('go') === 'creator') { shop().then(() => app.go(new Creator(app, { ...DEFAULT_LOOK }, () => {}))).then(() => { (window as unknown as { __ready: boolean }).__ready = true }); return }
  if (q.get('go') === 'menu') { toMenu(); shop().then(() => { (window as unknown as { __ready: boolean }).__ready = true }); return }
  app.go(new Intro(app, shop(), () => { if (!movedOn) toMenu() })).then(() => { (window as unknown as { __ready: boolean }).__ready = true })
})
