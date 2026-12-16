/** Checks for game/cases.ts: how many are earned, what a case may give, and how often each rarity comes. */
import { casesEarned, casesLeft, cleanBook, pick, rarityOf, RARITY, type Prize } from '../src/game/cases'

let fails = 0
const check = (ok: boolean, what: string) => { if (!ok) { fails++; console.log('FAIL', what) } }

check(casesEarned(0) === 1 && casesEarned(18) === 19, 'one to start, one a level')
check(casesLeft({ opened: 5, won: [] }, 3) === 0 && casesLeft({ opened: 2, won: [] }, 3) === 2, 'what is left to open')
check(rarityOf(1).key === 'common' && rarityOf(12).key === 'rare' && rarityOf(20).key === 'epic' && rarityOf(29).key === 'legendary', 'rarity by level')
check(pick([], 0.5, 0.5) === null, 'an empty pool gives nothing')
const pool: Prize[] = [1, 2, 3, 12, 13, 20, 29].map((level, i) => ({ kind: 'camo', key: `c${i}`, name: `C${i}`, level }))
const seen: Record<string, number> = {}
let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
for (let i = 0; i < 20000; i++) { const p = pick(pool, rnd(), rnd())!; check(pool.includes(p), 'gives only from the pool'); seen[rarityOf(p.level).key] = (seen[rarityOf(p.level).key] ?? 0) + 1 }
for (const r of RARITY) { const share = (seen[r.key] ?? 0) / 20000; check(Math.abs(share - r.weight / 100) < 0.02, `${r.name} comes about ${r.weight}% of the time (${(share * 100).toFixed(1)}%)`) }
// Only legendaries left: a case still gives one.
check(pick(pool.filter(p => p.level >= 24), 0.01, 0.5)?.level === 29, 'what is left is given, whatever its rarity')
check(cleanBook({ opened: -4, won: ['camo:x', 5] }).opened === 0 && cleanBook({ opened: 3, won: ['camo:x', 5] }).won.length === 1 && cleanBook('junk').opened === 0, 'the book is cleaned')

console.log(fails ? `case checks: ${fails} failed` : 'case checks: ok')
if (fails) process.exit(1)
