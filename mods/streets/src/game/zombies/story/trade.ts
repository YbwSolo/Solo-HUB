import * as THREE from 'three'
import { PartnerAvatar, type PlayerState } from '../coop'
import { poseArms } from './goons'
import { DOWN, PHONE, dice, lookOf } from './people'
import { COOK, COOKED, LOCKUP, STRAINS, TRADE, TRADE_SPOTS, act, cookQuality, emptyLoad, loadTrade, nameLevel, newCook, newTrade, nextPotCost, salePrice, saveOf, stepCook, stepTrade,
  type Cook, type TradeAction, type TradeEvents, type TradeResult, type TradeState } from './trade-rules'

/**
 * The Roads, drawn and played (ThaStreetsOfLondon, our own; the rules are trade-rules.ts). The lock-up's pots,
 * bench, stash and supplies board; the people round the estate who are asking; and what is the trade's own on
 * the screen: the crew's cash, what is on you, what is in the stash.
 *
 * Nothing here is solid: the garage it stands in already is, and the walking graph does not see any of it.
 * The host (or a lone player) owns the state and keeps it between games; a guest's copy follows the host's.
 */
export type TradeTarget = { object: THREE.Object3D; point: THREE.Vector3; label: string; action: TradeAction; /** Not something the host does: this player starts at the stove. */ cook?: true }
export type TradeHost = {
  runs(): boolean
  me(): number
  origin: { x: number; z: number }
  floor(x: number, z: number): THREE.Vector3 | null
  random(): number
}

const SAVE_KEY = 'streets-trade'
const flat = (colour: number, more: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color: colour, toneMapped: false, ...more })
const MATERIALS = {
  pot: flat(0x3a2f2a), soil: flat(0x1c1612), leaf: flat(0x3fa34a), leafRipe: flat(0x6fd05a), lamp: flat(0xd070ff), wood: flat(0x7a5a38), bag: flat(0xd9d5c8),
  crate: flat(0x4a4f3a), board: flat(0x23262c), card: flat(0xe8e2cf), wet: flat(0x4a90d9), cord: flat(0x15161a),
}
const INK = new THREE.LineBasicMaterial({ color: 0x0c0c0e, toneMapped: false })

/** A card's writing: drawn when the game starts, when the menu's lettering is certainly there. */
function writing(lines: string[], width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 256; canvas.height = Math.round(256 * height / width)
  const context = canvas.getContext('2d')
  if (context) {
    context.fillStyle = '#e8e2cf'; context.fillRect(0, 0, canvas.width, canvas.height)
    context.fillStyle = '#c8141e'; context.fillRect(0, 0, canvas.width, 14)
    context.fillStyle = '#15161a'; context.textAlign = 'center'; context.textBaseline = 'middle'
    lines.forEach((line, i) => {
      context.font = `${i === 0 ? 800 : 600} ${i === 0 ? 46 : 30}px Poppins, system-ui, sans-serif`
      context.fillText(line, canvas.width / 2, canvas.height * (0.34 + i * 0.24), canvas.width - 20)
    })
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}
type PotView = { root: THREE.Group; plant: THREE.Group; soil: THREE.Mesh; drop: THREE.Mesh }
type Person = { avatar: PartnerAvatar; state: PlayerState; at: THREE.Vector3; look: number }

export class Trade {
  active = false
  state: TradeState = newTrade()
  readonly root = new THREE.Group()
  readonly hud = document.createElement('div')
  private pots: PotView[] = []
  private bench!: THREE.Group
  private loosePile!: THREE.Mesh
  private stash!: THREE.Group
  private stashBags: THREE.Mesh[] = []
  private board!: THREE.Group
  private cards: THREE.Mesh[] = []
  private people = new Map<number, Person>()
  private saveIn = 0
  private clock = 0
  private shown = ''
  private shownCards = ''
  private stove!: THREE.Group
  private flame!: THREE.Mesh
  /** This player at the stove (their own screen's business until the batch is done), and the batch just finished, for the game to hand to the host. */
  cooking: Cook | null = null
  cooked: number | null = null
  readonly cookHud = document.createElement('div')

  constructor(private scene: THREE.Scene, private host: TradeHost, parent: HTMLElement) {
    this.root.name = 'The lock-up'
    this.root.userData.noCollision = true
    this.root.visible = false
    scene.add(this.root)
    this.hud.className = 'trade-hud'
    this.hud.hidden = true
    parent.append(this.hud)
    this.cookHud.className = 'cook-game'
    this.cookHud.hidden = true
    this.cookHud.innerHTML = '<b></b><div class="cook-bar"><i class="cook-band"></i><i class="cook-needle"></i></div><small>Hold F to bring the needle up. Keep it in the band.</small>'
    parent.append(this.cookHud)
    this.build()
  }

  private at(x: number, z: number, y = 0) { return new THREE.Vector3(this.host.origin.x + x, y, this.host.origin.z + z) }
  private part<T extends THREE.Object3D>(object: T, parent: THREE.Object3D = this.root) { object.userData.noCollision = true; parent.add(object); return object }
  private mesh(geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number], parent: THREE.Object3D) {
    const mesh = this.part(new THREE.Mesh(geometry, material), parent)
    mesh.position.set(...position)
    // Its drawn edge, like everything else in this world.
    if (!(geometry instanceof THREE.SphereGeometry)) this.part(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 28), INK), mesh)
    return mesh
  }

  /** Everything in the lock-up, built once: every pot the lock-up could ever hold (those not bought yet stay hidden). */
  private build() {
    for (let i = 0; i < TRADE.pots.most; i++) {
      const root = this.part(new THREE.Group())
      root.position.copy(this.at(LOCKUP.pots[0], LOCKUP.pots[1] + i * LOCKUP.potStep))
      root.name = `Pot ${i + 1}`
      this.mesh(new THREE.CylinderGeometry(0.3, 0.23, 0.42, 14), MATERIALS.pot, [0, 0.21, 0], root)
      const soil = this.mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.04, 14), MATERIALS.soil, [0, 0.41, 0], root)
      const plant = this.part(new THREE.Group(), root)
      plant.position.y = 0.43
      this.mesh(new THREE.CylinderGeometry(0.018, 0.026, 1, 6), MATERIALS.leaf, [0, 0.5, 0], plant)
      for (let k = 0; k < 7; k++) {
        const leaf = this.mesh(new THREE.ConeGeometry(0.16 - k * 0.012, 0.3, 5), MATERIALS.leaf, [Math.sin(k * 2.4) * 0.1, 0.22 + k * 0.12, Math.cos(k * 2.4) * 0.1], plant)
        leaf.rotation.set(Math.cos(k * 2.4) * 0.5, 0, -Math.sin(k * 2.4) * 0.5)
      }
      const drop = this.mesh(new THREE.SphereGeometry(0.07, 8, 6), MATERIALS.wet, [0, 0.62, 0], root)
      // The light over it.
      this.mesh(new THREE.BoxGeometry(0.44, 0.05, 0.7), MATERIALS.lamp, [0, 1.9, 0], root)
      this.mesh(new THREE.BoxGeometry(0.5, 0.06, 0.76), MATERIALS.board, [0, 1.955, 0], root)
      for (const z of [-0.28, 0.28]) this.mesh(new THREE.BoxGeometry(0.012, 0.42, 0.012), MATERIALS.cord, [0, 2.19, z], root)
      this.pots.push({ root, plant, soil, drop })
    }
    this.bench = this.part(new THREE.Group())
    this.bench.position.copy(this.at(LOCKUP.bench[0], LOCKUP.bench[1]))
    this.bench.name = 'Packing bench'
    this.mesh(new THREE.BoxGeometry(1.9, 0.08, 0.7), MATERIALS.wood, [0, 0.92, 0], this.bench)
    for (const x of [-0.85, 0.85]) for (const z of [-0.28, 0.28]) this.mesh(new THREE.BoxGeometry(0.07, 0.9, 0.07), MATERIALS.wood, [x, 0.45, z], this.bench)
    this.loosePile = this.mesh(new THREE.SphereGeometry(0.2, 10, 6), MATERIALS.leafRipe, [-0.5, 0.98, 0], this.bench)
    this.loosePile.scale.y = 0.45
    this.mesh(new THREE.BoxGeometry(0.3, 0.04, 0.24), MATERIALS.board, [0.45, 0.98, 0.05], this.bench)
    this.stash = this.part(new THREE.Group())
    this.stash.position.copy(this.at(LOCKUP.stash[0], LOCKUP.stash[1]))
    this.stash.name = 'Stash'
    this.mesh(new THREE.BoxGeometry(0.9, 0.5, 0.6), MATERIALS.crate, [0, 0.25, 0], this.stash)
    for (let i = 0; i < 8; i++) this.stashBags.push(this.mesh(new THREE.BoxGeometry(0.16, 0.08, 0.12), MATERIALS.bag, [-0.3 + (i % 4) * 0.2, 0.55 + Math.floor(i / 4) * 0.09, i % 2 ? 0.08 : -0.08], this.stash))
    this.board = this.part(new THREE.Group())
    this.board.position.copy(this.at(LOCKUP.phone[0], LOCKUP.phone[1], 1.75))
    this.board.name = 'Supplies'
    this.mesh(new THREE.BoxGeometry(2.6, 0.8, 0.04), MATERIALS.board, [0, 0, 0.24], this.board)
    for (let i = 0; i < 5; i++) this.cards.push(this.mesh(new THREE.BoxGeometry(0.4, 0.5, 0.02), flat(0xffffff), [-1 + i * 0.5, 0, 0.2], this.board))
    // The stove, once it is bought: a cooker, a pan, and a flame while it is hot.
    this.stove = this.part(new THREE.Group())
    this.stove.position.copy(this.at(LOCKUP.stove[0], LOCKUP.stove[1]))
    this.stove.name = 'Stove'
    this.mesh(new THREE.BoxGeometry(0.75, 0.85, 0.6), MATERIALS.board, [0, 0.425, 0], this.stove)
    this.mesh(new THREE.BoxGeometry(0.7, 0.03, 0.55), MATERIALS.cord, [0, 0.87, 0], this.stove)
    this.mesh(new THREE.CylinderGeometry(0.19, 0.16, 0.2, 14), flat(0x8a8f98), [0, 0.99, -0.02], this.stove)
    this.mesh(new THREE.BoxGeometry(0.28, 0.03, 0.04), MATERIALS.cord, [0.3, 1.02, -0.02], this.stove)
    this.flame = this.mesh(new THREE.CylinderGeometry(0.2, 0.14, 0.03, 12), flat(0x4aa0ff), [0, 0.885, -0.02], this.stove)
  }

  /** A new game on the roads. The host picks up where the crew left off; a guest waits to be told. */
  begin() {
    this.active = true
    this.root.visible = true
    this.hud.hidden = false
    this.clock = 0
    if (this.host.runs()) {
      let raw: unknown = null
      try { raw = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') } catch { /* a fresh start */ }
      this.state = loadTrade(raw)
    } else this.state = newTrade()
    this.shownCards = ''
    this.draw(0)
  }

  end() {
    if (this.active && this.host.runs()) this.save()
    this.active = false
    this.root.visible = false
    this.hud.hidden = true
    this.cooking = null; this.cooked = null; this.cookHud.hidden = true
    for (const person of this.people.values()) person.avatar.dispose()
    this.people.clear()
  }

  /** Written down now (the host's): after anything a player does, and every few seconds for the pots' clocks. */
  keep() { if (this.active && this.host.runs()) this.save() }
  private save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(saveOf(this.state))) } catch { /* for this game only */ } }

  /** One thing a player does (on the host). */
  apply(player: number, action: TradeAction): TradeResult {
    const result = act(this.state, player, action)
    if (result.ok) this.save()
    return result
  }

  /** On a guest: the host's word. */
  follow(state: TradeState) {
    if (!this.active || this.host.runs() || !state || !Array.isArray(state.pots)) return
    this.state = state
  }

  /** F at the stove: this player starts a batch (if the crew can pay for one and the stove is cool). */
  startCook() {
    const state = this.state
    if (!this.active || this.cooking || !state.stove) return { ok: false, say: 'There is no stove.' }
    if (state.stoveLeft > 0) return { ok: false, say: `The stove is cooling: ${Math.ceil(state.stoveLeft)}s.` }
    if (state.cash < TRADE.stove.batch) return { ok: false, say: `A batch is £${TRADE.stove.batch}. You have £${state.cash}.` }
    this.cooking = newCook()
    this.cookHud.hidden = false
    return { ok: true, say: 'Hold F to bring the needle up. Keep it in the band.' }
  }

  /** The stove's game on this player's screen: `held` is F, `feet` where they stand (walk off and the batch is lost). */
  private cook(dt: number, held: boolean, feet: THREE.Vector3) {
    const cook = this.cooking
    if (!cook) return
    const away = Math.hypot(feet.x - this.stove.position.x, feet.z - this.stove.position.z) > 3.2
    const done = !away && stepCook(cook, held, dt)
    if (away || done) {
      this.cooking = null
      this.cookHud.hidden = true
      if (done) this.cooked = cookQuality(cook)
      return
    }
    const band = this.cookHud.querySelector<HTMLElement>('.cook-band')!, needle = this.cookHud.querySelector<HTMLElement>('.cook-needle')!
    band.style.left = `${(cook.centre - COOK.band / 2) * 100}%`; band.style.width = `${COOK.band * 100}%`
    needle.style.left = `${cook.needle * 100}%`
    needle.dataset.good = Math.abs(cook.needle - cook.centre) <= COOK.band / 2 ? '1' : '0'
    this.cookHud.querySelector('b')!.textContent = `${COOKED} · ${Math.ceil(cook.left)}s`
  }

  /** Every frame. On the host time passes; everywhere the lock-up and the people are drawn as they stand. */
  update(dt: number, held = false, feet?: THREE.Vector3): TradeEvents | null {
    if (!this.active) return null
    this.clock += dt
    if (feet) this.cook(dt, held, feet)
    let events: TradeEvents | null = null
    if (this.host.runs()) {
      events = stepTrade(this.state, dt, TRADE_SPOTS.length, this.host.random)
      if ((this.saveIn -= dt) <= 0 || events.ready) { this.saveIn = 5; this.save() }
    }
    this.draw(dt)
    return events
  }

  private draw(dt: number) {
    const state = this.state
    this.pots.forEach((view, i) => {
      const pot = state.pots[i]
      view.root.visible = !!pot
      if (!pot) return
      const strain = STRAINS[pot.strain] ?? STRAINS[0]
      const grown = pot.stage === 'ready' ? 1 : pot.stage === 'growing' ? 1 - pot.left / strain.grow : pot.stage === 'dry' ? 0.04 : 0
      view.plant.visible = pot.stage !== 'empty'
      // A taller plant for a better strain; it sways a little, and stands proud when it is ready.
      view.plant.scale.setScalar((0.12 + 0.88 * grown) * (0.85 + pot.strain * 0.14))
      view.plant.rotation.z = Math.sin(this.clock * 1.3 + i) * 0.03
      view.plant.traverse(part => { const mesh = part as THREE.Mesh; if (mesh.isMesh) mesh.material = pot.stage === 'ready' ? MATERIALS.leafRipe : MATERIALS.leaf })
      view.drop.visible = pot.stage === 'dry'
      view.drop.position.y = 0.62 + Math.sin(this.clock * 4 + i) * 0.04
    })
    this.stove.visible = !!state.stove
    this.flame.visible = !!this.cooking || state.stoveLeft > TRADE.stove.rest - 6
    this.loosePile.visible = state.loose.bags > 0
    this.loosePile.scale.set(0.6 + Math.min(1.4, state.loose.bags / 10), 0.45, 0.6 + Math.min(1.2, state.loose.bags / 12))
    this.stashBags.forEach((bag, i) => { bag.visible = i < Math.min(8, Math.ceil(state.stash.bags / 3)) })
    // The people who are asking: there while the state says so, gone when it does not.
    for (const [spot, person] of this.people) if (!state.customers.some(c => c.spot === spot && c.look === person.look)) { person.avatar.dispose(); this.people.delete(spot) }
    for (const customer of state.customers) {
      let person = this.people.get(customer.spot)
      if (!person) {
        const [x, z] = TRADE_SPOTS[customer.spot] ?? TRADE_SPOTS[0]
        const at = this.host.floor(this.host.origin.x + x, this.host.origin.z + z) ?? this.at(x, z)
        const avatar = new PartnerAvatar(this.scene, 0x8a8f98)
        const facing = Math.atan2(this.host.origin.x - at.x, this.host.origin.z - at.z) + (dice(customer.look)() - 0.5) * 1.6
        const body: PlayerState = { id: 1, p: [at.x, at.y, at.z], yaw: facing + Math.PI, pitch: 0, w: null, mv: 0, dn: 0, pts: 0, kills: 0, name: '', ch: lookOf(customer.look) }
        person = { avatar, state: body, at, look: customer.look }
        this.people.set(customer.spot, person)
        void avatar.load().catch(() => {})
      }
      person.avatar.update(dt, person.state)
      const actor = person.avatar.actor
      if (!actor) continue
      actor.gun.visible = false
      actor.root.updateMatrixWorld(true)
      // Hands by their sides, shifting from foot to foot; some of them on the phone.
      const sway = Math.sin(this.clock * 1.1 + customer.look) * 0.03
      poseArms(actor.rig.bones as Record<string, THREE.Object3D>, person.state.yaw + Math.PI, customer.look % 3 === 0 ? PHONE : DOWN, sway)
    }
    // The supplies board says what each card sells.
    const next = STRAINS[state.unlocked + 1], cards = [
      ['POTS', state.pots.length >= TRADE.pots.most ? 'Full' : `£${nextPotCost(state.pots.length)}`, `${state.pots.length} of ${TRADE.pots.most}`],
      next ? ['STRAIN', next.name, `£${next.unlock}`] : ['STRAIN', 'All yours', ''],
      ['PLANTING', STRAINS[state.planting].name, `£${STRAINS[state.planting].seed} a pot`],
      state.stove ? ['STOVE', 'In', `£${TRADE.stove.batch} a batch`] : ['STOVE', COOKED, `£${TRADE.stove.cost}`],
      state.runner ? ['RUNNER', 'On', `keeps ${Math.round(TRADE.runner.cut * 100)}%`] : ['RUNNER', 'Sells for you', `£${TRADE.runner.cost}`],
    ]
    const cardText = JSON.stringify(cards)
    if (cardText !== this.shownCards) {
      this.shownCards = cardText
      this.cards.forEach((card, i) => {
        const material = card.material as THREE.MeshBasicMaterial
        material.map?.dispose()
        material.map = writing(cards[i], 0.4, 0.5)
        material.needsUpdate = true
      })
    }
    const mine = state.carry[this.host.me()] ?? emptyLoad()
    const text = `£${state.cash}|${mine.bags}|${state.stash.bags}|${state.loose.bags}|${nameLevel(state.sales)}|${Math.round(state.heat / 5)}|${state.police}|${state.runner}`
    if (text !== this.shown) {
      this.shown = text
      const row = (label: string, value: string) => { const span = document.createElement('span'); span.append(Object.assign(document.createElement('small'), { textContent: label }), Object.assign(document.createElement('b'), { textContent: value })); return span }
      this.hud.replaceChildren(Object.assign(document.createElement('strong'), { textContent: `£${state.cash}` }), row('On you', `${mine.bags}/${TRADE.carry}`), row('Stash', String(state.stash.bags)),
        ...(state.loose.bags ? [row('To pack', String(state.loose.bags))] : []), row('Name', `Level ${nameLevel(state.sales)}`),
        ...(state.heat >= 5 || state.police > 0 ? [row(state.police > 0 ? 'Police' : 'Heat', state.police > 0 ? 'ABOUT' : `${Math.round(state.heat / 5) * 5}%`)] : []))
      this.hud.dataset.hot = state.police > 0 ? '2' : state.heat >= TRADE.heat.call * 0.75 ? '1' : '0'
    }
  }

  /** What can be done with F from where the player stands: each thing, where it is, and what it says. */
  targets(): TradeTarget[] {
    if (!this.active) return []
    const state = this.state, out: TradeTarget[] = [], planting = STRAINS[state.planting]
    const mine = state.carry[this.host.me()] ?? emptyLoad()
    this.pots.forEach((view, i) => {
      const pot = state.pots[i]
      if (!pot) return
      const strain = STRAINS[pot.strain] ?? STRAINS[0], point = view.root.position.clone().setY(view.root.position.y + 0.7)
      if (pot.stage === 'empty') out.push({ object: view.root, point, label: `Plant ${planting.name} · £${planting.seed}`, action: { a: 'plant', i } })
      else if (pot.stage === 'dry') out.push({ object: view.root, point, label: 'Water it', action: { a: 'water', i } })
      else if (pot.stage === 'ready') out.push({ object: view.root, point, label: `Cut it down · ${strain.bags} bags of ${strain.name}`, action: { a: 'harvest', i } })
      else out.push({ object: view.root, point, label: `${strain.name} · ${Math.ceil(pot.left)}s to go`, action: { a: 'water', i } })
    })
    out.push({ object: this.bench, point: this.bench.position.clone().setY(1.05), label: state.loose.bags ? `Pack ${Math.min(TRADE.pack, state.loose.bags)} bags` : 'Packing bench · nothing to pack', action: { a: 'pack' } })
    const room = TRADE.carry - mine.bags
    out.push({ object: this.stash, point: this.stash.position.clone().setY(0.6), action: state.stash.bags > 0 && room > 0 ? { a: 'take' } : { a: 'drop' },
      label: state.stash.bags > 0 && room > 0 ? `Take ${Math.min(room, state.stash.bags)} from the stash` : mine.bags ? `Put your ${mine.bags} back in the stash` : 'Stash · empty' })
    const next = STRAINS[state.unlocked + 1], potCost = nextPotCost(state.pots.length)
    const offers: [string, TradeAction][] = [
      [state.pots.length >= TRADE.pots.most ? 'Pots · the lock-up is full' : `Another pot · £${potCost}`, { a: 'pot' }],
      [next ? `${next.name} · £${next.unlock} (£${next.price} a bag)` : 'Every strain is yours', { a: 'unlock' }],
      [state.unlocked > 0 ? `Planting ${planting.name} · change` : `Planting ${planting.name}`, { a: 'strain' }],
      [state.stove ? 'The stove is in' : `A stove, for ${COOKED} · £${TRADE.stove.cost}`, { a: 'stove' }],
      [state.runner ? `Your runner is on (he keeps ${Math.round(TRADE.runner.cut * 100)}%)` : `Take on a runner · £${TRADE.runner.cost}`, { a: 'runner' }],
    ]
    if (state.stove) out.push({ object: this.stove, point: this.stove.position.clone().setY(1.05), action: { a: 'cook', q: 0 }, cook: true,
      label: this.cooking ? 'Cooking' : state.stoveLeft > 0 ? `The stove is cooling · ${Math.ceil(state.stoveLeft)}s` : `Cook a batch of ${COOKED} · £${TRADE.stove.batch}` })
    offers.forEach(([label, action], i) => out.push({ object: this.cards[i], point: this.cards[i].getWorldPosition(new THREE.Vector3()), label, action }))
    for (const customer of state.customers) {
      const person = this.people.get(customer.spot)
      if (!person?.avatar.actor) continue
      const price = salePrice(mine, customer.want, state.sales, customer.spot)
      out.push({ object: person.avatar.actor.root, point: person.at.clone().setY(person.at.y + 1.3), action: { a: 'sell', i: customer.spot },
        label: mine.bags >= customer.want ? `Sell ${customer.want} · £${price}` : `Wants ${customer.want} · you have ${mine.bags} on you` })
    }
    return out
  }

  /** What to do next, and where, for the guide: the most useful thing first. */
  guide(feet: THREE.Vector3): { id: string; tone: 'ink' | 'red' | 'green' | 'dim'; text: string; label: string; point: THREE.Vector3 | null }[] {
    if (!this.active) return []
    const state = this.state, mine = state.carry[this.host.me()] ?? emptyLoad(), items: ReturnType<Trade['guide']> = []
    const pot = (stage: string) => { const i = state.pots.findIndex(p => p.stage === stage); return i < 0 ? null : this.pots[i].root.position.clone().setY(1.2) }
    const nearest = state.customers.map(c => ({ c, at: this.people.get(c.spot)?.at })).filter((x): x is { c: typeof state.customers[number]; at: THREE.Vector3 } => !!x.at)
      .sort((a, b) => a.at.distanceTo(feet) - b.at.distanceTo(feet))[0]
    if (state.police > 0) items.push({ id: 'main', tone: 'red', text: mine.bags ? 'Police about: stash what is on you, or lose them' : 'Police about: nothing on you, nothing to find', label: 'Police', point: mine.bags ? this.stash.position.clone().setY(1.2) : null })
    else if (state.raid > 0) items.push({ id: 'main', tone: 'red', text: `The Cinders want their cut: see them off (${state.raid} left)`, label: 'The Cinders', point: null })
    else if (nearest && mine.bags >= nearest.c.want) items.push({ id: 'main', tone: 'green', text: `Someone is asking: ${nearest.c.want} bag${nearest.c.want > 1 ? 's' : ''}`, label: `Wants ${nearest.c.want}`, point: nearest.at.clone().setY(nearest.at.y + 2.1) })
    else if (pot('ready')) items.push({ id: 'main', tone: 'green', text: 'A pot is ready: cut it down', label: 'Ready', point: pot('ready') })
    else if (state.loose.bags) items.push({ id: 'main', tone: 'ink', text: `Pack it at the bench (${state.loose.bags} to pack)`, label: 'Pack', point: this.bench.position.clone().setY(1.5) })
    else if (state.stash.bags && mine.bags < TRADE.carry && (nearest || mine.bags === 0)) items.push({ id: 'main', tone: 'ink', text: `Fill your pockets from the stash (${state.stash.bags} in it)`, label: 'Stash', point: this.stash.position.clone().setY(1.2) })
    else if (pot('dry')) items.push({ id: 'main', tone: 'ink', text: 'A pot wants water', label: 'Water', point: pot('dry') })
    else if (pot('empty') && state.cash >= STRAINS[state.planting].seed) items.push({ id: 'main', tone: 'ink', text: `Plant up: £${STRAINS[state.planting].seed} a pot`, label: 'Plant', point: pot('empty') })
    else if (nearest) items.push({ id: 'main', tone: 'dim', text: `Someone is asking for ${nearest.c.want}, and you have ${mine.bags} on you`, label: `Wants ${nearest.c.want}`, point: nearest.at.clone().setY(nearest.at.y + 2.1) })
    else items.push({ id: 'main', tone: 'dim', text: 'Wait for the pots, or for someone to ask', label: 'Lock-up', point: null })
    const growing = state.pots.filter(p => p.stage === 'growing')
    if (growing.length) items.push({ id: 'gate', tone: 'dim', text: `Growing: ${growing.length} pot${growing.length > 1 ? 's' : ''}, the next in ${Math.ceil(Math.min(...growing.map(p => p.left)))}s`, label: '', point: null })
    return items
  }

  dispose() { this.end(); this.root.removeFromParent(); this.hud.remove(); this.cookHud.remove() }
}
