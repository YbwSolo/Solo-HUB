import { RARITY_INFO } from '../../loot'
import { cosmeticKey, type CosmeticItem } from './catalogue'

/**
 * Flat ink drawings of every cosmetic for the Armory and the case strip: black strokes on paper, gold
 * only on the items that are gold. 48 x 48 units.
 */
const GOLD = RARITY_INFO.legendary.css
const stroke = 'fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"'
const paper = 'fill="var(--paper, #fff)" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"'
/** Mythic: the rarity's pink, pink-gold metal and a deep violet ink. The classes animate in armory.css. */
const PINK = RARITY_INFO.mythic.css, ROSE = '#e9a6a1', VIOLET = '#1c0a24'

/** A gear centred on (x, y) that turns (class mythic-spin, or mythic-spin-back for the one meshing against it). */
function gear(x: number, y: number, r: number, teeth: number, back: boolean) {
  const cogs = Array.from({ length: teeth }, (_, i) => {
    const a = i * Math.PI * 2 / teeth
    return `M${(x + Math.sin(a) * r).toFixed(2)} ${(y - Math.cos(a) * r).toFixed(2)}L${(x + Math.sin(a) * (r + 1.6)).toFixed(2)} ${(y - Math.cos(a) * (r + 1.6)).toFixed(2)}`
  }).join('')
  const spokes = [0, 1, 2].map(i => { const a = i * Math.PI * 2 / 3; return `M${x} ${y}L${(x + Math.sin(a) * r).toFixed(2)} ${(y - Math.cos(a) * r).toFixed(2)}` }).join('')
  return `<g class="${back ? 'mythic-spin-back' : 'mythic-spin'}"><path d="${cogs}" stroke="${ROSE}" stroke-width="1.5"/>
    <circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${ROSE}" stroke-width="1.3"/><path d="${spokes}" stroke="${ROSE}" stroke-width="0.8"/>
    <circle cx="${x}" cy="${y}" r="1.1" fill="${PINK}"/></g>`
}

/** Mythic watch: a pink-gold skeleton, its gears turning through the open dial. */
const skeleton = () => `<rect x="17" y="2" width="14" height="44" rx="3" fill="${ROSE}" stroke="currentColor" stroke-width="2.2"/>
    <path d="M17 9h14M17 15h14M17 33h14M17 39h14" stroke="currentColor" stroke-width="1.2"/>
    <circle cx="24" cy="24" r="14" fill="${ROSE}" stroke="currentColor" stroke-width="2.2"/>
    <circle cx="24" cy="24" r="10.5" fill="${VIOLET}" stroke="currentColor" stroke-width="1.4"/>
    ${gear(20.5, 26, 4.2, 10, false)}${gear(28, 21.5, 3, 8, true)}${gear(25.5, 30.2, 2, 6, true)}
    <path d="M24 24l-5.5-3.5M24 24l6.5-5.5" stroke="#ffd6ea" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M38 22v4" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>`

const HEART = 'M24 42C11 33 7 24 9.5 18.5 12 13 20 12 24 18.5 28 12 36 13 38.5 18.5 41 24 37 33 24 42z'

function watch(id: string) {
  if (id === 'skeleton') return skeleton()
  const metal = id === 'president' || id === 'diamond' ? GOLD : 'var(--paper, #fff)'
  const dial = id === 'tactical' || id === 'diver' ? '#333' : id === 'president' || id === 'diamond' ? '#f2dca0' : 'var(--paper, #fff)'
  const hands = id === 'tactical' || id === 'diver' ? '#fff' : 'currentColor'
  const band = id === 'tactical' ? '#555' : id === 'two-tone' ? GOLD : metal
  const gems = id === 'diamond' ? Array.from({ length: 12 }, (_, i) => {
    const a = i * Math.PI / 6
    return `<circle cx="${(24 + Math.sin(a) * 11.5).toFixed(1)}" cy="${(24 - Math.cos(a) * 11.5).toFixed(1)}" r="1.6" fill="#e6f6ff" stroke="currentColor" stroke-width="0.8"/>`
  }).join('') : ''
  return `<rect x="17" y="2" width="14" height="44" rx="3" fill="${band}" stroke="currentColor" stroke-width="2.2"/>
    ${id !== 'tactical' ? '<path d="M17 9h14M17 15h14M17 33h14M17 39h14" stroke="currentColor" stroke-width="1.2"/>' : ''}
    <circle cx="24" cy="24" r="13.5" fill="${metal}" stroke="currentColor" stroke-width="2.2"/>
    <circle cx="24" cy="24" r="9.5" fill="${dial}" stroke="currentColor" stroke-width="1.4"/>${gems}
    <path d="M24 24l-5-3M24 24l6-5" stroke="${hands}" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M37.5 22v4" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>`
}

const CHARMS: Record<string, string> = {
  'ink-heart': `<path d="${HEART}" fill="${PINK}" class="mythic-halo" transform="translate(24 27) scale(1.3) translate(-24 -27)"/>
    <path d="M24 3v9" ${stroke}/><path d="${HEART}" fill="${ROSE}" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="${HEART}" fill="${VIOLET}" transform="translate(24 28) scale(0.68) translate(-24 -28)"/>
    <path d="${HEART}" fill="${PINK}" class="mythic-pulse" transform="translate(24 29) scale(0.36) translate(-24 -29)"/>`,
  skull: `<path d="M24 4v6" ${stroke}/><path d="M13 24a11 11 0 1 1 22 0c0 4-2 6-4 7v5H17v-5c-2-1-4-3-4-7z" ${paper}/>
    <circle cx="19.5" cy="25" r="3" fill="currentColor"/><circle cx="28.5" cy="25" r="3" fill="currentColor"/><path d="M22 36v-3M26 36v-3" ${stroke}/>`,
  dice: `<path d="M24 3v7" ${stroke}/><rect x="9" y="12" width="17" height="17" rx="3" transform="rotate(-12 17 20)" ${paper}/>
    <rect x="22" y="24" width="15" height="15" rx="3" transform="rotate(14 29 31)" ${paper}/>
    <circle cx="13.5" cy="17.5" r="1.8" fill="currentColor"/><circle cx="17.5" cy="20.5" r="1.8" fill="currentColor"/><circle cx="21.5" cy="23.5" r="1.8" fill="currentColor"/>
    <circle cx="27" cy="29" r="1.6" fill="currentColor"/><circle cx="31" cy="34" r="1.6" fill="currentColor"/>`,
  'ink-drop': `<path d="M24 3v7" ${stroke}/><path d="M24 12c5 8 10 13 10 20a10 10 0 0 1-20 0c0-7 5-12 10-20z" fill="currentColor"/>
    <path d="M19 31a5 5 0 0 0 3 5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`,
  teddy: `<path d="M24 2v6" ${stroke}/><circle cx="16.5" cy="11" r="3.5" ${paper}/><circle cx="31.5" cy="11" r="3.5" ${paper}/>
    <circle cx="24" cy="16" r="8" ${paper}/><ellipse cx="24" cy="33" rx="10" ry="11" ${paper}/>
    <circle cx="13" cy="29" r="3.5" ${paper}/><circle cx="35" cy="29" r="3.5" ${paper}/><circle cx="18" cy="43" r="3.5" ${paper}/><circle cx="30" cy="43" r="3.5" ${paper}/>
    <circle cx="21" cy="15" r="1.3" fill="currentColor"/><circle cx="27" cy="15" r="1.3" fill="currentColor"/><circle cx="24" cy="19" r="1.6" fill="currentColor"/>`,
  crane: `<path d="M24 2v12" ${stroke}/><path d="M4 30l20-4 20 4-20 6z" ${paper}/><path d="M24 26l-8-12 8 4z" ${paper}/><path d="M24 26l10-16-2 16z" ${paper}/>
    <path d="M44 30l2-9-5 1" ${stroke}/><path d="M4 30l-1-8" ${stroke}/>`,
  'golden-bullet': `<path d="M24 2v6" ${stroke}/><path d="M18 20h12v22H18z" fill="${GOLD}" stroke="currentColor" stroke-width="2.2"/>
    <path d="M18 20c0-6 3-10 6-12 3 2 6 6 6 12z" fill="${GOLD}" stroke="currentColor" stroke-width="2.2"/><path d="M17 42h14" ${stroke}/><path d="M18 25h12" stroke="currentColor" stroke-width="1.2"/>`,
}

const CAMOS: Record<string, string> = {
  nebula: `<defs><clipPath id="camo-n"><rect x="4" y="8" width="40" height="32" rx="3"/></clipPath>
      <radialGradient id="camo-n-pink" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${PINK}"/><stop offset="1" stop-color="${PINK}" stop-opacity="0"/></radialGradient>
      <radialGradient id="camo-n-violet" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#6a1fd0"/><stop offset="1" stop-color="#6a1fd0" stop-opacity="0"/></radialGradient></defs>
    <g clip-path="url(#camo-n)"><rect x="4" y="8" width="40" height="32" fill="#0d0418"/>
    <g class="mythic-swirl"><circle cx="16" cy="18" r="15" fill="url(#camo-n-violet)"/><circle cx="32" cy="30" r="13" fill="url(#camo-n-pink)"/>
      <path d="M6 30c6-10 18-12 22-4s-6 10-10 5 4-12 14-10 10 8 8 12" fill="none" stroke="${PINK}" stroke-width="2.4" stroke-linecap="round" opacity="0.9"/>
      <path d="M10 14c8-4 16 2 22-2s10 2 12 6" fill="none" stroke="#b58cff" stroke-width="1.6" stroke-linecap="round" opacity="0.8"/></g>
    <g class="camo-glint" fill="#fff"><path d="M13 14l.9 2.4 2.4.9-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9z"/><path d="M36 17l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/><path d="M24 33l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/></g>
    <circle cx="9" cy="35" r="0.7" fill="#fff"/><circle cx="29" cy="12" r="0.6" fill="#fff"/><circle cx="41" cy="36" r="0.7" fill="#fff"/><circle cx="20" cy="24" r="0.5" fill="#fff"/></g>
    <rect x="4" y="8" width="40" height="32" rx="3" fill="none" stroke="currentColor" stroke-width="1.2"/>`,
  stripes: `<defs><clipPath id="camo-a"><rect x="4" y="8" width="40" height="32" rx="3"/></clipPath></defs><g clip-path="url(#camo-a)"><rect x="4" y="8" width="40" height="32" fill="#fff"/>
    <path d="M2 20c6-2 8 4 14 0M8 34c6-3 10 3 16-2M20 14c5 2 9-3 14 0M26 28c6-3 9 3 16-1M30 42c4-2 8 2 14-1" stroke="#111" stroke-width="4" fill="none" stroke-linecap="round"/></g>`,
  woodland: `<defs><clipPath id="camo-b"><rect x="4" y="8" width="40" height="32" rx="3"/></clipPath></defs><g clip-path="url(#camo-b)"><rect x="4" y="8" width="40" height="32" fill="#fff"/>
    <path d="M4 14c6-4 12 2 16-2s8 6 4 10-12 2-16 0-8-4-4-8z" fill="#bbb"/><path d="M24 26c6-4 14-2 16 4s-6 8-12 6-8-6-4-10z" fill="#6b6b6b"/>
    <path d="M10 30c3-2 6 0 7 3s-4 4-6 3-3-4-1-6zM32 12c2-2 6-1 6 2s-3 4-5 3-2-3-1-5z" fill="#121212"/></g>`,
  digital: `<defs><clipPath id="camo-c"><rect x="4" y="8" width="40" height="32" rx="3"/></clipPath></defs><g clip-path="url(#camo-c)"><rect x="4" y="8" width="40" height="32" fill="#fff"/>
    ${[[6, 10, '#777'], [10, 10, '#777'], [10, 14, '#191919'], [22, 12, '#c4c4c4'], [26, 12, '#c4c4c4'], [26, 16, '#777'], [34, 22, '#191919'], [38, 22, '#191919'],
      [38, 26, '#777'], [14, 26, '#c4c4c4'], [14, 30, '#191919'], [18, 30, '#777'], [26, 32, '#c4c4c4'], [30, 32, '#191919'], [6, 34, '#777'], [34, 10, '#c4c4c4']]
      .map(([x, y, c]) => `<rect x="${x}" y="${y}" width="4" height="4" fill="${c}"/>`).join('')}</g>`,
  obsidian: `<rect x="4" y="8" width="40" height="32" rx="3" fill="#18141f"/><path d="M8 16l10 6 4 10 12 4M22 22l14-8M30 36l6 2" stroke="#d7cbe6" stroke-width="1.3" fill="none"/>`,
  gold: `<rect x="4" y="8" width="40" height="32" rx="3" fill="${GOLD}"/><path d="M10 14l28 20M16 12l24 17M8 21l22 17" stroke="#fff3c9" stroke-width="1.2" opacity="0.8"/>`,
  crosshatch: `<defs><clipPath id="camo-f"><rect x="4" y="8" width="40" height="32" rx="3"/></clipPath></defs><g clip-path="url(#camo-f)"><rect x="4" y="8" width="40" height="32" fill="#fff"/>
    <path d="${Array.from({ length: 12 }, (_, i) => `M${i * 5 - 10} 40l26 -32`).join('')}" stroke="#111" stroke-width="1.1"/>
    <path d="${Array.from({ length: 7 }, (_, i) => `M${i * 5 + 14} 8l24 32`).join('')}" stroke="#111" stroke-width="1.1"/>
    <path d="M22 24h24M22 28h24M24 32h22M26 36h20" stroke="#111" stroke-width="1"/></g>`,
  blueprint: `<defs><clipPath id="camo-g"><rect x="4" y="8" width="40" height="32" rx="3"/></clipPath></defs><g clip-path="url(#camo-g)"><rect x="4" y="8" width="40" height="32" fill="#153e8f"/>
    <path d="M4 14h40M4 26h40M4 32h40M4 38h40M10 8v32M16 8v32M28 8v32M34 8v32M40 8v32" stroke="#9fc3ff" stroke-width="0.4" opacity="0.7"/>
    <path d="M4 20h40M22 8v32" stroke="#e8f1ff" stroke-width="1.2"/><circle cx="31" cy="27" r="7.5" fill="none" stroke="#e8f1ff" stroke-width="1.2"/>
    <path d="M9 34l9-9 4 4" fill="none" stroke="#e8f1ff" stroke-width="1.2"/></g>`,
  'red-ink': `<defs><clipPath id="camo-h"><rect x="4" y="8" width="40" height="32" rx="3"/></clipPath></defs><g clip-path="url(#camo-h)"><rect x="4" y="8" width="40" height="32" fill="#fbf4f1"/>
    <path d="M4 22c6-6 12-2 16-8s12-4 14 2 8 6 10 4v20H4z" fill="#d4332a"/><path d="M12 40c2-6 8-8 12-5s10-2 12 5z" fill="#5a0a08"/>
    <circle cx="11" cy="14" r="1.6" fill="#d4332a"/><circle cx="38" cy="13" r="1.2" fill="#d4332a"/><circle cx="30" cy="11" r="0.9" fill="#d4332a"/></g>`,
  'black-gold': `<rect x="4" y="8" width="40" height="32" rx="3" fill="#0d0d0d"/>
    <path d="M6 30c6-2 8-10 14-10s8 8 14 6 6-10 10-12M14 40c2-6 6-8 10-8M28 8c0 6 4 8 8 12" fill="none" stroke="${GOLD}" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M20 20l-4-8M34 26l6 8" stroke="${GOLD}" stroke-width="0.8" opacity="0.8"/>`,
  diamond: `<defs><clipPath id="camo-i"><rect x="4" y="8" width="40" height="32" rx="3"/></clipPath></defs><g clip-path="url(#camo-i)">
    <rect x="4" y="8" width="40" height="32" fill="#cfe0f7"/>
    <path d="M4 8h16l-6 12z" fill="#e6f0ff"/><path d="M20 8h14l-8 14z" fill="#9fbde6"/><path d="M34 8h10v14l-12-2z" fill="#eef6ff"/>
    <path d="M4 8l10 12-10 8z" fill="#b8cfee"/><path d="M14 20l12 2-6 12z" fill="#f7fbff"/><path d="M26 22l8-14-2 12z" fill="#c9dcf6"/>
    <path d="M32 20l12 2v18l-12-4z" fill="#a9c4ea"/><path d="M4 28l10-8 6 14-16 6z" fill="#e7f1ff"/><path d="M20 34l6-12 6-2v16l-12 4z" fill="#bcd3f2"/>
    <path d="M4 8h16l-6 12zM20 8h14l-8 14zM14 20l12 2-6 12zM26 22l6-2 12 2M32 20v16M4 28l10-8M20 34l12 2" fill="none" stroke="#56688a" stroke-width="0.6"/>
    <g class="camo-glint" fill="#fff"><path d="M16 17l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/><path d="M36 29l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/><path d="M25 32l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z"/></g></g>
    <rect x="4" y="8" width="40" height="32" rx="3" fill="none" stroke="#56688a" stroke-width="1"/>`,
}

// The second set of case camos.
Object.assign(CAMOS, {
  'ink-wash': `<rect x="4" y="8" width="40" height="32" rx="3" fill="#f7f7f7"/>
    <path d="M8 18c4-6 12-6 14 0s-4 10-10 8-6-4-4-8z" fill="#9c9c9c" stroke="#2a2a2a" stroke-width="1.4"/>
    <path d="M26 26c5-4 13-2 14 3s-6 8-11 6-6-6-3-9z" fill="#b8b8b8" stroke="#2a2a2a" stroke-width="1.2"/><circle cx="34" cy="14" r="2" fill="#222"/>`,
  newsprint: `<rect x="4" y="8" width="40" height="32" rx="3" fill="#ebe8df"/>
    <path d="M8 13h14M8 16h12M8 19h14M8 22h10M26 29h14M26 32h12M26 35h14" stroke="#222" stroke-width="1.3"/>
    ${[0, 1, 2, 3].flatMap(r => [0, 1, 2, 3].map(c => `<circle cx="${28 + c * 4}" cy="${13 + r * 3.4}" r="${0.6 + (r + c) * 0.25}" fill="#222"/>`)).join('')}
    ${[0, 1, 2].flatMap(r => [0, 1, 2].map(c => `<circle cx="${10 + c * 4.5}" cy="${28 + r * 4}" r="${1.4 - r * 0.3}" fill="#222"/>`)).join('')}`,
  topo: `<rect x="4" y="8" width="40" height="32" rx="3" fill="#eef0dc"/>
    <path d="M10 30c0-8 8-14 16-12s10 10 4 14-18 6-20-2z" fill="none" stroke="#6b4521" stroke-width="1.6"/>
    <path d="M15 29c1-5 6-8 11-7s6 6 2 8-12 4-13-1z" fill="none" stroke="#6b4521" stroke-width="1.1"/>
    <path d="M21 27c1-2 3-3 5-2s2 3 0 3-5 1-5-1z" fill="none" stroke="#6b4521" stroke-width="1"/><path d="M4 16c10 2 20-6 40 0" fill="none" stroke="#6b4521" stroke-width="1"/>`,
  'love-letter': `<rect x="4" y="8" width="40" height="32" rx="3" fill="#ffdbe5"/>
    <path d="M4 15h40M4 21h40M4 27h40M4 33h40" stroke="#9fb4ee" stroke-width="0.8"/>
    <path d="${HEART}" fill="#db1a52" stroke="#1a0208" stroke-width="2" transform="translate(16 20) scale(0.36) translate(-24 -27)"/>
    <path d="${HEART}" fill="#ff7299" stroke="#1a0208" stroke-width="2.4" transform="translate(33 30) scale(0.28) translate(-24 -27)"/>
    <path d="${HEART}" fill="#db1a52" stroke="#1a0208" stroke-width="3" transform="translate(36 15) scale(0.2) translate(-24 -27)"/>`,
  circuit: `<rect x="4" y="8" width="40" height="32" rx="3" fill="#07130d"/>
    <path d="M8 14h12v8h10M8 30h8l6-6h14M28 36v-6M34 12v10h6" fill="none" stroke="#178a5b" stroke-width="1.8"/>
    <g fill="#178a5b"><circle cx="8" cy="14" r="2"/><circle cx="30" cy="22" r="2"/><circle cx="36" cy="24" r="2"/><circle cx="28" cy="36" r="2"/><circle cx="40" cy="22" r="2"/></g>
    <g class="camo-glint" fill="#b6ffe0"><circle cx="18" cy="14" r="1.6"/><circle cx="12" cy="30" r="1.6"/><circle cx="34" cy="17" r="1.6"/></g>`,
  molten: `<defs><clipPath id="camo-m"><rect x="4" y="8" width="40" height="32" rx="3"/></clipPath></defs><g clip-path="url(#camo-m)"><rect x="4" y="8" width="40" height="32" fill="#0b0807"/>
    <path d="M4 20c6 2 8-4 14-2s6 8 12 6 8-8 14-6M12 40c2-6 8-6 10-12M30 8c-2 6 2 10 0 16" fill="none" stroke="#e8761b" stroke-width="3" stroke-linecap="round"/>
    <path d="M4 20c6 2 8-4 14-2s6 8 12 6 8-8 14-6M12 40c2-6 8-6 10-12M30 8c-2 6 2 10 0 16" fill="none" stroke="${GOLD}" stroke-width="1.2" stroke-linecap="round" class="camo-glint"/></g>`,
  tide: `<rect x="4" y="8" width="40" height="32" rx="3" fill="#052a55"/>
    <path d="M4 18c5-4 8 4 13 0s8 4 13 0 9 4 14 0M4 28c5-4 8 4 13 0s8 4 13 0 9 4 14 0M4 36c5-3 8 3 13 0s8 3 13 0 9 3 14 0" fill="none" stroke="#1c7fc4" stroke-width="3"/>
    <path d="M4 18c5-4 8 4 13 0s8 4 13 0 9 4 14 0M4 28c5-4 8 4 13 0s8 4 13 0 9 4 14 0" fill="none" stroke="#eaf8ff" stroke-width="1" class="camo-glint"/>`,
  static: `<rect x="4" y="8" width="40" height="32" rx="3" fill="#777"/>
    <g fill="#1c1c1c"><rect x="6" y="10" width="4" height="2"/><rect x="14" y="13" width="6" height="2"/><rect x="26" y="11" width="3" height="2"/><rect x="34" y="14" width="7" height="2"/><rect x="8" y="19" width="5" height="2"/><rect x="20" y="20" width="4" height="2"/><rect x="30" y="18" width="6" height="2"/><rect x="12" y="31" width="7" height="2"/><rect x="24" y="33" width="4" height="2"/><rect x="33" y="30" width="6" height="2"/><rect x="7" y="36" width="5" height="2"/></g>
    <g fill="#e8e8e8"><rect x="10" y="16" width="3" height="2"/><rect x="22" y="15" width="5" height="2"/><rect x="36" y="21" width="4" height="2"/><rect x="18" y="35" width="4" height="2"/></g>
    <rect x="4" y="24" width="40" height="4" fill="#14f2d9" class="camo-glint"/><rect x="14" y="27" width="30" height="2" fill="#ff1480"/>`,
  ember: `<rect x="4" y="8" width="40" height="32" rx="3" fill="#0d0a09"/>
    <path d="M6 34c6-6 12 2 18-4s10 0 18-6" fill="none" stroke="#b9300a" stroke-width="5" stroke-linecap="round" opacity="0.85"/>
    <g class="camo-glint" fill="#ffa62b"><circle cx="12" cy="24" r="1.6"/><circle cx="20" cy="15" r="1.3"/><circle cx="29" cy="22" r="1.7"/><circle cx="36" cy="13" r="1.2"/><circle cx="25" cy="31" r="1.4"/></g>`,
  aurora: `<rect x="4" y="8" width="40" height="32" rx="3" fill="#03061a"/>
    <path d="M6 34c4-14 8-4 12-18s8 2 12-6 8 6 12-2" fill="none" stroke="#1ef08a" stroke-width="6" stroke-linecap="round" opacity="0.8" class="camo-glint"/>
    <path d="M8 38c4-10 9-2 13-12s9 0 13-8" fill="none" stroke="#8a3ff0" stroke-width="3" stroke-linecap="round" opacity="0.8"/>
    <g fill="#fff"><circle cx="10" cy="13" r="0.9"/><circle cx="38" cy="30" r="0.9"/><circle cx="33" cy="36" r="0.8"/></g>`,
  toxic: `<rect x="4" y="8" width="40" height="32" rx="3" fill="#020705"/>
    <g fill="#2dff6a" class="camo-glint"><path d="M10 8h3v14a2.6 2.6 0 1 1-3 0z"/><path d="M20 8h2v22a2.4 2.4 0 1 1-2 0z"/><path d="M29 8h3v9a2.6 2.6 0 1 1-3 0z"/><path d="M38 8h2v18a2.4 2.4 0 1 1-2 0z"/></g>`,
  storm: `<rect x="4" y="8" width="40" height="32" rx="3" fill="#10131f"/>
    <path d="M4 16c6-4 10 2 16-2s12 4 24-2v10c-8 6-16-2-24 2s-10-2-16 2z" fill="#3a3f55"/>
    <path d="M27 9l-6 13h6l-5 17 12-20h-7l5-10z" fill="#dbe8ff" stroke="#8fb0ff" stroke-width="0.8" class="camo-glint"/>`,
  holo: `<defs><linearGradient id="camo-h" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7ad9"/><stop offset="0.35" stop-color="#ffe66b"/><stop offset="0.65" stop-color="#6bffd0"/><stop offset="1" stop-color="#7a9bff"/></linearGradient></defs>
    <rect x="4" y="8" width="40" height="32" rx="3" fill="url(#camo-h)"/>
    <path d="M4 24l10-10 10 10 10-10 10 10M4 24l10 10 10-10 10 10 10-10M14 8v32M24 8v32M34 8v32" fill="none" stroke="#fff" stroke-width="0.9" opacity="0.75" class="camo-glint"/>`,
  plasma: `<rect x="4" y="8" width="40" height="32" rx="3" fill="#12003f"/>
    <path d="M4 30c8-10 12 6 20-4s12 4 20-8" fill="none" stroke="#12d9ff" stroke-width="7" stroke-linecap="round" opacity="0.85"/>
    <path d="M4 20c8-8 12 6 20-2s12 2 20-6M4 37c8-8 14 4 22-3s10 1 18-5" fill="none" stroke="#ff40cc" stroke-width="1.6" stroke-linecap="round" class="camo-glint"/>`,
})

// Solo Hub's fourth set of camos.
Object.assign(CAMOS, {
  'redeemed': `<rect x="4" y="8" width="40" height="32" rx="3" fill="#0b0a0d"/><path d="M4 24l9-6 6 8 9-7 7 6 9-4M13 18l-2-10M19 26l-3 14M28 19l3-11M35 25l-2 15" fill="none" stroke="#ffd98a" stroke-width="3" stroke-linejoin="round"/><path d="M4 24l9-6 6 8 9-7 7 6 9-4M13 18l-2-10M19 26l-3 14M28 19l3-11M35 25l-2 15" fill="none" stroke="#fffdf2" stroke-width="1.1" stroke-linejoin="round" class="camo-glint"/><g fill="#f4f2ec"><ellipse cx="38" cy="14" rx="2" ry="5" transform="rotate(25 38 14)"/><ellipse cx="9" cy="33" rx="1.8" ry="4.4" transform="rotate(-20 9 33)"/></g>`,
  'hazard': `<rect x="4" y="8" width="40" height="32" rx="3" fill="#f2a905"/><g fill="#080808"><path d="M4 22L18 8h8L4 30zM4 40L36 8h8L12 40zM24 40l20-20v8L32 40z"/></g>`,
  'carbon': `<rect x="4" y="8" width="40" height="32" rx="3" fill="#0b0c0e"/><g stroke="#3b3e44" stroke-width="3"><path d="M6 14h6M18 14h6M30 14h6M12 20h6M24 20h6M36 20h6M6 26h6M18 26h6M30 26h6M12 32h6M24 32h6M36 32h6"/></g><g stroke="#24262b" stroke-width="3"><path d="M15 11v6M27 11v6M39 11v6M9 17v6M21 17v6M33 17v6M15 23v6M27 23v6M39 23v6M9 29v6M21 29v6M33 29v6"/></g>`,
  'leopard': `<rect x="4" y="8" width="40" height="32" rx="3" fill="#e8e0cf"/><g fill="#8a7f6e"><circle cx="13" cy="17" r="2.6"/><circle cx="28" cy="15" r="2.4"/><circle cx="20" cy="29" r="2.8"/><circle cx="36" cy="28" r="2.6"/></g><g fill="none" stroke="#141414" stroke-width="2" stroke-linecap="round" stroke-dasharray="6 3.5"><circle cx="13" cy="17" r="5"/><circle cx="28" cy="15" r="4.6"/><circle cx="20" cy="29" r="5.2"/><circle cx="36" cy="28" r="5"/></g>`,
  'bone': `<rect x="4" y="8" width="40" height="32" rx="3" fill="#ece3c6"/><path d="M4 20l8-3 6 6 9-4 7 5 10-3M12 17l-2-9M18 23l-3 9-9 3M27 19l3-11M34 24l-2 10 6 6M15 32l8 8" fill="none" stroke="#2a1d0f" stroke-width="1.1"/><circle cx="24" cy="30" r="5" fill="#b8a06e" opacity="0.5"/>`,
  'damascus': `<rect x="4" y="8" width="40" height="32" rx="3" fill="#191b1f"/><g fill="none" stroke="#a9aeb8" stroke-width="2.2" stroke-linecap="round"><path d="M4 14c8-4 10 4 18 0s12-4 22 2"/><path d="M4 22c6 4 12-6 20-2s12 6 20-2"/><path d="M4 31c8-6 12 4 20 0s12-4 20 2"/><path d="M6 38c8-3 14 2 20-1s10-1 16 1"/></g>`,
  'frost': `<rect x="4" y="8" width="40" height="32" rx="3" fill="#06101f"/><g stroke="#a9dcff" stroke-width="1.4" stroke-linecap="round" fill="none"><path d="M4 36l14-14M10 30v-7M10 30h-6M18 22l6-9M18 22h8M24 13l-1-5M26 22l8-4M34 18l2-8M34 18l8 2M14 40l10-8 12 2M24 32l2-6"/></g><g class="camo-glint" fill="#fff"><circle cx="24" cy="13" r="1.3"/><circle cx="34" cy="18" r="1.5"/><circle cx="10" cy="30" r="1.2"/></g>`,
  'roses': `<rect x="4" y="8" width="40" height="32" rx="3" fill="#4a060d"/><g fill="#050505" stroke="#7a1020" stroke-width="0.9"><circle cx="15" cy="20" r="7"/><circle cx="33" cy="28" r="7.5"/></g><g fill="none" stroke="#a81830" stroke-width="1"><path d="M15 20c2-3 5 0 3 3s-7 2-7-2 4-7 8-5"/><path d="M33 28c2-3 5 0 3 3s-7 2-7-2 4-7 8-5"/></g><path d="M21 26c4 1 5 4 4 7M27 20c-1-4 1-6 4-7" stroke="#0e3d1e" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  'venom': `<rect x="4" y="8" width="40" height="32" rx="3" fill="#0a0012"/><g stroke="#07000d" stroke-width="1"><path d="M4 16a6 6 0 0 1 12 0 6 6 0 0 1 12 0 6 6 0 0 1 12 0h4v8a6 6 0 0 0-8 0 6 6 0 0 0-12 0 6 6 0 0 0-12 0 6 6 0 0 0-8 0z" fill="#3a0a66"/><path d="M4 24a6 6 0 0 1 8 0 6 6 0 0 1 12 0 6 6 0 0 1 12 0 6 6 0 0 1 8 0v8a6 6 0 0 0-4 0 6 6 0 0 0-12 0 6 6 0 0 0-12 0 6 6 0 0 0-12 0z" fill="#3f9a2a"/><path d="M4 32a6 6 0 0 1 12 0 6 6 0 0 1 12 0 6 6 0 0 1 12 0h4v5a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z" fill="#7de83a"/></g>`,
  'brimstone': `<rect x="4" y="8" width="40" height="32" rx="3" fill="#0b0a09"/><path d="M4 22l9-5 5 8 10-6 6 7 10-4M13 17l-3-9M18 25l-2 15M28 19l4-11M34 26l-3 14" fill="none" stroke="#b34700" stroke-width="3.2" stroke-linejoin="round"/><path d="M4 22l9-5 5 8 10-6 6 7 10-4M13 17l-3-9M18 25l-2 15M28 19l4-11M34 26l-3 14" fill="none" stroke="#ffd21f" stroke-width="1.2" stroke-linejoin="round" class="camo-glint"/>`,
  'blood-moon': `<rect x="4" y="8" width="40" height="32" rx="3" fill="#2a0306"/><circle cx="30" cy="20" r="11" fill="#7a0f10" opacity="0.6"/><circle cx="30" cy="20" r="7" fill="#f3b8a0"/><circle cx="28" cy="18" r="1.6" fill="#c87868"/><circle cx="32.5" cy="22" r="1.2" fill="#c87868"/><path d="M4 30c8-5 12 2 20-1s12-4 20 0v11H4z" fill="#12010a" opacity="0.8"/><path d="M4 16c6-3 10 1 15-1" stroke="#5c0a10" stroke-width="3" stroke-linecap="round" fill="none"/>`,
  'hellfire': `<rect x="4" y="8" width="40" height="32" rx="3" fill="#090404"/><path d="M4 40V30c3-6 4 2 6-6s4 6 6-2 3-10 6-1 3-8 6 0 3-12 6-2 4 4 6-1 2 2 4 4v18z" fill="#c8140a"/><path d="M7 40v-5c2-4 4 1 6-4s3 5 5 0 3-6 5-1 3-5 5 1 4-7 6 0 3 1 5 3v6z" fill="#ff7a0a" class="camo-glint"/><path d="M12 40c1-4 3 0 5-4s3 4 5 1 3-3 5 0 3-2 5 3z" fill="#ffe9a8"/><g fill="#ffa62b"><circle cx="12" cy="14" r="1"/><circle cx="30" cy="12" r="1.2"/><circle cx="39" cy="17" r="0.9"/></g>`,
  'glitch': `<rect x="4" y="8" width="40" height="32" rx="3" fill="#08020f"/><g><rect x="4" y="12" width="22" height="5" fill="#ff2a6d"/><rect x="9" y="12" width="22" height="5" fill="#05d9e8" opacity="0.8"/><rect x="18" y="21" width="26" height="4" fill="#d1f7ff"/><rect x="4" y="21" width="10" height="4" fill="#ff2a6d"/><rect x="8" y="29" width="18" height="6" fill="#05d9e8"/><rect x="12" y="29" width="18" height="6" fill="#ff2a6d" opacity="0.75"/><rect x="34" y="30" width="10" height="3" fill="#f5f500"/></g><path d="M4 19h40M4 27h40M4 37h40" stroke="#000" stroke-width="1" opacity="0.6" class="camo-glint"/>`,
  'sakura': `<rect x="4" y="8" width="40" height="32" rx="3" fill="#fbdbe6"/><path d="M4 30c10-6 18 2 26-3s9-6 14-5" fill="none" stroke="#3a1a16" stroke-width="2.4" stroke-linecap="round"/><g fill="#ff7fa6" stroke="#fff" stroke-width="0.6" class="camo-glint"><ellipse cx="13" cy="15" rx="3.4" ry="1.9" transform="rotate(-30 13 15)"/><ellipse cx="27" cy="14" rx="3.2" ry="1.8" transform="rotate(25 27 14)"/><ellipse cx="37" cy="31" rx="3.4" ry="1.9" transform="rotate(-50 37 31)"/><ellipse cx="18" cy="36" rx="3" ry="1.7" transform="rotate(40 18 36)"/><ellipse cx="38" cy="14" rx="2.6" ry="1.5" transform="rotate(70 38 14)"/></g>`,
  'koi': `<rect x="4" y="8" width="40" height="32" rx="3" fill="#04202a"/><path d="M9 20c5-6 14-6 19-1l6-4-1 6 1 6-6-4c-5 5-14 5-19-3z" fill="#f6efe4" stroke="#02161d" stroke-width="0.8"/><path d="M13 19c3-3 7-3 9-1s-1 5-4 5-6-2-5-4z" fill="#ff6a12"/><circle cx="12" cy="20" r="0.9" fill="#111"/><path d="M22 34c4-4 10-4 14 0l4-2v5l-4-2c-4 3-10 3-14-1z" fill="#ff6a12" stroke="#02161d" stroke-width="0.7"/><g fill="none" stroke="#7fc7d6" stroke-width="0.9" opacity="0.7" class="camo-glint"><circle cx="38" cy="14" r="3"/><circle cx="38" cy="14" r="6"/></g>`,
})

/** Glove icons: a mitten and cuff in the glove's colours, 48 x 48. */
const GLOVE_LOOK: Record<string, { fill: string; cuff: string; detail?: string }> = {
  work: { fill: '#e2dccd', cuff: '#bdb29a', detail: '<path d="M16 20l14 14M20 16l14 14M14 26l10 10" stroke="#8b8270" stroke-width="1"/>' },
  tactical: { fill: '#1d1d1d', cuff: '#444', detail: '<path d="M15 16h18" stroke="#777" stroke-width="3" stroke-linecap="round"/>' },
  rubber: { fill: '#3fae49', cuff: '#2e8636', detail: '<path d="M18 12c4-2 10-2 14 1" stroke="#c9f5cc" stroke-width="2" fill="none" stroke-linecap="round"/>' },
  wraps: { fill: '#fafaf5', cuff: '#fafaf5', detail: '<path d="M12 18l24 6M12 25l24 6M12 32l24 6" stroke="#222" stroke-width="1.2"/>' },
  origami: { fill: '#6f9fe8', cuff: '#4b7cc9', detail: '<path d="M12 22l12-12 12 12M12 22l12 8 12-8M24 10v20" stroke="#10223f" stroke-width="1.1" fill="none"/>' },
  boxing: { fill: '#2f7fe0', cuff: '#fff', detail: '<path d="M20 36l8 4M28 36l-8 4" stroke="#fff" stroke-width="1.6"/>' },
  bones: { fill: '#111', cuff: '#111', detail: '<path d="M16 14v10M22 12v12M28 12v12M34 14v10M17 28h16" stroke="#f2f2f2" stroke-width="2" stroke-linecap="round"/>' },
  brute: { fill: '#5b2a86', cuff: '#3a1a58', detail: '<g fill="#050505"><circle cx="17" cy="16" r="2"/><circle cx="23" cy="14" r="2"/><circle cx="29" cy="14" r="2"/><circle cx="35" cy="16" r="2"/></g>' },
  midas: { fill: GOLD, cuff: '#c78d2a', detail: '<path d="M14 26l18-14" stroke="#fff3c9" stroke-width="2" stroke-linecap="round"/>' },
  heartstring: { fill: ROSE, cuff: '#c67f7b', detail: `<path d="${HEART}" fill="${PINK}" class="mythic-pulse" transform="translate(24 21) scale(0.34) translate(-24 -27)"/><path d="${HEART}" fill="${PINK}" class="mythic-halo" transform="translate(24 21) scale(0.5) translate(-24 -27)" opacity="0.4"/>` },
}
function glove(id: string) {
  const look = GLOVE_LOOK[id] ?? GLOVE_LOOK.work
  return `<path d="M12 30V16c0-5 4-8 12-8s12 3 12 8v14c0 4-5 6-12 6s-12-2-12-6z" fill="${look.fill}" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M36 20c4 0 6 3 5 6l-5 3" fill="${look.fill}" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>
    ${look.detail ?? ''}
    <rect x="13" y="35" width="22" height="9" rx="2" fill="${look.cuff}" stroke="currentColor" stroke-width="2.2"/>`
}

/** A camo swatch by id, for the Challenges tab and the game-over summary. */
export const camoSwatch = (camo: string) => `<svg viewBox="0 4 48 40" aria-hidden="true">${CAMOS[camo] ?? ''}</svg>`

const KNIVES: Record<string, string> = {
  heartline: `<circle cx="9" cy="32" r="5" fill="var(--paper, #fff)" stroke="${ROSE}" stroke-width="3"/><circle cx="9" cy="32" r="6.4" fill="none" stroke="currentColor" stroke-width="1"/>
    <path d="M13 30l12-3 2 6-12 3z" ${paper}/>
    <path d="M27 33c7 0 11 1 15 6" fill="none" stroke="${PINK}" stroke-width="6" stroke-linecap="round" class="mythic-halo"/>
    <path d="M26 27c8-2 14 2 16 12-4-5-8-6-15-6z" fill="${VIOLET}" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M27.5 33.2c7 0 10.5 1.3 14 5" fill="none" stroke="${PINK}" stroke-width="2" stroke-linecap="round" class="mythic-pulse"/>`,
  reaper: `<path d="M2 30h12v6H2z" fill="#4f6b3a" stroke="currentColor" stroke-width="2"/><path d="M14 28h4l2-3 2 3 2-3 2 3 2-3 2 3h6c5 1 8 5 10 11-5-3-9-4-14-4H14z" ${paper}/><path d="M20 33h6M29 33h5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>`,
  machete: `<path d="M2 31h12v5H2z" ${paper}/><path d="M14 30h20c5-1 9-1 12 1-1 5-4 8-8 9H14z" ${paper}/><path d="M16 37h22" stroke="currentColor" stroke-width="1.2"/>`,
  hunter: `<path d="M3 29h17v8H3z" fill="#4f6b3a" stroke="currentColor" stroke-width="2"/><path d="M8 29v8M13 29v8" stroke="currentColor" stroke-width="1.2"/><path d="M20 28h14c4 1 8 3 10 6-4 3-9 4-14 4H20z" ${paper}/>`,
  knuckle: `<path d="M3 28h16v5H3z" ${paper}/><circle cx="6.5" cy="37" r="3" ${paper}/><circle cx="12" cy="37" r="3" ${paper}/><circle cx="17.5" cy="37" r="3" ${paper}/><path d="M19 27h17l8-3c-1 6-5 10-11 11H19z" ${paper}/><path d="M22 27l1.5-2 1.5 2 1.5-2 1.5 2" fill="none" stroke="currentColor" stroke-width="1.2"/>`,
  combat: `<path d="M4 30h14v6H4z" ${paper}/><path d="M18 27v12" ${stroke}/><path d="M20 30h18l6-4v-2c-6 1-14 2-24 2z" ${paper}/><path d="M8 30v6M12 30v6" stroke="currentColor" stroke-width="1.2"/>`,
  bayonet: `<path d="M2 30h13v6H2z" ${paper}/><path d="M15 25v14" ${stroke}/><circle cx="15" cy="22" r="3" ${paper}/><path d="M17 30h24l5 3-5 3H17z" ${paper}/><path d="M20 33h20" stroke="currentColor" stroke-width="1.4"/>`,
  cleaver: `<path d="M4 34h12v5H4z" ${paper}/><path d="M16 22h26v18H16z" ${paper}/><circle cx="37" cy="27" r="2.4" ${paper}/><path d="M16 38h26" stroke="currentColor" stroke-width="1.2"/>`,
  karambit: `<circle cx="9" cy="32" r="5" ${paper}/><path d="M13 30l12-3 2 6-12 3z" ${paper}/><path d="M26 27c8-2 14 2 16 12-4-5-8-6-15-6z" ${paper}/>`,
  butterfly: `<path d="M4 29h20v4H4zM4 33h20v4H4z" ${paper}/><circle cx="24" cy="33" r="1.6" fill="currentColor"/><path d="M25 31h15l5 2-5 3H25z" ${paper}/><path d="M8 29v8M13 29v8" stroke="currentColor" stroke-width="1.1"/>`,
}

export function cosmeticIcon(item: CosmeticItem) {
  const id = cosmeticKey(item.id)
  const body = item.kind === 'watch' ? watch(id) : item.kind === 'charm' ? CHARMS[id] : item.kind === 'camo' ? CAMOS[id] : item.kind === 'gloves' ? glove(id) : KNIVES[id]
  return `<svg viewBox="0 0 48 48" aria-hidden="true">${body ?? ''}</svg>`
}
