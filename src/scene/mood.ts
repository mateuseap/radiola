// What each light does through the day. The lights were photographed white, so a colour here is the colour of the light.
export type RGB = [number, number, number]
export interface Mood { sky: RGB; sun1: RGB; sun2: RGB; sun3: RGB; lamp: number }
export const NAMES = ['sky', 'sun1', 'sun2', 'sun3', 'lamp', 'dial'] as const
export type Light = (typeof NAMES)[number]

const O: RGB = [0, 0, 0]
const day: [hour: number, mood: Mood][] = [
  [0, { sky: [0.05, 0.068, 0.115], sun1: [0.03, 0.045, 0.085], sun2: O, sun3: O, lamp: 1 }], // the moon comes through the same holes
  [5, { sky: [0.06, 0.08, 0.135], sun1: [0.022, 0.033, 0.06], sun2: O, sun3: O, lamp: 0.9 }],
  [6.2, { sky: [0.42, 0.36, 0.4], sun1: [0.42, 0.2, 0.1], sun2: O, sun3: O, lamp: 0.25 }],
  [8, { sky: [0.86, 0.84, 0.81], sun1: [1.75, 1.3, 0.86], sun2: O, sun3: O, lamp: 0 }],
  [10.5, { sky: [0.95, 0.97, 1], sun1: [1.25, 1.06, 0.8], sun2: [0.45, 0.41, 0.34], sun3: O, lamp: 0 }],
  [12.5, { sky: [1, 1.02, 1.05], sun1: O, sun2: [1.5, 1.36, 1.14], sun3: O, lamp: 0 }],
  [14.8, { sky: [0.92, 0.92, 0.94], sun1: O, sun2: [1.05, 0.92, 0.72], sun3: [0.4, 0.3, 0.18], lamp: 0 }],
  [16.6, { sky: [0.55, 0.5, 0.48], sun1: O, sun2: O, sun3: [1.35, 0.76, 0.34], lamp: 0.25 }],
  [17.7, { sky: [0.28, 0.24, 0.3], sun1: O, sun2: O, sun3: [0.95, 0.36, 0.14], lamp: 0.65 }],
  [18.6, { sky: [0.1, 0.105, 0.17], sun1: O, sun2: O, sun3: [0.07, 0.03, 0.03], lamp: 1 }],
  [19.6, { sky: [0.055, 0.072, 0.12], sun1: [0.012, 0.018, 0.034], sun2: O, sun3: O, lamp: 1 }],
  [24, { sky: [0.05, 0.068, 0.115], sun1: [0.03, 0.045, 0.085], sun2: O, sun3: O, lamp: 1 }],
]
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

export function moodAt(hour: number): Mood {
  const h = ((hour % 24) + 24) % 24, i = Math.max(1, day.findIndex(([at]) => at > h)), [a, A] = day[i - 1], [b, B] = day[i], t = (h - a) / (b - a)
  return { sky: mix(A.sky, B.sky, t), sun1: mix(A.sun1, B.sun1, t), sun2: mix(A.sun2, B.sun2, t), sun3: mix(A.sun3, B.sun3, t), lamp: A.lamp + (B.lamp - A.lamp) * t }
}
export const HOURS = { morning: 8, noon: 12.5, dusk: 16.9, night: 22 } as const
