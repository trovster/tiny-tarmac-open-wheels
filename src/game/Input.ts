import type { Drive } from './Car'

export type Control = 'left' | 'right' | 'throttle' | 'brake' | 'handbrake' | 'boost' | 'reset' | 'pause' | 'mute'
const KEYS: Record<string, Control> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'throttle', KeyW: 'throttle', ArrowDown: 'brake', KeyS: 'brake',
  Space: 'handbrake', KeyB: 'boost', KeyR: 'reset', KeyP: 'pause', Escape: 'pause', KeyM: 'mute',
}

/** Keys and pointers are separate sources, so releasing one finger never releases another. */
export class Input implements Drive {
  private held = new Map<Control, Set<string>>()
  private actions = new Set<Control>()
  private controller = new AbortController()
  steer = 0
  throttle = 0
  brake = 0
  boost = 0
  handbrake = 0

  constructor(listen = true) {
    if (!listen) return
    const options = { signal: this.controller.signal }
    addEventListener('keydown', e => {
      const c = KEYS[e.code]
      if (!c || e.metaKey || e.ctrlKey || e.altKey || (e.code === 'Space' || e.code.startsWith('Arrow')) && document.body.dataset.screen !== 'playing') return
      e.preventDefault()
      if (!e.repeat) this.press(c, 'key:' + e.code)
    }, options)
    addEventListener('keyup', e => { const c = KEYS[e.code]; if (c) this.release(c, 'key:' + e.code) }, options)
    addEventListener('blur', () => this.clear(), options)
    document.addEventListener('visibilitychange', () => document.hidden && this.clear(), options)
  }
  /** Every [data-control] in the group is a pad. A thumb can slide from one to the next, and holds the nearest if it slips off. */
  bind(group: HTMLElement) {
    const pads = [...group.querySelectorAll<HTMLElement>('[data-control]')], { signal } = this.controller
    const hold = (e: PointerEvent, on: boolean) => {
      const far = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom)) }
      const nearest = on ? pads.reduce((a, b) => far(b) < far(a) ? b : a) : undefined
      for (const el of pads) {
        const c = el.dataset.control as Control, held = this.held.get(c)?.has('ptr:' + e.pointerId) ?? false
        if (el === nearest && !held) this.press(c, 'ptr:' + e.pointerId)
        else if (el !== nearest && held) this.release(c, 'ptr:' + e.pointerId)
        el.classList.toggle('pressed', this.isHeld(c))
      }
    }
    for (const el of pads) el.addEventListener('pointerdown', e => { e.preventDefault(); hold(e, true) }, { signal })
    group.addEventListener('pointermove', e => { if ([...this.held.values()].some(s => s.has('ptr:' + e.pointerId))) hold(e, true) }, { signal })
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) group.addEventListener(type, e => hold(e, false), { signal })
  }
  press(c: Control, source: string) {
    if (!this.isHeld(c)) this.actions.add(c)
    let set = this.held.get(c)
    if (!set) this.held.set(c, set = new Set())
    set.add(source)
  }
  release(c: Control, source: string) { this.held.get(c)?.delete(source) }
  isHeld(c: Control) { return (this.held.get(c)?.size ?? 0) > 0 }
  consume(c: Control) { const pressed = this.actions.has(c); this.actions.delete(c); return pressed }
  clear() {
    this.held.clear(); this.actions.clear(); this.steer = this.throttle = this.brake = this.boost = this.handbrake = 0
    if (typeof document !== 'undefined') document.querySelectorAll('.pressed').forEach(el => el.classList.remove('pressed'))
  }
  /** Call once per step. Steering eases towards the held key, and faster back to the middle. */
  update(dt: number) {
    this.boost = this.isHeld('boost') ? 1 : 0; this.brake = this.isHeld('brake') ? 1 : 0; this.handbrake = this.isHeld('handbrake') ? 1 : 0
    this.throttle = this.isHeld('throttle') || this.boost ? 1 : 0 // one thumb can't hold two pedals
    const target = (this.isHeld('right') ? 1 : 0) - (this.isHeld('left') ? 1 : 0), rate = target === 0 || Math.sign(target) !== Math.sign(this.steer) ? 9 : 5.5
    this.steer += Math.sign(target - this.steer) * Math.min(Math.abs(target - this.steer), rate * dt)
  }
  dispose() { this.controller.abort(); this.clear() }
}
