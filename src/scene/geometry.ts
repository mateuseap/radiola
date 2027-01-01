// A flat thing of the room seen by the camera: nine numbers that take a point of it, 0 to 1, to the picture, 0 to 1 from the top left.
export type Grid = number[]
export type Box = { x: number; y: number; w: number; h: number }

export interface Camera {
  size: [number, number]
  disc: Grid; label: number; sleeve: Grid; dial: Grid; spines: Grid; wall: Grid; knobs: Grid[]
  pivot: [number, number]; cup: [number, number]; lamp: [number, number]
  armBox: number[]; boxBox: number[]
  scale: Record<string, number>
  words: Record<string, [number, number, number]>
  arm: { cell: [number, number]; cols: number; rows: number; scale: [number, number, number] }
}
export interface Plan { wide: Camera; tall: Camera; hero?: Camera; spines: number[]; aspectDial: number; arm: { frames: number; first: number } }
export type Shape = 'wide' | 'tall' | 'hero'

export const project = (g: Grid, u: number, v: number): [number, number] => {
  const w = g[6] * u + g[7] * v + g[8]
  return [(g[0] * u + g[1] * v + g[2]) / w, (g[3] * u + g[4] * v + g[5]) / w]
}

export const inverse = ([a, b, c, d, e, f, g, h, i]: Grid): Grid => {
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, k = 1 / (a * A + b * B + c * C)
  return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((n) => n * k)
}

// The part of the picture that a window shows: always the record and the cover, then as much room as fits.
export function frame(width: number, height: number, plan: Plan, hero = false): { shape: Shape; box: Box } {
  const a = width / height, clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
  if (a < 0.95) {
    const own = plan.tall.size[0] / plan.tall.size[1], w = Math.min(1, a / own), h = Math.min(1, own / a)
    return { shape: 'tall', box: { w, h, x: (1 - w) / 2, y: clamp(0.865 - h, 0, 1 - h) } }
  }
  const own = plan.wide.size[0] / plan.wide.size[1]
  if (hero && a > 1.12) { const w = Math.min(1, a / own), h = Math.min(1, own / a); return { shape: 'hero', box: { w, h, x: 1 - w, y: (1 - h) * 0.72 } } } // the page: the radiola stays on the right
  let h = Math.min(1, Math.max(0.9, (0.56 * own) / a)), w = (h * a) / own
  if (w > 1) { h /= w; w = 1 }
  return { shape: 'wide', box: { w, h, x: clamp(0.507 - w / 2, 0, 1 - w), y: (1 - h) * (h < 0.8 ? 0.45 : 0.8) } }
}
