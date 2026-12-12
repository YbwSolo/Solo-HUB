import { CANAL_PLACES } from '../canal'
import type { GoonKind } from './rules'

/**
 * Side jobs: the people in the shops ask the crew for help. Every one of them is made up, and so is every place.
 * A `clear` job puts some of the other side somewhere (Dead End metres, like RAID_FROM) to be dropped; a `run` is
 * getting to a room (by its title, interiors.ts ROOM_AREAS) before the time is up. Done, a job pays and the crew's
 * name grows (as if it had made that many sales), so jobs move the chapters on too. Each is done once.
 */
export type JobBase = { id: string; giver: string; who: string; ask: string; thanks: string; pay: number; name: number }
export type Job = JobBase & ({ kind: 'clear'; where: string; at: readonly [number, number]; goons: readonly GoonKind[] } | { kind: 'run'; to: string; seconds: number })

export const JOBS: readonly Job[] = [
  { id: 'shop-alley', giver: 'NEWS & TOBACCO', who: 'Sunny', kind: 'clear', where: 'The alley behind the shop', at: [-30, -25], goons: ['younger', 'younger'],
    ask: 'Kids keep robbing the van out the back. They are in the alley now, I can see them on the camera.', thanks: 'They will not be back in a hurry. Here, for your trouble.', pay: 50, name: 2 },
  { id: 'fry-run', giver: 'LUCKY FRY', who: 'Mo', kind: 'run', to: 'SNOOKER HALL', seconds: 60,
    ask: 'Order for the snooker hall. Wings, hot. If they are cold they will not pay, and if they do not pay, you do not.', thanks: 'Still hot. Good lad.', pay: 30, name: 1 },
  { id: 'phone-drop', giver: 'PHONE FIX', who: 'Jay', kind: 'run', to: 'NUMBER 14', seconds: 70,
    ask: 'Lady left her phone in for a new screen. Run it back to her: number 14, Wexley House, on Dead End.', thanks: 'She says you are a star. I say here is your money.', pay: 35, name: 1 },
  { id: 'caff-dine', giver: 'THE CAFF', who: 'Maureen', kind: 'clear', where: 'Outside the bookies', at: [198.6, -6], goons: ['younger', 'younger', 'younger'],
    ask: 'Three lads ate in here all night and walked out without paying. Laughing. They are stood outside the bookies now.', thanks: 'That will learn them. Take this, and your tea is on me next time.', pay: 60, name: 2 },
  { id: 'barber-parcel', giver: 'FRESH TRIM BARBERS', who: 'Dee', kind: 'run', to: 'LAUNDERETTE', seconds: 25,
    ask: 'Take this round to the launderette. Do not open it, do not stop, do not be long.', thanks: 'Sorted. Dee says thanks.', pay: 40, name: 1 },
  { id: 'snooker-debt', giver: 'SNOOKER HALL', who: 'Tel', kind: 'clear', where: 'Under the arches', at: CANAL_PLACES.arches, goons: ['bat', 'younger', 'younger'],
    ask: 'Fella owes me two hundred from last month. Hangs about under the arches with his mates. Go and get it back.', thanks: 'Every penny. You can play on my table any time.', pay: 90, name: 3 },
  { id: 'pub-wharf', giver: 'THE LOCK KEEPER', who: 'Bev', kind: 'clear', where: 'On the wharf', at: CANAL_PLACES.wharf, goons: ['younger', 'younger', 'younger', 'bat'],
    ask: 'Some of the Cinders came in last night and smashed my glasses. They drink on the wharf. Go and have a word.', thanks: 'Glasses are cheap. Respect is not. Thank you, love.', pay: 120, name: 3 },
]

/** The jobs a giver has: the first one not yet done. */
export function jobFor(giver: string, done: ReadonlySet<string>) { return JOBS.find(job => job.giver === giver && !done.has(job.id)) ?? null }

const SAVE_KEY = 'streets-jobs'
export function loadJobsDone(): Set<string> {
  try { const list = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '[]'); return new Set(Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : []) } catch { return new Set() }
}
export function saveJobsDone(done: ReadonlySet<string>) { try { localStorage.setItem(SAVE_KEY, JSON.stringify([...done])) } catch { /* for this game only */ } }
