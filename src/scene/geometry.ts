// A flat thing of the room seen by the camera: nine numbers that take a point of it, 0 to 1, to the picture, 0 to 1 from the top left.
export type Grid = number[]
export type Box = { x: number; y: number; w: number; h: number }

export interface Camera {
  size: [number, number]
  disc: Grid; label: number; sleeve: Grid; dial: Grid; spines: Grid; wall: Grid; knobs: Grid[]
  pivot: [number, number]; cup: [number, number]; lamp: [number, number]
  armBox: number[]; boxBox: number[]; discBox: number[]; armPlane: Grid
  scale: Record<string, number>
  words: Record<string, [number, number, number]>
  arm: { cell: [number, number]; cols: number; rows: number; scale: [number, number, number] }
}
export interface Plan { wide: Camera; tall: Camera; hero?: Camera; spines: number[]; aspectDial: number; arm: { frames: number; first: number; angles: number[] } }
export type Shape = 'wide' | 'tall' | 'hero'

export const project = (g: Grid, u: number, v: number): [number, number] => {
  const w = g[6] * u + g[7] * v + g[8]
  return [(g[0] * u + g[1] * v + g[2]) / w, (g[3] * u + g[4] * v + g[5]) / w]
}

export const inverse = ([a, b, c, d, e, f, g, h, i]: Grid): Grid => {
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, k = 1 / (a * A + b * B + c * C)
  return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((n) => n * k)
}

// The grid that takes the unit square to four points: top left, top right, bottom right, bottom left.
export function quad([x0, y0]: Point, [x1, y1]: Point, [x2, y2]: Point, [x3, y3]: Point): Grid {
  const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, ax = x1 - x2, bx = x3 - x2, ay = y1 - y2, by = y3 - y2, d = ax * by - bx * ay, g = (sx * by - bx * sy) / d, h = (ax * sy - sx * ay) / d
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1]
}
export type Point = [number, number]
const CORNERS: Point[] = [[0, 0], [1, 0], [1, 1], [0, 1]], ease = (t: number) => t * t * (3 - 2 * t)

// Where the record is between the platter (0) and the inside of its cover (1): it goes to the side, so it never passes over the words, turns to face the room, rises and slides in from above.
export function flight(c: Camera, away: number): { grid: Grid; front: boolean } {
  const TURN = 0.6, inset = 0.024, front = away < TURN, go = Math.min(1, away / TURN), t = ease(go), side = ease(Math.min(1, go / 0.72)), rise = ease(Math.max(0, (go - 0.16) / 0.84)), up = front ? 1.02 : 1.02 * (1 - ease((away - TURN) / (1 - TURN)))
  const at = CORNERS.map(([u, v]): Point => {
    const [ax, ay] = project(c.disc, u, v), [bx, by] = project(c.sleeve, inset + u * (1 - 2 * inset), inset + v * (1 - 2 * inset) - up)
    return [ax + (bx - ax) * side, ay + (by - ay) * rise - Math.sin(Math.PI * t) * 0.022]
  })
  return { grid: quad(at[0], at[1], at[2], at[3]), front }
}

// The part of the picture that a window shows: always the record and the cover, then as much room as fits.
export function frame(width: number, height: number, plan: { wide: Pick<Camera, 'size'>; tall: Pick<Camera, 'size'> }, hero = false): { shape: Shape; box: Box } {
  const a = width / height, clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
  if (a < 0.95) {
    const own = plan.tall.size[0] / plan.tall.size[1], w = Math.min(1, a / own), h = Math.min(1, own / a)
    return { shape: 'tall', box: { w, h, x: (1 - w) / 2, y: clamp((hero ? 0.8 : 0.865) - h, 0, 1 - h) } }
  }
  const own = plan.wide.size[0] / plan.wide.size[1]
  if (hero) { const w = Math.min(1, a / own), h = Math.min(1, own / a); return { shape: 'hero', box: { w, h, x: 1 - w, y: (1 - h) * 0.72 } } } // the page: the radiola on the right, the wall for the words
  let h = Math.min(1, Math.max(0.9, (0.56 * own) / a)), w = (h * a) / own
  if (w > 1) { h /= w; w = 1 }
  return { shape: 'wide', box: { w, h, x: clamp(0.507 - w / 2, 0, 1 - w), y: (1 - h) * (h < 0.8 ? 0.45 : 0.8) } }
}
