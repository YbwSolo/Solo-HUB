/**
 * Keys and mouse. WASD or arrows to move, Shift to sprint, Space to jump, C to slide, the right mouse button to flip
 * (not Ctrl: with W held, Ctrl+W closes the window).
 * The mouse looks once the pointer is locked (click the game). Movement reads `state()` once per simulation step.
 *
 * A controller works too (the standard layout): left stick to move, right stick to look, A jump, B slide, X or
 * the right trigger to slash, Y rush, the left trigger held to lock on, up on the pad to flip the knife, Back
 * for the last checkpoint, Start to play and to open the menu. With a pad the game runs without the pointer
 * being locked (`padDriving`). The menu itself is still worked with the mouse.
 */
const DEAD = 0.18
const stick = (v: number) => Math.abs(v) < DEAD ? 0 : Math.sign(v) * (Math.abs(v) - DEAD) / (1 - DEAD)
export class Controls {
  private keys = new Set<string>()
  locked = false
  /** Called with mouse movement while locked. */
  onLook: (dx: number, dy: number) => void = () => {}
  onKey: (code: string) => void = () => {}
  /** A click on the game takes the pointer (not in the editor, where a click picks a thing). */
  clickLocks = true
  /** A controller is driving the game (Start was pressed on it), so it runs without the pointer locked. */
  padDriving = false
  /** Asked for by the pad's Start button while the menu is up: begin, or go back to, the run. */
  onPadStart: () => void = () => {}
  /** How fast the right stick turns the view (1: as it comes). */
  padSensitivity = 1
  private flipUntil = 0
  private pad = { forward: 0, right: 0, jump: false, slide: false, sprint: false, focus: false }
  private was: boolean[] = []

  constructor(element: HTMLElement) {
    addEventListener('keydown', e => {
      if (e.repeat) return
      this.keys.add(e.code)
      this.onKey(e.code)
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault()
    })
    addEventListener('keyup', e => this.keys.delete(e.code))
    addEventListener('blur', () => this.keys.clear())
    element.addEventListener('click', () => { if (!this.locked && this.clickLocks) element.requestPointerLock?.() })
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === element; if (!this.locked) this.keys.clear() })
    document.addEventListener('mousemove', e => { if (this.locked) this.onLook(e.movementX, e.movementY) })
    // The right button is a flip: a jump (from the ground, or the second one in the air) that the game turns over.
    document.addEventListener('mousedown', e => { if (this.locked && e.button === 2) { this.flipUntil = performance.now() + 280; this.onKey('MouseRight') } })
    document.addEventListener('contextmenu', e => e.preventDefault())
  }

  /** Is this key down just now? */
  held(code: string) { return (this.locked && this.keys.has(code)) || (this.padDriving && code === 'KeyQ' && this.pad.focus) }
  /** The game has someone at the controls: the mouse is locked to it, or a pad is driving. */
  get live() { return this.locked || this.padDriving }

  /** Read the controller, once a frame. */
  poll(dt: number) {
    const pads = navigator.getGamepads?.() ?? []
    let g: Gamepad | null = null
    for (const p of pads) if (p && p.connected && p.buttons.length >= 10) { g = p; break }
    if (!g) { if (this.padDriving) this.padDriving = false; this.pad = { forward: 0, right: 0, jump: false, slide: false, sprint: false, focus: false }; return }
    const b = (i: number) => !!g!.buttons[i] && (g!.buttons[i].pressed || g!.buttons[i].value > 0.5)
    const hit = (i: number) => b(i) && !this.was[i]
    if (hit(9)) { if (this.padDriving) { this.padDriving = false; if (document.pointerLockElement) document.exitPointerLock(); else document.dispatchEvent(new Event('pointerlockchange')) } else { this.padDriving = true; this.onPadStart() } }
    if (this.padDriving) {
      const x = stick(g.axes[0] ?? 0), y = stick(g.axes[1] ?? 0), lx = stick(g.axes[2] ?? 0), ly = stick(g.axes[3] ?? 0)
      this.pad = { forward: -y, right: x, jump: b(0), slide: b(1) || b(11), sprint: b(10) || Math.hypot(x, y) > 0.8, focus: b(6) }
      // The view: slow near the middle for aim, quick at the edge.
      if (lx || ly) this.onLook(lx * Math.abs(lx) * 1500 * dt * this.padSensitivity, ly * Math.abs(ly) * 1050 * dt * this.padSensitivity)
      if (hit(2) || hit(7)) this.onKey('PadStrike')
      if (hit(3)) this.onKey('KeyE')
      if (hit(12)) this.onKey('KeyF')
      if (hit(8)) this.onKey('KeyT')
    }
    this.was = g.buttons.map((_, i) => b(i))
  }

  private down(...codes: string[]) { return codes.some(code => this.keys.has(code)) }

  state() {
    const p = this.padDriving ? this.pad : null, clamp = (v: number) => Math.max(-1, Math.min(1, v))
    return {
      forward: clamp((this.down('KeyW', 'ArrowUp') ? 1 : 0) - (this.down('KeyS', 'ArrowDown') ? 1 : 0) + (p?.forward ?? 0)),
      right: clamp((this.down('KeyD', 'ArrowRight') ? 1 : 0) - (this.down('KeyA', 'ArrowLeft') ? 1 : 0) + (p?.right ?? 0)),
      jump: this.down('Space') || performance.now() < this.flipUntil || !!p?.jump,
      slide: this.down('KeyC') || !!p?.slide,
      sprint: this.down('ShiftLeft', 'ShiftRight') || !!p?.sprint,
    }
  }
}
