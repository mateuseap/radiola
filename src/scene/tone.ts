// The tone curve of the last shader, for who has to know how bright the wall will look before it is drawn.
export const LIGHT_INK = '#fff4e2', DARK_INK = '#20120b'
const curve = (x: number) => { const c = Math.min(1, Math.max(0, (Math.log2(Math.max(x, 1e-6)) + 12.47393) / 16.5)), a = c * c, b = a * a, y = 15.5 * b * a - 40.14 * b * c + 31.96 * b - 6.868 * a * c + 0.4298 * a + 0.1191 * c - 0.00232; return Math.max(0, y) ** 1.16 }
export const shown = (light: number, exposure: number) => curve(light * exposure) ** 2.2 // grey light in, luminance on the screen out
export function lightFor(luminance: number, exposure: number) { let a = 0, b = 4; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (shown(m, exposure) < luminance) a = m; else b = m } return b }
// What the wall behind the words must be for 5.5 to 1, with the texture of the plaster on top.
export const LIMIT = { light: 0.1, dark: 0.33 }
