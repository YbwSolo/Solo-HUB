/**
 * Medals: something to run for. Each place has a par (what the checks' own runner takes: a clean line with no
 * secret routes and no rush), and a time earns bronze, silver, gold or diamond against it. The whole run is
 * marked against the sum. Diamond needs the secret lines.
 */
export const PAR = [28.5, 37, 44, 44.5, 37.5, 43.5, 42.5, 38, 41.5, 64.5]
export const RUN_PAR = PAR.reduce((a, b) => a + b, 0)
export type Medal = { key: 'diamond' | 'gold' | 'silver' | 'bronze'; name: string; colour: number; factor: number }
/** Best first. */
export const MEDALS: Medal[] = [
  { key: 'diamond', name: 'Diamond', colour: 0x8fe6ff, factor: 0.9 }, { key: 'gold', name: 'Gold', colour: 0xffc94a, factor: 1.03 },
  { key: 'silver', name: 'Silver', colour: 0xd3dbe6, factor: 1.25 }, { key: 'bronze', name: 'Bronze', colour: 0xd08a52, factor: 1.6 },
]
/** The medal a time earns against a par (none if it is slower than bronze). */
export const medalFor = (time: number | undefined, par: number) => time === undefined ? null : MEDALS.find(m => time <= par * m.factor) ?? null
/** The next medal up from a time, and the time it takes (null once you hold diamond). */
export function nextMedal(time: number | undefined, par: number) {
  const have = medalFor(time, par), at = have ? MEDALS.indexOf(have) : MEDALS.length
  return at === 0 ? null : { medal: MEDALS[at - 1], time: par * MEDALS[at - 1].factor }
}
