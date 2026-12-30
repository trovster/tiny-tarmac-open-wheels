/** A track is a closed loop of corners: [x, z, radius of the middle of the road], in metres, east and south. */
export type Corner = [x: number, z: number, radius: number]
export type Light = 'morning' | 'noon' | 'sunset' | 'grey' | 'rain' | 'night'
export type Area = [x0: number, z0: number, x1: number, z1: number]
/** What is built round the track. */
export type Place = 'lake' | 'ranch' | 'forest' | 'airfield' | 'funfair' | 'town'
export interface TrackDef {
  id: string; name: string; place: Place
  light: Light
  laps: number
  /** From the middle of the road to the kerb, and from there to the barrier (m). */
  half: number; verge: number
  /** Tyre grip, 1 = dry tarmac. */
  grip: number
  /** The start line, from the first corner along the first straight (m). */
  start: number
  corners: Corner[]
  /** How high the road is (m), at each share of a lap from the start line. Smooth in between. */
  hills?: [at: number, height: number][]
  /** Where the walls close in: from and to as shares of a lap, and the new `half`. */
  squeeze?: [from: number, to: number, half: number]
  /** A lake with rounded corners: its middle, and half its size each way. */
  lake?: [x: number, z: number, rx: number, rz: number]
  /** For the town: the sea, the parks, and the castle. */
  water?: Area
  parks?: Area[]
  castle?: Area
}

export const TRACKS: TrackDef[] = [
  { // Melbourne: round the lake in the park
    id: 'lakeside', name: 'Lakeside', place: 'lake', light: 'morning', laps: 3, half: 7.5, verge: 4, grip: 1, start: 120,
    corners: [[-205, 100, 32], [82, 100, 22], [108, 58, 22], [205, 50, 28], [212, -55, 30], [122, -100, 34], [20, -64, 60], [-90, -108, 34], [-134, -58, 22], [-212, -42, 28]],
    hills: [[0, 0], [0.5, 1.5], [0.75, 0.5]], lake: [0, -2, 164, 36],
  },
  { // Austin: up the hill to a hairpin, and down through the esses
    id: 'lone-star', name: 'Lone Star', place: 'ranch', light: 'noon', laps: 3, half: 7.5, verge: 4, grip: 1, start: 130,
    corners: [[-205, 112, 24], [172, 112, 15], [112, 48, 24], [152, 6, 22], [102, -36, 22], [158, -112, 20], [-212, -112, 15], [-170, -48, 18], [-92, -56, 18], [-74, 4, 18], [-128, 50, 20], [-205, 38, 22]],
    hills: [[0, 1], [0.1, 3], [0.19, 11], [0.28, 7], [0.36, 3], [0.44, 6], [0.56, 1.5], [0.66, 5], [0.76, 1], [0.86, 4], [0.94, 0.5]],
  },
  { // Spa: a hairpin, a dip, a long climb through the trees, and a chicane to finish
    id: 'tall-trees', name: 'Tall Trees', place: 'forest', light: 'grey', laps: 2, half: 7, verge: 3.6, grip: 0.96, start: 75,
    corners: [[36, 128, 12], [-160, 128, 15], [-112, 52, 26], [-142, 8, 28], [-104, -128, 24], [-34, -122, 20], [-22, -52, 22], [58, -44, 30], [82, -122, 24], [186, -118, 30], [206, 10, 44], [156, 62, 44], [150, 128, 22], [92, 128, 12], [84, 101, 12], [45, 101, 12]],
    hills: [[0, 6], [0.08, 7], [0.18, 0], [0.27, 9], [0.4, 12], [0.5, 9], [0.62, 4], [0.76, 1], [0.9, 3]],
  },
  { // Silverstone, in the weather it deserves
    id: 'wet-weekend', name: 'Wet Weekend', place: 'airfield', light: 'rain', laps: 2, half: 7.8, verge: 4.6, grip: 0.9, start: 110,
    corners: [[-190, 118, 28], [70, 118, 34], [128, 62, 20], [178, 88, 14], [206, 28, 24], [60, -4, 26], [34, 52, 18], [-34, 44, 20], [-46, -34, 34], [18, -66, 28], [52, -112, 26], [118, -84, 26], [196, -124, 20], [176, -172, 24], [-150, -150, 36], [-206, -40, 24], [-160, 14, 20], [-212, 58, 24]],
  },
  { // Suzuka: a figure of eight, with a bridge where it crosses itself
    id: 'over-and-under', name: 'Over & Under', place: 'funfair', light: 'sunset', laps: 3, half: 7, verge: 3.8, grip: 1, start: 100,
    corners: [[14, 104, 26], [208, 104, 28], [214, 42, 22], [158, 22, 22], [206, -34, 22], [160, -92, 26], [92, -66, 26], [-134, 78, 24], [-190, 96, 24], [-214, 14, 26], [-168, -22, 20], [-206, -86, 24], [-92, -104, 26]],
    hills: [[0, 0.5], [0.18, 3], [0.29, 2], [0.38, 6.8], [0.43, 6.8], [0.53, 1], [0.68, 2.5], [0.79, 0.2], [0.92, 0]],
  },
  { // Baku: along the sea, and then through the castle, where it doesn't fit
    id: 'tight-squeeze', name: 'Tight Squeeze', place: 'town', light: 'night', laps: 3, half: 6.4, verge: 1.5, grip: 0.97, start: 120,
    corners: [[-190, 96, 18], [190, 96, 15], [190, 28, 14], [112, 28, 14], [112, -44, 14], [168, -44, 14], [168, -104, 16], [36, -104, 16], [12, -52, 15], [-34, -66, 13], [-62, -22, 13], [-116, -34, 13], [-190, -8, 20]],
    squeeze: [0.63, 0.79, 4.5], water: [-340, 118, 340, 200], parks: [[24, -34, 84, 60]], castle: [-122, -128, -4, -76],
  },
]
