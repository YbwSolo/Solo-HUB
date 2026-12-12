import * as THREE from 'three'
import { CHAPTERS, PROLOGUE, chapterOpen, GOONS, HEAT, coldHeat, coolHeat, crowd, goonHealth, grade, heatUp, newRun, scoreKill, stageCount, stepRun, waveKinds,
  type Chapter, type GoonKind, type Grade, type Heat, type HeatEvent, type Line, type Run, type Spot, type Stage } from './rules'
import { crewName, onCrewChange } from './crew'
import { HOUSE } from './trade-rules'
import { LOCKUP } from './trade-rules'

/**
 * Get Back, running (Solo Hub, our own). A chapter is a walk through a block: go to a place, fight what comes
 * out of it, go to the next, and at the end of it the one who runs the block. This keeps the chapter's place in
 * that walk, feeds the other side in, plays the cutscenes at each end, and draws what is the story's own on the
 * screen: the heat bar and the run of kills, the crew's lines, the result.
 *
 * The host (or a lone player) decides everything here; a guest's copy only follows what the host says
 * (`state` / `follow`), so every screen is in the same place in the story.
 */
// `roam`: The Roads (trade.ts). No stages and no cutscenes: the estate, the lock-up, and whoever comes.
export const PHASES = ['intro', 'go', 'fight', 'outro', 'done', 'roam'] as const
export type StoryPhase = typeof PHASES[number]
/** For the guests: the chapter, the stage, the phase, how many are left to deal with here, and the crew's name. */
export type StoryState = [chapter: number, stage: number, phase: number, left: number, crew: string]

export type StoryHost = {
  /** This game decides the story (the host, or alone). */
  runs(): boolean
  /** Everyone on their feet, this player included; and everyone's name, by player number. */
  players(): { id: number; feet: THREE.Vector3 }[]
  names(): string[]
  /** The middle of the block the chapter is set in. */
  origin: { x: number; z: number }
  /** The ground at a place in the block, or null where there is none. */
  floor(x: number, z: number): THREE.Vector3 | null
  spawn(kind: GoonKind, at: THREE.Vector3, health: number): boolean
  alive(): number
  /** How tough this difficulty makes them. */
  toughness(): number
  announce(text: string, seconds: number): void
  /** Put this player down at a place, looking at another. */
  setDown(at: THREE.Vector3, look: THREE.Vector3): void
  /** Tell the guests now, not at the next tick. */
  sync(): void
  /** How far along the crew is, for what a chapter needs: the name's level and the house's tier. */
  progress(): { name: number; house: number; /** Something else is going on (a visit, the police, a robber): a chapter waits. */ busy?: boolean }
  /** A chapter's fight is over before it was won (everyone woke up at home): whoever is still out goes. */
  clear(): void
  /** A stock sound for a moment of the story. */
  sound(kind: 'stage' | 'boil' | 'parry' | 'finish'): void
}

const SAVE_KEY = 'dead-ink-story'
type Save = { chapter: string; stage: number; best: Record<string, Grade>; prologue?: boolean }
function loadSave(): Save {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}') as Partial<Save>
    return { chapter: typeof raw.chapter === 'string' ? raw.chapter : CHAPTERS[0].id, stage: Number.isInteger(raw.stage) ? Math.max(0, raw.stage!) : 0, best: raw.best && typeof raw.best === 'object' ? raw.best : {}, prologue: raw.prologue === true }
  } catch { return { chapter: CHAPTERS[0].id, stage: 0, best: {} } }
}
function writeSave(save: Save) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)) } catch { /* for this game only */ } }
/** Where the next game of Get Back picks up, for the menu to say. */
export function storyProgress() {
  const save = loadSave()
  // The next chapter is the first not yet finished; with all of them finished, the get back is done.
  const next = CHAPTERS.find(c => !save.best[c.id]), chapter = next ?? CHAPTERS[CHAPTERS.length - 1]
  const stage = save.chapter === chapter.id ? Math.min(save.stage, chapter.stages.length - 1) : 0
  return { chapter, stage, best: save.best[chapter.id] ?? null, done: !next, finished: CHAPTERS.filter(c => !!save.best[c.id]).length, prologue: !!save.prologue }
}
/** The opening words have been seen (on this computer). */
export function sawPrologue() { writeSave({ ...loadSave(), prologue: true }) }
export function resetStoryProgress() { const save = loadSave(); writeSave({ ...save, stage: 0 }) }

/**
 * Somebody (the menu) wants to know when the story's progress changes. Kept from when there were two ways to play:
 * there is one now, the Get Back, and it is always the world with the lock-up in it.
 */
const playListeners = new Set<() => void>()
export function onPlayChange(listener: () => void) { playListeners.add(listener); return () => { playListeners.delete(listener) } }
const progressChanged = () => playListeners.forEach(listener => listener())

const lineSeconds = (line: Line) => Math.max(2.8, 1.3 + line.text.length * 0.055)

export class Story {
  active = false
  chapter: Chapter = CHAPTERS[0]
  stage = 0
  phase: StoryPhase = 'go'
  /** Still to deal with at this stage: waiting to come out, and out. */
  left = 0
  crew = crewName()
  run: Run = newRun()
  heat: Heat = coldHeat()
  /** A cutscene has the camera and nobody can move or be hurt. */
  get watching() { return this.active && (this.phase === 'intro' || this.phase === 'outro') }
  get fighting() { return this.active && this.phase === 'fight' }
  get roaming() { return this.active && this.phase === 'roam' }
  /** A chapter is being played: from its cutscene to its result. */
  get onJob() { return this.active && this.phase !== 'roam' }
  /** Every chapter is finished. */
  allDone = false

  readonly root = document.createElement('div')
  private bars = document.createElement('div')
  private caption = document.createElement('p')
  private speaker = document.createElement('strong')
  private words = document.createElement('span')
  private card = document.createElement('div')
  private skip = document.createElement('small')
  private meter = document.createElement('div')
  private fill = document.createElement('i')
  private count = document.createElement('b')
  private prompt = document.createElement('div')
  private says = document.createElement('ul')
  private flashText = document.createElement('div')
  private result = document.createElement('div')
  /** What the crew is working towards: the next chapter and what it needs, always on screen on the roads. */
  readonly panel = document.createElement('div')
  private opening = document.createElement('div')
  private openingLeft = 0
  /** The opening words count as seen once a frame of play has shown them, not when a game is set up behind the menu. */
  private openingSeen = true
  private armLabel = document.createElement('div')

  private queue: GoonKind[] = []
  private wave = 0
  private from = 0
  private feed = 0
  private clock = 0
  private doneFor = 0
  /** Roaming: everyone has been outside the next chapter's start since roaming began. */
  private away = false
  private mark: Grade = 'D'
  private flashFor = 0
  private said: { node: HTMLLIElement; left: number }[] = []
  private eye = new THREE.Vector3()
  private at = new THREE.Vector3()

  constructor(private host: StoryHost, parent: HTMLElement) {
    this.root.className = 'story'
    this.root.hidden = true
    this.bars.className = 'story-bars'
    this.caption.className = 'story-caption'
    this.caption.append(this.speaker, this.words)
    this.card.className = 'story-card'
    this.skip.className = 'story-skip'
    this.meter.className = 'story-heat'
    this.meter.append(this.fill, this.count)
    this.prompt.className = 'story-prompt'
    this.says.className = 'story-says'
    this.flashText.className = 'story-flash'
    this.result.className = 'story-result'
    this.armLabel.className = 'story-arm'
    this.panel.className = 'getback'
    this.opening.className = 'story-opening'
    this.opening.hidden = true
    this.root.append(this.bars, this.card, this.caption, this.skip, this.meter, this.prompt, this.says, this.flashText, this.armLabel, this.result, this.panel, this.opening)
    parent.append(this.root)
    // The crew's name can be changed on the Crew page at any time before the fighting starts: the game the host
    // is about to play is that crew's.
    onCrewChange(() => { if (this.host.runs()) { this.crew = crewName(); this.drawCard() } })
  }

  private drawCard() {
    this.card.replaceChildren(Object.assign(document.createElement('small'), { textContent: `Chapter ${this.chapter.number}` }), Object.assign(document.createElement('strong'), { textContent: this.chapter.title }), Object.assign(document.createElement('span'), { textContent: this.crew }))
  }

  private place([x, z]: Spot, y = 0) { return new THREE.Vector3(this.host.origin.x + x, y, this.host.origin.z + z) }
  private get current(): Stage { return this.chapter.stages[Math.min(this.stage, this.chapter.stages.length - 1)] }

  /** A new game of Get Back. The host picks up at the stage last reached (the intro only from the top); a guest waits to be told. */
  begin() {
    this.end()
    this.active = true
    this.root.hidden = false
    this.run = newRun(); this.heat = coldHeat()
    this.crew = crewName()
    this.queue = []; this.wave = 0; this.left = 0; this.clock = 0; this.doneFor = 0; this.away = false
    const progress = storyProgress()
    this.chapter = progress.chapter; this.allDone = progress.done
    this.stage = progress.stage
    // Everyone starts on the roads, at the lock-up; the chapters are there to be walked to.
    this.setPhase('roam')
    // The first time on this computer: what it is all for.
    if (!progress.prologue) {
      this.opening.replaceChildren(Object.assign(document.createElement('small'), { textContent: 'ThaStreetsOfLondon' }),
        ...PROLOGUE.map((line, i) => Object.assign(document.createElement(i === PROLOGUE.length - 1 ? 'strong' : 'p'), { textContent: line })),
        Object.assign(document.createElement('em'), { textContent: 'Any key' }))
      this.opening.hidden = false; this.openingLeft = 16; this.openingSeen = false
    } else { this.opening.hidden = true; this.openingSeen = true }
    if (this.host.runs()) this.host.sync()
  }

  end() {
    this.active = false
    this.root.hidden = true
    this.root.dataset.phase = ''
    for (const line of this.said) line.node.remove()
    this.said = []
    this.result.replaceChildren()
    this.opening.hidden = true
    this.setPrompt(null)
  }

  /** Put the opening words away (any key, or their time is up). */
  closeOpening() { if (this.opening.hidden) return false; this.opening.hidden = true; return true }

  /**
   * Everyone who was in the fight woke up at home: the chapter is still there to go back to, from the stage it
   * had reached. Whoever was still out goes.
   */
  fail() {
    if (!this.active || !this.host.runs() || this.phase === 'roam' || this.phase === 'done') return
    this.queue = []; this.left = 0
    this.host.clear()
    this.host.announce('They got you. The job is still there when you are ready.', 4)
    this.setPhase('roam')
    this.host.sync()
  }

  /** Where the next chapter starts, while it is open and on the roads. */
  private startPoint() {
    if (!this.active || this.allDone || this.phase !== 'roam') return null
    const { name, house } = this.host.progress()
    if (!chapterOpen(this.chapter, name, house)) return null
    const [x, z] = this.stage > 0 ? this.chapter.stages[this.stage].at : this.chapter.start
    return { at: this.place([x, z]), radius: this.stage > 0 ? Math.min(6, this.chapter.stages[this.stage].radius) : 4.5 }
  }

  /** Where this player starts (or is put back for the outro): by the way in, each a step from the next. */
  startPlace(id: number) {
    // On the roads you start at your own door.
    if (this.phase === 'roam') {
      const at = this.host.floor(this.host.origin.x + LOCKUP.door[0] + (id - 1.5) * 1.4, this.host.origin.z + LOCKUP.door[1] - 2) ?? this.place([LOCKUP.door[0] + (id - 1.5) * 1.4, LOCKUP.door[1] - 2])
      return { at, look: this.place(LOCKUP.bench, at.y + 1.4) }
    }
    const [x, z] = this.stage === 0 || this.phase === 'intro' ? this.chapter.start : this.current.at
    const back = this.stage === 0 || this.phase === 'intro' ? 0 : -(this.current.radius + 3)
    const at = this.host.floor(this.host.origin.x + x + back, this.host.origin.z + z + (id - 1.5) * 1.5) ?? this.place([x + back, z + (id - 1.5) * 1.5])
    const look = this.place(this.current.at, at.y + 1.6)
    return { at, look }
  }

  private setPhase(phase: StoryPhase) {
    const changed = phase !== this.phase || this.root.dataset.phase !== phase
    this.phase = phase
    this.root.dataset.phase = phase
    this.clock = 0
    if (!changed) return
    if (phase === 'intro') this.drawCard()
    if (phase === 'go') this.host.announce(this.current.go, 3)
    if (phase === 'roam') { this.away = false; this.result.replaceChildren(); progressChanged(); this.drawPanel(0) }
    if (phase === 'fight') { this.host.announce(this.current.fight, 2.4); this.host.sound('stage') }
    if (phase === 'done') this.showResult()
    this.skip.textContent = phase === 'intro' || phase === 'outro' ? (this.host.runs() ? 'Enter skips' : 'The host can skip') : ''
  }

  /** The host skips a cutscene for everyone. */
  skipScene() {
    if (!this.watching || !this.host.runs()) return false
    this.afterScene()
    return true
  }
  private afterScene() {
    if (this.phase === 'intro') { this.setPhase('go') }
    else if (this.phase === 'outro') { this.finishChapter() }
    this.host.sync()
  }

  private finishChapter() {
    this.mark = grade(this.run, this.chapter.par * (1 + 0.5 * (this.host.names().length - 1)) / Math.max(1, this.host.names().length))
    const save = loadSave(), order = ['S', 'A', 'B', 'C', 'D']
    const old = save.best[this.chapter.id]
    if (!old || order.indexOf(this.mark) < order.indexOf(old)) save.best[this.chapter.id] = this.mark
    // On to the next chapter, when there is one.
    writeSave({ ...save, chapter: (CHAPTERS[CHAPTERS.indexOf(this.chapter) + 1] ?? this.chapter).id, stage: 0 })
    this.setPhase('done')
    progressChanged()
  }

  private showResult() {
    const run = this.run, minutes = Math.floor(run.seconds / 60), seconds = Math.floor(run.seconds % 60)
    const row = (label: string, value: string) => { const li = document.createElement('li'); li.append(Object.assign(document.createElement('span'), { textContent: label }), Object.assign(document.createElement('b'), { textContent: value })); return li }
    const list = document.createElement('ul')
    list.append(row('Score', String(run.score)), row('Dropped', String(run.kills)), row('Finishers', String(run.finishers)), row('Parries', String(run.parries)),
      row('Best run', `x${run.best}`), row('Time', `${minutes}:${String(seconds).padStart(2, '0')}`))
    this.result.replaceChildren(Object.assign(document.createElement('small'), { textContent: `Chapter ${this.chapter.number} · ${this.chapter.title}` }),
      Object.assign(document.createElement('strong'), { textContent: this.mark, className: `mark mark-${this.mark}` }),
      Object.assign(document.createElement('em'), { textContent: `${this.chapter.place} belongs to ${this.crew}` }), list)
    // The last one: the end of the story (the roads go on).
    if (this.chapter === CHAPTERS[CHAPTERS.length - 1]) this.result.append(Object.assign(document.createElement('h2'), { textContent: 'THE GET BACK' }),
      Object.assign(document.createElement('p'), { textContent: 'The story is done. The roads are still yours: keep building.' }))
  }

  /** On the host: what the guests need to stand in the same place in the story. */
  state(): StoryState { return [CHAPTERS.indexOf(this.chapter), this.stage, PHASES.indexOf(this.phase), this.left, this.crew] }

  /** On a guest: the host's word. */
  follow(state: StoryState) {
    if (!this.active || this.host.runs() || !Array.isArray(state)) return
    const [chapter, stage, phase, left, crew] = state
    this.chapter = CHAPTERS[chapter] ?? CHAPTERS[0]
    this.crew = typeof crew === 'string' && crew ? crew.slice(0, 24) : this.crew
    const next = PHASES[phase] ?? 'go'
    const moved = stage !== this.stage
    this.stage = Math.max(0, Math.min(this.chapter.stages.length - 1, Math.floor(stage) || 0))
    this.left = left
    if (next === 'done' && this.phase !== 'done') { this.mark = grade(this.run, this.chapter.par * (1 + 0.5 * (this.host.names().length - 1)) / Math.max(1, this.host.names().length)); this.setPhase('done'); return }
    if (next !== this.phase || moved) { this.root.dataset.phase = ''; this.setPhase(next) }
  }

  // ---------------------------------------------------------------- what happened in the fight (each player's own)

  heatEvent(event: HeatEvent) {
    if (heatUp(this.heat, event)) { this.flash('BOILING OVER'); this.host.sound('boil') }
    if (event === 'parry') { this.run.parries++; this.flash('PARRY') }
  }
  /** A kill of this player's: what it scored. */
  kill(kind: GoonKind, finisher: boolean) {
    this.heatEvent(finisher ? 'finisher' : 'kill')
    return scoreKill(this.run, GOONS[kind].points, finisher)
  }
  hurt(amount: number) { this.run.hurt += amount; heatUp(this.heat, 'hurt') }

  /** A word across the middle of the screen for a moment. */
  flash(text: string) { this.flashText.textContent = text; this.flashFor = 0.9; this.flashText.dataset.on = 'true' }

  /** What is in the hand, and the key that changes it. */
  setArm(name: string, other: string) {
    const text = `${name}\n${other}`
    if (this.armLabel.dataset.text === text) return
    this.armLabel.dataset.text = text
    this.armLabel.replaceChildren(Object.assign(document.createElement('strong'), { textContent: name }), Object.assign(document.createElement('small'), { textContent: other }))
  }

  /** What the F key would do now, or nothing. */
  setPrompt(text: string | null) {
    const shown = text ?? ''
    if (this.prompt.textContent !== shown) this.prompt.textContent = shown
  }

  /** Somebody said something: their name and the line, for a few seconds. */
  say(name: string, text: string) {
    if (!this.active || !text) return
    const node = document.createElement('li')
    node.append(Object.assign(document.createElement('b'), { textContent: name }), Object.assign(document.createElement('span'), { textContent: text }))
    this.says.append(node)
    this.said.push({ node, left: 4.2 })
    while (this.said.length > 4) this.said.shift()!.node.remove()
  }

  /** What the guide shows: where to go, or what is left here. */
  guide(feetY: number): { text: string; label: string; point: THREE.Vector3 | null } | null {
    if (!this.active || this.watching || this.phase === 'done') return null
    if (this.phase === 'roam') {
      const start = this.startPoint()
      return start ? { text: `Chapter ${this.chapter.number} · ${this.chapter.title}: ${this.stage > 0 ? this.current.go : 'go when you are ready'}`, label: this.chapter.title, point: start.at.setY(feetY + 1.6) } : null
    }
    const stage = this.current
    if (this.phase === 'go') return { text: `${this.chapter.title}: ${stage.go}`, label: stage.go, point: this.place(stage.at, feetY + 1.6) }
    return { text: `${this.chapter.title}: ${stage.fight} · ${this.left} left`, label: stage.fight, point: null }
  }

  // ---------------------------------------------------------------- every frame

  update(dt: number) {
    if (!this.active) return
    this.clock += dt
    stepRun(this.run, this.phase === 'fight' || this.phase === 'go' ? dt : 0)
    coolHeat(this.heat, dt)
    this.drawHud(dt)
    if (this.watching) { this.scene(); return }
    if (this.phase === 'done') {
      this.doneFor += dt
      // The result, then back to the roads with the next chapter to work towards.
      if (this.doneFor > (this.allDoneAfter() ? 12 : 7) && this.host.runs()) {
        const progress = storyProgress()
        this.chapter = progress.chapter; this.stage = 0; this.allDone = progress.done; this.run = newRun()
        this.result.replaceChildren()
        this.setPhase('roam')
        this.host.sync()
      }
      return
    }
    if (!this.host.runs()) return
    if (this.phase === 'roam') {
      // Walk to where the next chapter starts and it starts.
      // Only once the crew has been away from it: waking up at your place (chapter one's garage is the lock-up)
      // does not throw you straight back in.
      const start = this.startPoint()
      const there = !!start && this.host.players().some(player => Math.hypot(player.feet.x - start.at.x, player.feet.z - start.at.z) < start.radius)
      if (start && !there) this.away = true
      if (start && there && this.away && !this.host.progress().busy) {
        this.run = newRun(); this.heat = coldHeat()
        this.setPhase(this.stage === 0 ? 'intro' : 'go')
        this.host.sync()
      }
      return
    }
    const stage = this.current
    if (this.phase === 'go') {
      const here = this.place(stage.at)
      if (this.host.players().some(player => Math.hypot(player.feet.x - here.x, player.feet.z - here.z) < stage.radius)) {
        this.wave = 0; this.queue = waveKinds(stage.waves[0], this.host.names().length); this.feed = 0.3
        this.left = stageCount(stage, this.host.names().length)
        this.setPhase('fight'); this.host.sync()
      }
      return
    }
    // The fight: a few out at a time, the rest behind them; the next wave when the last of this one is down.
    const alive = this.host.alive(), most = 4 + 2 * this.host.names().length
    this.feed -= dt
    if (this.queue.length && alive < most && this.feed <= 0) {
      const kind = this.queue[0], wave = stage.waves[this.wave]
      let placed = false
      for (let i = 0; i < wave.from.length && !placed; i++) {
        const [x, z] = wave.from[(this.from + i) % wave.from.length]
        const at = this.host.floor(this.host.origin.x + x + (Math.random() - 0.5) * 2.4, this.host.origin.z + z + (Math.random() - 0.5) * 2.4)
        if (at && this.host.spawn(kind, at, goonHealth(kind, this.host.names().length, this.host.toughness()))) placed = true
      }
      this.from++
      // One that found nowhere to stand is let go, so a fight can always be finished.
      this.queue.shift()
      this.feed = placed ? 0.5 : 0.1
    }
    // Counted again: someone may have come out just now.
    const out = this.host.alive()
    const left = this.queue.length + out + stage.waves.slice(this.wave + 1).reduce((sum, wave) => sum + crowd(wave.younger ?? 0, this.host.names().length) + crowd(wave.bat ?? 0, this.host.names().length) + (wave.boss ?? 0), 0)
    if (left !== this.left) { this.left = left }
    if (this.queue.length || out > 0 || this.clock < 1) return
    if (this.wave + 1 < stage.waves.length) {
      this.wave++; this.queue = waveKinds(stage.waves[this.wave], this.host.names().length); this.feed = 1.2
      this.host.announce('More of them', 1.6)
      return
    }
    // The stage is cleared: that is where the next game picks up.
    if (stage.after) this.host.announce(stage.after, 4.5)
    if (this.stage + 1 < this.chapter.stages.length) {
      this.stage++
      writeSave({ ...loadSave(), chapter: this.chapter.id, stage: this.stage })
      this.setPhase('go')
    } else this.setPhase('outro')
    this.host.sync()
  }

  /** The cutscene's words: one line at a time, and the next phase when they are all said. */
  private scene() {
    const lines = this.phase === 'intro' ? this.chapter.intro : this.chapter.outro
    let t = this.clock - (this.phase === 'intro' ? 2.6 : 0.6), index = -1, said = 0
    for (let i = 0; i < lines.length; i++) { const long = lineSeconds(lines[i]); if (t >= 0 && t < long) { index = i; said = t; break } t -= long }
    const line = index >= 0 ? lines[index] : null
    // The crew's lines go round the crew, by name.
    const names = this.host.names()
    const crewLine = lines.slice(0, index + 1).filter(l => l.who === 'crew').length - 1
    const who = !line ? '' : line.who === 'crew' ? names[crewLine % Math.max(1, names.length)] ?? 'You' : line.who === 'them' ? line.name ?? this.chapter.boss : ''
    if (this.speaker.textContent !== who) this.speaker.textContent = who
    const text = line?.text ?? ''
    if (this.words.textContent !== text) this.words.textContent = text
    this.caption.dataset.who = line?.who ?? ''
    this.caption.style.opacity = line ? String(Math.min(1, said / 0.3, (lineSeconds(line) - said) / 0.3)) : '0'
    this.card.style.opacity = this.phase === 'intro' ? String(Math.min(1, this.clock / 0.6) * (1 - THREE.MathUtils.smoothstep(this.clock, 2.2, 2.8))) : '0'
    const total = lines.reduce((sum, l) => sum + lineSeconds(l), 0) + (this.phase === 'intro' ? 2.6 : 0.6) + 0.4
    if (this.clock >= total && this.host.runs()) this.afterScene()
  }

  /** The cutscene's camera, while one runs: a slow line through the block, looking at where the story is. */
  camera(camera: THREE.PerspectiveCamera, reducedMotion: boolean) {
    if (!this.watching) return false
    const lines = this.phase === 'intro' ? this.chapter.intro : this.chapter.outro
    const total = lines.reduce((sum, l) => sum + lineSeconds(l), 0) + 3
    const k = reducedMotion ? 0.5 : THREE.MathUtils.smoothstep(this.clock, 0, total)
    const o = this.host.origin
    if (this.phase === 'intro') {
      const [sx, sz] = this.chapter.start
      this.eye.set(o.x + sx + 3 + k * 22, 7.4 - k * 4.6, o.z + sz - 6 + k * 9)
      this.at.set(o.x + sx + 36 + k * 6, 1.8, o.z + sz - 2 + k * 2)
    } else {
      const [x, z] = this.current.at
      this.eye.set(o.x + x + 9 - k * 13, 2.1 + k * 1.6, o.z + z + 8)
      this.at.set(o.x + x, 1.2, o.z + z)
    }
    camera.position.copy(this.eye)
    camera.lookAt(this.at)
    camera.updateMatrixWorld()
    return true
  }

  private allDoneAfter() { return this.chapter === CHAPTERS[CHAPTERS.length - 1] }

  /** The Get Back panel: what the crew is working towards. */
  private drawPanel(dt: number) {
    if (!this.opening.hidden && !this.openingSeen && dt > 0) { this.openingSeen = true; sawPrologue() }
    if (!this.opening.hidden && (this.openingLeft -= dt) <= 0) this.opening.hidden = true
    this.panel.hidden = this.phase !== 'roam'
    if (this.panel.hidden) return
    const { name, house } = this.host.progress(), chapter = this.chapter
    const key = `${chapter.id}|${this.stage}|${name}|${house}|${this.allDone}`
    if (this.panel.dataset.key === key) return
    this.panel.dataset.key = key
    const line = (ok: boolean, text: string) => Object.assign(document.createElement('li'), { textContent: text, className: ok ? 'ok' : '' })
    if (this.allDone) { this.panel.replaceChildren(Object.assign(document.createElement('small'), { textContent: 'The Get Back' }), Object.assign(document.createElement('strong'), { textContent: 'Done. The roads are yours.' })); return }
    const open = chapterOpen(chapter, name, house), list = document.createElement('ul')
    list.append(line(name >= chapter.needs.name, `A name on the estate: level ${chapter.needs.name}`), line(house >= chapter.needs.house, `The house: ${HOUSE[chapter.needs.house].name}`))
    this.panel.dataset.open = String(open)
    this.panel.replaceChildren(Object.assign(document.createElement('small'), { textContent: `The Get Back · ${CHAPTERS.indexOf(chapter)} of ${CHAPTERS.length} done` }),
      Object.assign(document.createElement('strong'), { textContent: `Chapter ${chapter.number}: ${chapter.title}` }),
      Object.assign(document.createElement('span'), { textContent: open ? (this.stage > 0 ? `Pick it up: ${chapter.stages[this.stage].go}` : `Open. ${chapter.boss} is waiting. Go when you are ready.`) : 'Before you can go after them:' }),
      ...(open ? [] : [list]))
  }

  private drawHud(dt: number) {
    this.drawPanel(dt)
    const heat = this.heat, share = Math.round(100 * heat.value / HEAT.full)
    this.fill.style.width = `${share}%`
    this.meter.dataset.boil = String(heat.boil > 0)
    const combo = this.run.combo > 1 ? `x${this.run.combo}` : ''
    if (this.count.textContent !== combo) this.count.textContent = combo
    this.meter.hidden = this.armLabel.hidden = this.watching || this.phase === 'done'
    if (this.flashFor > 0 && (this.flashFor -= dt) <= 0) this.flashText.dataset.on = 'false'
    for (const line of this.said) line.left -= dt
    while (this.said.length && this.said[0].left <= 0) this.said.shift()!.node.remove()
  }

  dispose() { this.end(); this.root.remove() }
}
