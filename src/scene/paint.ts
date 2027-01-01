// What is drawn by hand on the things of the room: the label of the record, the backs of the covers, the glass of the radio, the cover of the house.
import type { Disc, Source, Track } from '../player/types.ts'
import type { RGB } from './mood.ts'

export interface Palette { main: string; dark: string; light: string; ink: string; glow: RGB }
type Pic = HTMLImageElement | HTMLCanvasElement
const FONT = '"Jost Variable", Jost, Futura, sans-serif'

const sheet = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: w < 64 })!] as const }
const hex = (c: number[]) => `rgb(${c.map((v) => Math.round(Math.min(255, Math.max(0, v)))).join(' ')})`
const luma = (c: number[]) => (c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722) / 255
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t)

// The colours of a cover: the one that fills it, and the one that catches the eye.
export function palette(p: Pic | null): Palette {
  const bins = new Map<number, [n: number, r: number, g: number, b: number]>()
  if (p) {
    const [, x] = sheet(40, 40); x.drawImage(p, 0, 0, 40, 40)
    const d = x.getImageData(0, 0, 40, 40).data
    for (let i = 0; i < d.length; i += 4) { const k = ((d[i] >> 5) << 6) | ((d[i + 1] >> 5) << 3) | (d[i + 2] >> 5), b = bins.get(k) ?? [0, 0, 0, 0]; b[0]++; b[1] += d[i]; b[2] += d[i + 1]; b[3] += d[i + 2]; bins.set(k, b) }
  }
  const all = [...bins.values()].map(([n, r, g, b]) => ({ n, c: [r / n, g / n, b / n] })), vivid = (c: number[]) => (Math.max(...c) - Math.min(...c)) / 255
  const main = all.sort((a, b) => b.n - a.n)[0]?.c ?? [58, 34, 24]
  const eye = all.filter((a) => a.n > 16).sort((a, b) => vivid(b.c) * Math.sqrt(b.n) - vivid(a.c) * Math.sqrt(a.n))[0]?.c ?? [224, 150, 84]
  const far = all.filter((a) => a.n > 12).sort((a, b) => Math.abs(luma(b.c) - luma(main)) - Math.abs(luma(a.c) - luma(main)))[0]?.c, top = Math.max(...eye, 1)
  const ink = far && Math.abs(luma(far) - luma(main)) > 0.35 ? far : luma(main) > 0.5 ? [28, 20, 16] : [246, 236, 216]
  return { main: hex(main), dark: hex(mix(eye, [20, 14, 12], 0.72)), light: hex(mix(eye, [255, 250, 240], 0.62)), ink: hex(ink), glow: eye.map((v) => (v / top) ** 2.2) as RGB }
}

const square = (x: CanvasRenderingContext2D, p: Pic, at: number, size: number) => { const w = 'naturalWidth' in p ? p.naturalWidth || 600 : p.width, h = 'naturalHeight' in p ? p.naturalHeight || 600 : p.height, s = Math.min(w, h); x.drawImage(p, (w - s) / 2, (h - s) / 2, s, s, at, at, size, size) }
export function cover(p: Pic | null) { const [c, x] = sheet(1024, 1024); x.imageSmoothingQuality = 'high'; if (p) square(x, p, 0, 1024); else house(x); return c }

// A song without a picture gets a cover of plain paper with its name, in a colour that is always the same for it.
export function plain(t: Track) {
  const [c, x] = sheet(1024, 1024), name = t.album || t.title, k = [...(name + t.artist)].reduce((a, l) => (a * 31 + l.charCodeAt(0)) >>> 0, 7), [bg, ink] = [['#20433f', '#f2dfb8'], ['#c8502f', '#fbe9cf'], ['#e0a53a', '#33190d'], ['#27406b', '#f3dcc0'], ['#e9dcc3', '#8c2f1d'], ['#5b2a3c', '#f4cfa6']][k % 6]
  x.fillStyle = bg; x.fillRect(0, 0, 1024, 1024); x.fillStyle = ink
  let size = 150, lines: string[] = []
  for (; size > 50; size -= 10) { x.font = `700 ${size}px ${FONT}`; lines = ['']; for (const w of name.split(/\s+/)) { const l = lines.at(-1)!; if (l && x.measureText(l + ' ' + w).width > 880) lines.push(w); else lines[lines.length - 1] = l ? l + ' ' + w : w } if (lines.length * size < 620 && lines.every((l) => x.measureText(l).width < 890)) break }
  lines.slice(0, 7).forEach((l, i) => x.fillText(l, 66, 90 + size * (i + 0.72))); x.font = `500 46px ${FONT}`; x.fillText(fit(x, t.artist, 880), 68, 940); x.fillRect(68, 850, 120, 8)
  return c
}

// With nothing to play, the cover is the one of the house: the light of the window.
function house(x: CanvasRenderingContext2D) {
  x.fillStyle = '#b9482c'; x.fillRect(0, 0, 1024, 1024)
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) for (let q = 0; q < 4; q++) {
    x.save(); x.translate(102 + i * 205, 290 + j * 205); x.rotate(Math.PI / 4 + (q * Math.PI) / 2); x.fillStyle = (i * 3 + j * 5) % 7 === 2 ? '#f2b84b' : '#f5e6cd'
    x.beginPath(); x.moveTo(0, -8); x.bezierCurveTo(44, -58, 44, -106, 0, -138); x.bezierCurveTo(-44, -106, -44, -58, 0, -8); x.fill(); x.restore()
  }
  x.fillStyle = '#f5e6cd'; x.font = `700 92px ${FONT}`; x.fillText('Radiola', 58, 122)
}

const around = (x: CanvasRenderingContext2D, text: string, r: number, middle: number, flip = false) => { // letters on a circle
  const w = [...text].map((l) => x.measureText(l).width + 2.5), all = w.reduce((a, b) => a + b, 0) / r; let a = middle - (flip ? -1 : 1) * (all / 2)
  ;[...text].forEach((l, i) => { const s = w[i] / r, m = a + (flip ? -1 : 1) * (s / 2); x.save(); x.rotate(m); x.translate(0, flip ? r : -r); x.textAlign = 'center'; x.fillText(l, 0, 0); x.restore(); a += (flip ? -1 : 1) * s })
}
const fit = (x: CanvasRenderingContext2D, text: string, width: number) => { if (x.measureText(text).width <= width) return text; let t = text; while (t && x.measureText(t + '…').width > width) t = t.slice(0, -1); return t.trimEnd() + '…' }

export function label(p: Pic | null, t: Track | null, c: Palette) {
  const S = 768, [s, x] = sheet(S, S); x.translate(S / 2, S / 2); x.imageSmoothingQuality = 'high'
  x.fillStyle = c.dark; x.fillRect(-S / 2, -S / 2, S, S)
  x.save(); x.beginPath(); x.arc(0, 0, 268, 0, 7); x.clip(); if (p) square(x, p, -268, 536); else { x.fillStyle = '#b9482c'; x.fillRect(-268, -268, 536, 536) } x.restore()
  x.strokeStyle = c.light; x.lineWidth = 3; x.beginPath(); x.arc(0, 0, 270, 0, 7); x.stroke(); x.globalAlpha = 0.5; x.lineWidth = 2; x.beginPath(); x.arc(0, 0, 366, 0, 7); x.stroke(); x.globalAlpha = 1
  x.fillStyle = c.light; x.textBaseline = 'middle'; x.font = `600 40px ${FONT}`
  around(x, fit(x, (t ? t.artist || t.title : 'Radiola').toUpperCase(), 760), 318, 0); x.font = `500 27px ${FONT}`; around(x, '33⅓  ·  ESTÉREO  ·  RADIOLA', 322, 0, true)
  return s
}

// Every album heard is a back on the shelf, in the order it arrived.
export function backs(discs: { disc: Disc; colours: Palette }[], edges: number[]) {
  const W = 2048, H = 1900, k = 0.68, [s, x] = sheet(W * k, H * k), n = edges.length - 1; x.scale(k, k); x.fillStyle = '#efe7d8'; x.fillRect(0, 0, W, H)
  discs.slice(0, n).forEach(({ disc, colours: c }, i) => {
    const a = edges[i] * W, w = (edges[i + 1] - edges[i]) * W - 2.5; x.fillStyle = c.main; x.fillRect(a, 0, w, H); x.fillStyle = 'rgb(0 0 0 / .16)'; x.fillRect(a + w - 4, 0, 4, H); x.fillStyle = 'rgb(255 255 255 / .12)'; x.fillRect(a, 0, 3, H)
    x.save(); x.translate(a + w / 2 + 1, 70 + ((i * 97) % 60)); x.rotate(Math.PI / 2); x.fillStyle = c.ink; x.textBaseline = 'middle'; x.font = `700 20px ${FONT}`; x.fillText(disc.album.toUpperCase(), 0, 0); const l = x.measureText(disc.album.toUpperCase()).width; x.font = `500 18px ${FONT}`; x.fillText(disc.artist, l + 34, 0); x.restore()
  })
  return s
}

// The glass: one place for each player that is open, and the needle on the one that is playing.
export const places = (n: number) => Array.from({ length: n }, (_, i) => (n === 1 ? 0.5 : 0.17 + (0.66 * i) / (n - 1)))
const glasses = new Map<number, ReturnType<typeof sheet>>() // painted many times while the needle moves; the page has two dials, each with its size
export function dial(sources: Source[], needle: number, clock: string, silence: string, size_ = 1024) {
  const W = 1536, H = Math.round(W * 0.2816), k = size_ / W, glass = glasses.get(size_) ?? sheet(size_, Math.round(H * k)), [s, x] = glass, at = places(sources.length); glasses.set(size_, glass); x.setTransform(k, 0, 0, k, 0, 0)
  x.globalAlpha = 1; const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#3a1c07'); g.addColorStop(0.55, '#5e3110'); g.addColorStop(1, '#2c1505'); x.fillStyle = g; x.fillRect(0, 0, W, H)
  const r = x.createRadialGradient(needle * W, H * 0.6, 10, needle * W, H * 0.6, W * 0.42); r.addColorStop(0, 'rgb(255 170 80 / .5)'); r.addColorStop(1, 'rgb(255 150 60 / 0)'); x.fillStyle = r; x.fillRect(0, 0, W, H)
  x.fillStyle = '#ffc987'; for (let i = 0; i <= 80; i++) { const big = i % 10 === 0; x.globalAlpha = big ? 0.95 : 0.55; x.fillRect(W * (0.06 + (0.88 * i) / 80) - 1.5, H * 0.72, 3, H * (big ? 0.13 : 0.07)) }
  x.globalAlpha = 1; x.textAlign = 'center'; x.textBaseline = 'middle'
  if (!sources.length) { x.font = `500 80px ${FONT}`; x.fillStyle = '#ffcf96'; x.fillText(silence, W / 2, H * 0.44) }
  x.font = `600 88px ${FONT}`; const size = Math.max(40, Math.min(88, (88 * W * 0.8) / sources.length / Math.max(1, ...sources.map((o) => x.measureText(o.name).width)))) // the longest name decides
  sources.forEach((o, i) => { x.font = `${o.playing ? 600 : 500} ${size}px ${FONT}`; x.fillStyle = o.playing ? '#fff0d8' : '#d99a58'; x.fillText(fit(x, o.name, (W * 0.82) / sources.length), at[i] * W, H * 0.43) })
  x.font = `500 50px ${FONT}`; x.fillStyle = '#d99a58'; x.textAlign = 'right'; x.fillText(clock, W * 0.958, H * 0.16); x.textAlign = 'left'; 
  x.fillStyle = 'rgb(255 70 30 / .35)'; x.fillRect(needle * W - 10, H * 0.62, 20, H * 0.33); x.fillStyle = '#ff5a2a'; x.fillRect(needle * W - 3.5, H * 0.6, 7, H * 0.36)
  return s
}
