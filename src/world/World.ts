import { Color, ConeGeometry, Group, InstancedMesh, Matrix4, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, Quaternion, RingGeometry, Vector3 } from 'three'
import { grid } from '../game/Race'
import { fastest } from '../game/Driver'
import { CAR } from '../game/Car'
import { glow } from '../game/Effects'
import { apexes, BRIDGE, KERB, plot, racingLine } from '../game/Track'
import type { Track } from '../game/Track'
import { Batch, flat, Grid, seeded, shade } from '../Shapes'
import type { Point } from '../Shapes'
import { redTruck } from '../models'
import { country, startLine } from './Country'
import { Land } from './Land'
import { BLUE, clear, CORAL, dispose, FLAGS, GREEN, INK, inside, IRON, KERBSTONE, PAINT, PAVING, puddle, RED, SKY, STEEL, STONE, TARMAC, tree, WHITE, words, Y, YELLOW } from './Props'
import type { Kit, Pick, Spot } from './Props'
import { street, town } from './Town'

/** The grass beside the road at each place, in mown stripes, and whether corners have gravel or paint on the outside. */
const VERGES = {
  lake: { grass: [0x7f9c49, 0x8ba753], trap: 0xd9c08a }, ranch: { grass: [0xa8984f, 0xb5a45a], trap: 0 }, forest: { grass: [0x6b8443, 0x76904c], trap: 0xb9a888 },
  airfield: { grass: [0x769455, 0x82a05f], trap: 0xa89a86 }, funfair: { grass: [0x86994a, 0x93a554], trap: 0xd0b07c }, town: { grass: [PAVING, shade(PAVING, 0.95).getHex()], trap: 0 },
}
const BANNERS = [GREEN, SKY, GREEN, 0x2f3138]

/** Everything that stands still: the track, and whatever is round it. */
export class World {
  readonly root = new Group()
  private leafMaterial = flat()
  private glassMaterial = new MeshLambertMaterial({ vertexColors: true })
  private deckMaterial = flat()
  private pools?: InstancedMesh
  private crowd!: Crowd
  /** Where it's wet, for the rain to land in, and where the stripes that count down to a corner are (m). */
  private pond: Point[] = []; private marks: number[] = []
  private drops?: (time: number) => void
  private kit!: Kit
  /** Things that move by themselves: a flag, a big wheel. */
  private movers: ((time: number) => void)[] = []
  readonly track: Track
  /** Where the red truck from the delivery games is parked. There's one on every track. */
  truck?: Spot

  private constructor(track: Track) { this.track = track }
  /** Builds a world in slices of a few milliseconds at most, so that it can go up while something else is on the screen. */
  static *build(track: Track): Generator<void, World> {
    yield* plot(track)
    const w = new World(track), rand = seeded(track.def.id.length * 977 + 13), pick: Pick = list => list[Math.floor(rand() * list.length)], land = new Land(track), inTown = track.def.place === 'town'
    const kit: Kit = w.kit = { track, land, ground: new Grid(50), solid: new Grid(50), leaves: new Grid(50), glass: new Grid(50), deck: new Grid(1e4), rand, pick, taken: [], people: [], lamps: [] }
    yield* land.shape(); yield* land.draw(kit.ground, rand)
    if (!inTown) startLine(kit)
    w.truck = w.space()
    if (w.truck) { const { x, y, z, yaw } = w.truck; redTruck(kit.solid.put(w.truck, yaw + 0.04, y)); for (const o of [-3, 0, 3]) kit.taken.push([x + Math.sin(yaw) * o, z + Math.cos(yaw) * o, 3]) }
    yield* w.road(kit)
    yield* w.barriers(kit)
    w.bridge(kit); yield
    yield* w.roadside(kit)
    if (inTown) yield* town(kit, w.truck)
    else w.movers = yield* country(kit, w.root)
    w.stands(kit); yield
    w.crowd = new Crowd(kit.people, rand, track.def.light === 'rain'); yield
    for (const [grid, material, cast] of [[kit.ground, flat(), false], [kit.solid, flat(), true], [kit.leaves, w.leafMaterial, true], [kit.glass, w.glassMaterial, false], [kit.deck, w.deckMaterial, true]] as const) for (const m of grid.meshes(material, cast)) { w.root.add(m); yield }
    w.root.add(w.crowd.root); w.ripples(rand); w.lettering()
    return w
  }
  /** How brightly the windows and lamps are lit, 0 to 1. */
  mood(light: number) {
    this.leafMaterial.color.setScalar(1 + light * 0.35)
    this.glassMaterial.color.set(light > 0.4 ? 0x6b5a48 : 0xffffff)
    this.glassMaterial.emissive.set(0xffb04a).multiplyScalar(light)
    const { lamps } = this.kit
    if (light < 0.4 || this.pools || !lamps.length) return
    const m = new Matrix4()
    this.pools = new InstancedMesh(new PlaneGeometry(19, 19).rotateX(-Math.PI / 2), glow(128, 128, 0xffa03c, (u, v) => 0.6 * light ** 2 * Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.5) * 2) ** 1.8), lamps.length)
    lamps.forEach((l, i) => this.pools!.setMatrixAt(i, m.makeTranslation(l.x, l.y + 0.13, l.z)))
    this.pools.frustumCulled = false; this.root.add(this.pools)
  }
  /** `s` is where the player is: the bridge fades while they're under it. */
  update(time: number, dt: number, s: number) {
    this.crowd.update(time); this.drops?.(time); for (const move of this.movers) move(time)
    const { crossing } = this.track, m = this.deckMaterial
    if (!crossing) return
    const under = Math.abs(this.track.gap(s, crossing.under) - 2) < 21, to = under ? 0.14 : 1
    m.opacity += (to - m.opacity) * (dt ? 1 - Math.exp(-9 * dt) : 1); if (m.opacity > 0.99) m.opacity = 1
    const see = m.opacity < 1; if (m.transparent !== see) { m.transparent = see; m.depthWrite = !see; m.needsUpdate = true }
  }

  /** Points along the road, `d` to the right of its middle and `up` above it. */
  private side(from: number, to: number, d: number | ((i: number) => number), up = 0): Point[] {
    const { points } = this.track, n = points.length, out: Point[] = []
    for (let i = from; i <= to; i++) { const p = points[((i % n) + n) % n], o = typeof d === 'number' ? d : d(((i % n) + n) % n); out.push([p.x - Math.cos(p.yaw) * o, p.y + up, p.z + Math.sin(p.yaw) * o]) }
    return out
  }
  private *road({ ground, deck, rand }: Kit) {
    const { track } = this, { points, step, def } = track, n = points.length, line = racingLine(track), LONG = 14, isTown = def.place === 'town', { grass, trap } = VERGES[def.place]
    const half = (i: number) => track.halfAt(i * step), edge = (i: number) => track.edgeAt(i * step), aloft = (i: number) => track.aloft(i * step), TAR = def.light === 'rain' ? 0x41434f : TARMAC
    const cuts = [0]; for (let i = 1; i <= n; i++) if (i === n || i - cuts[cuts.length - 1] >= LONG || aloft(i) !== aloft(i - 1)) cuts.push(i)
    for (let c = 1; c < cuts.length; c++) {
      yield
      const i = cuts[c - 1], j = cuts[c], up = aloft(i), b = (up ? deck : ground).at(points[i].x, points[i].z); b.offset = undefined
      const band = (colour: Parameters<Batch['ribbon']>[0], l: number | ((i: number) => number), r: number | ((i: number) => number), y: number, from = i, to = j) => b.ribbon(colour, this.side(from, to, l, y), this.side(from, to, r, y))
      const out = (k: number) => edge(k) + (up ? 0.5 : isTown ? 3.4 : 4.4)
      if (up) band(0x8d9094, k => -out(k), out, Y.verge)
      else for (let k = i; k < j; k += 7) for (const s of [-1, 1]) for (const o of [0, 0.5]) { // in narrow strips, because wide ones bulge up through the road where it climbs round a corner
        const reach = (t: number) => (q: number) => s * (half(q) - 0.3 + (out(q) - half(q) + 0.3) * t), [l, r] = s < 0 ? [o + 0.5, o] : [o, o + 0.5]
        band(grass[Math.floor(k / 7) % 2], reach(l), reach(r), Y.verge, k, Math.min(j, k + 7))
      }
      if (!isTown && !up) for (const s of [-1, 1]) { const top = this.side(i, j, k => s * out(k), Y.verge), foot = this.side(i, j, k => s * (out(k) + 1.3), -1.2); b.ribbon(shade(grass[0], 0.86), s < 0 ? foot : top, s < 0 ? top : foot) } // the bank down to the ground
      for (let o = -1; o < 1; o += 0.5) band(TAR, k => (half(k) + 0.1) * o, k => (half(k) + 0.1) * (o + 0.5), Y.road)
      for (let k = 0; k < 3; k++) { // repairs, laid along the road
        const w = 1 + rand() * 3, o = (rand() - 0.5) * (2 * half(i) - w), l = 2 + Math.floor(rand() * 7), a = i + Math.floor(rand() * Math.max(1, j - i - l))
        band(shade(TAR, 0.88 + rand() * 0.22), o - w / 2, o + w / 2, Y.road + 0.002 + k * 0.001, a, Math.min(j, a + l))
      }
      if (def.light === 'rain' && rand() < 0.8) { // standing water, mostly towards the edges
        const long = 1.8 + rand() * 3, wide = 0.7 + rand() * 0.9, o = (rand() < 0.5 ? -1 : 1) * (0.25 + rand() * 0.75) * (half(i) - wide * 1.3 - 0.7), s = (i + rand() * (j - i)) * step
        const spot = (u: number, v: number, up: number): Point => { const p = track.beside(s + u, o + v); return [p.x, p.y + Y.road + 0.014 + up, p.z] }
        puddle(b, rand, long, wide, spot); for (let k = 0; k < 5; k++) { const a = rand() * 6.3, r = rand() * 0.65; this.pond.push(spot(Math.sin(a) * r * long, Math.cos(a) * r * wide, 0.012)) }
      }
      const rubber = (o: number, w: number) => band(shade(TAR, 0.7), k => line.offset[k] + o - w, k => line.offset[k] + o + w, Y.road + 0.012) // on the racing line, which shows the way round
      rubber(-0.84, 0.3); rubber(0.84, 0.3)
      for (const s of [-1, 1]) band(PAINT, k => s * (half(k) - 0.34) - 0.08, k => s * (half(k) - 0.34) + 0.08, Y.mark)
    }
    // Outside the corners: gravel, or at the ranch, stripes.
    const stripe = Math.max(1, Math.round(1.6 / step)), index = (s: number) => Math.round(track.lap(s) / step)
    if (!isTown) for (const b of track.bends) {
      yield
      if (b.radius > 45) continue
      const from = index(b.from - 4), long = Math.round((b.to - b.from + 16) / step), s = -b.side
      for (let k = 0; k < long; k += 3) {
        if (aloft(from + k) || aloft(from + k + 3)) continue
        const g = ground.at(points[(from + k) % n].x, points[(from + k) % n].z), taper = (q: number) => Math.min(1, Math.min(q, long - q) / 9); g.offset = undefined
        const inner = this.side(from + k, from + k + 3, q => s * (half(q) + KERB + 0.3), Y.verge + 0.014), t = [taper(k), taper(k + 1), taper(k + 2), taper(k + 3)], deep = Math.max(0, def.verge - KERB - 0.4)
        const outer = this.side(from + k, from + k + 3, q => s * (half(q) + KERB + 0.3 + deep), Y.verge + 0.014).map((p, m): Point => [inner[m][0] + (p[0] - inner[m][0]) * t[m], p[1], inner[m][2] + (p[2] - inner[m][2]) * t[m]])
        const [l, r] = s < 0 ? [outer, inner] : [inner, outer]
        g.ribbon(trap ? shade(trap, 0.95 + rand() * 0.09) : [RED, WHITE, BLUE, WHITE][Math.floor(k / 3) % 4], l, r)
      }
    }
    // Kerbs, by turns red and white, or the colours of the place.
    const second = def.place === 'ranch' ? BLUE : def.place === 'lake' ? 0x2f8f6f : def.place === 'funfair' ? 0xe06a8d : RED
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
      if (i % 60 === 0) yield
      const b = (aloft(i) ? deck : ground).at(points[i].x, points[i].z); b.offset = undefined
      const strip = (colour: number, a: number, c: number, y: number) => { const l = this.side(i, i + 1, k => s * (half(k) + a), y), r = this.side(i, i + 1, k => s * (half(k) + c), y); b.ribbon(colour, s < 0 ? r : l, s < 0 ? l : r) }
      if (track.kerb(i * step, s)) strip(Math.floor(i / stripe) % 2 ? second : 0xffffff, -0.2, KERB, Y.kerb)
      else if (isTown) strip(KERBSTONE, 0, 0.26, Y.mark + 0.01)
    }
    // The start: a chequered line, and a box for each car.
    const f = track.at(0), b = ground.at(f.x, f.z), wide = 2 * track.halfAt(0); b.offset = undefined
    const box = (colour: number, s: number, d: number, l: number, w: number, y = Y.mark + 0.012) => { const p = track.beside(s, d); b.quad(colour, w, l, p.x, p.z, p.y + y + 0.02, p.yaw) }
    const across = Math.floor((wide - 0.6) / 0.9)
    for (let row = 0; row < 3; row++) for (let k = 0; k < across; k++) box((row + k) % 2 ? INK : 0xffffff, 0.45 + row * 0.9, (k - (across - 1) / 2) * 0.9, 0.9, 0.9)
    for (let k = 0; k < 6; k++) { const g = grid(k); box(0xffffff, g.s + 2.9, g.d, 0.18, 2.7); for (const o of [-1.27, 1.27]) box(0xffffff, g.s + 2.2, g.d + o, 1.4, 0.16) }
  }

  private *barriers({ solid, deck, rand, lamps, track }: Kit) {
    const { step, points, def } = track, n = points.length, every = 2, near = (i: number) => track.bends.some(b => track.lap(i * step - b.from + 8) < b.to - b.from + 22)
    for (const s of [-1, 1]) for (let i = 0; i < n; i += every) {
      if (i % 60 === 0) yield
      const at = i * step, up = track.aloft(at), off = (k: number) => s * (track.edgeAt(k * step) + 0.22)
      const a = this.side(i, i, off)[0], c = this.side(i + every, i + every, off)[0], l = Math.hypot(c[0] - a[0], c[2] - a[2]) + 0.06, yaw = Math.atan2(c[0] - a[0], c[2] - a[2])
      const b = (up ? deck : solid).put({ x: (a[0] + c[0]) / 2, z: (a[2] + c[2]) / 2 }, yaw, (a[1] + c[1]) / 2, -Math.atan2(c[1] - a[1], l)), k = Math.floor(i / every)
      if (def.squeeze && track.halfAt(at) < def.half - 0.6) { // the castle's own walls
        b.box(shade(STONE, 0.86 + (k * 5 % 4) * 0.05), 0.8, 1.5, l, { x: s * 0.2 }).box(shade(STONE, 1.08), 0.9, 0.42, l * 0.55, { x: s * 0.2, y: 1.5 }).box(shade(STONE, 0.68), 0.84, 0.3, 0.7, { x: s * 0.2, y: 0.4 + (k % 2) * 0.5 })
        if (k % 8 === 0) { this.kit.glass.put({ x: (a[0] + c[0]) / 2, z: (a[2] + c[2]) / 2 }, yaw).cone(0xffb04a, 0.2, 0.6, { x: s * 0.2, y: 2.6 }, 6); b.cylinder(INK, 0.08, 1.1, { x: s * 0.2, y: 1.6 }, 6, 0.16); lamps.push({ x: a[0], y: 0, z: a[2] }) }
      } else if (up) b.box(0xe9e2d2, 0.3, 1, l).box(SKY, 0.42, 0.16, l, { y: 1 })
      else if (near(i)) b.taper(k % 2 ? RED : WHITE, 0.55, 0.85, l, 0.3, l).box(k % 2 ? shade(RED, 1.15) : 0xffffff, 0.32, 0.06, l, { y: 0.84 })
      else { const ad = BANNERS[Math.floor(k / 4) % 4]; b.box(ad, 0.16, 0.95, l).box(0xe9e2d2, 0.24, 0.1, l, { y: 0.93 }).box(0xb9b2a5, 0.5, 0.16, l) }
    }
    // Tyres stacked in front of the barrier on the way out of each corner, and boards that count down to the late, but not never, place to brake.
    const far = apexes(racingLine(track)), grip = CAR.corner * def.grip
    for (const [q, b] of track.bends.entries()) {
      for (let s = b.to - 12; s < b.to + 4; s += 1.05) {
        const p = track.beside(s, -b.side * (track.edgeAt(s) + 1.05)), t = solid.at(p.x, p.z, p.y), c = rand() < 0.3 ? WHITE : 0x2b2c33
        if (track.distance(p.x, p.z) > track.edgeAt(s) + 0.5) t.cylinder(c, 0.5, 0.85, {}, 9).cylinder(0x17181c, 0.26, 0.03, { y: 0.85 }, 8)
      }
      const v = fastest(grip, far[q]), run = track.lap(b.from - (track.bends[(q + track.bends.length - 1) % track.bends.length].to)), from = Math.min(CAR.top * 0.95, 26 + run * 0.16), need = (from ** 2 - v ** 2) / (2 * CAR.braking)
      if (need < 7) continue
      for (const k of [1, 2, 3]) {
        const s = b.from - need - 2 - (k - 1) * 12
        if (track.aloft(s) || (k > 1 && b.from - s > run + 4)) continue // or it would stand among the last corner's
        this.marks.push(track.lap(s))
        for (const side of [-1, 1]) {
          const p = track.beside(s, side * (track.edgeAt(s) + 0.9)), h = solid.put(p, p.yaw)
          if (track.distance(p.x, p.z) < track.edgeAt(s) + 0.5) continue
          h.box(IRON, 0.12, 1.2, 0.12, { x: -0.5 }).box(IRON, 0.12, 1.2, 0.12, { x: 0.5 }).box(0xffffff, 1.9, 2.1, 0.1, { y: 1, rx: 0.85 }) // leaning back, to be read from above
          for (let i = 0; i < k; i++) { const u = 0.45 + i * 0.55; h.box(RED, 1.6, 0.32, 0.06, { y: 1 + u * 0.66 + 0.06, z: u * 0.75 - 0.05, rx: 0.85 }) }
          for (let i = 0; i < k; i++) { const m = track.beside(s + i * 1.1, side * (track.halfAt(s) - 1.15)), g = this.kit.ground.put(m, m.yaw); g.quad(YELLOW, 1.4, 0.5, 0, 0, Y.mark + 0.014) }
        }
      }
    }
  }
  /** What holds the bridge up. */
  private bridge({ deck, solid, land, glass }: Kit) {
    const { track } = this, { crossing } = track
    if (!crossing) return
    const { step } = track, from = Math.round((crossing.over - BRIDGE) / step), to = Math.round((crossing.over + BRIDGE) / step), out = track.edgeAt(crossing.over) + 0.5, d = deck.at(0, 0); d.offset = undefined
    for (const s of [-1, 1]) { const top = this.side(from, to, s * out, Y.verge), foot = this.side(from, to, s * out, -1.1); d.ribbon(0x9fb2ba, s < 0 ? foot : top, s < 0 ? top : foot) }
    for (let k = from; k < to; k += 3) for (const s of [-1, 1]) { const p = track.beside(k * step, s * (out + 0.12)); deck.put(p, p.yaw, p.y - 1.1).box(SKY, 0.2, 1.1, 0.3) } // ribs along the girders
    d.offset = undefined
    for (const e of [-1, 1]) { // the ends, where it meets the bank
      const p = track.beside(crossing.over + e * (BRIDGE + 0.6), 0), foot = Math.min(land.y(p.x, p.z), track.at(crossing.under).y) - 1
      solid.put(p, p.yaw, foot).box(0xa9a296, out * 2 + 1.4, p.y - foot - 0.12, 2); solid.put(p, p.yaw, foot)
      for (const s of [-1, 1]) { const w = track.beside(crossing.over + e * (BRIDGE + 0.6), s * (out + 0.6)); solid.put(w, w.yaw, foot).box(0xbab3a6, 1.6, p.y - foot + 1.5, 2.6).box(SKY, 1.8, 0.3, 2.8, { y: p.y - foot + 1.5 }) }
      for (const s of [-0.55, 0.55]) { const q = track.beside(crossing.over + e * (track.edgeAt(crossing.under) + 2.4), s * out), base = land.y(q.x, q.z) - 0.4; solid.put(q, q.yaw, base).cylinder(0xbab3a6, 0.8, q.y - base - 1.1, {}, 12).cylinder(0xa9a296, 1.1, 0.8, {}, 12); solid.at(q.x, q.z, q.y - 1.5).box(0xa9a296, 2.4, 0.5, 2.4) }
    }
    void glass
  }

  /** The first place with room for a truck beside a straight, a bit further round on each track. */
  private space(): Spot | undefined {
    const { track, kit } = this, { edge, def } = track, isTown = def.place === 'town', all = Math.floor((track.length - 22) / 11), from = Math.floor(all * (0.25 + def.id.length % 4 * 0.15)), away = isTown ? 3.1 : 5.6
    for (let i = 0; i < all; i++) for (const side of [1, -1]) {
      const s = 14 + ((from + i) % all + 0.5) * 11, spots = [-4.2, -2, 0, 2, 4.2].flatMap(o => [away - 1.7, away + 1.5].map(d => track.beside(s + o, side * (edge + d))))
      if (s > 60 && s < track.length - 60 && [-6, 0, 6].every(o => !track.at(s + o).curve) && Math.abs(track.at(s).slope) < 0.03 && spots.every(({ x, z }) => isTown ? track.distance(x, z) > edge + 1 && !street(Math.round(x / 12), Math.round(z / 12)) && !inside([...def.parks ?? [], ...def.water ? [def.water] : [], ...def.castle ? [def.castle] : []], x, z) : clear(kit, x, z))) { const p = track.beside(s, side * (edge + away)); return { ...p, y: isTown ? 0 : Math.max(p.y - 0.1, kit.land.y(p.x, p.z)) } }
    }
  }
  /** Trees, lampposts, bunting and the start gantry. */
  private *roadside(kit: Kit) {
    const { track } = this, { edge, def } = track, { solid, rand, lamps } = kit, water = def.water ? [def.water] : [], isTown = def.place === 'town', dark = def.light === 'night' || def.light === 'rain' || def.light === 'sunset'
    const free = (x: number, z: number) => track.distance(x, z) > edge + 1 && !inside(water, x, z)
    let k = 0
    if (isTown || dark) for (let s = 14; s < track.length - 8; s += 11, k++) for (const side of [-1, 1]) {
      if (side < 0) yield
      const lamp = (k + (side > 0 ? 1 : 0)) % (isTown ? 2 : 4) === 0, tight = track.halfAt(s) < def.half - 0.1, p = track.beside(s, side * (track.edgeAt(s) + (lamp ? 1.5 : 2.3)))
      if (!free(p.x, p.z) || tight || track.aloft(s) || kit.taken.some(([x, z, r]) => Math.hypot(x - p.x, z - p.z) < r + 0.6)) continue
      if (lamp) {
        const turn = p.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2), long = isTown ? 1.7 : 3, b = solid.put(p, turn) // the arm reaches over the road
        b.cylinder(IRON, 0.22, 0.5, {}, 7).cylinder(STEEL, 0.11, 5.1, { y: 0.4 }, 6, 0.08).box(STEEL, 0.1, 0.1, long, { y: 5.4, z: -long / 2 + 0.1 }).taper(IRON, 0.56, 0.22, 0.95, 0.36, 0.7, { y: 5.42, z: 0.1 - long })
        kit.glass.put(p, turn).box(0xf0ead6, 0.46, 0.08, 0.8, { y: 5.34, z: 0.1 - long }); lamps.push(track.beside(s, side * (track.edgeAt(s) - (isTown ? 0.6 : 3))))
      } else if (isTown && rand() < 0.62 && !(this.truck && Math.hypot(this.truck.x - p.x, this.truck.z - p.z) < 7)) tree(kit, p.x, p.z, 1.15 + rand() * 0.45, 0x6f9a6a)
    }
    // Bunting over the straights.
    for (let s = 44; s < track.length - 20; s += 92) {
      if ([-8, 0, 8].some(o => track.at(s + o).curve || track.aloft(s + o)) || track.crossing && Math.abs(track.gap(track.crossing.under, s)) < 24) continue
      const { yaw, y: base } = track.at(s), span = track.edgeAt(s) + 0.8
      for (const o of [-span, span]) { const p = track.beside(s, o); solid.at(p.x, p.z, p.y).cylinder(0xe9e2d2, 0.09, 6.4, {}, 6).blob(YELLOW, 0.2, { y: 6.5 }) }
      const count = Math.round(span * 2 / 0.95)
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count, p = track.beside(s, -span + 2 * span * t), y = 6.3 - Math.sin(Math.PI * t) * 1.1
        solid.at(p.x, p.z, base).add(FLAG, FLAGS[i % FLAGS.length], { y: y - 0.35, ry: yaw, rx: 0.9, sx: 0.36, sy: 0.75, sz: 0.05 }).box(0xe9e2d2, 1, 0.04, 0.04, { y, ry: yaw })
      }
    }
    // The gantry, with its lights towards the grid.
    const g = track.at(0), b = solid.put(g, g.yaw), w = track.edgeAt(0) + 0.9
    for (const o of [-w, w]) b.box(IRON, 0.6, 6, 0.6, { x: o }).box(SKY, 0.8, 0.5, 0.8, { x: o })
    b.box(GREEN, w * 2 + 0.6, 1.3, 0.35, { y: 5 }).box(IRON, w * 2 + 0.6, 0.12, 0.9, { y: 6.3 })
    const squares = Math.floor(w * 2 / 0.6)
    for (let i = 0; i < squares; i++) for (const row of [0, 1]) b.box((i + row) % 2 ? INK : 0xffffff, 0.6, 0.04, 0.45, { x: (i - (squares - 1) / 2) * 0.6, y: 6.42, z: (row - 0.5) * 0.45 })
  }

  /** People at the barriers: along the start, and round the outside of the corners. */
  private stands(kit: Kit) {
    const { track, rand, people, land } = kit, { def } = track, isTown = def.place === 'town'
    const row = (from: number, to: number, side: number, each: number) => { for (let s = from; s < to; s += each) for (const back of [0, 1.1]) {
      if (rand() < 0.25 || track.aloft(s)) continue
      const e = track.edgeAt(s), p = track.beside(s + rand() * 0.5, side * (e + 1.25 + back + rand() * 0.3))
      if (track.halfAt(s) < def.half - 0.1 || track.distance(p.x, p.z) < e + 1 || land.wet(p.x, p.z) || def.water && inside([def.water], p.x, p.z) || kit.taken.some(([x, z, r]) => Math.hypot(x - p.x, z - p.z) < r)) continue
      people.push({ x: p.x, y: p.y, z: p.z, yaw: p.yaw + (side > 0 ? Math.PI / 2 : -Math.PI / 2) })
    } }
    if (isTown) { row(-34, 26, -1, 1.15); row(-34, 26, 1, 1.15) }
    for (const b of track.bends) { const mid = (b.from + b.to) / 2; row(mid - 14, b.to - 13, -b.side, 1.3); row(mid - 4, mid + 4, b.side, 1.5) }
  }
  /** Rings where the rain lands in the puddles. */
  private ripples(rand: () => number) {
    if (!this.pond.length) return
    const m = new Matrix4(), rings = new InstancedMesh(new RingGeometry(0.82, 1, 16).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0xbfd4e4, transparent: true, opacity: 0.4, depthWrite: false }), this.pond.length), beat = this.pond.map(() => [rand(), 0.9 + rand() * 0.8])
    rings.frustumCulled = false; this.root.add(rings)
    this.drops = time => { this.pond.forEach(([x, y, z], i) => { const r = 0.05 + (time * beat[i][1] + beat[i][0]) % 1 * 0.4; rings.setMatrixAt(i, m.makeScale(r, 1, r).setPosition(x, y, z)) }); rings.instanceMatrix.needsUpdate = true }
    this.drops(0)
  }
  /** Lettering on the road, once the font has loaded. */
  private lettering() {
    const { track } = this, texts = ['OPEN WHEELS', 'LATER', 'MIND THE GAP', 'LATER STILL', 'BRAKE LATE', 'NOT NEVER']
    void document.fonts.load('italic 900 100px Barlow').then(() => {
      let k = 0
      for (let s = 24; s < track.length - 50; s += 9) {
        if ([-12, 0, 12].some(o => track.at(s + o).curve || track.aloft(s + o)) || this.marks.some(m => Math.abs(m + 1 - s) < 6) || Math.abs(track.at(s - 5).slope - track.at(s + 5).slope) > 0.01) continue
        const p = track.beside(s, 0), t = texts[k++ % texts.length], m = words(t, '#e4dfd2', Math.min(track.halfAt(s) * 1.6, t.length * 1.6), p.x, p.z, p.yaw + Math.PI, p.y + Y.mark + 0.03)
        m.rotation.order = 'YXZ'; m.rotation.x = Math.atan(p.slope)
        this.root.add(m); s += 70
      }
    })
  }
  dispose() { dispose(this.root) }
}
/** One flag of the bunting, hanging point down. */
const FLAG = new ConeGeometry(1, 1, 3).rotateX(Math.PI)

/** Everyone who came to watch. They bounce, and in the rain they've brought umbrellas. */
class Crowd {
  readonly root = new Group()
  private bodies: InstancedMesh
  private heads: InstancedMesh
  private people: (Spot & { size: number; beat: number; jump: number })[]
  private brollies?: InstancedMesh
  constructor(spots: Spot[], rand: () => number, wet: boolean) {
    const b = new Batch(), h = new Batch(), tint = new Color()
    b.cylinder(0xffffff, 0.32, 0.95, {}, 7, 0.24).box(0xffffff, 0.86, 0.2, 0.22, { y: 0.66, z: 0.12, rx: -0.3 })
    h.blob(0xffffff, 0.25, { y: 1.16 })
    this.bodies = new InstancedMesh(b.geometry(), flat(), spots.length); this.heads = new InstancedMesh(h.geometry(), flat(), spots.length)
    this.people = spots.map(s => ({ ...s, size: 0.9 + rand() * 0.3, beat: rand() * 6, jump: rand() < 0.5 ? 0.12 + rand() * 0.3 : 0 }))
    const bright = [SKY, 0x3f7fd0, YELLOW, 0x37b78c, WHITE, 0x8d5bd1, 0x5a6470, 0xf27fb2, CORAL], any = <T>(list: T[]) => list[Math.floor(rand() * list.length)]
    spots.forEach((_, i) => { this.bodies.setColorAt(i, tint.set(any(bright))); this.heads.setColorAt(i, tint.set(any([0xf0c9a4, 0xc98f62, 0x8a5a3c, 0x5b3b29, 0xe3b48c]))) })
    this.bodies.castShadow = true
    if (wet) {
      const u = new Batch(); u.cone(0xffffff, 0.62, 0.34, { y: 1.5 }, 8).cylinder(0x9a9a9a, 0.03, 0.8, { y: 0.8, x: 0.2 }, 4)
      this.brollies = new InstancedMesh(u.geometry(), flat(), spots.length); spots.forEach((_, i) => this.brollies!.setColorAt(i, tint.set(any(bright)))); this.brollies.castShadow = true
    }
    for (const m of [this.bodies, this.heads, this.brollies]) if (m) { m.frustumCulled = false; this.root.add(m) }
    this.update(0)
  }
  private m = new Matrix4(); private q = new Quaternion(); private p = new Vector3(); private s = new Vector3()
  update(time: number) {
    const { m, q, p, s, bodies, heads, brollies } = this
    this.people.forEach((o, i) => {
      m.compose(p.set(o.x, o.y + o.jump * Math.abs(Math.sin(time * 5 + o.beat)), o.z), q.setFromAxisAngle(UP, o.yaw), s.setScalar(o.size))
      bodies.setMatrixAt(i, m); heads.setMatrixAt(i, m); if (brollies && i % 3) brollies.setMatrixAt(i, m)
    })
    for (const x of [bodies, heads, brollies]) if (x) x.instanceMatrix.needsUpdate = true
  }
}
const UP = new Vector3(0, 1, 0)
