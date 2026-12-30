import { CanvasTexture, Mesh, MeshLambertMaterial, PlaneGeometry, SRGBColorSpace } from 'three'
import type { Group, Material, MeshBasicMaterial } from 'three'
import type { Track } from '../game/Track'
import type { Area } from '../game/Tracks'
import { Grid, seeded, shade } from '../Shapes'
import type { Batch, Point } from '../Shapes'
import type { Land } from './Land'

export const YELLOW = 0xffbe3d, INK = 0x24262c, SKY = 0x7fd8f5, GREEN = 0x1f5a48, CORAL = 0xff8f7a, RED = 0xd8352c, WHITE = 0xf3ead6, BLUE = 0x3f62b8
export const TARMAC = 0x4b4c57, PAVING = 0xa39a90, KERBSTONE = 0xc4bbae, PAINT = 0xe4dfd2, GRASS = 0x87964f, HEDGE = 0x5f7440, WATER = 0x4f8a97
export const STEEL = 0x4a515c, IRON = 0x3b4048, STONE = 0xb3a48c, WOOD = 0x8a6b4c
export const ROOFS = [0x8a6d60, 0x7a6158, 0x6d6670, 0x5d6472, 0x8f7c68, 0x6b6064], WALLS = [0xe6d9c0, 0xd8c3a0, 0xcdbfb2, 0xb9886a, 0xdccfc4]
export const FELT = [0x6b6d75, 0x7b766f, 0x8c8478, 0x5f6670], AWNINGS = [0x3f8f86, 0x4b6fa5, 0xc98a3c, 0x7a6aa8, 0x5b8f52]
export const FLAGS = [SKY, YELLOW, CORAL, WHITE, 0x8fd19e]
/** Heights of the flat things on the ground (m): streets, then pavement or grass, then the road, then the kerbs. */
export const Y = { street: 0.005, verge: 0.03, road: 0.045, mark: 0.055, kerb: 0.11 }

export type Pick = <T>(list: readonly T[]) => T
export interface Spot { x: number; y: number; z: number; yaw: number }
/** What everything is built with. `deck` is only for the bridge, which fades when you're under it. */
export interface Kit {
  track: Track; land: Land
  ground: Grid; solid: Grid; leaves: Grid; glass: Grid; deck: Grid
  rand: () => number; pick: Pick
  /** Places that are used up, as circles. */
  taken: [x: number, z: number, r: number][]
  /** Where people stand, and where there's a lamp. */
  people: Spot[]; lamps: { x: number; y: number; z: number }[]
}
export const inside = (areas: readonly Area[], x: number, z: number) => areas.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1)
/** Whether there's nothing else within `room` of a place, and no road within `off` of its barrier. */
export const clear = ({ track, land, taken }: Kit, x: number, z: number, room = 0, off = 2) => !taken.some(([a, b, r]) => Math.hypot(a - x, b - z) < r + room) && !land.wet(x, z, room) && track.distance(x, z) > track.edge + off + room

/** Worn painted lettering that lies on the ground. */
export function words(text: string, colour: string, width: number, x: number, z: number, ry: number, y = 0.02) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, font = 'italic 900 150px Barlow, sans-serif'
  ctx.font = font
  canvas.width = Math.ceil(ctx.measureText(text).width) + 30; canvas.height = 150
  ctx.font = font; ctx.fillStyle = colour; ctx.textBaseline = 'middle'; ctx.fillText(text, 15, 80)
  ctx.globalCompositeOperation = 'destination-out'
  const rand = seeded(text.length * 97 + 5)
  for (let i = 0; i < canvas.width / 5; i++) ctx.fillRect(rand() * canvas.width, rand() * 150, 3 + rand() * 16, 2 + rand() * 4)
  const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; map.anisotropy = 4
  const m = new Mesh(new PlaneGeometry(width, width * canvas.height / canvas.width).rotateX(-Math.PI / 2), new MeshLambertMaterial({ map, transparent: true, depthWrite: false, opacity: 0.85 }))
  m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true
  return m
}

/** Standing water: a dark edge, and the sky in the middle. `at` turns metres along and across into a place on the ground. */
export function puddle(b: Batch, rand: () => number, long: number, wide: number, at: (u: number, v: number, up: number) => Point) {
  const n = 20, a = rand() * 6, c = rand() * 6, edge = (i: number, k: number) => { const t = i / n * Math.PI * 2, r = k * (1 + 0.16 * Math.sin(2 * t + a) + 0.13 * Math.sin(3 * t + c)); return [Math.sin(t) * r * long, Math.cos(t) * r * wide] }
  for (const [j, [k, colour]] of ([[1, 0x353b49], [0.88, 0x41506a], [0.72, 0x506580], [0.5, 0x63809b]] as const).entries()) for (let i = 0; i < n; i++) { const p = edge(i, k), q = edge(i + 1, k); b.tri(colour, at(0, 0, j * 0.002), at(p[0], p[1], j * 0.002), at(q[0], q[1], j * 0.002)) }
}

/** A round, leafy tree. */
export function tree({ solid, leaves, rand, land }: Kit, x: number, z: number, r = 1.6 + rand() * 0.9, colour = 0x8cb552) {
  const y = land.y(x, z) - 0.1
  solid.at(x, z, y).cylinder(0x6b5140, 0.18, r * 1.3, {}, 6)
  const b = leaves.at(x, z, y), light = 0.86 + rand() * 0.2
  b.blob(shade(colour, light * 0.66), r, { y: r * 1.5, sy: 0.75, ry: rand() * 6 })
  for (let i = 0, a = rand() * 6; i < 4; i++, a += 1.57 + rand() * 0.3) { // clumps round the crown, lighter towards the top
    const q = r * (0.44 + rand() * 0.18), high = rand()
    b.blob(shade(colour, light * (0.8 + high * 0.24)), q, { x: Math.cos(a) * r * 0.62, y: r * (1.75 + high * 0.35), z: Math.sin(a) * r * 0.62, sy: 0.85, ry: rand() * 6, rx: rand() })
  }
  b.blob(shade(colour, light * 1.12), r * 0.5, { x: -r * 0.1, y: r * 2.2, z: -r * 0.1, sy: 0.8, ry: rand() * 6 })
}
export function pine({ solid, leaves, rand, land }: Kit, x: number, z: number, r = 1.5 + rand() * 0.9, colour = 0x4f7a56) {
  const y = land.y(x, z) - 0.1, b = leaves.at(x, z, y), light = 0.84 + rand() * 0.26, lean = (rand() - 0.5) * 0.08
  solid.at(x, z, y).cylinder(0x5f4636, 0.2, r, {}, 6)
  for (let i = 0; i < 4; i++) b.cone(shade(colour, light * (0.78 + i * 0.13)), r * (1.1 - i * 0.22), r * 1.35, { y: r * (0.6 + i * 0.78), ry: i + rand(), rz: lean }, 8)
}
export function palm({ solid, leaves, rand, land }: Kit, x: number, z: number, h = 4.6 + rand() * 2) {
  const y = land.y(x, z) - 0.1, t = solid.at(x, z, y), b = leaves.at(x, z, y), a0 = rand() * 6, lean = 0.5 + rand() * 0.5, tx = Math.cos(a0) * lean, tz = Math.sin(a0) * lean
  for (let i = 0; i < 6; i++) t.cylinder(i % 2 ? 0x9a7d5c : 0x8a6e50, 0.24 - i * 0.02, h / 6 + 0.05, { x: tx * (i / 6) ** 2, y: h * i / 6, z: tz * (i / 6) ** 2 }, 7)
  for (let i = 0; i < 9; i++) {
    const a = a0 + i * 0.698 + rand() * 0.2, c = shade(i % 2 ? 0x7fae4c : 0x639544, 0.9 + rand() * 0.2)
    b.box(c, 0.55, 0.07, 1.3, { x: tx + Math.sin(a) * 0.7, y: h + 0.1, z: tz + Math.cos(a) * 0.7, ry: a, rx: -0.15 }).box(shade(c, 0.88), 0.42, 0.07, 1.4, { x: tx + Math.sin(a) * 1.85, y: h - 0.18, z: tz + Math.cos(a) * 1.85, ry: a, rx: 0.55 })
  }
  t.blob(0x7a5a3c, 0.2, { x: tx + 0.2, y: h - 0.1, z: tz }).blob(0x7a5a3c, 0.2, { x: tx - 0.15, y: h - 0.12, z: tz + 0.15 })
}
export function hedge({ solid, rand, land }: Kit, x: number, z: number, w: number, d: number, h = 1) { solid.at(x, z, land.y(x, z)).box(shade(HEDGE, 0.86 + rand() * 0.28), w, h * (0.9 + rand() * 0.2), d) }


export const dispose = (root: Group) => root.traverse(o => {
  const m = o as Mesh
  if (!m.isMesh) return
  m.geometry.dispose()
  for (const x of [m.material].flat() as Material[]) { (x as MeshBasicMaterial).map?.dispose(); x.dispose() }
})
