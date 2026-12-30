import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshPhongMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { roundel } from './roundel'
import { Batch, flat, shade } from './Shapes'
import type { Colour, Place } from './Shapes'
import type { Car, CarDef, Model } from './game/Car'

const DARK = 0x26272d, BLACK = 0x15161a, CHROME = 0xd3d8dd, STEEL = 0x8f959d, CREAM = 0xf3ead6, WHITE = 0xffffff, YELLOW = 0xffbe3d, RED = 0xd8352c, SMOKE = 0x223240, LEATHER = 0x8a5533, CARBON = 0x2a2b31
const BODY = 0xffffff // in the painted parts, white is whatever colour the car is
const OVERALL = 1.05 // from the middle to the outside of the tyres (m)

type V = [x: number, y: number, z: number]
type Keys = number | [at: number, value: number][]
type Line = (at: number) => number
const pair = (f: (side: number) => void) => { f(-1); f(1) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const steps = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n))
/** A smooth line through some points that never overshoots them. */
function line(keys: Keys): Line {
  if (typeof keys === 'number') return () => keys
  const n = keys.length, d = keys.slice(1).map(([x, y], i) => (y - keys[i][1]) / (x - keys[i][0]))
  const m = keys.map((_, i) => i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]))
  return at => {
    if (at <= keys[0][0]) return keys[0][1]
    if (at >= keys[n - 1][0]) return keys[n - 1][1]
    const i = keys.findIndex(([x]) => x > at) - 1, w = keys[i + 1][0] - keys[i][0], t = (at - keys[i][0]) / w, u = 1 - t
    return keys[i][1] * (1 + 2 * t) * u * u + m[i] * w * t * u * u + keys[i + 1][1] * t * t * (3 - 2 * t) - m[i + 1] * w * t * t * u
  }
}

/** The lines a body is drawn from, each along the car from back to front (m). */
interface Lines {
  z: [back: number, front: number]
  /** Half the width at its widest, the sill, where the sides turn into the top, and the height along the middle. */
  waist: Keys; low: Keys; shoulder: Keys; deck: Keys
  /** How square the shoulders are, and how far the sides lean in at the top and tuck in underneath. */
  square: number; lean: number; belly: number
  /** The cockpit, from back to front, and how deep it is cut (the height of its floor). */
  pit: [number, number]
}
/** One slice of a simple shape: where its middle is, half its width and height, and how square it is. */
interface Slice { z: number; x?: number; y: number; w: number; h: number; p?: number }
type Pick = (k: number, j: number) => [Batch, Colour]

/** Everything that goes into a car, sorted by what it is made of. */
class Kit {
  /** Painted, matt, shiny, and see-through. */
  paint = new Batch(); trim = new Batch(); shine = new Batch(); glass = new Batch()
  head = new Batch(); tail = new Batch()
  badges: { p: number[]; uv: number[] } = { p: [], uv: [] }
  private lines!: Lines
  private waist!: Line; private low!: Line; private shoulder!: Line; private deck!: Line

  /** Half the width of the body at a height. */
  side = (y: number, z: number) => {
    const lo = this.low(z), hi = this.shoulder(z), mid = mix(lo, hi, 0.55), w = this.waist(z)
    return w * (1 - (y < mid ? this.lines.belly * ((mid - y) / (mid - lo)) ** 2 : this.lines.lean * Math.min(1, (y - mid) / (hi - mid)) ** 2))
  }
  /** Height of the bodywork. */
  top = (x: number, z: number) => {
    const s = this.shoulder(z), edge = this.side(s, z), u = Math.min(1, Math.abs(x) / edge), p = this.lines.square
    return s + (this.deck(z) - s) * (1 - u ** p) ** (1 / p)
  }

  /** Joins rings of points into a surface, on both sides of the car. Each ring goes from the middle underneath, out and up to the middle on top. */
  private skin(rings: V[][], pick: Pick) {
    const lots = new Map<Batch, Map<Colour, number[]>>()
    const lot = ([b, c]: [Batch, Colour]) => { let m = lots.get(b); if (!m) lots.set(b, m = new Map()); let p = m.get(c); if (!p) m.set(c, p = []); return p }
    for (let k = 0; k < rings.length - 1; k++) for (let j = 0; j < rings[k].length - 1; j++) {
      const a = rings[k][j], b = rings[k][j + 1], c = rings[k + 1][j + 1], d = rings[k + 1][j], p = lot(pick(k, j))
      for (const [q, r, s] of [[a, b, c], [a, c, d]]) { p.push(...q, ...r, ...s); p.push(-q[0], q[1], q[2], -s[0], s[1], s[2], -r[0], r[1], r[2]) }
    }
    for (const [b, m] of lots) for (const [c, p] of m) b.add(solid(p), c)
  }
  body(l: Lines) {
    this.lines = l; [this.waist, this.low, this.shoulder, this.deck] = [l.waist, l.low, l.shoulder, l.deck].map(line)
    const [z0, z1] = l.z, across = [0.985, 0.95, 0.89, 0.8, 0.74, 0.74, 0.5, 0.25, 0], SIDES = 9, FIRST = 1 + SIDES + 5
    // There are two slices in the same place at each end of the cockpit, one each side of the step.
    const cuts = [...steps(z0, z1, 54).filter(z => l.pit.every(p => Math.abs(p - z) > 0.03)).map(z => ({ z, pit: z > l.pit[0] && z < l.pit[1] })), ...l.pit.flatMap((z, i) => [-1, 1].map(s => ({ z: z + s * 1e-5, pit: i ? s < 0 : s > 0 })))].sort((a, b) => a.z - b.z)
    const slice = ({ z, pit }: { z: number; pit: boolean }): V[] => {
      const lo = this.low(z), hi = this.shoulder(z), out = this.side(hi, z)
      return [[0, lo, z], ...steps(lo, hi, SIDES).map((y): V => [this.side(y, z), y, z]), ...across.map((u, i): V => [u * out, pit && i > 4 ? 0.36 : this.top(u * out, z), z])]
    }
    const rings = cuts.map(slice), ends = (at: number, way: number) => steps(0, Math.PI / 2, 6).slice(1).map(t => { // the nose and tail are rounded off
      const w = this.waist(at), h = (this.deck(at) - this.low(at)) / 2, r = Math.min(w, h) * 0.8, cy = this.low(at) + h, pull = r * (1 - Math.cos(t))
      return slice({ z: at, pit: false }).map(([x, y]): V => [x * (1 - pull / w), cy + (y - cy) * (1 - pull / h), at + way * r * Math.sin(t)])
    })
    const back = ends(z0, -1).reverse(), front = ends(z1, 1), flat = (r: V[]): V[] => r.map(([, , z]) => [0, (this.low(z) + this.deck(z)) / 2, z])
    const all = [flat(back[0]), ...back, ...rings, ...front, flat(front[front.length - 1])].map(r => r), skip = back.length + 1
    this.skin(all, (k, j) => j >= FIRST - 1 && (cuts[k - skip]?.pit || cuts[k + 1 - skip]?.pit) ? [this.trim, 0x33343c] : [this.paint, BODY])
    return this
  }
  /** A smooth shape through some slices, closed at both ends. `both` makes one on each side of the car. */
  loft(b: Batch, colour: Colour, slices: Slice[], both = false, n = 22) {
    const keys = (f: (s: Slice) => number) => line(slices.map(s => [s.z, f(s)])), x = keys(s => s.x ?? 0), y = keys(s => s.y), w = keys(s => s.w), h = keys(s => s.h), p = keys(s => s.p ?? 2)
    const z0 = slices[0].z, z1 = slices[slices.length - 1].z, count = Math.max(6, Math.ceil((z1 - z0) / 0.09))
    const rings = steps(z0, z1, count).map(z => Array.from({ length: n }, (_, i): V => { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / p(z); return [x(z) + Math.sign(c) * Math.abs(c) ** e * w(z), y(z) + Math.sign(s) * Math.abs(s) ** e * h(z), z] }))
    const middle = (r: V[]): V => [r.reduce((t, q) => t + q[0], 0) / n, r.reduce((t, q) => t + q[1], 0) / n, r[0][2]], out: number[] = [], tri = (q: V, r: V, s: V) => { out.push(...q, ...r, ...s); if (both) out.push(-q[0], q[1], q[2], -s[0], s[1], s[2], -r[0], r[1], r[2]) }
    const a = middle(rings[0]), c = middle(rings[count])
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(a, rings[0][j], rings[0][i]); tri(c, rings[count][i], rings[count][j]); for (let k = 0; k < count; k++) { tri(rings[k][i], rings[k][j], rings[k + 1][j]); tri(rings[k][i], rings[k + 1][j], rings[k + 1][i]) } }
    b.add(solid(out), colour); return this
  }
  /** One blade of a wing, right across the car: half its span, how long and thick it is, and how steep. `sweep` pulls the tips back, and `rise` lifts them. */
  blade(b: Batch, colour: Colour, half: number, long: number, y: number, z: number, pitch: number, { thick = 0.14, sweep = 0, rise = 0, from = 0 } = {}) {
    const profile = [[0.5, 0], [0.42, 0.5], [0.2, 0.62], [-0.15, 0.4], [-0.5, 0.05], [-0.15, -0.14], [0.2, -0.24], [0.42, -0.3]], out: number[] = [], n = profile.length
    const ring = (x: number) => { const t = Math.abs(x / half), c = Math.cos(pitch), s = Math.sin(pitch); return profile.map(([u, v]): V => { const f = u * long, g = v * long * thick; return [x, y + rise * t * t + f * -s + g * c, z - sweep * t * t + f * c + g * s] }) }
    const tri = (p: V, q: V, r: V) => out.push(...p, ...q, ...r)
    for (const [x0, x1] of from ? [[-half, -from], [from, half]] : [[-half, half]]) {
      const rings = steps(x0, x1, 12).map(ring), a = rings[0], e = rings[12]
      for (let k = 0; k < 12; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(rings[k][i], rings[k + 1][j], rings[k][j]); tri(rings[k][i], rings[k + 1][i], rings[k + 1][j]) }
      for (let i = 1; i < n - 1; i++) { tri(a[0], a[i], a[i + 1]); tri(e[0], e[i + 1], e[i]) }
    }
    b.add(solid(out), colour); return this
  }
  /** A flat plate standing up along the car, on both sides, through [z, y] corners. */
  plate(b: Batch, colour: Colour, x: number, thick: number, corners: [number, number][]) {
    const out: number[] = [], n = corners.length, area = corners.reduce((t, [z, y], i) => { const [u, v] = corners[(i + 1) % n]; return t + z * v - u * y }, 0), c = area < 0 ? corners : [...corners].reverse()
    for (const s of [-1, 1]) {
      const at = ([z, y]: [number, number], o: number): V => [s * x + o * thick / 2, y, z]
      for (let i = 1; i < n - 1; i++) { out.push(...at(c[0], 1), ...at(c[i], 1), ...at(c[i + 1], 1)); out.push(...at(c[0], -1), ...at(c[i + 1], -1), ...at(c[i], -1)) }
      for (let i = 0; i < n; i++) { const p = c[i], q = c[(i + 1) % n]; out.push(...at(p, 1), ...at(p, -1), ...at(q, -1), ...at(p, 1), ...at(q, -1), ...at(q, 1)) }
    }
    b.add(solid(out), colour); return this
  }
  /** A bent pipe through some points. */
  pipe(b: Batch, colour: Colour, path: V[], r: number) { b.add(new TubeGeometry(new CatmullRomCurve3(path.map(p => new Vector3(...p))), path.length * 7, r, 10), colour); return this }
  /** Two wishbones and a pushrod to each wheel of one axle, a brake duct, and the axle itself. */
  arms(z: number, body: number, hub: number, wheel: number, colour: Colour = DARK, low = 0.24, high = 0.5) {
    pair(s => {
      const x = s * wheel, b = s * body
      for (const [y, spread, end] of [[low, 0.32, hub - 0.17], [high, 0.26, hub + 0.17]]) for (const o of [-1, 1]) this.rod([b, y, z + o * spread], [x, end, z], 0.021, this.trim, colour)
      this.rod([b, high + 0.1, z + 0.05], [x, hub - 0.13, z], 0.018, this.trim, colour).rod([b, (low + high) / 2, z], [x, hub, z], 0.03, this.trim, colour)
      this.trim.cylinder(BLACK, 0.2, 0.16, { x: x + (s > 0 ? 0 : 0.16) - s * 0.02, y: hub, z, rz: Math.PI / 2 }, 16)
    })
    return this
  }

  /** A strip of paint or a gap between panels that follows the bodywork, through [z, y] on both sides. */
  onSide(path: [number, number][], wide: number, b = this.trim, colour: Colour = BLACK, lift = 0.009) {
    this.strip(path, wide, (z, y, s) => [s * (this.side(y, z) + lift), y, z], b, colour); return this
  }
  /** A band right over the body, from low on one side to low on the other. */
  hoop(z: number, wide: number, b: Batch, colour: Colour, lift = 0.01) {
    pair(s => b.add(sheet(steps(z - wide / 2, z + wide / 2, Math.ceil(wide / 0.06)).map(z => { const lo = this.low(z), hi = this.shoulder(z), out = this.side(hi, z) + lift; return [...steps(mix(lo, hi, 0.2), hi, 7).map((y): V => [s * (this.side(y, z) + lift), y, z]), ...steps(0, Math.PI / 2, 9).slice(1).map((a): V => [s * out * Math.cos(a), this.top((out - lift) * Math.cos(a), z) + lift * Math.sin(a), z])] })), colour)); return this
  }
  /** The same on top, through [x, z]. `both` repeats it on the other side. */
  onTop(path: [number, number][], wide: number, b = this.trim, colour: Colour = BLACK, both = true) {
    const lift = b === this.shine ? 0.007 : 0.011 // gaps between panels go over stripes
    this.strip(path, wide, (x, z, s) => [s * x, this.top(x, z) + lift, z], b, colour, both); return this
  }
  private strip(path: [number, number][], wide: number, at: (u: number, v: number, side: number) => V, b: Batch, colour: Colour, both = true) {
    const fine = path.flatMap(([u, v], i) => { if (!i) return [[u, v]]; const [a, c] = path[i - 1], n = Math.ceil(Math.hypot(u - a, v - c) / 0.07); return steps(0, 1, n).slice(1).map(t => [mix(a, u, t), mix(c, v, t)]) })
    const across = Math.max(1, Math.ceil(wide / 0.08))
    for (const s of both ? [-1, 1] : [1]) {
      const rows = fine.map(([u, v], i) => { const [a, c] = fine[Math.max(0, i - 1)], [e, f] = fine[Math.min(fine.length - 1, i + 1)], l = Math.hypot(e - a, f - c) || 1; return steps(-wide / 2, wide / 2, across).map(o => at(u - (f - c) / l * o, v + (e - a) / l * o, s)) })
      b.add(sheet(rows), colour)
    }
  }
  /** White circles for the number: one lying on top, read from behind, and one on each side, on the body or on something flat at `x`. */
  number([tz, tr]: [z: number, r: number], [dz, dy, dr, x]: [z: number, y: number, r: number, x?: number]) {
    const { p, uv } = this.badges, n = 8
    const patch = (at: (u: number, v: number) => V) => { for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) { p.push(...at(a / n * 2 - 1, b / n * 2 - 1)); uv.push(a / n, b / n) } }
    patch((u, v) => [-u * tr, this.top(u * tr, tz + v * tr) + 0.016, tz + v * tr])
    pair(s => patch((u, v) => [s * ((x ?? this.side(dy + v * dr, dz - s * u * dr)) + 0.014), dy + v * dr, dz - s * u * dr]))
    return this
  }

  /** A box with soft edges. Its `y` is the middle, unlike Batch's boxes. */
  soft(b: Batch, colour: Colour, w: number, h: number, d: number, place: Place = {}, r = Math.min(w, h, d) * 0.32) { b.add(new RoundedBoxGeometry(w, h, d, 2, r), colour, place); return this }
  ring(b: Batch, colour: Colour, r: number, thick: number, place: Place = {}) { b.add(new TorusGeometry(r, thick, 8, 22), colour, place); return this }
  ball(b: Batch, colour: Colour, r: number, place: Place = {}) { b.add(new SphereGeometry(r, 18, 12), colour, place); return this }
  rod(a: V, b: V, r: number, to = this.shine, colour: Colour = CHROME) {
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], flat = Math.hypot(x, z)
    to.add(new CylinderGeometry(r, r, Math.hypot(flat, y), 8).translate(0, Math.hypot(flat, y) / 2, 0), colour, { x: a[0], y: a[1], z: a[2], ry: Math.atan2(x, z), rx: Math.atan2(flat, y) }); return this
  }
  /** A round lamp in a chrome ring, facing forwards or (`way` -1) backwards. */
  lamp(b: Batch, x: number, y: number, z: number, r: number, way = 1, rx = 0) {
    pair(s => { b.add(new SphereGeometry(r, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 1), 0xffffff, { x: s * x, y, z, rx: way * Math.PI / 2 + rx }); this.ring(this.shine, CHROME, r, r * 0.13, { x: s * x, y, z, rx }) }); return this
  }
  /** Somebody in a yellow helmet, their hands, and the wheel. `y` is the middle of the helmet. */
  crew(z: number, y: number, wheel: number, big = false) {
    const suit = 0x3f7f6e, rim = y - 0.16, r = big ? 0.2 : 0.13
    this.soft(this.trim, 0x2f3038, 0.44, 0.5, 0.12, { y: y - 0.3, z: z - 0.17, rx: -0.2 }).soft(this.trim, suit, 0.46, 0.4, 0.26, { y: y - 0.36, z, rx: -0.12 }).ball(this.shine, YELLOW, 0.185, { y, z, sz: 1.08 })
    this.trim.add(new SphereGeometry(0.192, 16, 6, Math.PI * 0.16, Math.PI * 0.68, Math.PI * 0.38, Math.PI * 0.2), big ? 0x6b4a36 : BLACK, { y, z, sz: 1.08 })
    if (!big) this.shine.add(new SphereGeometry(0.189, 16, 4, 0, Math.PI * 2, 0, Math.PI * 0.16), 0xffffff, { y, z, sz: 1.08 })
    this.ring(this.trim, BLACK, r, 0.022, { y: rim, z: wheel, rx: big ? 0.2 : 0.35 })
    if (big) for (const a of [0, 2.1, 4.2]) this.rod([0, rim, wheel], [Math.sin(a) * r, rim + Math.cos(a) * r, wheel], 0.012)
    pair(s => this.rod([s * 0.21, y - 0.26, z + 0.04], [s * r, rim, wheel - 0.02], 0.05, this.trim, suit).ball(this.trim, WHITE, 0.055, { x: s * r, y: rim, z: wheel }))
    return this
  }
  mirrors(z: number, y: number, x: number, colour: Colour | null = null) {
    pair(s => this.rod([s * this.side(this.shoulder(z), z) * 0.94, this.shoulder(z), z], [s * x, y, z], 0.014, this.trim, BLACK).soft(colour === null ? this.paint : this.shine, colour ?? BODY, 0.2, 0.1, 0.09, { x: s * x, y, z }).soft(this.shine, 0x9db4be, 0.16, 0.07, 0.02, { x: s * x, y, z: z - 0.042 }))
    return this
  }
}
const solid = (p: number[]) => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); return g }
/** Rows of points as a surface that faces away from the middle of the car. */
function sheet(rows: V[][]) {
  const p: number[] = []
  const tri = (a: V, b: V, c: V) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    p.push(...a, ...((u[1] * v[2] - u[2] * v[1]) * a[0] + (u[2] * v[0] - u[0] * v[2]) * (a[1] - 0.3) > 0 ? [...b, ...c] : [...c, ...b]))
  }
  for (let k = 0; k < rows.length - 1; k++) for (let j = 0; j < rows[k].length - 1; j++) { tri(rows[k][j], rows[k][j + 1], rows[k + 1][j + 1]); tri(rows[k][j], rows[k + 1][j + 1], rows[k + 1][j]) }
  return solid(p)
}

/** The wheels: how far back and forward they are, and each one's radius and width. `kind` is what's in the middle. */
interface Stance { back: number; front: number; rear: [r: number, w: number]; fore: [r: number, w: number]; kind: 'wire' | 'slots' | 'spokes' | 'dish'; colour: number; band: number; exhaust: [x: number, y: number, z: number, r: number] }
const STANCES: Record<Model, Stance> = {
  angel: { back: -1.56, front: 1.62, rear: [0.42, 0.46], fore: [0.42, 0.36], kind: 'dish', colour: 0x34353d, band: YELLOW, exhaust: [0, 0.66, -2.16, 0.1] },
  monty: { back: -1.45, front: 1.5, rear: [0.45, 0.26], fore: [0.43, 0.22], kind: 'wire', colour: CHROME, band: 0, exhaust: [-0.62, 0.42, -2.1, 0.06] },
  disco: { back: -1.5, front: 1.5, rear: [0.44, 0.58], fore: [0.34, 0.38], kind: 'slots', colour: 0xd8a13a, band: WHITE, exhaust: [0.2, 0.5, -2.2, 0.075] },
  maggie: { back: -1.52, front: 1.56, rear: [0.42, 0.52], fore: [0.38, 0.38], kind: 'spokes', colour: 0xd9dde1, band: WHITE, exhaust: [0.24, 0.38, -2.18, 0.08] },
}
const reach = ([, w]: [number, number]) => OVERALL - w / 2

const BODIES: Record<Model, (k: Kit) => void> = {
  /** This year's: all wings and flicks, with a halo over the top. */
  angel(k) {
    k.body({
      z: [-1.3, 2.3], square: 3.2, lean: 0.16, belly: 0.3, pit: [-0.3, 0.42],
      waist: [[-1.3, 0.2], [-0.8, 0.32], [-0.3, 0.42], [0.3, 0.42], [0.8, 0.33], [1.6, 0.21], [2.3, 0.14]], low: [[-1.3, 0.2], [0.6, 0.14], [1.2, 0.24], [1.8, 0.3], [2.3, 0.25]],
      shoulder: [[-1.3, 0.5], [-0.4, 0.68], [0.3, 0.66], [0.9, 0.6], [1.6, 0.51], [2.3, 0.33]], deck: [[-1.3, 0.6], [-0.4, 0.8], [0.3, 0.76], [0.8, 0.7], [1.6, 0.58], [2.3, 0.39]],
    })
    k.loft(k.paint, BODY, [{ z: -2.05, y: 0.52, w: 0.05, h: 0.14 }, { z: -1.5, y: 0.6, w: 0.13, h: 0.24 }, { z: -0.9, y: 0.76, w: 0.2, h: 0.3 }, { z: -0.52, y: 0.92, w: 0.2, h: 0.25, p: 2.4 }, { z: -0.42, y: 1.02, w: 0.15, h: 0.13, p: 2.4 }]) // the engine cover
    k.loft(k.trim, BLACK, [{ z: -0.46, y: 1.03, w: 0.115, h: 0.095, p: 2.6 }, { z: -0.41, y: 1.03, w: 0.11, h: 0.09, p: 2.6 }]).plate(k.paint, BODY, 0, 0.035, [[-2.02, 0.6], [-2.0, 1.04], [-1.5, 1.17], [-0.85, 1.17], [-0.8, 0.96], [-1.4, 0.7]]) // the scoop, and a fin
    k.loft(k.paint, BODY, [{ z: -1.62, x: 0.3, y: 0.34, w: 0.1, h: 0.12 }, { z: -1.1, x: 0.44, y: 0.4, w: 0.24, h: 0.18, p: 2.6 }, { z: -0.4, x: 0.56, y: 0.44, w: 0.27, h: 0.21, p: 3 }, { z: 0.2, x: 0.58, y: 0.48, w: 0.27, h: 0.18, p: 3.4 }, { z: 0.34, x: 0.57, y: 0.48, w: 0.24, h: 0.15, p: 3.4 }], true)
    k.loft(k.trim, BLACK, [{ z: 0.3, x: 0.6, y: 0.49, w: 0.2, h: 0.11, p: 3.4 }, { z: 0.36, x: 0.6, y: 0.49, w: 0.19, h: 0.1, p: 3.4 }], true)
    for (let i = 0; i < 5; i++) pair(s => k.soft(k.trim, BLACK, 0.2, 0.012, 0.035, { x: s * 0.54, y: 0.657 - i * 0.009, z: -0.5 - i * 0.09, rx: -0.1 }, 0.005)) // gills
    k.soft(k.trim, CARBON, 1.62, 0.045, 1.9, { y: 0.12, z: -0.5 }, 0.02).soft(k.trim, CARBON, 1.1, 0.045, 0.5, { y: 0.12, z: 0.6 }, 0.02).soft(k.paint, BODY, 0.03, 0.07, 1.5, { x: 0.81, y: 0.17, z: -0.45 }, 0.012).soft(k.paint, BODY, 0.03, 0.07, 1.5, { x: -0.81, y: 0.17, z: -0.45 }, 0.012)
    k.plate(k.trim, CARBON, 0.66, 0.025, [[0.52, 0.14], [0.86, 0.14], [0.8, 0.44], [0.6, 0.5]]).plate(k.paint, BODY, 0.76, 0.025, [[0.42, 0.14], [0.6, 0.14], [0.56, 0.34], [0.42, 0.38]]) // boards beside the cockpit
    // Front wing: four blades, and turned-up ends.
    k.blade(k.paint, BODY, 0.97, 0.3, 0.17, 2.5, -0.06, { sweep: 0.16 }); for (let i = 0; i < 3; i++) k.blade(i === 1 ? k.shine : k.paint, i === 1 ? WHITE : BODY, 0.97, 0.17, 0.23 + i * 0.055, 2.33 - i * 0.11, -0.22 - i * 0.12, { sweep: 0.16, rise: 0.03, from: 0.17 })
    k.plate(k.paint, BODY, 0.98, 0.03, [[2.56, 0.1], [2.0, 0.1], [1.92, 0.36], [2.1, 0.43], [2.46, 0.26]]).plate(k.trim, CARBON, 0.16, 0.03, [[2.4, 0.18], [2.12, 0.18], [2.05, 0.32], [2.32, 0.32]])
    // Rear wing: two blades between tall ends, and a low one.
    k.blade(k.paint, BODY, 0.66, 0.36, 1.08, -2.16, -0.14).blade(k.shine, WHITE, 0.66, 0.2, 1.19, -2.38, -0.62).blade(k.trim, CARBON, 0.62, 0.22, 0.56, -2.2, -0.3)
    k.plate(k.paint, BODY, 0.67, 0.035, [[-1.94, 1.18], [-1.96, 0.72], [-2.12, 0.4], [-2.4, 0.4], [-2.5, 0.8], [-2.52, 1.28], [-2.3, 1.32]]); pair(s => k.rod([s * 0.1, 0.5, -1.98], [s * 0.1, 1.06, -2.14], 0.026, k.trim, CARBON)); for (const y of [0.98, 1.04, 1.1]) pair(s => k.soft(k.trim, BLACK, 0.045, 0.018, 0.26, { x: s * 0.67, y, z: -2.16 }, 0.006))
    k.trim.add(new CylinderGeometry(0.09, 0.09, 0.4, 16), 0x8f7a68, { y: 0.62, z: -2.0, rx: Math.PI / 2 }); k.trim.add(new CylinderGeometry(0.075, 0.075, 0.02, 16), BLACK, { y: 0.62, z: -2.205, rx: Math.PI / 2 })
    k.soft(k.trim, CARBON, 0.98, 0.2, 0.34, { y: 0.22, z: -1.98, rx: 0.42 }, 0.03); for (let i = -3; i <= 3; i++) k.soft(k.trim, BLACK, 0.02, 0.22, 0.38, { x: i * 0.14, y: 0.24, z: -2.02, rx: 0.3 }, 0.008); k.soft(k.tail, WHITE, 0.12, 0.16, 0.04, { y: 0.36, z: -2.24 }, 0.015); pair(s => k.soft(k.tail, WHITE, 0.03, 0.26, 0.04, { x: s * 0.67, y: 0.98, z: -2.52 }, 0.01))
    k.crew(-0.02, 0.86, 0.34).pipe(k.shine, 0x3b3c44, [[-0.35, 0.8, -0.42], [-0.37, 0.98, -0.1], [-0.27, 1.05, 0.3], [0, 1.06, 0.52], [0.27, 1.05, 0.3], [0.37, 0.98, -0.1], [0.35, 0.8, -0.42]], 0.042).pipe(k.shine, 0x3b3c44, [[0, 1.06, 0.52], [0, 0.9, 0.62], [0, 0.72, 0.68]], 0.03) // the halo
    k.soft(k.trim, 0x3a3b43, 0.6, 0.12, 0.2, { y: 0.8, z: -0.32 }, 0.05).mirrors(0.52, 0.86, 0.62).rod([0, 0.6, 1.4], [0, 0.78, 1.42], 0.012, k.trim, BLACK).ball(k.tail, WHITE, 0.0001)
    k.onTop([[0.09, 0.78], [0.05, 2.28]], 0.05, k.shine, WHITE).onSide([[-0.2, 0.5], [0.8, 0.46], [2.2, 0.32]], 0.05, k.shine, WHITE)
    k.arms(1.62, 0.2, 0.42, 0.72, CARBON, 0.3, 0.5).arms(-1.56, 0.16, 0.42, 0.66, CARBON, 0.26, 0.48).number([1.12, 0.18], [-1.6, 0.985, 0.14, 0.018])
  },
  /** A cigar with an engine at the front, from when drivers wore ties. */
  monty(k) {
    k.body({
      z: [-2.24, 2.2], square: 2, lean: 0.12, belly: 0.42, pit: [-0.92, -0.12],
      waist: [[-2.24, 0.12], [-1.8, 0.32], [-1.1, 0.48], [-0.3, 0.52], [0.6, 0.49], [1.5, 0.42], [2.2, 0.27]], low: [[-2.24, 0.4], [-1.6, 0.24], [0, 0.18], [1.5, 0.22], [2.2, 0.34]],
      shoulder: [[-2.24, 0.52], [-1.5, 0.7], [-0.9, 0.78], [-0.1, 0.72], [0.8, 0.64], [1.6, 0.58], [2.2, 0.5]], deck: [[-2.24, 0.6], [-1.6, 0.92], [-1.0, 1.08], [-0.6, 0.98], [-0.1, 0.95], [0.6, 0.93], [1.5, 0.82], [2.2, 0.62]],
    })
    k.crew(-0.55, 1.05, -0.2, true)
    const pane = (t: number) => steps(-0.42, 0.42, 12).map((x): V => [x, mix(k.top(x, 0.02) - 0.02, 1.2 - x * x * 0.5, t), mix(0.12, -0.04, t) - x * x * 1.1]), rows = [0, 0.5, 1].map(pane), rim = rows[2]
    k.glass.add(sheet(rows), SMOKE); for (let i = 1; i < rim.length; i++) k.rod(rim[i - 1], rim[i], 0.013)
    k.soft(k.trim, LEATHER, 0.4, 0.26, 0.12, { y: 0.98, z: -0.86, rx: -0.2 }, 0.05) // the headrest
    // The grille, in a chrome ring.
    k.trim.add(new SphereGeometry(0.2, 20, 12), BLACK, { y: 0.48, z: 2.29, sx: 1.05, sy: 0.72, sz: 0.62 }); k.ring(k.shine, CHROME, 0.2, 0.022, { y: 0.48, z: 2.36, sx: 1.05, sy: 0.74 }); for (let i = -3; i <= 3; i++) k.rod([i * 0.05, 0.48 - 0.13 * Math.sqrt(1 - (i / 4.2) ** 2), 2.4], [i * 0.05, 0.48 + 0.13 * Math.sqrt(1 - (i / 4.2) ** 2), 2.4], 0.009)
    k.hoop(1.86, 0.24, k.shine, CREAM) // a band round the nose
    k.onTop([[0.26, 0.16], [0.24, 1.66]], 0.014).onTop([[0.3, 0.2], [0, 0.2]], 0.014).onSide([[0.18, 0.62], [1.68, 0.56]], 0.014)
    for (const z of [0.42, 1.34]) { k.hoop(z, 0.055, k.trim, LEATHER); pair(s => k.soft(k.shine, CHROME, 0.03, 0.09, 0.08, { x: s * (k.side(0.52, z) + 0.02), y: 0.52, z }, 0.01)) }
    for (let i = 0; i < 9; i++) k.onSide([[0.56 + i * 0.075, 0.62], [0.54 + i * 0.075, 0.72]], 0.026) // louvres
    pair(s => { for (let i = 0; i < 5; i++) k.soft(k.trim, BLACK, 0.13, 0.014, 0.03, { x: s * 0.13, y: k.top(0.13, 0.52 + i * 0.08) + 0.008, z: 0.52 + i * 0.08 }, 0.006) })
    // Four pipes into one, all the way down the left.
    for (let i = 0; i < 4; i++) k.pipe(k.shine, 0xb9a890, [[-0.42, 0.56, 1.24 - i * 0.24], [-0.55, 0.54, 1.18 - i * 0.24], [-0.6, 0.45, 1.02 - i * 0.24]], 0.036)
    k.pipe(k.shine, CHROME, [[-0.6, 0.44, 1.06], [-0.62, 0.42, 0], [-0.62, 0.42, -1.2], [-0.62, 0.42, -2.08]], 0.055); k.trim.add(new CylinderGeometry(0.045, 0.045, 0.02, 12), BLACK, { x: -0.62, y: 0.42, z: -2.1, rx: Math.PI / 2 })
    for (const z of [-0.9, 0.1]) k.rod([-0.62, 0.42, z], [-0.44, 0.5, z], 0.018, k.trim, BLACK)
    k.shine.add(new CylinderGeometry(0.085, 0.09, 0.05, 20), CHROME, { y: k.top(0, -1.5) + 0.01, z: -1.5, rx: -0.25 }).add(new CylinderGeometry(0.02, 0.02, 0.2, 8), CHROME, { y: k.top(0, -1.5) + 0.04, z: -1.5, rz: Math.PI / 2 })
    k.mirrors(0.06, 1.0, 0.56, CHROME).lamp(k.tail, 0.1, 0.56, -2.2, 0.035, -1).number([1.1, 0.19], [-0.6, 0.6, 0.17])
    pair(s => { for (const [z, y] of [[1.5, 0.43], [-1.45, 0.45]]) for (let i = 0; i < 3; i++) k.soft(k.trim, 0x3a3b43, 0.05, 0.025, 1 - i * 0.24, { x: s * 0.6, y: y - 0.12 - i * 0.026, z }, 0.008) }) // leaf springs
    k.rod([-0.9, 0.45, -1.45], [0.9, 0.45, -1.45], 0.05, k.trim, DARK); k.arms(1.5, 0.36, 0.43, 0.84, STEEL, 0.3, 0.52).arms(-1.45, 0.36, 0.45, 0.82, STEEL, 0.32, 0.54)
  },
  /** A doorstop, with a chimney. */
  disco(k) {
    k.body({
      z: [-0.86, 2.0], square: 5, lean: 0.14, belly: 0.1, pit: [-0.42, 0.34],
      waist: [[-0.86, 0.46], [-0.2, 0.52], [0.5, 0.5], [1.2, 0.38], [2, 0.3]], low: [[-0.86, 0.14], [1, 0.14], [2, 0.17]],
      shoulder: [[-0.86, 0.66], [-0.3, 0.7], [0.4, 0.62], [1.2, 0.44], [2, 0.24]], deck: [[-0.86, 0.72], [-0.4, 0.78], [0.4, 0.74], [1.2, 0.5], [2, 0.28]],
    })
    // The nose is a shovel, right across the front.
    k.blade(k.paint, BODY, 0.98, 0.66, 0.24, 2.14, -0.16, { thick: 0.2, sweep: 0.1 }).blade(k.shine, CREAM, 0.94, 0.16, 0.37, 1.8, -0.5, { from: 0.3 }).plate(k.paint, BODY, 0.98, 0.04, [[2.44, 0.1], [1.66, 0.1], [1.64, 0.46], [1.86, 0.48]])
    k.loft(k.paint, BODY, [{ z: -1.12, x: 0.68, y: 0.38, w: 0.12, h: 0.18, p: 5 }, { z: -0.7, x: 0.68, y: 0.4, w: 0.2, h: 0.24, p: 6 }, { z: 0.36, x: 0.68, y: 0.36, w: 0.2, h: 0.2, p: 6 }, { z: 0.62, x: 0.66, y: 0.32, w: 0.16, h: 0.15, p: 6 }], true)
    pair(s => { k.soft(k.trim, BLACK, 0.3, 0.26, 0.05, { x: s * 0.68, y: 0.35, z: 0.625 }, 0.02); for (let i = 0; i < 6; i++) k.soft(k.trim, BLACK, 0.3, 0.02, 0.06, { x: s * 0.68, y: 0.64, z: -0.62 + i * 0.12, rx: 0.3 }, 0.008); for (let i = -2; i <= 2; i++) k.soft(k.shine, STEEL, 0.012, 0.24, 0.03, { x: s * 0.68 + i * 0.05, y: 0.35, z: 0.645 }, 0.004) })
    // The scoop: as tall as the rules forgot to stop it being.
    k.loft(k.paint, BODY, [{ z: -1.36, y: 0.98, w: 0.12, h: 0.12, p: 3 }, { z: -1.0, y: 1.12, w: 0.2, h: 0.3, p: 3 }, { z: -0.66, y: 1.2, w: 0.2, h: 0.34, p: 3.4 }, { z: -0.44, y: 1.42, w: 0.19, h: 0.13, p: 3.4 }]).loft(k.trim, BLACK, [{ z: -0.46, y: 1.42, w: 0.155, h: 0.095, p: 3.4 }, { z: -0.43, y: 1.42, w: 0.15, h: 0.09, p: 3.4 }])
    for (const [b, c, y, h] of [[k.shine, CREAM, 0, 0.05], [k.trim, 0x7a3f22, -0.1, 0.035]] as const) k.loft(b, c, [{ z: -1.2, y: 1.1 + y, w: 0.174, h, p: 9 }, { z: -1, y: 1.15 + y, w: 0.206, h, p: 9 }, { z: -0.6, y: 1.2 + y, w: 0.206, h, p: 9 }]) // stripes, right through it
    // The engine, all of it.
    k.soft(k.trim, 0x6e737b, 0.42, 0.36, 0.86, { y: 0.44, z: -1.24 }, 0.04).soft(k.trim, 0x3a3b43, 0.3, 0.3, 0.7, { y: 0.42, z: -1.86 }, 0.05)
    pair(s => { k.soft(k.shine, 0x9aa0a8, 0.2, 0.16, 0.78, { x: s * 0.24, y: 0.66, z: -1.2, rz: s * -0.5 }, 0.04); for (let i = 0; i < 4; i++) { const z = -0.94 - i * 0.18; k.shine.add(new CylinderGeometry(0.056, 0.034, 0.16, 12), CHROME, { x: s * 0.1, y: 0.82, z }); k.pipe(k.shine, 0xb59a7c, [[s * 0.32, 0.6, z], [s * 0.46, 0.54, z - 0.1], [s * 0.36, 0.46, -1.86]], 0.03) } k.pipe(k.shine, 0xa88f74, [[s * 0.36, 0.46, -1.8], [s * 0.26, 0.5, -2.0], [s * 0.2, 0.5, -2.24]], 0.062); k.trim.add(new CylinderGeometry(0.05, 0.05, 0.02, 12), BLACK, { x: s * 0.2, y: 0.5, z: -2.245, rx: Math.PI / 2 }) })
    // A wing on a stalk.
    k.blade(k.paint, BODY, 0.82, 0.5, 1.0, -2.24, -0.16, { thick: 0.16 }).blade(k.shine, CREAM, 0.82, 0.16, 1.13, -2.5, -0.55).plate(k.paint, BODY, 0.83, 0.04, [[-1.94, 1.12], [-1.96, 0.78], [-2.58, 0.78], [-2.62, 1.26]]).plate(k.shine, STEEL, 0.05, 0.03, [[-1.9, 0.5], [-2.12, 0.5], [-2.36, 0.98], [-2.1, 0.98]])
    k.soft(k.tail, WHITE, 0.16, 0.1, 0.05, { y: 0.62, z: -2.2 }, 0.02).soft(k.trim, DARK, 0.24, 0.05, 0.4, { y: 0.55, z: -2.04 }, 0.01)
    k.crew(-0.1, 0.94, 0.28).mirrors(0.42, 0.88, 0.6)
    const pane = (t: number) => steps(-0.4, 0.4, 10).map((x): V => [x, mix(k.top(x, 0.44) - 0.02, 0.95 - x * x * 0.5, t), mix(0.6, 0.36, t) - x * x * 0.9]), rows = [0, 0.5, 1].map(pane)
    k.glass.add(sheet(rows), SMOKE)
    k.onTop([[0.2, 0.72], [0.17, 1.98]], 0.09, k.shine, CREAM).onTop([[0.3, 0.72], [0.25, 1.98]], 0.06, k.trim, 0x7a3f22).onSide([[0.5, 0.48], [1.2, 0.36], [1.94, 0.225]], 0.05, k.shine, CREAM).onSide([[0.5, 0.42], [1.2, 0.3], [1.7, 0.215]], 0.035, k.trim, 0x7a3f22)
    pair(s => { for (let i = 0; i < 6; i++) k.ball(k.shine, STEEL, 0.012, { x: s * 0.42, y: k.top(0.42, 0.3 + i * 0.14) + 0.004, z: 0.3 + i * 0.14 }) }) // rivets
    k.arms(1.5, 0.3, 0.34, 0.68, STEEL, 0.2, 0.36).arms(-1.5, 0.22, 0.44, 0.62, STEEL, 0.26, 0.54).number([1.02, 0.2], [-0.16, 0.42, 0.2, 0.885])
  },
  /** Low and flat, with a small engine and a very large turbo. */
  maggie(k) {
    k.body({
      z: [-1.5, 2.26], square: 3, lean: 0.12, belly: 0.16, pit: [-0.46, 0.3],
      waist: [[-1.5, 0.26], [-0.6, 0.4], [0, 0.42], [0.6, 0.36], [1.4, 0.24], [2.26, 0.12]], low: [[-1.5, 0.18], [1, 0.14], [1.8, 0.2], [2.26, 0.23]],
      shoulder: [[-1.5, 0.52], [-0.6, 0.68], [0, 0.6], [0.8, 0.5], [1.6, 0.4], [2.26, 0.29]], deck: [[-1.5, 0.62], [-0.9, 0.84], [-0.5, 0.92], [0.2, 0.7], [0.8, 0.6], [1.6, 0.46], [2.26, 0.33]],
    })
    k.loft(k.paint, BODY, [{ z: -1.66, x: 0.42, y: 0.32, w: 0.16, h: 0.12, p: 4 }, { z: -1.1, x: 0.56, y: 0.36, w: 0.27, h: 0.2, p: 5 }, { z: 0.1, x: 0.6, y: 0.36, w: 0.27, h: 0.2, p: 6 }, { z: 0.5, x: 0.6, y: 0.36, w: 0.24, h: 0.18, p: 6 }], true)
    pair(s => { k.soft(k.trim, BLACK, 0.4, 0.29, 0.05, { x: s * 0.61, y: 0.36, z: 0.5 }, 0.03); for (let i = 0; i < 3; i++) k.soft(k.paint, BODY, 0.38, 0.025, 0.07, { x: s * 0.61, y: 0.28 + i * 0.08, z: 0.51 }, 0.01); for (let i = 0; i < 7; i++) k.soft(k.trim, BLACK, 0.34, 0.012, 0.04, { x: s * 0.6, y: 0.562, z: -0.3 - i * 0.09 }, 0.005); k.soft(k.trim, BLACK, 0.18, 0.1, 0.2, { x: s * 0.46, y: 0.62, z: -0.86, rx: 0.2 }, 0.04) })
    k.soft(k.trim, CARBON, 1.72, 0.04, 2.2, { y: 0.14, z: -0.6 }, 0.018).onTop([[0.24, -1.46], [0.26, -0.7]], 0.014)
    k.pipe(k.shine, STEEL, [[-0.17, 0.78, -0.56], [-0.15, 1.1, -0.54], [0, 1.16, -0.54], [0.15, 1.1, -0.54], [0.17, 0.78, -0.56]], 0.032).crew(-0.16, 0.86, 0.24).soft(k.trim, 0x3a3b43, 0.34, 0.16, 0.1, { y: 0.86, z: -0.44 }, 0.04) // the hoop
    k.blade(k.paint, BODY, 0.98, 0.42, 0.18, 2.3, -0.08).blade(k.shine, WHITE, 0.98, 0.17, 0.29, 2.04, -0.42, { from: 0.12 }).plate(k.paint, BODY, 0.985, 0.04, [[2.56, 0.1], [1.92, 0.1], [1.92, 0.42], [2.5, 0.34]])
    k.blade(k.paint, BODY, 0.8, 0.5, 1.02, -2.12, -0.2, { thick: 0.16 }).blade(k.paint, BODY, 0.8, 0.26, 1.18, -2.42, -0.58).blade(k.shine, WHITE, 0.8, 0.15, 1.33, -2.54, -0.95).blade(k.trim, CARBON, 0.8, 0.24, 0.6, -2.2, -0.3).plate(k.paint, BODY, 0.815, 0.045, [[-1.8, 1.16], [-1.84, 0.5], [-2.54, 0.5], [-2.62, 1.44], [-2.3, 1.44]]).plate(k.trim, CARBON, 0.07, 0.03, [[-1.84, 0.4], [-2.12, 0.4], [-2.26, 0.975], [-2.06, 1.0]])
    pair(s => k.soft(k.shine, WHITE, 0.012, 0.1, 0.62, { x: s * 0.842, y: 1.3, z: -2.26, rx: 0.04 }, 0.005))
    k.soft(k.trim, 0x5b6068, 0.34, 0.28, 0.6, { y: 0.4, z: -1.8 }, 0.05).soft(k.trim, CARBON, 1.1, 0.03, 0.5, { y: 0.24, z: -1.98, rx: 0.34 }, 0.01); for (let i = -2; i <= 2; i++) k.soft(k.trim, BLACK, 0.02, 0.2, 0.44, { x: i * 0.24, y: 0.2, z: -1.98, rx: 0.3 }, 0.008)
    pair(s => { k.shine.add(new TorusGeometry(0.1, 0.055, 10, 20), 0x9a8672, { x: s * 0.3, y: 0.46, z: -1.72, ry: Math.PI / 2 }).add(new CylinderGeometry(0.08, 0.07, 0.42, 14, 1, true), 0x8f7a68, { x: s * 0.24, y: 0.38, z: -2.0, rx: Math.PI / 2 }); k.trim.add(new CylinderGeometry(0.066, 0.066, 0.02, 14), BLACK, { x: s * 0.24, y: 0.38, z: -2.19, rx: Math.PI / 2 }) }); k.soft(k.tail, WHITE, 0.18, 0.1, 0.04, { y: 0.5, z: -2.13 }, 0.02)
    const pane = (t: number) => steps(-0.34, 0.34, 10).map((x): V => [x, mix(k.top(x, 0.4) - 0.02, 0.84 - x * x * 0.6, t), mix(0.56, 0.32, t) - x * x * 1.2]), rows = [0, 0.5, 1].map(pane)
    k.glass.add(sheet(rows), SMOKE)
    k.mirrors(0.4, 0.78, 0.58).onTop([[0, 0.72], [0, 2.24]], 0.12, k.shine, WHITE, false).onSide([[-1.4, 0.3], [0.5, 0.32], [2.2, 0.26]], 0.05, k.shine, WHITE).onTop([[0.24, 0.62], [0.12, 1.9]], 0.014)
    pair(s => k.soft(k.shine, WHITE, 0.012, 0.07, 1.4, { x: s * 0.868, y: 0.24, z: -0.4 }, 0.005))
    k.arms(1.56, 0.2, 0.38, 0.7, DARK, 0.22, 0.42).arms(-1.52, 0.2, 0.42, 0.62, DARK, 0.26, 0.5).number([0.96, 0.2], [-0.3, 0.42, 0.165, 0.865])
  },
}

/** Black rubber with a painted band, and a different middle for each car. */
function wheel([R, w]: [number, number], { kind, colour, band }: Stance) {
  const b = new Batch(), lay = { rz: Math.PI / 2 }, h = w / 2, rim = kind === 'wire' ? R * 0.74 : kind === 'dish' ? R * 0.68 : R * 0.58
  const spin = (c: Colour, p: [r: number, x: number][]) => b.add(new LatheGeometry(p.map(([r, x]) => new Vector2(r, x)), 36), c, lay)
  spin(0x1d1e23, [[rim, -h + 0.02], [R * 0.86, -h], [R * 0.96, -h + 0.03], [R, -h + 0.08], [R, h - 0.08], [R * 0.96, h - 0.03], [R * 0.86, h], [rim, h - 0.02]])
  if (kind === 'wire') for (const x of [-0.05, 0, 0.05]) spin(0x101114, [[R + 0.002, x - 0.008], [R + 0.002, x + 0.008]])
  pair(s => {
    const ring = (c: Colour, r0: number, r1: number, x: number) => spin(c, s < 0 ? [[r0, x], [r1, x]] : [[r1, -x], [r0, -x]])
    if (band) ring(band, R * 0.8, R * 0.86, h + 0.004)
    ring(colour, rim - 0.03, rim + 0.015, h - 0.012); spin(shade(colour, 0.8), s < 0 ? [[rim - 0.03, h * 0.2], [rim - 0.03, h - 0.012]] : [[rim - 0.03, -h + 0.012], [rim - 0.03, -h * 0.2]])
    b.cylinder(kind === 'wire' ? 0x26272d : 0x2b2c33, rim - 0.02, 0.02, { x: s * h * 0.25 + 0.01, rz: Math.PI / 2 }, 28)
    const face = s * (h - 0.05)
    if (kind === 'wire') { for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; b.box(colour, 0.012, rim - 0.03, 0.012, { x: face * 0.7, rx: a, rz: (i % 2 ? 0.22 : -0.1) * s }) } b.cylinder(colour, 0.055, 0.12, { x: s * (h + 0.02) + 0.06, rz: Math.PI / 2 }, 12); for (const a of [0, Math.PI / 2]) b.box(colour, 0.03, 0.22, 0.04, { x: s * (h + 0.05), y: a ? 0 : -0.11, z: a ? 0.11 : 0, rx: a }) }
    else if (kind === 'dish') { b.cylinder(colour, rim - 0.03, 0.03, { x: face + 0.015, rz: Math.PI / 2 }, 28); for (let i = 0; i < 10; i++) b.box(shade(0x6b6d78, i % 2 ? 1.2 : 0.9), 0.02, rim * 0.56, 0.03, { x: face + s * 0.02, y: Math.cos(i / 10 * 6.283) * rim * 0.3, z: Math.sin(i / 10 * 6.283) * rim * 0.3, rx: i / 10 * 6.283 }); b.cylinder(YELLOW, 0.05, 0.05, { x: face + 0.025 + s * 0.02, rz: Math.PI / 2 }, 10) }
    else {
      const n = kind === 'slots' ? 4 : 6
      for (let i = 0; i < n; i++) b.box(colour, 0.05, rim - 0.02, kind === 'slots' ? 0.12 : 0.055, { x: face, rx: i / n * Math.PI * 2 })
      b.cylinder(colour, rim * 0.4, 0.07, { x: face + 0.035, rz: Math.PI / 2 }, 16).cylinder(kind === 'slots' ? 0x3a3b43 : RED, 0.045, 0.07, { x: face + 0.035 + s * 0.05, rz: Math.PI / 2 }, 8)
    }
  })
  return toCreasedNormals(b.geometry(), 0.7)
}

interface Built { paint: BufferGeometry; trim: BufferGeometry; shine: BufferGeometry; glass: BufferGeometry; head: BufferGeometry; tail: BufferGeometry; badges: BufferGeometry; rear: BufferGeometry; fore: BufferGeometry; flames: BufferGeometry }
const built = new Map<Model, Built>() // each car is only made once; its colour and number are added when it's drawn
function build(id: Model) {
  let c = built.get(id)
  if (!c) {
    const k = new Kit(), smooth = (b: Batch) => toCreasedNormals(b.geometry(), 0.62)
    BODIES[id](k)
    const badges = solid(k.badges.p); badges.setAttribute('uv', new BufferAttribute(new Float32Array(k.badges.uv), 2)); badges.computeVertexNormals()
    built.set(id, c = { paint: smooth(k.paint), trim: smooth(k.trim), shine: smooth(k.shine), glass: smooth(k.glass), head: k.head.geometry(), tail: k.tail.geometry(), badges, rear: wheel(STANCES[id].rear, STANCES[id]), fore: wheel(STANCES[id].fore, STANCES[id]), flames: flames(STANCES[id].exhaust) })
  }
  return c
}
/** What comes out of the exhaust on the boost: blue, because most of it is electric. */
function flames([x, y, z, r]: Stance['exhaust']) {
  const b = new Batch(), one = (x: number) => b.cone(0xe6fbff, r, r * 9, { x, y, z, rx: -Math.PI / 2 }, 9).cone(0x5cc8ff, r * 1.5, r * 5.6, { x, y, z, rx: -Math.PI / 2 }, 9)
  if (x > 0) pair(s => one(s * x)); else one(x)
  return b.geometry()
}

const trim = flat(), shine = new MeshPhongMaterial({ vertexColors: true, specular: 0x9a9a9a, shininess: 70 }), glass = new MeshPhongMaterial({ vertexColors: true, specular: 0xffffff, shininess: 110, transparent: true, opacity: 0.66, depthWrite: false, side: DoubleSide })
const lamps = new MeshBasicMaterial({ color: 0xfff2cf }), fire = new MeshBasicMaterial({ vertexColors: true }), lift = new Color(0xffffff)
/** Cars are lifted and warmed at night, so that they still stand out. Goes for every car made after it. */
export const vehicleMood = (glow: number) => { lift.setRGB(1 + glow * 2, 1 + glow * 1.5, 1 + glow * 0.8); for (const m of [trim, shine, glass]) m.color.copy(lift) }

/** A racing car: it leans in corners, dips under braking, blinks its light as the battery fills, and spits flame on the boost. */
export class CarModel {
  readonly root = new Group()
  private body = new Group()
  private wheels: Group[]
  private own: [MeshPhongMaterial, MeshLambertMaterial, MeshBasicMaterial]
  private tail: MeshBasicMaterial
  private flames: Mesh
  private stance: Stance
  private spin = 0; private roll = 0; private dip = 0; private last = 0
  constructor(def: CarDef, colour: number, number: number) {
    const c = build(def.id), coat = new MeshPhongMaterial({ vertexColors: true, color: new Color(colour).multiply(lift), specular: 0x6a6a6a, shininess: 55 }), badge = new MeshLambertMaterial({ map: roundel(number), alphaTest: 0.5, color: lift })
    this.tail = new MeshBasicMaterial({ color: 0x7a1d1a }); this.own = [coat, badge, this.tail]
    const add = (g: BufferGeometry, m: Mesh['material'], cast = true) => { const o = new Mesh(g, m); o.castShadow = cast; o.receiveShadow = cast; this.body.add(o); return o }
    add(c.paint, coat); add(c.trim, trim); add(c.shine, shine); add(c.badges, badge, false).receiveShadow = true; add(c.head, lamps, false); add(c.tail, this.tail, false); add(c.glass, glass, false)
    this.flames = add(c.flames, fire, false); this.flames.visible = false
    const stance = this.stance = STANCES[def.id]
    this.wheels = [false, true].flatMap(front => [-1, 1].map(s => {
      const pivot = new Group(), m = new Mesh(front ? c.fore : c.rear, trim), size = front ? stance.fore : stance.rear
      m.castShadow = m.receiveShadow = true; pivot.add(m); pivot.position.set(s * reach(size), size[0], front ? stance.front : stance.back); return pivot
    }))
    this.root.add(this.body, ...this.wheels)
  }
  update(c: Car, dt: number, time: number) {
    this.root.position.set(c.x, c.y, c.z); this.root.rotation.set(-Math.atan(c.slope) * Math.cos(c.angle), c.yaw, Math.atan(c.slope) * Math.sin(c.angle), 'YXZ')
    const push = dt ? Math.max(-32, Math.min(32, (c.v - this.last) / dt)) : 0, ease = 1 - Math.exp(-9 * dt)
    this.last = c.v
    const turn = Math.sin(c.way - c.yaw) * 1.6 + c.steer * Math.min(1, Math.abs(c.v) / 14) * 0.55
    this.roll += (turn * 0.06 + c.kerb * 0.045 - this.roll) * ease; this.dip += (-push * 0.0011 - this.dip) * ease
    const rattle = c.kerb && c.v > 3 ? Math.sin(time * 90) * 0.03 : 0
    this.body.rotation.set(-this.dip * 0.9, 0, this.roll); this.body.position.y = 0.02 + rattle + (c.kerb || c.paved ? 0.06 : 0)
    this.spin += c.v * dt
    this.wheels.forEach((w, i) => { w.rotation.y = i > 1 ? -c.steer * 0.32 : 0; w.children[0].rotation.x = this.spin / (i > 1 ? this.stance.fore : this.stance.rear)[0] })
    this.tail.color.set(c.v < -0.2 ? 0xffffff : c.late > 0.1 ? time * 9 % 1 < 0.5 ? 0xff5a48 : 0x5a1512 : c.braking ? 0xff4a3a : 0x7a1d1a)
    this.flames.visible = c.boosting; if (c.boosting) { this.flames.scale.set(1, 1, 1 + 0.06 * Math.sin(time * 70)) }
  }
  dispose() { for (const m of this.own) m.dispose() } // the shapes are shared, and stay
}
