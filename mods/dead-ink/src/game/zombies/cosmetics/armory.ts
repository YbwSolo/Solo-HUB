import '../menu-skin.css'
import './armory.css'
import { RARITY_INFO } from '../../loot'
import type { MenuExtraPage } from '../../menu'
import type { WeaponName } from '../../types'
import { playReelTick, playReelWin, synthContext } from '../../ui-slot-sound'
import { tallySvg } from '../hud'
import { CATALOGUE, cosmeticKey, type CamoId, type ChallengeCamoId, type CharmId, type CosmeticItem, type CosmeticKind, type EquippedCosmetics, type KnifeId } from './catalogue'
import { ArmoryPreview } from './preview'
import { ATTACHMENTS, ATTACHMENT_INFO, GUN_LEVEL, SLOT_LABELS, UNLOCK_LEVEL, attachmentEffects, attachmentUnlocked, fittedOn, gunKills, gunLevelOf, killsForLevel, onAttachmentsChange, setFitted, setGunKills, type AttachmentId, type AttachmentSlot } from './attachments'
import { WEAPON_RULES } from '../../balance'
import { ACCOUNT_CHALLENGES, CHALLENGE_WEAPONS, WEAPON_LABELS, WEAPON_TIERS, accountProgress, masteredCount, tierProgress, weaponMastered, type ChallengeState } from './challenges'
import { camoSwatch, cosmeticIcon } from './icons'
import { LEVEL_UNLOCKS, levelOf, rankBadge, rankName } from './career'
import { CASE, caseOdds, equippedCosmetics, loadProfile, onProfileChange, openCases, ownsCamo, toggleEquip, type CaseOpening, type Profile } from './profile'

/**
 * The Armory page of the Dead Ink menu (open cases, wear what you own) and the home page's record of
 * your last game. Pure DOM; the viewmodel learns about changes through installCosmetics.
 */

type Tab = CosmeticKind | 'challenges' | 'attachments'
const KINDS: { kind: Tab; label: string }[] = [
  { kind: 'watch', label: 'Watches' }, { kind: 'charm', label: 'Charms' }, { kind: 'camo', label: 'Camos' }, { kind: 'knife', label: 'Knives' },
  { kind: 'attachments', label: 'Attachments' }, { kind: 'challenges', label: 'Challenges' },
]
const GUNS: { name: WeaponName; label: string }[] = [
  { name: 'pistol', label: 'Pistol' }, { name: 'smg', label: 'SMG' }, { name: 'ak', label: 'AK' }, { name: 'shotgun', label: 'Shotgun' }, { name: 'sniper', label: 'Sniper' },
  { name: 'magnum', label: 'Magnum' }, { name: 'lmg', label: 'LMG' }, { name: 'burst', label: 'Burst' }, { name: 'pdw', label: 'PDW' }, { name: 'lever', label: 'Lever' },
]
const TILE = 120
/** The x5 reels are stacked, so their tiles are smaller (64 px wide plus a 6 px gap). */
const SMALL_TILE = 70
/** How many cases the multi-open button opens. */
const MULTI = 5
/** Spin lengths in ms: one reel; the first of five, each next one stopping STAGGER later; reduced motion. */
const SINGLE_SPIN = 3000, MULTI_SPIN = 2400, STAGGER = 300, SHORT_SPIN = 350
const reducedMotion = () => document.body.dataset.reducedMotion === 'true'
const ink = (value: number) => value.toLocaleString('en-GB')
const escape = (text: string) => text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const number = (value: number) => value.toLocaleString('en-GB')

/** What unlocks a challenge camo on a gun, for its locked tile: "Tier 2: 100 headshot kills". */
function unlockHint(camo: ChallengeCamoId) {
  if (camo === 'diamond') return 'Tier 4 on every gun'
  const tier = WEAPON_TIERS.find(t => t.camo === camo)!
  return `Tier ${tier.tier}: ${tier.label(tier.goal)}`
}

/** Where a locked item that is not in a case comes from. */
function sourceHint(item: CosmeticItem) {
  if (item.source === 'shop') return 'In the Shop'
  const level = LEVEL_UNLOCKS.find(unlock => unlock.kind === 'item' && unlock.item === item.id)
  if (item.source === 'level' && level) return `Career level ${level.level}`
  const challenge = ACCOUNT_CHALLENGES.find(c => c.reward === item.id)
  return challenge ? `Challenge: ${challenge.label}` : 'Earned, not found in cases'
}

/** A progress bar: ink fill on paper, the count beside it. `aria` names what it measures. */
function bar(value: number, goal: number, aria: string, done: boolean) {
  const pct = goal ? Math.min(100, value / goal * 100) : 0
  return `<span class="challenge-bar${done ? ' done' : ''}" role="progressbar" aria-label="${escape(aria)}" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="${value}">
    <i style="width:${pct.toFixed(1)}%"></i></span><span class="challenge-count">${done ? 'Done' : `${number(value)} / ${number(goal)}`}</span>`
}

/** The Challenges tab: the chosen gun's four tiers, Diamond, and the account challenges that pay Ink. */
function challengesHtml(state: ChallengeState, gun: WeaponName) {
  const tiers = WEAPON_TIERS.map(tier => {
    const p = tierProgress(state, gun, tier)
    const status = p.done ? 'done' : p.blocked ? 'blocked' : 'open'
    return `<li class="challenge-row" data-status="${status}">
      <span class="challenge-swatch${p.done ? '' : ' locked'}">${camoSwatch(tier.camo)}</span>
      <span class="challenge-text"><b>Tier ${tier.tier} · ${escape(CATALOGUE.find(i => i.id === `camo:${tier.camo}`)!.name)}</b>
        <small>${escape(tier.label(tier.goal))}${p.blocked && !p.done ? ` · after Tier ${tier.tier - 1}` : ''}</small></span>
      <span class="challenge-progress">${bar(p.value, p.goal, `${WEAPON_LABELS[gun]} tier ${tier.tier}`, p.done)}</span>
    </li>`
  }).join('')
  const mastered = masteredCount(state), all = CHALLENGE_WEAPONS.length
  const diamondDone = state.done.includes('diamond')
  const pips = CHALLENGE_WEAPONS.map(name => `<i class="${weaponMastered(state, name) ? 'on' : ''}" title="${WEAPON_LABELS[name]}${weaponMastered(state, name) ? ': mastered' : ''}"></i>`).join('')
  const account = ACCOUNT_CHALLENGES.map(challenge => {
    const p = accountProgress(state, challenge)
    return `<li class="challenge-row account" data-status="${p.done ? 'done' : 'open'}">
      <span class="challenge-text"><b>${escape(challenge.title)}</b><small>${escape(challenge.label)}</small></span>
      <span class="challenge-reward">+${number(challenge.ink)} Ink</span>
      <span class="challenge-progress">${bar(p.value, p.goal, challenge.label, p.done)}</span>
    </li>`
  }).join('')
  return `<ol class="challenge-list" aria-label="${WEAPON_LABELS[gun]} camo challenges">${tiers}</ol>
    <div class="challenge-diamond${diamondDone ? ' done' : ''}">
      <span class="challenge-swatch${diamondDone ? '' : ' locked'}">${camoSwatch('diamond')}</span>
      <span class="challenge-text"><b>Diamond</b><small>Finish Tier 4 on every gun. Diamond then works on all of them.</small></span>
      <span class="challenge-pips" role="img" aria-label="${mastered} of ${all} guns mastered">${pips}<em>${mastered} / ${all}</em></span>
    </div>
    <h3 class="challenge-heading">Account</h3>
    <ol class="challenge-list">${account}</ol>`
}

function isEquipped(item: CosmeticItem, equipped: EquippedCosmetics, gun: WeaponName) {
  const key = cosmeticKey(item.id)
  if (item.kind === 'watch') return equipped.watch === key
  if (item.kind === 'charm') return equipped.charm === key
  if (item.kind === 'knife') return equipped.knife === key
  if (item.kind === 'gloves') return equipped.gloves === key
  return equipped.camos[gun] === key
}

/** The places a part can go, in the order the gunsmith shows them (front of the gun to the back). */
const GUNSMITH_SLOTS: AttachmentSlot[] = ['muzzle', 'side', 'sight', 'grip', 'magazine']
/**
 * A gun's numbers as bars, plain and as built: `base` is the gun as it comes, `now` with its parts on, both
 * 0 to 1. Damage, fire rate and range are the gun's own; control follows its kick, handling how fast it
 * comes up to the eye, reload how long a reload takes.
 */
function gunStats(gun: WeaponName) {
  const rules = WEAPON_RULES[gun as keyof typeof WEAPON_RULES], fx = attachmentEffects(gun)
  const bar = (value: number) => Math.min(1, Math.max(0.04, value))
  const steady = fx.yaw < 1 ? 0.92 : 1
  const rows = [
    { label: 'Damage', base: bar(rules.damage / 100), now: bar(rules.damage / 100) },
    { label: 'Fire rate', base: bar(1 / rules.interval / 15), now: bar(1 / rules.interval / 15) },
    { label: 'Range', base: bar(rules.range / 220), now: bar(rules.range / 220) },
    { label: 'Control', base: bar(1 - rules.kick / 0.125), now: bar(1 - rules.kick * fx.kick * steady / 0.125) },
    { label: 'Handling', base: 0.55, now: bar(0.55 * fx.aim) },
    { label: 'Reload', base: bar(1 - rules.reload / 4.8), now: bar(1 - rules.reload * fx.reload / 4.8) },
  ]
  return { rows, plainMagazine: rules.capacity, magazine: Math.round(rules.capacity * fx.capacity), quiet: fx.quiet, zoom: fx.zoom }
}

const tile = (item: CosmeticItem) => `<div class="armory-tile" style="--rarity:${RARITY_INFO[item.rarity].css}">
  ${cosmeticIcon(item)}<span>${escape(item.name)}</span></div>`

/** One reel of an opening: its strip, how far it travels and whether it has stopped. */
type Spin = { opening: CaseOpening; reel: HTMLElement; strip: HTMLElement; tile: number; width: number; distance: number; end: number
  animation: Animation | null; done: boolean }

/** Share of each rarity in a case, for the odds line under the case. */
function odds() {
  return caseOdds().map(({ rarity, share }) => `<span style="--rarity:${RARITY_INFO[rarity].css}">${RARITY_INFO[rarity].label} ${(share * 100).toFixed(share < 0.1 ? 1 : 0)}%</span>`).join('')
}

class Armory {
  private preview = new ArmoryPreview()
  /** The item under the pointer, shown on the live model without wearing it. */
  private peek: string | null = null
  private sliding = false
  private body!: HTMLElement
  private kind: Tab = 'watch'
  private gun: WeaponName = 'ak'
  private spinning = false
  private reels!: HTMLElement
  private result!: HTMLElement
  private results!: HTMLElement
  private openButton!: HTMLButtonElement
  private openManyButton!: HTMLButtonElement
  private balance!: HTMLElement

  /** The place on the gun the gunsmith is showing the parts for. */
  private slot: AttachmentSlot = 'sight'

  build(body: HTMLElement) {
    this.body = body
    body.classList.add('armory')
    body.innerHTML = `
      <div class="armory-bank">
        <span class="armory-ink"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c3 5 7 9 7 13a7 7 0 0 1-14 0c0-4 4-8 7-13z" fill="currentColor"/></svg>
          <strong></strong> Ink</span>
        <small>Earned every game: 10 a round, 1 a kill, 2 a headshot.</small>
      </div>
      <section class="armory-case" aria-label="${CASE.name}">
        <div class="armory-case-head">
          <div><h3>${CASE.name}</h3><p class="armory-odds">${odds()}</p></div>
          <div class="armory-buttons">
            <button class="armory-open" type="button">Open · ${CASE.price} Ink</button>
            <button class="armory-open armory-open-many" type="button">Open ${MULTI} · ${CASE.price * MULTI} Ink</button>
          </div>
        </div>
        <div class="armory-reels" hidden></div>
        <p class="armory-result" role="status"></p>
        <div class="armory-results" hidden></div>
      </section>
      <div class="armory-tabs" role="tablist">${KINDS.map(({ kind, label }) => `<button type="button" role="tab" data-kind="${kind}">${label}</button>`).join('')}</div>
      <div class="armory-guns" hidden>${GUNS.map(({ name, label }) => `<button type="button" data-gun="${name}">${label}</button>`).join('')}</div>
      <div class="armory-stage"></div>
      <p class="armory-hint"></p>
      <div class="armory-grid"></div>
      <div class="armory-challenges" hidden></div>
      <div class="armory-attachments" hidden></div>`
    this.reels = body.querySelector('.armory-reels')!
    this.result = body.querySelector('.armory-result')!
    this.results = body.querySelector('.armory-results')!
    this.openButton = body.querySelector('.armory-open')!
    this.openManyButton = body.querySelector('.armory-open-many')!
    this.balance = body.querySelector('.armory-ink strong')!
    body.querySelector('.armory-stage')!.append(this.preview.element)
    const grid = body.querySelector<HTMLElement>('.armory-grid')!
    const point = (event: Event) => {
      const id = (event.target as HTMLElement).closest<HTMLElement>('[data-item]')?.dataset.item ?? null
      if (id === this.peek) return
      this.peek = id
      this.showPreview()
    }
    grid.addEventListener('pointerover', point)
    grid.addEventListener('focusin', point)
    grid.addEventListener('pointerleave', () => { this.peek = null; this.showPreview() })
    this.openButton.addEventListener('click', () => this.open(1))
    this.openManyButton.addEventListener('click', () => this.open(MULTI))
    this.results.addEventListener('click', event => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-wear]')
      const item = button && CATALOGUE.find(entry => entry.id === button.dataset.wear)
      if (item && !isEquipped(item, loadProfile().equipped, this.gun)) toggleEquip(item.id, this.gun)
    })
    body.querySelectorAll<HTMLElement>('[data-kind]').forEach(button => button.addEventListener('click', () => { this.kind = button.dataset.kind as Tab; this.render() }))
    body.querySelectorAll<HTMLElement>('[data-gun]').forEach(button => button.addEventListener('click', () => { this.gun = button.dataset.gun as WeaponName; this.render() }))
    body.querySelector('.armory-grid')!.addEventListener('click', event => {
      const card = (event.target as HTMLElement).closest<HTMLElement>('[data-item]')
      if (card && !card.hasAttribute('aria-disabled')) toggleEquip(card.dataset.item!, this.gun)
    })
    const fittings = body.querySelector<HTMLElement>('.armory-attachments')!
    fittings.addEventListener('click', event => {
      const place = (event.target as HTMLElement).closest<HTMLElement>('[data-slot]')
      if (place) { this.slot = place.dataset.slot as AttachmentSlot; this.render(); return }
      const button = (event.target as HTMLElement).closest<HTMLElement>('[data-fit]')
      if (!button) return
      const id = button.dataset.fit as AttachmentId
      setFitted(this.gun, id, id in fittedOn(this.gun) ? null : 0)
    })
    // Sliding a part along the gun moves it on the live model at once; the list is only redrawn on fit or removal.
    fittings.addEventListener('input', event => {
      const slider = event.target as HTMLInputElement
      if (!slider.dataset.place) return
      this.sliding = true
      setFitted(this.gun, slider.dataset.place as AttachmentId, Number(slider.value) / 100)
      this.sliding = false
    })
    onAttachmentsChange(() => { if (this.sliding) this.showPreview(); else this.render() })
    onProfileChange(() => this.render())
    this.render()
  }

  render() {
    if (!this.body) return
    const profile = loadProfile()
    this.balance.textContent = ink(profile.ink)
    this.openButton.disabled = this.spinning || profile.ink < CASE.price
    this.openButton.title = profile.ink < CASE.price ? `You need ${CASE.price - profile.ink} more Ink` : ''
    this.openManyButton.disabled = this.spinning || profile.ink < CASE.price * MULTI
    this.openManyButton.title = profile.ink < CASE.price * MULTI ? `You need ${CASE.price * MULTI - profile.ink} more Ink for ${MULTI} cases` : ''
    // The x5 results' Wear buttons follow what is worn now.
    this.results.querySelectorAll<HTMLButtonElement>('[data-wear]').forEach(button => {
      const item = CATALOGUE.find(entry => entry.id === button.dataset.wear)!
      const worn = isEquipped(item, profile.equipped, this.gun)
      button.textContent = worn ? 'Worn' : 'Wear'
      button.setAttribute('aria-pressed', String(worn))
    })
    this.body.dataset.tab = this.kind
    this.body.querySelectorAll<HTMLElement>('[data-kind]').forEach(button => button.setAttribute('aria-selected', String(button.dataset.kind === this.kind)))
    const guns = this.body.querySelector<HTMLElement>('.armory-guns')!
    guns.hidden = this.kind !== 'camo' && this.kind !== 'challenges' && this.kind !== 'attachments'
    guns.querySelectorAll<HTMLElement>('[data-gun]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.gun === this.gun))
      button.classList.toggle('mastered', weaponMastered(profile.challenges, button.dataset.gun as WeaponName))
    })
    this.showPreview()
    this.body.querySelector('.armory-hint')!.textContent = this.kind === 'camo'
      ? 'A camo covers one gun type. Challenge camos are earned per gun. Pack-a-Punched guns wear the Pack-a-Punch camo.'
      : this.kind === 'challenges' ? `Each gun's tiers unlock a camo for that gun, in order. Tier 4 on all ${CHALLENGE_WEAPONS.length} guns unlocks Diamond.`
      : this.kind === 'attachments' ? 'Attachments change how the gun handles. Each gun levels up with its kills (zombies or players), and levels open its parts. One part to each slot; slide a part where you like.'
      : this.kind === 'knife' ? 'Your knife slashes with V and shows off when you stand still.'
      : 'Click something you own to wear it; click again to take it off.'
    const grid = this.body.querySelector<HTMLElement>('.armory-grid')!, challenges = this.body.querySelector<HTMLElement>('.armory-challenges')!
    const fittings = this.body.querySelector<HTMLElement>('.armory-attachments')!
    fittings.hidden = this.kind !== 'attachments'
    if (this.kind === 'attachments') {
      const fitted = fittedOn(this.gun)
      grid.hidden = challenges.hidden = true
      grid.innerHTML = ''
      // The gun's own level, from its kills: it is what opens the parts below.
      const level = gunLevelOf(this.gun), kills = gunKills(this.gun), top = level >= GUN_LEVEL.max
      const into = top ? 1 : (kills - killsForLevel(level)) / GUN_LEVEL.kills
      const head = `<div class="armory-gun-level"><strong>Level ${level}</strong><span>${top ? 'Top level' : `${(killsForLevel(level + 1) - kills).toLocaleString('en-GB')} kills to level ${level + 1}`}</span>
        <i role="progressbar" aria-label="Progress to the next level" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(into * 100)}"><b style="width:${Math.round(into * 100)}%"></b></i></div>`
      // The gunsmith: the gun above, a box for each place a part goes, what the build does to the gun, and the
      // parts that go in the chosen place.
      const parts = ATTACHMENTS.filter(id => ATTACHMENT_INFO[id].guns.includes(this.gun))
      const slots = GUNSMITH_SLOTS.filter(slot => parts.some(id => ATTACHMENT_INFO[id].slot === slot))
      if (!slots.includes(this.slot)) this.slot = slots[0] ?? 'sight'
      const inSlot = (slot: AttachmentSlot) => parts.find(id => ATTACHMENT_INFO[id].slot === slot && id in fitted)
      const count = slots.filter(inSlot).length
      const boxes = slots.map(slot => {
        const id = inSlot(slot), open = parts.some(part => ATTACHMENT_INFO[part].slot === slot && attachmentUnlocked(this.gun, part))
        return `<button type="button" class="gs-slot${id ? ' on' : ''}${open ? '' : ' locked'}" data-slot="${slot}" aria-pressed="${slot === this.slot}">
          <em>${SLOT_LABELS[slot]}</em><strong>${id ? escape(ATTACHMENT_INFO[id].label) : open ? 'Empty' : 'Locked'}</strong><i aria-hidden="true"></i></button>`
      }).join('')
      const options = parts.filter(id => ATTACHMENT_INFO[id].slot === this.slot).map(id => {
        const info = ATTACHMENT_INFO[id], on = id in fitted, open = attachmentUnlocked(this.gun, id)
        return `<div class="armory-fitting${on ? ' on' : ''}${open ? '' : ' locked'}">
          <div><strong>${escape(info.label)}</strong><span>${escape(info.does)}</span><small>${escape(info.costs)}</small></div>
          ${on && info.movable ? `<label>Back<input type="range" min="-100" max="100" step="5" value="${Math.round((fitted[id] ?? 0) * 100)}" data-place="${id}" aria-label="Where the ${escape(info.label)} sits">Forward</label>` : '<span></span>'}
          ${open ? `<button type="button" data-fit="${id}" aria-pressed="${on}">${on ? 'Take off' : 'Fit'}</button>`
            : `<button type="button" disabled>Level ${UNLOCK_LEVEL[id]}</button>`}
        </div>`
      }).join('')
      const stats = gunStats(this.gun)
      fittings.innerHTML = `<div class="gunsmith">
        <header class="gs-head"><div class="gs-title"><small>Gunsmith</small><h3>${escape(WEAPON_RULES[this.gun as keyof typeof WEAPON_RULES]?.label ?? this.gun)}</h3></div>${head}
          <div class="gs-pips" role="img" aria-label="${count} of ${slots.length} places filled">${slots.map(slot => `<i class="${inSlot(slot) ? 'on' : ''}"></i>`).join('')}<em>Fitted ${count} / ${slots.length}</em></div></header>
        <div class="gs-slots">${boxes}</div>
        <div class="gs-lower">
          <div class="gs-stats">${stats.rows.map(row => {
            const low = Math.min(row.base, row.now) * 100, change = Math.abs(row.now - row.base) * 100
            return `<div class="gs-stat"><span>${row.label}</span><i role="progressbar" aria-label="${row.label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(row.now * 100)}"><b style="width:${low.toFixed(1)}%"></b>${
              change > 0.4 ? `<u class="${row.now > row.base ? 'up' : 'down'}" style="left:${low.toFixed(1)}%;width:${change.toFixed(1)}%"></u>` : ''}</i></div>`
          }).join('')}
            <div class="gs-mag"><span>Mag size</span><b class="${stats.magazine > stats.plainMagazine ? 'up' : ''}">${stats.magazine}</b>${stats.quiet ? '<span class="gs-tag">Silenced</span>' : ''}${stats.zoom > 1 ? `<span class="gs-tag">${stats.zoom}x zoom</span>` : ''}</div>
          </div>
          <div class="gs-options"><h4>${SLOT_LABELS[this.slot]}</h4>${options || '<p>Nothing fits here on this gun.</p>'}</div>
        </div>
      </div>`
      return
    }
    grid.hidden = this.kind === 'challenges'
    challenges.hidden = this.kind !== 'challenges'
    if (this.kind === 'challenges') { challenges.innerHTML = challengesHtml(profile.challenges, this.gun); grid.innerHTML = ''; return }
    const items = CATALOGUE.filter(entry => entry.kind === this.kind)
    grid.innerHTML = items.map(item => {
      const key = cosmeticKey(item.id)
      const owned = item.kind === 'camo' ? ownsCamo(profile, key as CamoId, this.gun) : profile.owned.includes(item.id)
      const worn = owned && isEquipped(item, profile.equipped, this.gun)
      // A locked challenge camo says what earns it, as does anything from the Shop, a level or a challenge; a locked case item stays a mystery.
      const name = owned || item.challenge || item.source ? escape(item.name) : 'Locked'
      const line = !owned && item.challenge ? escape(unlockHint(key as ChallengeCamoId)) : !owned && item.source ? escape(sourceHint(item))
        : `${RARITY_INFO[item.rarity].label}${worn ? ' · worn' : ''}`
      return `<button type="button" class="armory-item${worn ? ' worn' : ''}${item.challenge ? ' challenge' : ''}${key === 'diamond' ? ' diamond' : ''}" data-item="${item.id}" style="--rarity:${RARITY_INFO[item.rarity].css}"
        ${owned ? '' : 'aria-disabled="true"'} aria-pressed="${worn}" title="${escape(item.blurb)}">
        ${cosmeticIcon(item)}
        <span class="armory-name">${name}</span>
        <span class="armory-rarity">${line}</span>
      </button>`
    }).join('')
  }

  /** The live model follows the tab, the gun picked, what is worn and what the pointer is on. */
  private showPreview() {
    const stage = this.body.querySelector<HTMLElement>('.armory-stage')!
    // Watches and gloves are worn on the hands, which the turntable does not show.
    stage.hidden = this.kind === 'watch' || this.kind === 'gloves'
    if (stage.hidden) return
    const equipped = loadProfile().equipped
    const peeked = this.peek ? CATALOGUE.find(entry => entry.id === this.peek) : undefined
    const key = peeked ? cosmeticKey(peeked.id) : null
    if (this.kind === 'knife') return this.preview.show({ knife: (peeked?.kind === 'knife' ? key : equipped.knife) as KnifeId })
    this.preview.show({
      fitted: { ...fittedOn(this.gun) },
      gun: this.gun,
      camo: (peeked?.kind === 'camo' ? key : equipped.camos[this.gun] ?? null) as CamoId | null,
      charm: (peeked?.kind === 'charm' ? key : equipped.charm) as CharmId | null,
    })
  }

  /**
   * Spend the Ink for `count` cases, then let their strips run: fast at first, easing to a stop on the items
   * already won. Several reels stop one after another; a tap on a spinning reel stops it at once.
   */
  private open(count: number) {
    if (this.spinning) return
    const openings = openCases(count)
    if (!openings) return
    this.spinning = true
    this.render()
    const multi = openings.length > 1, size = multi ? SMALL_TILE : TILE
    this.reels.hidden = false
    this.reels.classList.toggle('multi', multi)
    this.result.textContent = ''
    this.results.hidden = true
    this.results.innerHTML = ''
    this.body.querySelector('.armory-case')!.classList.remove('mythic-win')
    this.reels.innerHTML = openings.map(({ item, strip }) => `<div class="armory-reel" style="--rarity:${RARITY_INFO[item.rarity].css}" title="Tap to stop">
      <div class="armory-strip">${strip.map(tile).join('')}</div><i class="armory-marker" aria-hidden="true"></i><i class="armory-burst" aria-hidden="true"></i></div>`).join('')
    // The Open click is the user gesture that lets the page make sound.
    synthContext()
    const start = performance.now()
    const spins = openings.map((opening, i): Spin => {
      const reel = this.reels.children[i] as HTMLElement, strip = reel.querySelector<HTMLElement>('.armory-strip')!
      const width = reel.clientWidth || 600
      // Land somewhere inside the winning tile, not always dead centre, as a real reel would.
      const jitter = (Math.random() - 0.5) * size * 0.6
      const distance = opening.winIndex * size + size / 2 - width / 2 + jitter
      const duration = reducedMotion() ? SHORT_SPIN + i * 60 : multi ? MULTI_SPIN + i * STAGGER : SINGLE_SPIN
      const animation = strip.animate?.([{ transform: 'translateX(0px)' }, { transform: `translateX(${-distance}px)` }],
        { duration, easing: 'cubic-bezier(0.06, 0.72, 0.14, 1)', fill: 'forwards' }) ?? null
      return { opening, reel, strip, tile: size, width, distance, end: start + duration, animation, done: false }
    })
    for (const spin of spins) {
      if (!spin.animation) { this.stopReel(spin, spins); continue }
      spin.animation.onfinish = () => this.stopReel(spin, spins)
      // Skip: the reel jumps to its result (a finished animation fires onfinish, which does the rest).
      spin.reel.addEventListener('pointerdown', () => { if (!spin.done) { spin.end = 0; spin.animation!.finish() } })
    }
    if (spins.some(spin => !spin.done)) this.tickReels(spins)
  }

  /** One reel has stopped on its item: light it up, play its win, and wrap up once the last one stops. */
  private stopReel(spin: Spin, spins: Spin[]) {
    if (spin.done) return
    spin.done = true
    const { item } = spin.opening
    playReelWin(item.rarity)
    spin.strip.style.transform = `translateX(${-spin.distance}px)`
    spin.strip.children[spin.opening.winIndex]?.classList.add('winner')
    spin.reel.classList.add('won')
    spin.reel.removeAttribute('title')
    if (item.rarity === 'mythic') {
      spin.reel.classList.add('mythic')
      this.body.querySelector('.armory-case')!.classList.add('mythic-win')
    }
    if (spins.every(s => s.done)) this.finishOpening(spins.map(s => s.opening))
  }

  private finishOpening(openings: CaseOpening[]) {
    this.spinning = false
    if (openings.length === 1) {
      const { item, duplicate, refund } = openings[0]
      const info = RARITY_INFO[item.rarity]
      this.result.innerHTML = `<strong class="armory-result-rarity" data-rarity="${item.rarity}" style="color:${info.css}">${info.label}</strong> ${escape(item.name)}${duplicate ? ` · already yours, ${refund} Ink back` : ''}
        ${duplicate ? '' : '<button type="button" class="armory-equip">Wear it</button>'}`
      this.result.querySelector('.armory-equip')?.addEventListener('click', () => {
        if (!isEquipped(item, loadProfile().equipped, this.gun)) toggleEquip(item.id, this.gun)
        this.kind = item.kind
        this.render()
      })
    } else {
      const refunds = openings.reduce((sum, opening) => sum + opening.refund, 0)
      const fresh = openings.filter(opening => !opening.duplicate).length
      this.result.textContent = `${fresh} new${refunds ? ` · ${refunds} Ink back for duplicates` : ''}`
      this.results.innerHTML = openings.map(({ item, duplicate, refund }) => {
        const info = RARITY_INFO[item.rarity]
        return `<div class="armory-won" data-rarity="${item.rarity}" style="--rarity:${info.css}" title="${escape(item.blurb)}">
          ${cosmeticIcon(item)}<b>${escape(item.name)}</b><small style="color:${info.css}">${info.label}</small>
          ${duplicate ? `<span class="armory-won-refund">+${refund} Ink</span>` : `<span class="armory-won-new">NEW</span><button type="button" class="armory-equip" data-wear="${item.id}">Wear</button>`}
        </div>`
      }).join('')
      this.results.hidden = false
    }
    this.render()
  }

  /**
   * A slot machine's click for every tile that slides under the marker, read off the strip as it moves, so
   * the ticks slow with the reel. Several reels would click into noise, so there is one tick stream, taken
   * from the reel furthest from stopping. At most one tick every 28 ms while the strip is a blur.
   */
  private tickReels(spins: Spin[]) {
    let source: Spin | null = null, last = -1, lastX = 0, lastTime = performance.now(), lastTick = 0
    const frame = (now: number) => {
      const running = spins.filter(spin => !spin.done && spin.end > 0)
      if (!running.length) return
      const spin = running.reduce((a, b) => b.end > a.end ? b : a)
      const x = -new DOMMatrixReadOnly(getComputedStyle(spin.strip).transform).m41
      const tile = Math.floor((x + spin.width / 2) / spin.tile)
      if (spin !== source) { source = spin; last = tile; lastX = x; lastTime = now }
      const speed = Math.abs(x - lastX) / Math.max(1, now - lastTime)
      if (last >= 0 && tile !== last && now - lastTick >= 28) { playReelTick(Math.min(1, speed / 2.5)); lastTick = now }
      last = tile; lastX = x; lastTime = now
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }
}

const armory = new Armory()

/** Dead Ink's Armory: add to the menu copy's `pages`. */
export const ARMORY_PAGE: MenuExtraPage = { id: 'armory', label: 'Armory', title: 'Armory', build: body => armory.build(body), show: () => armory.render() }

/** Dead Ink's home page record: best round as tally marks, the last game and the Ink balance. */
export function deadInkHome(slot: HTMLElement) {
  slot.classList.add('dead-ink-record')
  const render = (profile: Profile) => {
    const last = profile.last
    const level = levelOf(profile.xp).level
    slot.innerHTML = `
      <div class="dead-ink-level" title="${rankName(level)}">${rankBadge(level, 40)}<span>Level ${level}${profile.prestige ? ` · P${profile.prestige}` : ''}</span></div>
      <div class="dead-ink-best"><span>Best round</span><b>${profile.bestRound ? (profile.bestRound <= 5 ? tallySvg(profile.bestRound) : `<em>${profile.bestRound}</em>`) : '<em>–</em>'}</b></div>
      <div><span>Last game</span><strong>${last ? `Round ${last.round} · ${last.kills} kills` : 'None yet'}</strong>${last ? `<small>+${ink(last.ink)} Ink</small>` : ''}</div>
      <div><span>Ink</span><strong>${ink(profile.ink)}</strong></div>`
  }
  render(loadProfile())
  onProfileChange(render)
}

/**
 * Turn on Dead Ink's cosmetics: the menu skin, and the equipped watch, charm, camos and knife on the
 * first-person arms, kept in step with the Armory. Returns a function that takes it all off again.
 */
export function installCosmetics(weapons: { setCosmetics(cosmetics: EquippedCosmetics | null): void }) {
  applyDeadInkMenuSkin()
  // A gun's level is its kills, which the profile keeps with the camo challenges.
  setGunKills(name => loadProfile().challenges.weapons[name]?.kills ?? 0)
  weapons.setCosmetics(equippedCosmetics())
  const stop = onProfileChange(() => weapons.setCosmetics(equippedCosmetics()))
  // Fitting or moving an attachment re-dresses the gun in hand.
  const stopFittings = onAttachmentsChange(() => weapons.setCosmetics(equippedCosmetics()))
  return () => { stop(); stopFittings(); weapons.setCosmetics(null); delete document.body.dataset.deadInk }
}

/** Scope the Dead Ink menu skin to this page; the hostage mission never sets it. */
export function applyDeadInkMenuSkin() { document.body.dataset.deadInk = 'true' }
