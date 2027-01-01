// The sound of the demo: a guitar made of numbers (a plucked string is a burst of noise that forgets itself), a quiet bass and the dust of the record.
// Every tune is made here, so there is nothing to license.
import type { Voice } from './player.ts'
import { records } from './covers.ts'

const A4 = 440, hz = (n: number) => A4 * 2 ** ((n - 69) / 12)
// chords as notes from the root, low to high: major with sixth and ninth, minor seventh, dominant with thirteenth, half diminished
const shape = { M: [0, 7, 11, 16, 21], m: [0, 7, 10, 15, 19], d: [0, 4, 10, 14, 21], h: [0, 6, 10, 15, 18] } as const
type Bar = [root: number, kind: keyof typeof shape]
const walks: Bar[][] = [
  [[45, 'M'], [45, 'M'], [47, 'm'], [40, 'd'], [49, 'm'], [42, 'd'], [47, 'm'], [40, 'd']],
  [[50, 'm'], [43, 'd'], [48, 'M'], [45, 'm'], [50, 'm'], [43, 'd'], [48, 'M'], [48, 'M']],
  [[40, 'm'], [45, 'm'], [47, 'h'], [40, 'd'], [45, 'm'], [50, 'd'], [43, 'M'], [47, 'd']],
  [[41, 'M'], [43, 'd'], [43, 'm'], [48, 'd'], [41, 'M'], [50, 'd'], [43, 'm'], [48, 'd']],
]
const hits = [0, 0.75, 1.5, 2, 2.75, 3.5], bass = [0, 1.5, 2, 3.5] // in beats, on a bar of four

export function createVoice(): Voice & { on(): Promise<void>; off(): void } {
  let ctx: AudioContext | null = null, out: GainNode, timer = 0, next = 0, step = 0, tune = { record: 0, song: 0 }, going = false, level = 0.7, dust: AudioBufferSourceNode | null = null
  const strings = new Map<number, AudioBuffer>()

  function pluck(note: number) { // Karplus and Strong, 1983
    const have = strings.get(note); if (have) return have
    const c = ctx!, rate = c.sampleRate, n = Math.floor(rate * (note < 52 ? 2.6 : 2)), b = c.createBuffer(1, n, rate), d = b.getChannelData(0), period = rate / hz(note) - 0.5, N = Math.floor(period), part = period - N, line = new Float32Array(N + 1); let seed = note * 7919, last = 0
    for (let i = 0; i <= N; i++) { seed = (seed * 16807) % 2147483647; last = last * 0.55 + ((seed / 1073741823.5) - 1) * 0.45; line[i] = last } // a soft finger, not a pick
    for (let i = 0, p = 0; i < n; i++) { const a = line[p], q = line[(p + 1) % (N + 1)], v = (a * (1 - part) + q * part) * 0.5 + q * 0.5; d[i] = a * Math.min(1, i / 60) * Math.min(1, (n - i) / 4000); line[p] = v * 0.9962; p = (p + 1) % (N + 1) }
    strings.set(note, b); return b
  }
  function say(note: number, at: number, loud: number, side = 0) { const c = ctx!, s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = pluck(note); g.gain.value = loud; p.pan.value = side; s.connect(g).connect(p).connect(out); s.start(at) }
  function ahead() {
    if (!ctx || !going) return
    const walk = walks[(tune.record * 5 + tune.song) % walks.length], up = [0, 3, -2, 5, -4, 2, 1, -3, 4, -1, 6, -5][tune.record % 12], beat = 60 / (84 + ((tune.record * 13 + tune.song * 7) % 5) * 9)
    while (next < ctx.currentTime + 0.7) {
      const [root, kind] = walk[step % walk.length], notes = shape[kind], r = root + up, lilt = (i: number) => ((step * 7 + i * 13) % 5) * 0.0025
      for (const [i, b] of bass.entries()) say(r - (i % 2 ? 5 : 0) + (r < 40 ? 12 : 0), next + b * beat, i % 2 ? 0.26 : 0.36)
      for (const [i, h] of hits.entries()) if (!(step % 4 === 3 && i === 1)) notes.slice(1).forEach((n, k) => say(r + 12 + n - (n > 15 ? 12 : 0), next + h * beat + k * 0.007 + lilt(i), (i === 0 || i === 3 ? 0.15 : 0.12), (k - 1.5) * 0.14))
      if (step % 2) { const top = [notes[3], notes[4], notes[2] + 12, notes[3]]; top.forEach((n, i) => say(r + 24 + (n % 12), next + (1 + i * 0.75) * beat + lilt(i), 0.13, 0.25)) }
      next += 4 * beat; step++
    }
  }
  function crackle() {
    const c = ctx!, n = c.sampleRate * 6, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let low = 0
    for (let i = 0; i < n; i++) { low = low * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = low * 0.05; if (Math.random() < 0.00011) { const a = (Math.random() ** 3) * 0.16; for (let k = 0; k < 26 && i + k < n; k++) d[i + k] += a * (Math.random() * 2 - 1) * (1 - k / 26) } }
    dust = c.createBufferSource(); dust.buffer = b; dust.loop = true; dust.connect(out); dust.start()
  }
  const fade = (to: number, t = 0.25) => { const c = ctx!; out.gain.cancelScheduledValues(c.currentTime); out.gain.setTargetAtTime(to, c.currentTime, t / 3) }
  return {
    async on() {
      if (!ctx) {
        ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = 0
        const warm = ctx.createBiquadFilter(), body = ctx.createBiquadFilter(), press = ctx.createDynamicsCompressor(), last = ctx.createGain(); last.gain.value = 2.1; warm.type = 'lowpass'; warm.frequency.value = 4200; body.type = 'peaking'; body.frequency.value = 210; body.gain.value = 4; press.threshold.value = -16; press.ratio.value = 3
        out.connect(body).connect(warm).connect(press).connect(last).connect(ctx.destination); crackle()
      }
      await ctx.resume(); if (going) { next = ctx.currentTime + 0.1; fade(level); ahead(); clearInterval(timer); timer = window.setInterval(ahead, 200) }
    },
    off() { if (ctx) { fade(0, 0.15); clearInterval(timer); setTimeout(() => void ctx?.suspend(), 220) } },
    start(record, song) { const other = tune.record !== record || tune.song !== song; tune = { record, song }; going = true; if (!ctx || ctx.state !== 'running') return; if (other) step = 0; fade(0, 0.1); setTimeout(() => { if (!going || !ctx) return; next = ctx.currentTime + 0.9; fade(level, 0.5); ahead(); clearInterval(timer); timer = window.setInterval(ahead, 200) }, 420) },
    stop() { going = false; clearInterval(timer); if (ctx) fade(0, 0.3) },
    volume(v) { level = v; if (ctx && going) fade(v) },
  }
}
export const tunes = records.length
