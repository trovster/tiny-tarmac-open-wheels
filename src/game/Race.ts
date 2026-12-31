import { CAR, Car, CARS, COAST } from './Car.ts'
import type { CarDef, Drive } from './Car.ts'
import { Driver, fastest } from './Driver.ts'
import { apexes, racingLine } from './Track.ts'
import type { Track } from './Track.ts'

export type Manners = 'polite' | 'pushy' | 'rude'
/** `power` is a rival's engine, and `pace` its speed in the corners, both as a share of what the player's car can do. */
export const MANNERS: { id: Manners; name: string; power: number; pace: number; nerve: number; waits: number }[] = [
  { id: 'polite', name: 'Polite', power: 0.78, pace: 0.78, nerve: 0, waits: 0.2 },
  { id: 'pushy', name: 'Pushy', power: 0.905, pace: 0.905, nerve: 0.5, waits: 0.06 },
  { id: 'rude', name: 'Rude', power: 0.95, pace: 0.945, nerve: 1, waits: 0 },
]
/** The regulars, from the front of the grid to the back. */
export const RIVALS = [
  { name: 'Marjorie', car: 2, colour: 0x8d5bd1, number: 21 }, { name: 'Tunde', car: 0, colour: 0xf27fb2, number: 8 }, { name: 'Clive', car: 3, colour: 0xf2ead8, number: 42 },
  { name: 'Priya', car: 1, colour: 0xf08a2c, number: 13 }, { name: 'Baz', car: 2, colour: 0x9fd13f, number: 99 },
]
/** What a rival has instead when the player has picked the same. */
const SPARE = { colour: 0x5d6b7d, number: 1 }
const COUNTDOWN = 3.1

export class Racer {
  readonly name: string
  readonly colour: number
  readonly number: number
  readonly car: Car
  readonly driver: Driver
  /** Distance raced past the start line (m): negative on the grid. */
  distance = 0
  laps: number[] = []
  /** When it finished (s), or 0. */
  finish = 0
  /** For getting unstuck: the furthest it has been, and for how long it has got no further. */
  best = -Infinity; stalled = 0
  constructor(name: string, colour: number, number: number, car: Car, driver: Driver) { this.name = name; this.colour = colour; this.number = number; this.car = car; this.driver = driver }
}
export interface Options { manners: number; car?: CarDef; colour?: number; number?: number; /** The computer drives the player's car as well: the title screen and the tests. */ auto?: boolean; laps?: number }

export class Race {
  readonly track: Track
  readonly racers: Racer[]
  readonly manners: number
  readonly laps: number
  readonly auto: boolean
  countdown = COUNTDOWN
  time = 0
  /** Corners the player has had to brake for, and how many it braked late for. */
  corners = 0; braked = 0
  private watching = -1; private bravest = 0
  /** How tight the racing line is in each corner. */
  private apexes: number[]

  constructor(track: Track, { manners, car = CARS[0], colour: paint = car.colour, number: own = car.number, auto = false, laps }: Options) {
    this.track = track; this.manners = manners; this.auto = auto; this.laps = laps ?? track.def.laps
    const line = racingLine(track); this.apexes = apexes(line)
    const { power, pace, nerve } = MANNERS[manners]
    this.racers = [{ name: 'You', colour: paint, number: own, def: car }, ...RIVALS.map(r => ({ name: r.name, colour: r.colour === paint ? SPARE.colour : r.colour, number: r.number === own ? SPARE.number : r.number, def: CARS[r.car] }))].map(({ name, colour, number, def }, i) => {
      const c = new Car(track, def), driver = new Driver(c, line), racer = new Racer(name, colour, number, c, driver)
      if (i) { // the front of the grid is a little quicker than the back, which spreads them out
        const skill = 1.012 - 0.012 * (i - 1)
        c.power = power * skill; driver.pace = pace * skill; driver.nerve = nerve
      }
      const at = grid(i ? i - 1 : RIVALS.length)
      c.reset(at.s, at.d); racer.distance = at.s
      return racer
    })
  }
  get player() { return this.racers[0] }
  /** Which lap the player is on, from 1. */
  get lap() { return Math.min(this.laps, this.player.laps.length + 1) }
  get lapTime() { return this.time - this.player.laps.reduce((a, b) => a + b, 0) }
  get bestLap() { return this.player.laps.length ? Math.min(...this.player.laps) : 0 }
  /** Everyone in race order. */
  get order() { return [...this.racers].sort((a, b) => (a.finish || Infinity) - (b.finish || Infinity) || b.distance - a.distance) }
  get place() { return this.order.indexOf(this.player) + 1 }
  /** Share of the corners the player braked late for, 0 to 1. */
  get bravery() { return this.corners ? this.braked / this.corners : 0 }

  /** Puts a car back in the middle of the road, pointing the right way. */
  recover(racer = this.player) {
    const { car } = racer, busy = (d: number) => this.racers.some(r => r !== racer && Math.abs(this.track.gap(car.s, r.car.s)) < 6 && Math.abs(r.car.d - d) < 2.6)
    car.reset(car.s, [0, -3, 3].find(d => !busy(d)) ?? 0)
    racer.stalled = 0
  }

  step(dt: number, input: Drive = COAST) {
    if (this.countdown > 0) { this.countdown = Math.max(0, this.countdown - dt); return }
    this.time += dt
    const cars = this.racers.map(r => r.car), { power, waits } = MANNERS[this.manners]
    this.racers.forEach((r, i) => {
      if (i && waits && !this.auto) { // a kind rival a long way ahead eases off
        const ahead = Math.max(0, Math.min(1, (r.distance - this.player.distance - 15) / 70))
        r.car.power = power * (1.012 - 0.012 * (i - 1)) * (1 - waits * ahead)
      }
      const auto = i > 0 || this.auto || r.finish > 0, drive = auto ? r.driver.drive(dt, cars) : input
      if (r.finish) { drive.throttle *= 0.5; drive.boost = 0 }
      this.air(r.car, cars, dt); this.look(r.car)
      const before = r.car.s
      r.car.step(dt, drive)
      this.count(r, before)
      if (!auto) return
      if (r.distance > r.best + 1) { r.best = r.distance; r.stalled = 0 } else if ((r.stalled += dt) > 2.5) this.recover(r)
    })
    this.bump()
    this.watch()
  }
  private count(r: Racer, before: number) {
    r.distance += this.track.gap(before, r.car.s)
    if (r.finish || r.distance < (r.laps.length + 1) * this.track.length) return
    r.laps.push(this.time - r.laps.reduce((a, b) => a + b, 0))
    if (r.laps.length >= this.laps) r.finish = this.time
  }
  /** Right behind another car the air is thin, and it pulls you along. */
  private air(car: Car, cars: Car[], dt: number) {
    let tow = 0
    for (const o of cars) {
      const gap = o === car ? 0 : this.track.gap(car.s, o.s)
      if (gap > CAR.halfLength && gap < CAR.tow.reach && o.v > 20 && car.v > 20) tow = Math.max(tow, Math.min(1, (CAR.tow.reach - gap) / 14) * Math.max(0, 1 - Math.abs(o.d - car.d) / 1.8))
    }
    car.tow += (tow - car.tow) * Math.min(1, dt * (tow > car.tow ? 3 : 2))
  }
  /** Finds the next corner a car will have to brake for. The start of one still counts, for whoever is still on the brakes. */
  private look(car: Car) {
    const { bends, length } = this.track
    let ahead = Infinity, safe = 90
    bends.forEach((b, i) => {
      const v = fastest(car.grip, this.apexes[i]), deep = Math.min(10, (b.to - b.from) * 0.35), gap = this.track.lap(b.from + deep - car.s) - deep
      if (v < car.top * 0.86 && gap < ahead && gap < length / 2) { ahead = gap; safe = v }
    })
    car.ahead = Math.max(0, ahead) + 3; car.safe = safe
  }
  /** Notices how late the player brakes for each corner that needs it. */
  private watch() {
    const { car, finish } = this.player, i = this.track.bends.findIndex((b, k) => this.track.lap(car.s - b.from) < b.to - b.from && fastest(car.grip, this.apexes[k]) < car.top * 0.86)
    if (i !== this.watching) {
      if (this.watching >= 0 && !finish) { this.corners++; if (this.bravest > 0.5) this.braked++; this.bravest = 0 }
      this.watching = i
    }
    this.bravest = Math.max(this.bravest, car.late)
  }
  /** Each car is two circles, nose and tail. */
  private bump() {
    const end = CAR.halfLength - CAR.halfWidth, r = CAR.halfWidth
    for (let i = 1; i < this.racers.length; i++) for (let j = 0; j < i; j++) {
      const a = this.racers[i].car, b = this.racers[j].car
      if (Math.abs(a.x - b.x) > 5.4 || Math.abs(a.z - b.z) > 5.4 || Math.abs(a.y - b.y) > 2) continue
      let deep = 0, nx = 0, nz = 0
      for (const p of [-end, end]) for (const q of [-end, end]) {
        const dx = a.x + Math.sin(a.yaw) * p - b.x - Math.sin(b.yaw) * q, dz = a.z + Math.cos(a.yaw) * p - b.z - Math.cos(b.yaw) * q, gap = Math.hypot(dx, dz) || 1e-6
        if (2 * r - gap > deep) { deep = 2 * r - gap; nx = dx / gap; nz = dz / gap }
      }
      if (!deep) continue
      const before = [a.s, b.s], [ax, az] = a.velocity, [bx, bz] = b.velocity, closing = Math.max(0, (bx - ax) * nx + (bz - az) * nz) * 0.62
      a.knock(nx * deep / 2, nz * deep / 2, nx * closing, nz * closing); b.knock(-nx * deep / 2, -nz * deep / 2, -nx * closing, -nz * closing)
      this.count(this.racers[i], before[0]); this.count(this.racers[j], before[1])
    }
  }
}
/** Pairs, staggered, behind the line. Slot 0 is the front. */
export const grid = (slot: number) => ({ s: -4 - slot * 4.8, d: slot % 2 ? 2.7 : -2.7 })

/** Winning earns the star for that difficulty and every easier one. */
export const starsFor = (place: number, manners: number) => MANNERS.map((_, i) => place === 1 && i <= manners)
export const ordinal = (n: number) => n + (['', 'st', 'nd', 'rd'][n] ?? 'th')
