/**
 * Keys and mouse. WASD or arrows to move, Shift to sprint, Space to jump, C or the right mouse button to slide
 * (not Ctrl: with W held, Ctrl+W closes the window).
 * The mouse looks once the pointer is locked (click the game). Movement reads `state()` once per simulation step.
 */
export class Controls {
  private keys = new Set<string>()
  private rightButton = false
  locked = false
  /** Called with mouse movement while locked. */
  onLook: (dx: number, dy: number) => void = () => {}
  onKey: (code: string) => void = () => {}

  constructor(element: HTMLElement) {
    addEventListener('keydown', e => {
      if (e.repeat) return
      this.keys.add(e.code)
      this.onKey(e.code)
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault()
    })
    addEventListener('keyup', e => this.keys.delete(e.code))
    addEventListener('blur', () => this.keys.clear())
    element.addEventListener('click', () => { if (!this.locked) element.requestPointerLock?.() })
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === element; if (!this.locked) { this.keys.clear(); this.rightButton = false } })
    document.addEventListener('mousemove', e => { if (this.locked) this.onLook(e.movementX, e.movementY) })
    document.addEventListener('mousedown', e => { if (this.locked && e.button === 2) this.rightButton = true })
    document.addEventListener('mouseup', e => { if (e.button === 2) this.rightButton = false })
    document.addEventListener('contextmenu', e => e.preventDefault())
  }

  /** Is this key down just now? */
  held(code: string) { return this.locked && this.keys.has(code) }

  private down(...codes: string[]) { return codes.some(code => this.keys.has(code)) }

  state() {
    return {
      forward: (this.down('KeyW', 'ArrowUp') ? 1 : 0) - (this.down('KeyS', 'ArrowDown') ? 1 : 0),
      right: (this.down('KeyD', 'ArrowRight') ? 1 : 0) - (this.down('KeyA', 'ArrowLeft') ? 1 : 0),
      jump: this.down('Space'),
      slide: this.down('KeyC') || this.rightButton,
      sprint: this.down('ShiftLeft', 'ShiftRight'),
    }
  }
}
