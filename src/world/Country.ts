import { BufferAttribute, DoubleSide, Group, Mesh, MeshLambertMaterial, PlaneGeometry } from 'three'
import { TRAFFIC } from '../models'
import { Batch, shade } from '../Shapes'
import { AWNINGS, BLUE, clear, CORAL, FLAGS, GREEN, hedge, INK, IRON, palm, pine, RED, SKY, STEEL, TARMAC, tree, WHITE, WOOD, WATER, YELLOW } from './Props'
import type { Kit, Spot } from './Props'
import { LAKE } from './Land'

type Mover = (time: number) => void
const pair = (f: (side: number) => void) => { f(-1); f(1) }

/** Room for something `long` by `deep` beside the road, or undefined. `d` is from the barrier to its middle. */
function beside(kit: Kit, s: number, side: number, long: number, deep: number, d = deep / 2 + 5): Spot | undefined {
  const { track, land } = kit, p = track.beside(s, side * (track.edgeAt(s) + d)), yaw = p.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2) + Math.PI // +z faces away from the road
  for (let u = -long / 2; u <= long / 2; u += 4) for (const v of [-deep / 2, 0, deep / 2]) if (!clear(kit, p.x + Math.cos(yaw) * u + Math.sin(yaw) * v, p.z - Math.sin(yaw) * u + Math.cos(yaw) * v)) return
  for (let u = -long / 2; u <= long / 2; u += 4) kit.taken.push([p.x + Math.cos(yaw) * u, p.z - Math.sin(yaw) * u, deep / 2 + 1])
  return { x: p.x, y: Math.max(p.y - 0.1, land.y(p.x, p.z)), z: p.z, yaw }
}
/** Rows of seats under a roof, full of people. */
function grandstand(kit: Kit, s: number, side: number, long: number, colour: number) {
  const { solid, rand, people } = kit, rows = 6, at = beside(kit, s, side, long, 8.5)
  if (!at) return false
  const b = solid.put(at, at.yaw), { x, y, z, yaw } = at
  for (let r = 0; r < rows; r++) {
    const v = -3.6 + r * 1.15, h = 0.5 + r * 0.62
    b.box(shade(0xb8b2a6, 0.86 + r * 0.03), long, h + 1.6, 1.17, { y: -1.6, z: v }).box(r % 2 ? colour : shade(colour, 0.86), long - 0.6, 0.16, 0.5, { y: h, z: v + 0.24 })
    for (let u = -long / 2 + 0.8; u < long / 2 - 0.6; u += 1) if (rand() < 0.72) people.push({ x: x + Math.cos(yaw) * u + Math.sin(yaw) * v, y: y + h, z: z - Math.sin(yaw) * u + Math.cos(yaw) * v, yaw: yaw + Math.PI })
  }
  b.box(0x8f9399, long, 6.4, 0.3, { y: -1, z: 3.6 })
  for (let u = -long / 2; u <= long / 2 + 0.1; u += long / 4) b.box(IRON, 0.22, 7, 0.22, { x: u, z: 3.4 }).box(IRON, 0.2, 0.24, 5.4, { x: u, y: 6.8, z: 1.2, rx: -0.1 })
  for (let i = 0, n = Math.round(long / 2); i < n; i++) b.box(i % 2 ? WHITE : colour, long / n, 0.12, 4.2, { x: (i + 0.5) * long / n - long / 2, y: 7.1, z: 1.9, rx: -0.1 }) // the back rows are in the shade
  for (const u of [-long / 2 + 0.3, 0, long / 2 - 0.3]) b.cylinder(0xe9e2d2, 0.06, 2.4, { x: u, y: 7, z: 3.4 }, 5).box(FLAGS[Math.abs(Math.round(u)) % FLAGS.length], 1.2, 0.7, 0.05, { x: u + 0.62, y: 8.6, z: 3.4 })
  return true
}
/** The pits: garages with their doors up, a lane, a wall, and everybody's spare wheels. */
function pits(kit: Kit, side: number) {
  const { solid, glass, rand, pick, track } = kit, at = beside(kit, 2, side, 58, 15, 13)
  if (!at) return false
  const b = solid.put(at, at.yaw), g = glass.put(at, at.yaw), n = 9, w = 6, teams = [SKY, RED, YELLOW, 0x37b78c, CORAL, BLUE, 0xf08a2c, 0x8d5bd1, WHITE]
  b.box(0x5b5c66, 60, 1.6, 7.4, { y: -1.52, z: -4.4 }).box(0xe4dfd2, 60, 0.02, 0.18, { y: 0.09, z: -1.6 }) // the lane
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * w
    b.box(0xe6e2d8, w, 4, 6, { x, y: -0.6, z: 4 }).box(teams[i], w, 0.8, 0.3, { x, y: 2.7, z: 0.95 }).box(0x23242b, w - 1.1, 2.6, 0.12, { x, y: 0.08, z: 0.98 })
    b.box(teams[i], 1.1, 1, 0.5, { x: x - 1.6, y: 0.08, z: 0.7 }).box(0xc9ced4, 0.9, 0.7, 0.5, { x: x + 1.7, y: 0.08, z: 0.7 })
    for (let k = 0; k < 2 + i % 2; k++) b.cylinder(0x24252b, 0.42, 0.36, { x: x + 0.4, y: 0.08 + k * 0.37, z: 0.1 }, 12).cylinder(teams[i], 0.2, 0.02, { x: x + 0.4, y: 0.45 + k * 0.37, z: 0.1 }, 10)
    b.box(0xffffff, 0.1, 0.02, 3, { x: x - 1.3, y: 0.09, z: -3 }).box(0xffffff, 0.1, 0.02, 3, { x: x + 1.3, y: 0.09, z: -3 })
    if (rand() < 0.6) { b.cylinder(teams[i], 0.24, 1, { x: x + 1.2, y: 0.08, z: -0.6 }, 7, 0.2).blob(teams[i], 0.24, { x: x + 1.2, y: 1.3, z: -0.6 }) } // a mechanic
    g.box(0x5f8a9c, w - 0.7, 1.5, 0.1, { x, y: 4.1, z: 1.5 })
  }
  b.box(0xf1eee6, n * w + 1, 2.4, 5.2, { y: 3.7, z: 4.2 }).box(0xc9c5bb, n * w + 2.4, 0.22, 7.6, { y: 6.1, z: 3.4 }).box(GREEN, n * w + 2.4, 0.5, 0.16, { y: 6, z: -0.4 })
  for (let i = 0; i < 26; i++) b.box(i % 2 ? INK : 0xffffff, 0.7, 0.24, 0.05, { x: (i - 12.5) * 0.7, y: 6.1, z: -0.5 })
  for (let i = 0; i < 10; i++) b.box(pick([0xb9bcbe, 0xd9d4c8, 0x9fa3a8]), 1.2 + rand(), 0.7, 1.2, { x: (i - 4.5) * 5.4, y: 6.32, z: 4.4 + rand() })
  b.box(0xe9e2d2, 58, 1.1, 0.3, { y: 0, z: -7.6 }).box(SKY, 58, 0.14, 0.4, { y: 1.1, z: -7.6 })
  for (let i = -3; i <= 3; i++) b.box(IRON, 1.8, 0.8, 0.7, { x: i * 8, y: 1.1, z: -7.2 }).box(teams[i + 4], 2.2, 0.1, 1.4, { x: i * 8, y: 2.9, z: -7.1 }).box(IRON, 0.1, 1.2, 0.1, { x: i * 8 - 0.9, y: 1.8, z: -6.8 }).box(IRON, 0.1, 1.2, 0.1, { x: i * 8 + 0.9, y: 1.8, z: -6.8 })
  void track
  return true
}
/** Along the start: the pits on one side, seats on the other. */
export function startLine(kit: Kit) {
  const [ax, az, bx, bz] = kit.land.box, right = kit.track.beside(0, 30), inner = Math.hypot(right.x - (ax + bx) / 2, right.z - (az + bz) / 2) < Math.hypot(kit.track.beside(0, -30).x - (ax + bx) / 2, kit.track.beside(0, -30).z - (az + bz) / 2) ? 1 : -1
  if (!pits(kit, inner)) pits(kit, -inner)
  for (const s of [-34, 2, 38]) grandstand(kit, s, -inner, 32, s === 2 ? BLUE : RED)
}

/** Looks for level, empty ground, starting `wish` metres off the road at a share of the lap. */
function plot(kit: Kit, at: number, side: number, room: number, wish = room + 6): Spot | undefined {
  const { track, land } = kit
  for (let k = 0; k < 60; k++) for (const turn of [1, -1]) for (const flip of [side, -side]) {
    const s = at * track.length + k * turn * 9, p = track.beside(s, flip * (track.edgeAt(s) + wish))
    if (!clear(kit, p.x, p.z, room)) continue
    kit.taken.push([p.x, p.z, room + 1]); return { ...p, y: land.y(p.x, p.z), yaw: p.yaw + (flip > 0 ? -Math.PI / 2 : Math.PI / 2) + Math.PI }
  }
}
function marquee(kit: Kit, at: Spot, colour: number, w = 6, d = 5) {
  const b = kit.solid.put(at, at.yaw)
  pair(s => pair(t => { b.box(0xe9e2d2, 0.12, 2.4, 0.12, { x: s * w / 2, z: t * d / 2 }) }))
  for (let i = 0, n = 6; i < n; i++) b.box(i % 2 ? WHITE : colour, w / n, 0.7, d + 0.1, { x: (i + 0.5) * w / n - w / 2, y: 2.3 })
  b.taper(colour, w + 0.2, 1.8, d + 0.2, 0.6, 0.4, { y: 3 }).cylinder(0xe9e2d2, 0.05, 1.2, { y: 4.8 }, 5).box(YELLOW, 0.7, 0.4, 0.04, { x: 0.36, y: 5.5 })
  b.box(WOOD, w - 1.4, 0.9, 0.7, { z: -d / 2 + 0.6 }); for (let i = 0; i < 4; i++) b.blob(kit.pick([0xc77f45, 0x8fa24d, 0xd0a04a, RED]), 0.24, { x: (i - 1.5) * 0.9, y: 1.05, z: -d / 2 + 0.6 })
}
function parked(kit: Kit, at: Spot, across: number, rows: number) {
  const { solid, pick, rand, land } = kit, t = TRAFFIC[0]
  for (let r = 0; r < rows; r++) for (let i = 0; i < across; i++) {
    if (rand() < 0.2) continue
    const u = (i - (across - 1) / 2) * 3, v = (r - (rows - 1) / 2) * 6.4, x = at.x + Math.cos(at.yaw) * u + Math.sin(at.yaw) * v, z = at.z - Math.sin(at.yaw) * u + Math.cos(at.yaw) * v, b = solid.put({ x, z }, at.yaw + (rand() - 0.5) * 0.1 + (rand() < 0.5 ? Math.PI : 0), land.y(x, z))
    t.build(b, pick([...t.colours, RED, 0x3f62b8, WHITE])); pair(s => { for (const w of [-0.3, 0.3]) b.cylinder(INK, 0.42, 0.3, { x: s - 0.15, y: 0.42, z: w * t.length, rz: -Math.PI / 2 }, 9) })
  }
}
/** Goes over all the empty ground near the road, on a loose grid. */
function* scatter(kit: Kit, every: number, far: number, put: (x: number, z: number, gap: number) => void): Generator<void, void> {
  const { land, track, rand } = kit, [x0, z0, x1, z1] = land.box
  for (let z = z0 + every; z < z1 - every; z += every) { yield; for (let x = x0 + every; x < x1 - every; x += every) {
    const u = x + (rand() - 0.5) * every * 0.9, v = z + (rand() - 0.5) * every * 0.9, gap = track.distance(u, v) - track.edge
    if (gap > 5 && gap < far && clear(kit, u, v, 1.6, 3)) put(u, v, gap)
  } }
}

/** Whatever is round each of the tracks that isn't in town. Returns the parts that move. */
export function* country(kit: Kit, root: Group): Generator<void, Mover[]> {
  const { track, land, rand, pick, solid, ground, glass } = kit, { def } = track, movers: Mover[] = []
  // Seats at the three biggest stops.
  const stops = track.bends.map((b, i) => ({ b, run: track.lap(b.from - track.bends[(i + track.bends.length - 1) % track.bends.length].to) })).sort((a, b) => b.run / b.b.radius - a.run / a.b.radius).slice(0, 5)
  let seats = 0
  for (const { b } of stops) { if (seats > 3) break; for (const s of [b.from - 14, b.to + 18, b.from - 34]) if (grandstand(kit, s, -b.side, 22, pick([RED, BLUE, 0x37b78c, 0xf08a2c]))) { seats++; break } yield }
  yield* PLACES[def.place as keyof typeof PLACES](kit, root, movers)
  // A few things that every circuit has.
  for (let i = 0; i < 7; i++) { const p = plot(kit, 0.09 + i * 0.13, i % 2 ? 1 : -1, 3.6, 8); if (p) marquee(kit, p, pick(AWNINGS)); yield }
  for (let i = 0; i < 3; i++) { const p = plot(kit, 0.2 + i * 0.3, i % 2 ? 1 : -1, 10, 17); if (p) parked(kit, p, 6, 2); yield }
  for (let s = 30; s < track.length; s += 74) for (const side of [-1, 1]) { // marshals in orange, with a flag
    const p = track.beside(s, side * (track.edgeAt(s) + 2.6)); if (track.aloft(s) || track.distance(p.x, p.z) < track.edgeAt(s) + 1.5 || kit.taken.some(([x, z, r]) => Math.hypot(x - p.x, z - p.z) < r + 1) || rand() < 0.4) continue
    const b = solid.put(p, p.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2) + Math.PI)
    b.box(0xf08a2c, 1.9, 0.14, 1.7, { y: 2.3 }).box(WHITE, 1.6, 0.9, 1.3).box(0xd9d4c8, 0.1, 2.3, 0.1, { x: -0.8, z: 0.6 }).box(0xd9d4c8, 0.1, 2.3, 0.1, { x: 0.8, z: 0.6 }).cylinder(0xf08a2c, 0.3, 1.1, { x: 1.4, z: -0.4 }, 7, 0.24).blob(0xf0c9a4, 0.24, { x: 1.4, y: 1.3, z: -0.4 }).box(0xe9e2d2, 0.05, 1.4, 0.05, { x: 1.8, y: 0.8, z: -0.7, rx: -0.5 }).box(pick([YELLOW, 0x37b78c, BLUE]), 0.05, 0.6, 0.9, { x: 1.8, y: 1.7, z: -1.5 })
  }
  void ground; void glass; void land
  return movers
}

const PLACES: Record<'lake' | 'ranch' | 'forest' | 'airfield' | 'funfair', (kit: Kit, root: Group, movers: Mover[]) => Generator<void, void>> = {
  /** A park in a city by the sea: palms, sails and black swans. */
  *lake(kit, root, movers) {
    const { solid, ground, rand, pick, land, track } = kit, [lx, lz, rx, rz] = track.def.lake!, g = ground.at(lx, lz)
    const oval = (k: number, n = 48): [number, number][] => Array.from({ length: n }, (_, i) => [Math.cos(i / n * Math.PI * 2) * rx * k, Math.sin(i / n * Math.PI * 2) * rz * k])
    g.poly(shade(WATER, 1.12), oval(1.16), { y: LAKE }).poly(WATER, oval(0.99), { y: LAKE + 0.01 }).poly(shade(WATER, 0.9), oval(0.8), { y: LAKE + 0.02 })
    for (let i = 0; i < 110; i++) { const a = rand() * 6.3, r = Math.sqrt(rand()) * 0.94; g.quad(shade(WATER, 1.3), 1.6 + rand() * 3.4, 0.16, Math.cos(a) * r * rx, Math.sin(a) * r * rz, LAKE + 0.03) }
    const boat = (hull: number, sail: number) => { const b = new Batch(); b.prism(hull, [[1, -2.2], [1, 1], [0, 2.8], [-1, 1], [-1, -2.2]].map(([x, z]): [number, number] => [x, z]).reverse(), 0.7, {}, 1.1, WOOD).cylinder(0xe9e2d2, 0.07, 6, { y: 0.6, z: 0.4 }, 6); b.tri(sail, [0.02, 1.2, 0.3], [0.02, 6.3, 0.3], [0.5, 1.2, -2.2]).tri(sail, [0.02, 1.2, 0.3], [0.5, 1.2, -2.2], [0.02, 6.3, 0.3]).tri(0xffffff, [0, 1.2, 0.6], [0.2, 1, 2.6], [0, 5.4, 0.6]).tri(0xffffff, [0, 1.2, 0.6], [0, 5.4, 0.6], [0.2, 1, 2.6]); return b.mesh() }
    for (let i = 0; i < 7; i++) { // boats that go slowly round
      const m = boat(pick([0xe9e2d2, RED, BLUE, 0x37b78c]), pick([0xffffff, SKY, YELLOW, CORAL])), a0 = i * 0.9, k = 0.38 + (i % 3) * 0.2, v = 0.02 + (i % 2) * 0.012
      root.add(m); movers.push(t => { const a = a0 + t * v; m.position.set(lx + Math.cos(a) * rx * k, LAKE - 0.1 + Math.sin(t * 1.3 + i) * 0.05, lz + Math.sin(a) * rz * k); m.rotation.set(0, Math.atan2(-Math.sin(a) * rx, Math.cos(a) * rz), Math.sin(t * 0.9 + i) * 0.08) })
    }
    for (let i = 0; i < 14; i++) { const a = rand() * 6.3, b = solid.put({ x: lx + Math.cos(a) * rx * 0.88, z: lz + Math.sin(a) * rz * 0.86 }, rand() * 6, LAKE); b.blob(0x23242b, 0.5, { y: 0.24, sz: 1.5, sy: 0.7 }).cylinder(0x23242b, 0.09, 0.9, { y: 0.4, z: 0.62, rx: 0.2 }, 6).blob(0x23242b, 0.15, { y: 1.32, z: 0.84 }).box(RED, 0.1, 0.08, 0.3, { y: 1.27, z: 1.02 }) }
    for (const a of [0.6, 2.4, 3.9, 5.4]) { // jetties
      const x = lx + Math.cos(a) * rx * 1.12, z = lz + Math.sin(a) * rz * 1.12, b = solid.put({ x, z }, Math.atan2(lx - x, lz - z), 0.1)
      for (let i = 0; i < 12; i++) b.box(shade(0xa9825a, 0.9 + (i % 3) * 0.08), 2, 0.12, 0.9, { z: i * 0.95 - 3 }); for (let i = 0; i < 4; i++) pair(s => b.cylinder(0x6b5140, 0.13, 2.6, { x: s, y: -2, z: i * 3 - 1.4 }, 6))
    }
    for (let i = 0; i < 70; i++) { const a = i / 70 * 6.28 + rand() * 0.1, k = Math.sqrt(1.2 + rand() * 0.25), x = lx + Math.cos(a) * rx * k, z = lz + Math.sin(a) * rz * k, b = solid.at(x, z, land.y(x, z)); for (let j = 0; j < 5; j++) b.box(shade(0x8fa050, 0.8 + rand() * 0.4), 0.1, 1 + rand() * 0.7, 0.1, { x: rand() * 1.4, z: rand() * 1.4, rz: (rand() - 0.5) * 0.4 }) } // reeds
    yield
    const cafe = plot(kit, 0.55, 1, 9, 16)
    if (cafe) { const b = solid.put(cafe, cafe.yaw); b.box(0xf1eee6, 14, 3.4, 7).gable(0x3f8f86, 0xf1eee6, 15.4, 2.6, 8.6, { y: 3.4 }); for (let i = -2; i <= 2; i++) { kit.glass.put(cafe, cafe.yaw).box(0x7fa9b4, 1.9, 1.9, 0.1, { x: i * 2.6, y: 0.8, z: -3.52 }); b.cylinder(0x4a515c, 0.05, 2.2, { x: i * 2.8, z: -6 }, 5).cone(pick(AWNINGS), 1.3, 0.5, { x: i * 2.8, y: 2.2, z: -6 }, 8) } }
    yield* scatter(kit, 8.5, 62, (x, z, gap) => {
      const near = land.wet(x, z, 7), what = rand()
      if (what < (near ? 0.4 : 0.17)) palm(kit, x, z)
      else if (what < 0.52 && gap > 6) tree(kit, x, z, 1.5 + rand() * 1.1, pick([0x86a860, 0x9bb06a, 0x7a9c62]))
      else if (what < 0.56) for (let i = 0; i < 9; i++) ground.at(x, z, land.y(x, z)).disc(pick([0xffffff, 0xf2b8c6, YELLOW]), 0.2, (rand() - 0.5) * 5, (rand() - 0.5) * 5, 0.08, 5)
      else if (what < 0.6) { const b = solid.put({ x, z }, rand() * 6, land.y(x, z)); b.box(pick([RED, SKY, YELLOW, CORAL]), 2.6, 0.06, 2).box(0xa3643c, 0.6, 0.4, 0.4, { x: 0.5 }) } // a picnic
    })
  },
  /** Dry hills, a tower, and a very big flag. */
  *ranch(kit, root, movers) {
    const { solid, rand, pick, land } = kit
    const pole = plot(kit, 0.17, 1, 7, 15)
    if (pole) {
      const { x, y, z } = pole, tall = 19, w = 17, h = 9.4, b = solid.at(x, z, y - 0.4)
      b.cylinder(0xbab3a6, 2, 0.9, {}, 16).cylinder(0xe4e6ea, 0.36, tall, { y: 0.8 }, 12, 0.2).blob(YELLOW, 0.5, { y: tall + 1 })
      const cloth = new Mesh(flagCloth(w, h), new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })), p = cloth.geometry.attributes.position as BufferAttribute, flat = Float32Array.from(p.array)
      cloth.position.set(x, y + tall - h / 2 - 0.2, z); cloth.rotation.set(0.62, 0.12, 0, 'YXZ'); cloth.castShadow = true; cloth.frustumCulled = false; root.add(cloth) // it leans back, to be seen from above
      movers.push(t => { for (let i = 0; i < p.count; i++) { const u = flat[i * 3] / w; p.setZ(i, Math.sin(u * 9 - t * 4) * u * 1.1 + Math.sin(u * 4 - t * 2.3 + flat[i * 3 + 1] * 0.2) * u * 0.7) } p.needsUpdate = true; cloth.geometry.computeVertexNormals() })
    }
    const tower = plot(kit, 0.72, -1, 8, 16)
    if (tower) { // for looking at the view: a red ribbon up the back, and a platform
      const b = solid.put(tower, tower.yaw), top = 21
      b.cylinder(0xd9d4c8, 4, 0.5, { y: -0.3 }, 20); pair(s => pair(t => { b.cylinder(0xe9e6de, 0.22, top, { x: s * 1.5, z: t * 1.5 }, 8) })); b.box(0xc3c7cc, 2.2, top, 2.2)
      for (let i = 0; i < 26; i++) { const t = i / 25, v = 5.4 * (1 - t) ** 1.7 + 1.8; for (let k = -4; k <= 4; k++) b.box(RED, 0.16, 1.15, 0.22, { x: k * (0.44 + (1 - t) * 0.12), y: t * (top + 2), z: v, rx: -0.5 * (1 - t) }) }
      b.box(0x3b4048, 7, 0.4, 6, { y: top }).box(RED, 7.4, 0.3, 6.4, { y: top + 3 }); for (let i = -3; i <= 3; i++) pair(s => b.box(0xe9e6de, 0.1, 1.1, 0.1, { x: i, y: top + 0.4, z: s * 2.9 })); pair(s => b.box(0xe9e6de, 6.4, 0.1, 0.1, { y: top + 1.5, z: s * 2.9 }).box(0xe9e6de, 0.16, 2.7, 0.16, { x: s * 3.2, y: top + 0.4 }))
    }
    yield
    const barn = plot(kit, 0.5, -1, 9, 17)
    if (barn) { const b = solid.put(barn, barn.yaw); b.box(0xa8382c, 12, 4.4, 9).prism(0x5d5f68, [[6.4, -5], [6.4, 5], [-6.4, 5], [-6.4, -5]], 2.2, { y: 4.4 }, 0.6).gable(0x6b6d75, 0xa8382c, 7.8, 1.4, 6, { y: 6.6 }).box(WHITE, 3.4, 3.4, 0.1, { z: -4.52 }).box(0xa8382c, 3, 3, 0.12, { z: -4.54 }); for (const r of [0.75, -0.75]) b.box(WHITE, 0.24, 4, 0.14, { y: -0.3, z: -4.58, rz: r }) ; b.cylinder(0xb9bec5, 1.7, 8, { x: 8.4, z: 1 }, 14).blob(0xd3d8dd, 1.7, { x: 8.4, y: 8, z: 1 }) }
    const water = plot(kit, 0.3, 1, 5, 13)
    if (water) { const b = solid.put(water, water.yaw); pair(s => pair(t => { b.cylinder(0x8d9196, 0.14, 8, { x: s * 1.6, z: t * 1.6 }, 6) })); b.box(0x8d9196, 3.4, 0.1, 0.1, { y: 4, z: 1.6 }).box(0x8d9196, 3.4, 0.1, 0.1, { y: 4, z: -1.6 }).cylinder(WHITE, 2.6, 3, { y: 8 }, 16).cylinder(RED, 2.64, 0.6, { y: 9.2 }, 16).cone(0x8d9196, 2.8, 1.4, { y: 11 }, 16) }
    for (const at of [0.08, 0.4, 0.62, 0.9]) { const p = plot(kit, at, 1, 7, 14); if (!p) continue; for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 1.5 + i * 0.5, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; cow(solid.put({ x, z }, rand() * 6, land.y(x, z)), pick([0x8a5a3c, 0xf3ead6, 0x3a3532, 0xa8734c])) } yield } // longhorns
    yield* scatter(kit, 9, 60, (x, z) => {
      const what = rand(), b = solid.put({ x, z }, rand() * 6, land.y(x, z) - 0.1)
      if (what < 0.13) tree(kit, x, z, 1.3 + rand() * 0.9, pick([0x8a9a4c, 0x7d8f4a, 0x9aa556]))
      else if (what < 0.27) { const c = pick([0x5f8a55, 0x6f9a5c]), h = 1.8 + rand() * 1.4; b.cylinder(c, 0.34, h, {}, 8).blob(c, 0.34, { y: h }); pair(s => { if (rand() < 0.75) { const y = h * (0.35 + rand() * 0.2); b.box(c, 0.8, 0.32, 0.32, { x: s * 0.5, y }).cylinder(c, 0.2, h * 0.4, { x: s * 0.85, y }, 7).blob(c, 0.2, { x: s * 0.85, y: y + h * 0.4 }) } }) } // a cactus
      else if (what < 0.36) for (let i = 0; i < 3; i++) b.cylinder(0xd2ab55, 0.8, 1.3, { x: i * 1.7 - 1.7, y: 0.85, rz: Math.PI / 2 }, 12).cylinder(0xb98f40, 0.5, 1.33, { x: i * 1.7 - 1.7, y: 0.85, rz: Math.PI / 2 }, 10)
      else if (what < 0.5) b.blob(shade(0xb48a62, 0.85 + rand() * 0.3), 0.5 + rand() * 0.9, { y: 0.2, sy: 0.7, sx: 1.4 }).blob(0x9c7450, 0.5, { x: 1, z: 0.4 })
      else if (what < 0.68) for (let i = 0; i < 5; i++) b.cone(shade(0xc9b468, 0.8 + rand() * 0.3), 0.16, 0.9, { x: rand() * 1.4, z: rand() * 1.4, rz: (rand() - 0.5) * 0.5 }, 4)
    })
  },
  /** Very tall trees, turning, on both sides, all the way up the hill. */
  *forest(kit) {
    const { solid, rand, pick, land, glass } = kit
    for (const [at, side] of [[0.14, 1], [0.34, -1], [0.58, 1], [0.8, -1]]) { // chalets
      const p = plot(kit, at, side, 7, 14); if (!p) continue
      const b = solid.put(p, p.yaw), g = glass.put(p, p.yaw)
      b.box(0xcfc4b2, 9, 2.6, 7, { y: -0.4 }).box(0x7a5438, 9.4, 2.4, 7.4, { y: 2.2 }).gable(0x5a4a44, 0x7a5438, 11.4, 3.4, 9.6, { y: 4.6 }).box(0x9a7350, 9.8, 0.14, 1.4, { y: 2.2, z: -4.2 })
      for (let i = 0; i < 14; i++) b.box(0x9a7350, 0.1, 0.8, 0.1, { x: (i - 6.5) * 0.74, y: 2.3, z: -4.8 }); b.box(0x9a7350, 9.8, 0.12, 0.14, { y: 3.1, z: -4.8 }).box(0xa9a296, 0.9, 2.2, 0.9, { x: 2.6, y: 6.6, z: 1 })
      for (let i = -1; i <= 1; i++) { g.box(0x54707f, 1.2, 1.2, 0.1, { x: i * 2.8, y: 2.8, z: -3.74 }).box(0x54707f, 1.2, 1.2, 0.1, { x: i * 2.8, y: 0.6, z: -3.54 }); for (let k = 0; k < 4; k++) b.blob(pick([RED, CORAL, YELLOW]), 0.2, { x: i * 2.8 + (k - 1.5) * 0.3, y: 3.1, z: -4.95 }) }
      yield
    }
    for (let i = 0; i < 5; i++) { const p = plot(kit, 0.1 + i * 0.19, i % 2 ? 1 : -1, 3, 9); if (!p) continue; const b = solid.put(p, p.yaw); for (let r = 0; r < 3; r++) for (let k = 0; k < 4 - r; k++) b.cylinder(0x7a5a40, 0.42, 4.6, { x: 2.3, y: 0.4 + r * 0.72, z: (k - (3 - r) / 2) * 0.86, rz: Math.PI / 2 }, 9).cylinder(0xd2ab7c, 0.34, 4.64, { x: 2.32, y: 0.4 + r * 0.72, z: (k - (3 - r) / 2) * 0.86, rz: Math.PI / 2 }, 9) } // logs
    const leaf = [0x8a9a48, 0xa8923c, 0xc08a3a, 0xb06a38, 0x7a9150, 0x94a04c]
    yield* scatter(kit, 6.6, 50, (x, z, gap) => {
      if (rand() < 0.12) { if (rand() < 0.5) { const b = solid.at(x, z, land.y(x, z)); b.blob(0x5f7a44, 0.8, { sy: 0.8 }).blob(0x6f8a4c, 0.6, { x: 0.8, z: 0.3 }) } return }
      const near = gap < 9 ? 0.75 : 1
      if (rand() < 0.5) pine(kit, x, z, (1.6 + rand() * 1.2) * near, pick([0x4a7352, 0x3f6a4e, 0x587d50])); else tree(kit, x, z, (1.8 + rand() * 1.3) * near, pick(leaf))
    })
  },
  /** Flat, windy and wet, with the old runways still there. */
  *airfield(kit) {
    const { solid, ground, glass, rand, pick, land, track } = kit, [x0, z0, x1, z1] = land.box, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2
    for (const [yaw, off] of [[0.62, -20], [-0.72, 46]] as const) for (let v = -240; v < 240; v += 6) { // two runways, wherever the track isn't
      const x = cx + Math.sin(yaw) * v + Math.cos(yaw) * off, z = cz + Math.cos(yaw) * v - Math.sin(yaw) * off
      if (x < x0 + 14 || x > x1 - 14 || z < z0 + 14 || z > z1 - 14) continue
      for (const u of [-6, 0, 6]) { const a = x + Math.cos(yaw) * u, b = z - Math.sin(yaw) * u, d = track.distance(a, b) - track.edge; if (d < 9) continue; ground.at(a, b, Math.max(land.y(a, b), -0.3) + 0.16).quad(shade(0x6d7078, 0.92 + rand() * 0.12), 6.04, 6.04, 0, 0, 0, yaw); if (!u && Math.round(v / 6) % 3) ground.at(a, b, land.y(a, b) + 0.18).quad(0xdad8d0, 0.7, 5, 0, 0, 0, yaw) }
    }
    yield
    for (const [at, side, c] of [[0.07, 1, 0x5d7a6a], [0.24, -1, 0x6b7a8a], [0.42, 1, 0x7a6d5d], [0.68, -1, 0x5d7a6a]]) { // hangars
      const p = plot(kit, at, side, 11, 18); if (!p) continue
      const b = solid.put(p, p.yaw), n = 10
      for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI; b.box(shade(c, 0.8 + 0.4 * Math.sin(a)), 0.3, 2.75, 15, { x: -Math.cos(a) * 8, y: Math.sin(a) * 6.4 - 1.2 * Math.abs(Math.cos(a)), rz: Math.PI / 2 - a + Math.PI / 2 }) } // a curved roof
      b.box(0x3a3f48, 14, 4.6, 0.3, { z: 6.4 }); for (let i = 0; i < 6; i++) b.box(i % 2 ? 0xc9cdd0 : 0xb3b8bd, 1.6, 4.4, 0.24, { x: (i < 3 ? -7 + i * 1.6 : 3.8 + (i - 3) * 1.6), z: -7.3 }); b.box(YELLOW, 13, 0.4, 0.3, { y: 4.5, z: -7.3 })
      const q = { x: p.x - Math.sin(p.yaw) * 1, z: p.z - Math.cos(p.yaw) * 1 }; plane(solid.put(q, p.yaw + Math.PI, p.y), pick([RED, YELLOW, SKY])); yield
    }
    for (let i = 0; i < 5; i++) { const p = plot(kit, 0.13 + i * 0.17, i % 2 ? -1 : 1, 5, 12); if (p) plane(solid.put(p, p.yaw + 0.6 + rand(), p.y), pick([RED, YELLOW, SKY, WHITE, 0x37b78c])) }
    const t = plot(kit, 0.95, 1, 6, 30) ?? plot(kit, 0.5, 1, 6, 14)
    if (t) { const b = solid.put(t, t.yaw), g = glass.put(t, t.yaw); b.box(0xe6e2d8, 8, 4, 6).box(0xe6e2d8, 4.4, 6, 4.4, { y: 4 }).taper(0xc9c5bb, 5, 0.5, 5, 6, 6, { y: 10 }).box(RED, 6.6, 0.4, 6.6, { y: 12.7 }).cylinder(0x8d9196, 0.06, 3.4, { y: 13 }, 5).blob(RED, 0.2, { y: 16.4 }); g.taper(0x5f8a9c, 5, 2.2, 5, 5.8, 5.8, { y: 10.5 }); for (const y of [1.3, 5, 7.6]) g.box(0x54707f, 3, 1, 0.1, { y, z: y < 4 ? -3.02 : -2.22 }) }
    for (const at of [0.3, 0.62, 0.88]) { const p = plot(kit, at, 1, 2, 8); if (!p) continue; const b = solid.put(p, 0.8); b.cylinder(0xe9e2d2, 0.1, 5, {}, 6); for (let i = 0; i < 4; i++) b.cylinder(i % 2 ? WHITE : 0xf08a2c, 0.5 - i * 0.07, 0.8, { y: 4.8, z: 0.3 + i * 0.8, rx: Math.PI / 2 }, 9, 0.43 - i * 0.07) } // windsocks
    yield* scatter(kit, 10, 58, (x, z, gap) => {
      const what = rand(), y = land.y(x, z)
      if (what < 0.15 && gap > 14) tree(kit, x, z, 1.5 + rand(), pick([0x6f9058, 0x7f9a5a]))
      else if (what < 0.23 && gap > 9) { for (let i = 0; i < 4; i++) hedge(kit, x + i * 1.6, z, 1.7, 1, 1.1) }
      else if (what < 0.34 && gap > 7) { const b = solid.put({ x, z }, rand() * 6, y), c = pick([RED, BLUE, 0x37b78c, 0xf08a2c, YELLOW]); b.gable(c, shade(c, 0.8), 3, 1.6, 2.6).box(0x3a3f48, 0.06, 0.9, 0.8, { x: 1.5 }) } // tents, optimistically
      else if (what < 0.44) { const g = ground.at(x, z, y + 0.12), r = 0.8 + rand() * 1.4; g.disc(0x6d8391, r, 0, 0, 0).disc(0x8fa6b5, r * 0.6, r * 0.1, r * 0.1, 0.02) }
    })
  },
  /** A big wheel, a helter-skelter, and blossom. */
  *funfair(kit, root, movers) {
    const { solid, glass, rand, pick, land } = kit, wheel = plot(kit, 0.02, 1, 13, 42) ?? plot(kit, 0.24, 1, 12, 20)
    if (wheel) {
      const { x, y, z, yaw } = wheel, r = 11, hub = r + 2.4, b = solid.put(wheel, yaw), spin = new Group(), w = new Batch(), cars: Mesh[] = [], lean = -0.3 // tipped back a little, so that it can be seen from above
      b.box(0xbab3a6, 12, 0.6, 6, { y: -0.3 }); pair(s => pair(t => b.box(0xe9e2d2, 0.4, hub + 0.6, 0.4, { x: t * 3.2, z: s * 1.6, rz: t * 0.24 })))
      for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2; pair(s => w.box(i % 2 ? WHITE : RED, 0.36, r * 0.178, 0.3, { x: Math.cos(a) * r, y: Math.sin(a) * r, z: s * 0.9, rz: a })) }
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; pair(s => w.box(0xe9e2d2, 0.14, r, 0.14, { z: s * 0.9, rz: a })) ; w.box(SKY, 0.16, 0.16, 1.9, { x: Math.cos(a) * r, y: Math.sin(a) * r - 0.08 }) }
      w.cylinder(YELLOW, 1, 2.6, { z: -1.3, rx: Math.PI / 2 }, 16); spin.add(w.mesh()); const frame = new Group(); frame.position.set(x, y + hub, z); frame.rotation.set(0, yaw, 0); frame.add(spin); root.add(frame); void lean
      for (let i = 0; i < 12; i++) { const c = new Batch(), k = FLAGS[i % FLAGS.length]; c.box(k, 1.7, 0.9, 1.5, { y: -2.1 }).box(shade(k, 0.8), 1.9, 0.16, 1.7, { y: -0.5 }); pair(s => pair(t => c.box(0xe9e2d2, 0.08, 0.9, 0.08, { x: s * 0.75, y: -1.3, z: t * 0.65 }))); const m = c.mesh(); cars.push(m); frame.add(m) }
      movers.push(t => { const a0 = t * 0.16; spin.rotation.z = a0; cars.forEach((m, i) => { const a = a0 + i / 12 * Math.PI * 2; m.position.set(Math.cos(a) * r, Math.sin(a) * r, 0) }) })
    }
    yield
    const slide = plot(kit, 0.62, 1, 5, 12)
    if (slide) { const b = solid.put(slide, slide.yaw), h = 10; for (let i = 0; i < 8; i++) b.cylinder(i % 2 ? WHITE : RED, 2.3 - i * 0.13, h / 8 + 0.02, { y: i * h / 8 }, 16, 2.17 - i * 0.13); b.cone(YELLOW, 2, 2, { y: h + 1.4 }, 16).cylinder(0x3a3f48, 1.1, 1.5, { y: h }, 12); for (let i = 0; i < 54; i++) { const t = i / 54, a = t * Math.PI * 5; b.box(i % 2 ? 0x4fa3c7 : 0x5cb4d8, 1.3, 0.12, 1, { x: Math.cos(a) * (3 - t * 1), y: 0.5 + t * (h - 0.6), z: Math.sin(a) * (3 - t * 1), ry: -a }) } }
    for (const [at, side, c] of [[0.3, 1, 0x4b6fa5], [0.48, -1, RED], [0.74, 1, 0x7a6aa8]]) { // round tents
      const p = plot(kit, at, side, 7, 14); if (!p) continue
      const b = solid.put(p, p.yaw), n = 14
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, e = (i + 1) / n * Math.PI * 2, q = (a: number, r: number, y: number): [number, number, number] => [Math.cos(a) * r, y, Math.sin(a) * r], k = i % 2 ? WHITE : c; b.tri(k, q(a, 6, 3), q(a, 0, 7.4), q(e, 6, 3)).tri(shade(k, 0.9), q(a, 5.6, 0), q(a, 5.6, 3), q(e, 5.6, 0)).tri(shade(k, 0.9), q(e, 5.6, 0), q(a, 5.6, 3), q(e, 5.6, 3)) }
      b.cylinder(0xe9e2d2, 0.08, 2, { y: 7.2 }, 5).box(YELLOW, 1.1, 0.6, 0.05, { x: 0.6, y: 8.4 }); yield
    }
    const blossom = [0xf2b3c6, 0xf6c6d4, 0xeba0b8, 0xf7dbe2]
    yield* scatter(kit, 8, 58, (x, z, gap) => {
      const what = rand(), y = land.y(x, z)
      if (what < 0.34) { tree(kit, x, z, 1.4 + rand() * 0.9, pick(blossom)); for (let i = 0; i < 7; i++) kit.ground.at(x, z, y).disc(pick(blossom), 0.14 + rand() * 0.1, (rand() - 0.5) * 6, (rand() - 0.5) * 6, 0.14, 5) }
      else if (what < 0.46 && gap > 8) pine(kit, x, z, 1.5 + rand() * 0.8, 0x5a7d52)
      else if (what < 0.54) { const b = solid.at(x, z, y); b.cylinder(IRON, 0.08, 2.8, {}, 6); glass.at(x, z, y).blob(0xffb04a, 0.36, { y: 3 }) } // lanterns
      else if (what < 0.6) { const b = solid.put({ x, z }, rand() * 6, y), c = pick(AWNINGS); b.box(WOOD, 2.6, 0.9, 1.2); for (let k = 0; k < 6; k++) b.box(k % 2 ? 0xf1e8d6 : c, 0.5, 0.08, 2.1, { x: (k - 2.5) * 0.5, y: 2.2, rx: 0.16 }); pair(s => b.box(0x7b6048, 0.09, 2.2, 0.09, { x: s * 1.2, z: 0.5 })) }
    })
  },
}
/** Fifty stars is a lot of stars, so there are fewer. */
function flagCloth(w: number, h: number) {
  const nx = 52, ny = 26, g = new PlaneGeometry(w, h, nx, ny).translate(w / 2, 0, 0).toNonIndexed(), p = g.attributes.position, col = new Float32Array(p.count * 3), stripes = 13, paint = [[0.72, 0.03, 0.05], [0.93, 0.92, 0.88], [0.04, 0.08, 0.3]]
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3 / w, y = 0.5 - (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3 / h, cx = Math.floor(x * nx), cy = Math.floor(y * ny)
    const jack = cx < 21 && cy < 14, star = jack && cx % 3 === 1 && cy % 4 === 1 + (Math.floor(cx / 3) % 2) * 2 && cy > 0 && cy < 13, c = star ? paint[1] : jack ? paint[2] : paint[Math.floor(y * stripes) % 2]
    for (let k = 0; k < 3; k++) col.set(c, (i + k) * 3)
  }
  g.setAttribute('color', new BufferAttribute(col, 3)); return g
}
function cow(b: Batch, c: number) {
  b.box(c, 0.9, 0.8, 1.8, { y: 0.7 }).box(shade(c, 0.9), 0.5, 0.5, 0.6, { y: 1.2, z: 1.15 }).box(0xf3ead6, 1.7, 0.1, 0.12, { y: 1.68, z: 1.1 }).box(shade(c, 0.7), 0.1, 0.7, 0.1, { y: 0.7, z: -0.95 }).box(0xf3ead6, 0.5, 0.02, 0.7, { x: 0.12, y: 1.51, z: -0.2 })
  pair(s => { pair(t => { b.box(shade(c, 0.75), 0.18, 0.75, 0.18, { x: s * 0.32, z: t * 0.66 }) }); b.box(0xf3ead6, 0.1, 0.34, 0.1, { x: s * 0.82, y: 1.7, z: 1.1, rz: -s * 0.3 }) })
}
/** A little old aeroplane, tied down. */
function plane(b: Batch, c: number) {
  b.taper(c, 1.1, 1.2, 5, 0.8, 4.6, { y: 0.9, z: -0.3 }).box(c, 9, 0.18, 1.5, { y: 2.2, z: 0.7 }).box(WHITE, 1.1, 0.19, 1.52, { x: 3.4, y: 2.2, z: 0.7 }).box(WHITE, 1.1, 0.19, 1.52, { x: -3.4, y: 2.2, z: 0.7 }).box(c, 3, 0.14, 0.9, { y: 1.7, z: -2.6 }).taper(c, 0.14, 1.3, 1.1, 0.14, 0.6, { y: 1.9, z: -2.6 })
  b.box(0x2c3f4d, 0.9, 0.5, 1.1, { y: 1.95, z: 0.2 }).cylinder(STEEL, 0.5, 0.5, { y: 1.5, z: 2.1, rx: Math.PI / 2 }, 10).box(0x5b4636, 0.16, 2.2, 0.08, { y: 0.4, z: 2.66, rz: 0.5 }).blob(YELLOW, 0.18, { y: 1.5, z: 2.7 })
  pair(s => b.cylinder(INK, 0.34, 0.2, { x: s * 0.8 - 0.1, y: 0.34, z: 0.9, rz: -Math.PI / 2 }, 10).box(IRON, 0.1, 0.8, 0.1, { x: s * 0.6, y: 0.4, z: 0.9 }).box(IRON, 0.08, 1.2, 0.08, { x: s * 1.6, y: 1.1, z: 0.7, rz: s * -0.7 }))
}
void TARMAC
