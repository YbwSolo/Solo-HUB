export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', parent?: HTMLElement): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); if (cls) e.className = cls; parent?.appendChild(e); return e
}
export function hud(name: string) {
  const ui = document.getElementById('ui')!
  const box = el('div', 'hud hud-' + name, ui)
  return box
}
