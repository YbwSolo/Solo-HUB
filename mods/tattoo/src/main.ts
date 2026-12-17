import './style.css'
import * as THREE from 'three'
import { App } from './engine/app'
import { loadShop } from './scenes/shop'
import { Ped, DEFAULT_LOOK } from './look/ped'
import { applyHair } from './look/hair'
import { applyClothes } from './look/clothes'
import { Session } from './scenes/session'
import { designById } from './game/designs'

const app = new App(document.getElementById('view') as HTMLCanvasElement)
;(window as unknown as { __tcs: unknown }).__tcs = { app, THREE }
const q = new URLSearchParams(location.search)

async function boot() {
  if (q.get('play') === 'session') {
    const shop = await loadShop(app.scene)
    const me = { ...DEFAULT_LOOK, hair: 'fade', beard: 'short', top: 'tee', topColour: '#121214' }
    const client = { name: 'Jas', look: { ...DEFAULT_LOOK, body: 'female' as const, skin: 0.2, hair: 'bun', beard: 'none', top: 'tank', topColour: '#c9c2b5', bottom: 'jeans', bottomColour: '#2d3d5c' }, design: designById(q.get('design') || 'heart'), price: 60, carrier: false, chat: ['First tattoo. Be gentle, yeah?', 'Is it meant to sting like that?', 'My mum is going to lose it.', 'That actually looks sick.'] }
    const s = new Session(app, shop, me, client, { machine: 'starter', needleFresh: false, stationClean: true, lastCarrier: false, upgrades: [] }, r => console.log('LOG result ' + JSON.stringify({ ...r, photo: 0 })))
    await app.go(s)
    ;(window as unknown as { __ready: boolean; __s: unknown }).__ready = true
    ;(window as unknown as { __s: unknown }).__s = s
    return
  }
  if (q.get('view') === 'ped') {
    const look = { ...DEFAULT_LOOK, body: (q.get('body') || 'male') as 'male', hair: q.get('hair') || 'short', beard: q.get('beard') || 'short', face: JSON.parse(q.get('face') || '{}') }
    const ped = await new Ped(look).load(); app.scene.add(ped.root); applyHair(ped); applyClothes(ped)
    app.scene.add(new THREE.HemisphereLight(0xffffff, 0x333333, 1.2)); const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(1, 2, 3); app.scene.add(d)
    app.scene.background = new THREE.Color(0x30333a)
    ped.root.updateMatrixWorld(true)
    const hb = ped.bone('Head'); const hp = hb.getWorldPosition(new THREE.Vector3())
    const box = new THREE.Box3().setFromObject(ped.mesh)
    console.log('LOG head ' + hp.toArray().map(v=>v.toFixed(2)) + ' box ' + box.min.toArray().map(v=>v.toFixed(2)) + ' / ' + box.max.toArray().map(v=>v.toFixed(2)) + ' front ' + ped.head.front + ' headsize ' + ped.head.size.toArray().map(v=>v.toFixed(3)) + ' verts ' + ped.head.verts.length + ' nose ' + ped.head.nose.toFixed(3))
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
boot()
