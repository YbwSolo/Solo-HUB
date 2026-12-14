/**
 * The player's saved tattoos: every picture and word they have brought into a studio, and anything they lifted
 * off what they drew, kept on this computer so it can be put on again anywhere: the other arm, the body, a
 * piece of clothing.
 */
export type Stamp = { id: string; src: string }
const KEY = 'runaway-stamps', MOST = 18

export function stamps(): Stamp[] {
  try { const l = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(l) ? l.filter(s => s && typeof s.src === 'string') : [] } catch { return [] }
}
function keep(list: Stamp[]) {
  // If there is no room for them all, the oldest go.
  for (let n = list.length; n > 0; n--) { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, n))); return } catch { /* too big: one fewer */ } }
}
/** Add a picture (newest first); the same picture twice is kept once. */
export function saveStamp(src: string) {
  const list = stamps().filter(s => s.src !== src)
  list.unshift({ id: `k${Date.now().toString(36)}`, src })
  keep(list.slice(0, MOST))
}
export function dropStamp(id: string) { keep(stamps().filter(s => s.id !== id)) }
