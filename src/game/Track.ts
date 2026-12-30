import type { TrackDef } from './Tracks'

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const ease = (t: number) => t * t * (3 - 2 * t)
/** How wide a kerb is (m). Beyond it is grass. */
export const KERB = 1.35
/**
 * The road at one point. `yaw` is the way it goes, as three.js turns things: forward is (sin, cos) in (x, z), and right of
 * that is (-cos, sin). Curvature is 1 / radius, and positive to the right, like every sideways distance. `y` is its height, and
 * `slope` how much it climbs for each metre along.
 */
export interface Frame { x: number; y: number; z: number; yaw: number; curve: number; slope: number }
/** A corner as driven: where it starts and ends (m), and its inside, 1 for right and -1 for left. */
export interface Bend { from: number; to: number; side: 1 | -1; radius: number }
/** Where the track goes over itself: how far round the bridge is, and the road underneath it (m). */
export interface Crossing { over: number; under: number; x: number; z: number }
interface Piece { s: number; length: number; x: number; z: number; yaw: number; curve: number }

/** The middle of the road, as exact straight lines and arcs, measured from the start line. */
export class Track {
  readonly def: TrackDef
  readonly length: number
  /** The most there is from the middle of the road to the kerb, and to the barrier (m). `halfAt` and `edgeAt` know where it's tighter. */
  readonly half: number
  readonly edge: number
  readonly bends: Bend[] = []
  /** Evenly spaced points round the lap, `step` apart. */
  readonly points: Frame[]
  readonly step: number
  readonly crossing?: Crossing
  private halves: Float32Array
  private edges: Float32Array
  private kerbs: [left: Uint8Array, right: Uint8Array]

  constructor(def: TrackDef) {
    this.def = def; this.half = def.half; this.edge = def.half + def.verge
    const n = def.corners.length, at = (i: number) => def.corners[(i + n) % n]
    const way = def.corners.map(([x, z], i) => { const [u, w] = at(i + 1); return { yaw: Math.atan2(u - x, w - z), length: Math.hypot(u - x, w - z) } })
    // How far each corner's arc starts before the corner itself.
    const cut = def.corners.map(([, , r], i) => r * Math.tan(Math.abs(wrap(way[i].yaw - way[(i + n - 1) % n].yaw)) / 2))
    const pieces: Piece[] = []
    let s = -(def.start - cut[0])
    for (let i = 0; i < n; i++) {
      const [x, z] = at(i), { yaw, length } = way[i], next = (i + 1) % n, straight = length - cut[i] - cut[next]
      if (straight < 0) throw new Error(`${def.name}: corners ${i} and ${next} overlap by ${(-straight).toFixed(1)} m`)
      const sx = Math.sin(yaw), cz = Math.cos(yaw)
      pieces.push({ s, length: straight, x: x + sx * cut[i], z: z + cz * cut[i], yaw, curve: 0 }); s += straight
      const turn = -wrap(way[next].yaw - yaw), r = at(next)[2], side = Math.sign(turn) as 1 | -1, arc = Math.abs(turn) * r
      pieces.push({ s, length: arc, x: x + sx * (length - cut[next]), z: z + cz * (length - cut[next]), yaw, curve: side / r })
      this.bends.push({ from: s, to: s + arc, side, radius: r }); s += arc
    }
    this.length = s - pieces[0].s
    const count = Math.round(this.length / 16) * 16 // the racing line is found at 1/16 of the detail, then 1/8, and so on
    this.step = this.length / count
    this.points = Array.from({ length: count }, (_, i) => {
      let d = i * this.step
      if (d > s) d -= this.length
      return { ...along(pieces.findLast(p => p.s <= d + 1e-9)!, d), y: this.height(i / count), slope: 0 }
    })
    this.points.forEach((p, i) => { p.slope = (this.points[(i + 1) % count].y - this.points[(i + count - 1) % count].y) / (2 * this.step) })
    this.crossing = this.cross()
    this.halves = new Float32Array(count); this.edges = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const [from, to, tight] = def.squeeze ?? [2, 2, 0], at = i / count, m = Math.min(at - from, to - at) * this.length, near = this.crossing ? Math.abs(this.gap(this.crossing.over, i * this.step)) : Infinity
      this.halves[i] = def.half + (tight - def.half) * (def.squeeze ? ease(clamp(m / 14, 0, 1)) : 0)
      this.edges[i] = this.halves[i] + def.verge + (1.6 - def.verge) * (1 - ease(clamp((near - BRIDGE) / 16, 0, 1))) // the bridge has no grass
    }
    this.kerbs = [new Uint8Array(count), new Uint8Array(count)]
    for (const b of this.bends) { // round the inside, and along the outside on the way out
      this.paint(b.side, b.from - 3, b.to + 3)
      this.paint(-b.side as 1 | -1, b.to - 1, b.to + 13)
    }
  }
  /** Height of the road at a share of a lap. */
  private height(at: number) {
    const { hills } = this.def
    if (!hills) return 0
    const n = hills.length, i = hills.findLastIndex(([a]) => a <= at), [a, y] = hills[i], [b, z] = i + 1 < n ? hills[i + 1] : [1, hills[0][1]]
    return y + (z - y) * ease((at - a) / (b - a))
  }
  private cross(): Crossing | undefined {
    const { points, step } = this, n = points.length
    let best = 3, found: Crossing | undefined
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (points[i].y > points[j].y + 3) {
      const d = Math.hypot(points[i].x - points[j].x, points[i].z - points[j].z)
      if (d < best) { best = d; found = { over: i * step, under: j * step, x: points[i].x, z: points[i].z } }
    }
    return found
  }
  halfAt(s: number) { return this.halves[this.index(s)] }
  edgeAt(s: number) { return this.edges[this.index(s)] }
  /** Whether this part of the road is up on the bridge. */
  aloft(s: number) { return !!this.crossing && Math.abs(this.gap(this.crossing.over, s)) < BRIDGE }
  private paint(side: 1 | -1, from: number, to: number) { for (let s = from; s <= to; s += this.step / 2) this.kerbs[side > 0 ? 1 : 0][this.index(s)] = 1 }
  /** The nearest of `points`. */
  index(s: number) { const n = this.points.length; return ((Math.round(s / this.step) % n) + n) % n }
  kerb(s: number, side: number) { return this.kerbs[side > 0 ? 1 : 0][this.index(s)] === 1 }
  /** Distance round the lap, from 0 up to its length. */
  lap(s: number) { return ((s % this.length) + this.length) % this.length }
  at(s: number): Frame {
    const u = this.lap(s) / this.step, n = this.points.length, i = Math.floor(u) % n, t = u - Math.floor(u), a = this.points[i], b = this.points[(i + 1) % n]
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, slope: a.slope + (b.slope - a.slope) * t, z: a.z + (b.z - a.z) * t, yaw: a.yaw + wrap(b.yaw - a.yaw) * t, curve: t < 0.5 ? a.curve : b.curve }
  }
  /** A place beside the middle of the road: `d` to the right. */
  beside(s: number, d: number) { const f = this.at(s); return { x: f.x - Math.cos(f.yaw) * d, y: f.y, z: f.z + Math.sin(f.yaw) * d, yaw: f.yaw, slope: f.slope } }
  /** Where a point is on the road. It only looks near `hint`, so a car can't jump to another street that passes close by. */
  locate(x: number, z: number, hint: number) {
    const n = this.points.length, from = this.index(hint)
    let best = Infinity, near = from
    for (let k = -10; k <= 10; k++) {
      const i = (from + k + n) % n, p = this.points[i], d = (p.x - x) ** 2 + (p.z - z) ** 2
      if (d < best) { best = d; near = i }
    }
    const p = this.points[near], s = near * this.step + clamp((x - p.x) * Math.sin(p.yaw) + (z - p.z) * Math.cos(p.yaw), -this.step, this.step), f = this.at(s)
    return { s: this.lap(s), d: -(x - f.x) * Math.cos(f.yaw) + (z - f.z) * Math.sin(f.yaw), frame: f }
  }
  /** Metres from the middle of the road, anywhere on the lap. */
  distance(x: number, z: number) { let best = Infinity; for (const p of this.points) best = Math.min(best, (p.x - x) ** 2 + (p.z - z) ** 2); return Math.sqrt(best) }
  /** Shortest way round from one distance to another: ahead is positive. */
  gap(from: number, to: number) { const g = this.lap(to - from); return g > this.length / 2 ? g - this.length : g }
}

/** Half the length of the bridge (m). */
export const BRIDGE = 19

function along(p: Piece, s: number) {
  const t = s - p.s, yaw = p.yaw - p.curve * t
  if (!p.curve) return { x: p.x + Math.sin(yaw) * t, z: p.z + Math.cos(yaw) * t, yaw, curve: 0 }
  const r = 1 / p.curve, cx = p.x - Math.cos(p.yaw) * r, cz = p.z + Math.sin(p.yaw) * r
  return { x: cx + Math.cos(yaw) * r, z: cz - Math.sin(yaw) * r, yaw, curve: p.curve }
}

/** The way round that bends least, as metres right of the middle at each point, and how tight it is there. All the rivals share it. */
export interface RacingLine { track: Track; offset: Float32Array; curve: Float32Array }
const lines = new WeakMap<Track, RacingLine>()
/** Runs work that comes in slices all the way to the end. */
export function finish<T>(work: Generator<void, T>) { for (;;) { const r = work.next(); if (r.done) return r.value } }
/** The tightest the racing line gets in each corner, as 1 / radius. */
export const apexes = (line: RacingLine) => line.track.bends.map(b => { let k = 0; for (let s = b.from - 4; s < b.to + 4; s += line.track.step) k = Math.max(k, line.curve[line.track.index(s)]); return k })
export const racingLine = (track: Track) => finish(plot(track))
/** Finds a track's racing line, in slices of a millisecond or so, and remembers it. */
export function* plot(track: Track): Generator<void, RacingLine> {
  const known = lines.get(track)
  if (known) return known
  const { points } = track, n = points.length
  const right = points.map(p => [-Math.cos(p.yaw), Math.sin(p.yaw)])
  // Onto the kerbs where there are any, and off the grass where there aren't.
  const limit = (i: number, side: number) => track.halfAt(i * track.step) - (track.kerb(i * track.step, side) ? 0.35 : 1.35)
  let d = new Float64Array(n), every = 16
  for (; every >= 2; every /= 2) {
    const m = n / every, x = new Float64Array(m), z = new Float64Array(m)
    const place = (j: number) => { const i = j * every; x[j] = points[i].x + right[i][0] * d[i]; z[j] = points[i].z + right[i][1] * d[i] }
    // The middle of every real corner is on its inside kerb. The rest of the line swings out to suit.
    const pins = new Set<number>()
    for (const b of track.bends) if ((b.to - b.from) / b.radius > 0.6) { const j = Math.round(track.index((b.from + b.to) / 2) / every) % m; pins.add(j); d[j * every] = b.side * limit(j * every, b.side) }
    for (let j = 0; j < m; j++) place(j)
    for (let pass = 0; pass < 1500; pass++) { if (pass % 50 === 0) yield; for (let j = 0; j < m; j++) if (!pins.has(j)) { // slide each point sideways to where the bending round it is least
      const a = (j + m - 2) % m, b = (j + m - 1) % m, c = (j + 1) % m, e = (j + 2) % m, i = j * every
      const gx = x[a] - 4 * x[b] + 6 * x[j] - 4 * x[c] + x[e], gz = z[a] - 4 * z[b] + 6 * z[j] - 4 * z[c] + z[e]
      d[i] = clamp(d[i] - (gx * right[i][0] + gz * right[i][1]) / 6, -limit(i, -1), limit(i, 1)); place(j)
    } }
    const fine = new Float64Array(n) // fill in between for the next pass
    for (let i = 0; i < n; i++) { const j = Math.floor(i / every) * every, t = (i - j) / every; fine[i] = d[j] * (1 - t) + d[(j + every) % n] * t }
    d = fine
  }
  const spot = (i: number) => { const k = (i + n) % n; return [points[k].x + right[k][0] * d[k], points[k].z + right[k][1] * d[k]] }
  const line = { track, offset: Float32Array.from(d), curve: Float32Array.from({ length: n }, (_, i) => { // how far the line turns over 8 m
    const [ax, az] = spot(i - 4), [bx, bz] = spot(i), [cx, cz] = spot(i + 4)
    return Math.abs(wrap(Math.atan2(cx - bx, cz - bz) - Math.atan2(bx - ax, bz - az))) / (Math.hypot(cx - ax, cz - az) / 2)
  }) }
  lines.set(track, line)
  return line
}
