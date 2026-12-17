import './style.css'
import * as THREE from 'three'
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
  if (q.has('view') || q.has('play')) return
  if (q.get('go') === 'creator') { shop().then(() => app.go(new Creator(app, { ...DEFAULT_LOOK }, () => {}))).then(() => { (window as unknown as { __ready: boolean }).__ready = true }); return }
  if (q.get('go') === 'menu') { toMenu(); shop().then(() => { (window as unknown as { __ready: boolean }).__ready = true }); return }
  app.go(new Intro(app, shop(), () => { if (!movedOn) toMenu() })).then(() => { (window as unknown as { __ready: boolean }).__ready = true })
})
