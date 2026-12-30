import { CAR } from './Car.ts'
import type { Car, Drive } from './Car.ts'
import { clamp, wrap } from './Track.ts'
import type { RacingLine } from './Track.ts'

const WIDE = CAR.halfWidth * 2, LONG = CAR.halfLength * 2
/** How the rivals drive: how far ahead they aim (m, and s), how sharply they steer, and how much of the grip and brakes they plan on. */
const STYLE = { reach: 4.5, look: 0.2, gain: 3.4, grip: 0.93, brakes: 0.7 }

/** The fastest round a curve of 1 / radius with this much grip. The wings press harder the faster it goes, so some curves have no limit. */
export const fastest = (grip: number, curve: number) => { const left = curve - grip * CAR.wings / CAR.top ** 2; return left > 1e-4 ? Math.sqrt(grip / left) : 90 }

/** Drives one car round the racing line: brakes for corners, pulls out to pass, and boosts down the straights. */
export class Driver {
  readonly car: Car
  private line: RacingLine
  /** The fastest it should go at each point, so that there's always room to brake. */
  private limits: Float32Array
  /** 0 keeps out of the way, 1 doesn't move over for anyone. */
  nerve = 0.5
  /** Multiplies its speed in the corners. */
  pace = 1
  private aside = 0

  constructor(car: Car, line: RacingLine) {
    this.car = car; this.line = line
    const n = line.curve.length, { step } = line.track
    this.limits = line.curve.map(k => Math.min(90, fastest(car.grip * STYLE.grip, k)))
    for (let i = 2 * n - 1; i >= 0; i--) this.limits[i % n] = Math.min(this.limits[i % n], Math.sqrt(this.limits[(i + 1) % n] ** 2 + 2 * CAR.braking * STYLE.brakes * step))
  }
  /** The slowest it will have to be going within `ahead` metres. */
  private slowest(ahead: number) { let v = 90; for (let d = 0; d < ahead; d += 4) v = Math.min(v, this.limits[this.line.track.index(this.car.s + d)]); return v }

  drive(dt: number, others: readonly Car[]): Drive {
    const { car, line } = this, { track } = line, aim = car.s + STYLE.reach + Math.max(0, car.v) * STYLE.look, half = track.halfAt(car.s), room = half - CAR.halfWidth
    const want = line.offset[track.index(aim)]
    let limit = this.limits[track.index(car.s)] * this.pace, shift = 0
    // Pull out to pass a slower car ahead, or sit behind it if there's no room.
    for (const o of others) {
      if (o === car) continue
      const gap = track.gap(car.s, o.s)
      if (gap <= 0 || gap > 11 + Math.max(0, car.v - o.v) * 1.4 || o.v > car.v + 2) continue
      if (Math.abs(o.d - (want + shift)) < WIDE + 0.35) {
        const side = o.d > 1 ? -1 : o.d < -1 ? 1 : car.d >= o.d ? 1 : -1
        shift = clamp(o.d + side * (WIDE + 0.6), -room, room) - want
      }
      if (gap < LONG + 1.6 && Math.abs(o.d - car.d) < WIDE - 0.3) limit = Math.min(limit, Math.max(4, o.v * (0.96 + this.nerve * 0.05)))
    }
    this.aside += clamp(shift - this.aside, -8 * dt, 8 * dt)
    let target = clamp(want + this.aside, -half, half)
    // Leave room for a car alongside: a polite driver a lot, and a rude one a coat of paint.
    const space = WIDE + 0.55 - this.nerve * 0.5
    for (const o of others) if (o !== car && Math.abs(track.gap(car.s, o.s)) < LONG + 0.4) target = o.d > car.d ? Math.min(target, o.d - space) : Math.max(target, o.d + space)
    target = clamp(target, -half, half)

    const p = track.beside(aim, target), slip = wrap(car.yaw - car.way)
    const turn = wrap(Math.atan2(p.x - car.x, p.z - car.z) - car.yaw + slip * 0.5) // steer for where the car is going, as well as where it points
    const over = car.v - limit, clear = this.slowest(18 + car.v * 0.9) > car.v + 4
    const boost = clear && over < -2 && Math.abs(turn) < 0.12 && car.v > 14 && (car.boosting ? car.charge > 0 : car.charge > 0.75 - this.nerve * 0.45) ? 1 : 0
    return { steer: clamp(-turn * STYLE.gain, -1, 1), throttle: over < 0 ? clamp(0.35 - over * 0.5, 0, 1) : 0, brake: over > 1.2 ? clamp(over * 0.22, 0.15, 1) : 0, boost, handbrake: 0 }
  }
}
