import { Color } from 'three'
import type { Track } from '../game/Track'
import { clamp } from '../game/Track'
import type { Place, TrackDef } from '../game/Tracks'
import { Grid, shade } from '../Shapes'
import type { Point } from '../Shapes'

const CELL = 5, MARGIN = 80 // size of a square of ground, and how much there is outside the track (m)
export const LAKE = -0.9 // height of the water
/** A place on the shore of a lake, or `k` times as far out, all the way round as `a` goes from 0 to 2π. */
export const shore = ([x, z, rx, rz]: NonNullable<TrackDef['lake']>, a: number, k = 1): [number, number] => { const c = Math.cos(a), s = Math.sin(a); return [x + Math.sign(c) * Math.sqrt(Math.abs(c)) * rx * k, z + Math.sign(s) * Math.sqrt(Math.abs(s)) * rz * k] }
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
/** How hilly it is away from the road (m), and the colours of the grass. */
const LOOK: Record<Exclude<Place, 'town'>, { hills: number; grass: [number, number] }> = {
  lake: { hills: 1.2, grass: [0x86a04e, 0x9bb05a] }, ranch: { hills: 4, grass: [0xb09a58, 0xc2a765] }, forest: { hills: 6, grass: [0x6f8447, 0x7f8f4c] },
  airfield: { hills: 0, grass: [0x7f9a58, 0x8ba462] }, funfair: { hills: 2, grass: [0x8c9a50, 0x9ba65a] },
}

/** The ground: it meets the road wherever the road goes, and rolls about by itself everywhere else. The town has none, because it's flat. */
export class Land {
  readonly track: Track
  private x0: number; private z0: number; private nx: number; private nz: number
  private heights: Float32Array
  private near: Float32Array
  constructor(track: Track) {
    this.track = track
    const xs = track.points.map(p => p.x), zs = track.points.map(p => p.z)
    this.x0 = Math.min(...xs) - MARGIN; this.z0 = Math.min(...zs) - MARGIN
    this.nx = Math.ceil((Math.max(...xs) + MARGIN - this.x0) / CELL) + 1; this.nz = Math.ceil((Math.max(...zs) + MARGIN - this.z0) / CELL) + 1
    this.heights = new Float32Array(this.nx * this.nz); this.near = new Float32Array(this.nx * this.nz).fill(1e3)
  }
  get box() { return [this.x0, this.z0, this.x0 + (this.nx - 1) * CELL, this.z0 + (this.nz - 1) * CELL] as const }
  /** Works out every height, a row at a time. */
  *shape(): Generator<void, void> {
    const { track, nx, nz } = this, { def, step, points } = track
    if (def.place === 'town') return
    const { hills } = LOOK[def.place], roads = points.flatMap((p, i) => i % 3 || track.aloft(i * step) ? [] : [{ x: p.x, z: p.z, y: p.y, edge: track.edgeAt(i * step) }])
    for (let j = 0; j < nz; j++) {
      yield
      for (let i = 0; i < nx; i++) {
        const x = this.x0 + i * CELL, z = this.z0 + j * CELL
        let sum = 0, share = 0, gap = Infinity, lowest = Infinity
        for (const r of roads) {
          const d = Math.hypot(r.x - x, r.z - z) - r.edge, w = 1 / Math.max(d - 2, 0.6) ** 3
          sum += r.y * w; share += w; gap = Math.min(gap, d)
          if (d < 5.5) lowest = Math.min(lowest, r.y)
        }
        const roll = hills * (1.1 + Math.sin(x * 0.031 + 1) * 0.7 + Math.sin(z * 0.043 + x * 0.012) * 0.8 + Math.sin(x * 0.011 - z * 0.017) * 0.9), k = j * nx + i
        let y = sum / share + (roll - 0.3 * hills) * smooth(9, 60, gap)
        if (gap < 5.5) y = Math.min(y, lowest - 0.45) // tucked in under the edge of the road
        const e = this.lake(x, z), t = 1 - smooth(0.8, 1.35, e)
        this.heights[k] = y * (1 - t) - 2.4 * t; this.near[k] = gap
      }
    }
  }
  /** 1 on the lake's shore, less inside, and more outside. */
  private lake(x: number, z: number) { const l = this.track.def.lake; return l ? Math.sqrt(((x - l[0]) / l[2]) ** 4 + ((z - l[1]) / l[3]) ** 4) : 9 }
  wet(x: number, z: number, room = 0) { const l = this.track.def.lake; return !!l && this.lake(x, z) < 1.2 + room / 12 }
  /** Height of the ground. */
  y(x: number, z: number) {
    if (this.track.def.place === 'town') return 0
    const { nx, nz, heights: h } = this, u = clamp((x - this.x0) / CELL, 0, nx - 1.001), v = clamp((z - this.z0) / CELL, 0, nz - 1.001), i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, k = j * nx + i
    // The same two triangles that are drawn.
    return s + t < 1 ? h[k] + (h[k + 1] - h[k]) * s + (h[k + nx] - h[k]) * t : h[k + nx + 1] + (h[k + nx] - h[k + nx + 1]) * (1 - s) + (h[k + 1] - h[k + nx + 1]) * (1 - t)
  }
  *draw(ground: Grid, rand: () => number): Generator<void, void> {
    const { track: { def }, nx, nz, heights: h } = this
    if (def.place === 'town') return
    const [a, b] = LOOK[def.place].grass.map(c => new Color(c)), sand = new Color(0xd9c48f), bank = new Color(0xa28f62), mixed = new Color()
    for (let j = 0; j < nz - 1; j++) {
      yield
      for (let i = 0; i < nx - 1; i++) {
        const k = j * nx + i, x = this.x0 + i * CELL, z = this.z0 + j * CELL, p = (di: number, dj: number): Point => [x + di * CELL, h[k + di + dj * nx], z + dj * CELL], g = ground.at(x, z); g.offset = undefined
        const patch = 0.5 + 0.5 * Math.sin(x * 0.05 + Math.sin(z * 0.04) * 2)
        for (const t of [[p(0, 0), p(0, 1), p(1, 0)], [p(1, 0), p(0, 1), p(1, 1)]] as [Point, Point, Point][]) {
          const low = Math.min(...t.map(q => q[1])), steep = Math.max(...t.map(q => q[1])) - low
          mixed.copy(a).lerp(b, patch); if (this.lake(x, z) < 2 && low < -0.4) mixed.lerp(sand, 0.85); else if (steep > 2.2) mixed.lerp(bank, Math.min(0.7, (steep - 2.2) * 0.4))
          g.tri(shade(mixed, 0.95 + rand() * 0.1), ...t)
        }
      }
    }
  }
}
