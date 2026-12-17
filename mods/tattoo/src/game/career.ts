import { FACE_SHAPES } from '../look/ped'
import { DEFAULT_LOOK, type Look } from '../look/ped'
import { designsFor, levelOf, price, clientsPerDay, CARRIER_CHANCE, SUIT_DELAY_DAYS, suitCost, MACHINES, UPGRADES, type Suit } from './rules'
import type { Client } from '../scenes/session'
import type { Design } from './designs'

const KEY = 'tcs-career'

export type Career = {
  name: string
  look: Look
  day: number
  money: number
  rep: number
  machine: string
  owned: string[]          // machines owned
  upgrades: string[]
  needleFresh: boolean
  stationClean: boolean
  lastCarrier: boolean
  suits: Suit[]
  letters: { day: number; title: string; body: string; read: boolean }[]
  gallery: { day: number; design: string; stars: number; client: string; img: string }[]
  queue: Client[]
  servedToday: number
  pieces: number
}

export function newCareer(name: string, look: Look): Career {
  return { name, look, day: 1, money: 150, rep: 0, machine: 'starter', owned: ['starter'], upgrades: [], needleFresh: true, stationClean: true, lastCarrier: false, suits: [], letters: [{ day: 1, title: 'Keys to the shop', body: `The lease is yours. Small shop, good light, rent's due Fridays. Look after the place and it'll look after you. — the landlord`, read: false }], gallery: [], queue: [], servedToday: 0, pieces: 0 }
}
export function load(): Career | null {
  try { const s = localStorage.getItem(KEY); return s ? JSON.parse(s) : null } catch { return null }
}
export function save(c: Career) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...c, gallery: c.gallery.slice(-24) })) } catch { /* a full disk: keep playing */ }
}
export function wipe() { try { localStorage.removeItem(KEY) } catch { /* nothing */ } }

// --- the people who walk in ---
const FIRST = ['Jas', 'Mo', 'Kezia', 'Ty', 'Priya', 'Dev', 'Lena', 'Rico', 'Nia', 'Ollie', 'Saff', 'Kai', 'Amara', 'Finn', 'Yas', 'Remi', 'Zola', 'Theo', 'Imani', 'Bex', 'Cal', 'Tasha', 'Luca', 'Mei', 'Sol', 'Rhi', 'Ezra', 'Noor', 'Dex', 'Ava']
const CHAT = [
  ['First tattoo. Be gentle, yeah?', 'Is it meant to sting like that?', 'My mum is going to lose it.', 'That actually looks sick.'],
  ['Getting this for my nan.', 'She always drew these on my hand when I was little.', 'You good if I put music on?', 'Honestly the buzz is quite relaxing.'],
  ['Matching one with my best mate next week.', 'He bottled it last time, ha.', 'You been doing this long?', 'Clean lines, I like that.'],
  ['Long shift, this is my treat.', 'Does it hurt more on the bone?', 'Take your time, honestly.', "I'm not even feeling it now."],
  ['Saw your stuff online.', 'The shop smells like a hospital, in a good way.', 'Can I get a photo after?', 'You have steady hands.'],
  ["Third one this year, I'm hooked.", "Don't tell me when you start the shading.", 'Mind if I close my eyes?', 'That colour is mad.'],
]
const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const pickOf = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]
const HAIRS_M = ['short02', 'fade', 'buzz', 'short04', 'short01', 'short03', 'afro01', 'none', 'braid01']
const HAIRS_F = ['ponytail01', 'long01', 'braid01', 'bob01', 'bob02', 'afro01', 'short01']
const COLOURS = ['#1c1c22', '#e8e4dc', '#7a2430', '#2f4d3a', '#22324f', '#5b4a3a', '#c9c2b5', '#3a3a40', '#d6a04a', '#6b3f8f']

export function makeClient(level: number, extraWalkIns = false): Client {
  const body = Math.random() < 0.5 ? 'male' : 'female'
  const pool = designsFor(level)
  // newer designs turn up more often as you grow
  const d: Design = Math.random() < 0.5 && pool.length > 2 ? pool[pool.length - 1 - Math.floor(Math.random() * Math.min(3, pool.length))] : pickOf(pool)
  const look: Look = {
    ...DEFAULT_LOOK, body, skin: Math.random(), face: randomFace(),
    hair: body === 'male' ? pickOf(HAIRS_M) : pickOf(HAIRS_F), hairColour: pickOf(['#1a1410', '#3b2a1e', '#6b4a2a', '#b08a5a', '#d9c08a', '#111']),
    brows: `eyebrow${String(1 + Math.floor(Math.random() * 12)).padStart(3, '0')}`, beard: body === 'male' ? pickOf(['none', 'stubble', 'heavy', 'short', 'goatee', 'full', 'moustache', 'chin']) : 'none', beardColour: '#1a1410',
    top: pickOf(['tee', 'tank', 'long', 'hoodie']), topColour: pickOf(COLOURS), bottom: pickOf(['joggers', 'jeans', 'shorts', 'cargo']), bottomColour: pickOf(COLOURS),
    // a fitted outfit, dyed now and then, and shoes to go with it
    outfit: pickOf(body === 'male' ? ['tee', 'bluetee', 'longtee', 'denim', 'stripes', 'jacket', 'dungarees', 'tee', 'bluetee'] : ['casualf1', 'casualf2', 'sport', 'dress', 'tee', 'casualf1']),
    outfitTint: Math.random() < 0.55 ? '#ffffff' : pickOf(['#3a3f4a', '#8c2b2b', '#2d4d36', '#c9b28c', '#d9a1b6', '#3a4a7a', '#1d1d22']),
    shoes: pickOf(['shoes01', 'shoes02', 'shoes04', 'shoes05', 'shoes06']), shoesColour: '#ffffff',
    height: rnd(0.95, 1.05),
  }
  void extraWalkIns
  return { name: pickOf(FIRST), look, design: d, price: price(d, level), carrier: Math.random() < CARRIER_CHANCE, chat: pickOf(CHAT) }
}
function randomFace() {
  const f: Record<string, number> = {}
  // every face different: each of MakeHuman's controls nudged a little, a few of them more
  for (const [k] of FACE_SHAPES) { const r = Math.random(); if (r < 0.75) f[k] = rnd(-0.35, 0.35) * (r < 0.15 ? 2.2 : 1) }
  return f
}

export function startDay(c: Career) {
  c.servedToday = 0
  const n = clientsPerDay(levelOf(c.rep), c.upgrades.includes('neon'))
  c.queue = Array.from({ length: n }, () => makeClient(levelOf(c.rep)))
  // letters: lawsuits come due
  for (const s of c.suits) if (s.dueDay === c.day) {
    c.money -= s.cost; c.rep = Math.max(0, c.rep - 8)
    c.letters.push({ day: c.day, title: 'Claim settled against you', body: `${s.client} caught an infection after their tattoo and took you to court. The settlement, £${s.cost}, has come out of the shop account. Clean needles. Every client. Every time.`, read: false })
  }
  c.suits = c.suits.filter(s => s.dueDay > c.day)
}
export function endDay(c: Career) {
  const rent = 40 + 10 * c.upgrades.length
  c.money -= rent
  c.day++
  save(c)
  return { rent }
}
// After a session: the infection, if any, starts its slow walk to your door.
export function recordInfection(c: Career, client: string) {
  c.suits.push({ client, dueDay: c.day + SUIT_DELAY_DAYS, cost: suitCost(levelOf(c.rep)) })
  c.letters.push({ day: c.day + 1, title: 'A worried message', body: `${client} messaged: "My tattoo's gone really red and I've got a fever. Did you use a new needle?"`, read: false })
}
export function buyMachine(c: Career, id: string) {
  const m = MACHINES.find(x => x.id === id); if (!m || c.owned.includes(id) || c.money < m.price) return false
  c.money -= m.price; c.owned.push(id); c.machine = id; save(c); return true
}
export function buyUpgrade(c: Career, id: string) {
  const u = UPGRADES.find(x => x.id === id); if (!u || c.upgrades.includes(id) || c.money < u.price || levelOf(c.rep) < u.level) return false
  c.money -= u.price; c.upgrades.push(id); c.rep += u.rep; save(c); return true
}
