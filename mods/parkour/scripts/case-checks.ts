/** Checks for game/cases.ts: how many are earned, what a case may give, and how often each rarity comes. */
import { CRATES, crateOf, inCrate, openCrate, casesEarned, casesLeft, cleanBook, open, pick, rarityOf, RARITY, type Prize } from '../src/game/cases'
import { BOOSTS, BOOST_SHARE, cleanBoosts, nextBoost } from '../src/game/boosts'

let fails = 0
const check = (ok: boolean, what: string) => { if (!ok) { fails++; console.log('FAIL', what) } }

check(casesEarned(0) === 1 && casesEarned(18) === 19, 'one to start, one a level')
{
  const p = { diamonds: 0, finished: 0, metres: 0, rifts: 0, takedowns: 0, wins: 0, legs: [], feats: ['clean-0', 'all-0', 'clean-1', 'clean-1', 'guards-2', 'all-3', 'clean-4'], challenges: 650, surf: { legs: [], rides: 17 }, tag: { rounds: 7 } }
  check(casesEarned(3, p) === 1 + 3 + 0 + 2 + 2 + 2 + 0, 'cases from feats (one per three, each once), challenges and surfing')
  check(casesLeft({ opened: 2, won: [] }, 3, p) === 8, 'what is left counts them all')
}
check(rarityOf(100).key === 'mythic' && rarityOf(29).key === 'legendary', 'the butterfly alone is mythic')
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

// Boosts: about BOOST_SHARE of cases, and every case once nothing else is left.
const boosts: Prize[] = BOOSTS.map(b => ({ kind: 'boost', key: b.key, name: b.name, level: b.level }))
let nb = 0; for (let i = 0; i < 20000; i++) if (open(pool, boosts, BOOST_SHARE, rnd(), rnd(), rnd())!.kind === 'boost') nb++
check(Math.abs(nb / 20000 - BOOST_SHARE) < 0.02, `a boost about ${BOOST_SHARE * 100}% of the time (${(nb / 200).toFixed(1)}%)`)
check(open([], boosts, BOOST_SHARE, 0.9, 0.5, 0.5)?.kind === 'boost', 'nothing left to earn: a boost')
{
  const sh: Prize = { kind: 'runner', key: 'shory', name: 'S Hory', level: 20, odds: 0.12 }
  let got = 0; for (let i = 0; i < 20000; i++) if (open([...pool, sh], boosts, BOOST_SHARE, rnd(), rnd(), rnd(), rnd()) === sh) got++
  check(got / 20000 > 0.12 && got / 20000 < 0.16, `S Hory about one case in seven while still to win (${(got / 200).toFixed(1)}%)`)
  check(rarityOf(20).key === 'epic', 'S Hory is Epic (purple)')
}
check(JSON.stringify(cleanBoosts({ rush: 2, perfect: '1', nope: 4, magnet: -3 })) === '{"rush":2,"perfect":1}', 'the boosts book is cleaned')
check(nextBoost({ rush: 1, reaper: 2 }, 'rush') === 'reaper' && nextBoost({ rush: 1, reaper: 2 }, 'reaper') === 'rush' && nextBoost({}, 'rush') === '', 'B goes round the boosts held')
{
  const mixed: Prize[] = [{ kind: 'camo', key: 'a', name: 'A', level: 5 }, { kind: 'wear', key: 'top-x', name: 'X', level: 3 }, { kind: 'runner', key: 'shory', name: 'S Hory', level: 20, odds: 0.12 }, { kind: 'skin', key: 'aurora', name: 'Aurora', level: 24 }]
  check(inCrate(crateOf('weapon'), mixed).map(p => p.key).join() === 'a,aurora' && inCrate(crateOf('clothing'), mixed).length === 1 && inCrate(crateOf('cosmetic'), mixed)[0].key === 'shory', 'each crate holds its own kinds')
  let wrong = 0; for (let i = 0; i < 2000; i++) { for (const c of CRATES) { const w = openCrate(c, mixed, boosts, rnd(), rnd(), rnd(), rnd())!; if (c.key === 'boost' ? w.kind !== 'boost' : !(c.kinds as readonly string[]).includes(w.kind)) wrong++ } }
  check(wrong === 0, `a crate gives only its own kinds (${wrong} wrong)`)
  check(openCrate(crateOf('clothing'), [], boosts, 0.5, 0.5, 0.5, 0.5)?.kind === 'boost', 'an empty crate gives a boost')
}
console.log(fails ? `case checks: ${fails} failed` : 'case checks: ok')
if (fails) process.exit(1)
