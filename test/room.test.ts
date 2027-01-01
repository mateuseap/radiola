import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createDeck } from '../src/scene/deck.ts'
import { frame, inverse, project, type Plan } from '../src/scene/geometry.ts'
import { moodAt } from '../src/scene/mood.ts'
import { texts } from '../src/ui/text.ts'

const plan: Plan = JSON.parse(readFileSync(new URL('../public/scene/scene.json', import.meta.url), 'utf8'))
const near = (a: number, b: number, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`)
const run = (d: ReturnType<typeof createDeck>, seconds: number, want: Parameters<typeof d.step>[1], each = () => {}) => { for (let t = 0; t < seconds; t += 1 / 60) { d.step(1 / 60, want); each() } }

test('a point of the record goes to the window and comes back', () => {
  for (const c of [plan.wide, plan.tall]) for (const g of [c.disc, c.sleeve, c.dial, c.spines]) for (const [u, v] of [[0, 0], [0.3, 0.8], [1, 1]]) { const [x, y] = project(g, u, v), [a, b] = project(inverse(g), x, y); near(a, u, 1e-5); near(b, v, 1e-5) }
})

test('every window shows the whole record and the whole cover, inside the photograph', () => {
  for (const [w, h] of [[1280, 800], [1920, 1080], [3440, 1440], [1000, 800], [670, 1160], [390, 844], [360, 420], [820, 860], [2560, 1440]]) {
    const { shape, box: b } = frame(w, h, plan), c = plan[shape]
    assert.ok(b.x >= -1e-9 && b.y >= -1e-9 && b.x + b.w <= 1 + 1e-9 && b.y + b.h <= 1 + 1e-9, `${w}x${h} leaves the photograph`)
    near((b.w * c.size[0]) / (b.h * c.size[1]), w / h, 0.01)
    for (const g of [c.disc, c.sleeve]) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const [x, y] = project(g, u, v); assert.ok(x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h, `${w}x${h} cuts something`) }
  }
})

test('the needle never crosses the record while it is down', () => {
  const d = createDeck(9, 40); let last = 0
  const safe = () => { const s = d.state; if (Math.abs(s.arm - last) > 0.3) assert.ok(s.lift > 0.9, `moved ${s.arm - last} with the lift at ${s.lift}`); last = s.arm }
  run(d, 6, { album: 'a', playing: true, progress: 0.2 }, safe); near(d.state.arm, 9 + 31 * 0.2, 0.01); assert.equal(d.state.lift, 0)
  run(d, 4, { album: 'a', playing: true, progress: 0.9 }, safe); near(d.state.arm, 9 + 31 * 0.9, 0.01)
})

test('a new album is put on only when the arm sleeps', () => {
  const d = createDeck(9, 40), put: [string | null, number][] = []; d.onChange((a) => put.push([a, d.state.arm]))
  run(d, 5, { album: 'a', playing: true, progress: 0.5 }); run(d, 7, { album: 'b', playing: true, progress: 0 })
  assert.deepEqual(put, [['a', 0], ['b', 0]]); near(d.state.arm, 9, 0.01)
})

test('a record only leaves a platter that stopped, and waits for the cover of the next', () => {
  const d = createDeck(9, 40); run(d, 5, { album: 'a', playing: true, progress: 0.5 }); let top = 0
  const safe = () => { const s = d.state; if (s.away > 0) { assert.equal(s.spin, 0); assert.equal(s.arm, 0) } top = Math.max(top, s.away) }
  run(d, 4, { album: 'b', playing: true, progress: 0, ready: false }, safe); assert.equal(d.state.away, 1); assert.equal(d.state.album, 'a')
  run(d, 1 / 60, { album: 'b', playing: true, progress: 0, ready: true }, safe); assert.equal(d.state.album, 'b'); assert.equal(top, 1)
  run(d, 5, { album: 'b', playing: true, progress: 0, ready: true }, safe); assert.equal(d.state.away, 0); assert.equal(d.state.lift, 0); assert.equal(d.state.spin, 1)
})

test('no hurry breaks the change: many albums, pauses and regrets in any order', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let round = 0; round < 60; round++) {
    const d = createDeck(9, 40), w = { album: 'a' as string | null, playing: true, progress: 0.3, ready: true }; let last = 0, put: string | null = null; d.onChange((a) => { put = a })
    const safe = () => { const s = d.state; if (s.away > 0) assert.ok(s.spin === 0 && s.arm === 0, 'the record left a platter that turns'); if (Math.abs(s.arm - last) > 0.3) assert.ok(s.lift > 0.9, 'the needle crossed the record'); last = s.arm; assert.ok(s.away >= 0 && s.away <= 1) }
    for (let k = 0; k < 12; k++) { const r = rnd(); if (r < 0.5) w.album = ['a', 'b', 'c', null][Math.floor(rnd() * 4)]; else if (r < 0.75) w.playing = !w.playing; else w.ready = !w.ready; run(d, rnd() * 1.4, w, safe) }
    w.ready = true; w.playing = true; w.album = 'z'; run(d, 9, w, safe); assert.equal(put, 'z'); assert.equal(d.state.away, 0); assert.equal(d.state.lift, 0); assert.equal(d.state.spin, 1)
  }
})

test('paused, everything ends still', () => {
  const d = createDeck(9, 40); run(d, 5, { album: 'a', playing: true, progress: 0.5 }); assert.equal(d.state.still, false)
  run(d, 5, { album: 'a', playing: false, progress: 0.5 }); assert.equal(d.state.still, true); assert.equal(d.state.spin, 0)
})

test('the light never jumps, and midnight meets midnight', () => {
  assert.deepEqual(moodAt(0), moodAt(24)); assert.deepEqual(moodAt(-1), moodAt(23))
  for (let h = 0; h < 24; h += 0.05) { const a = moodAt(h), b = moodAt(h + 0.05); for (const k of ['sky', 'sun1', 'sun2', 'sun3'] as const) a[k].forEach((v, i) => assert.ok(Math.abs(v - b[k][i]) < 0.09, `${k} jumps at ${h}`)) }
})

test('both languages say the same things', () => {
  assert.deepEqual(Object.keys(texts.pt), Object.keys(texts.en)); assert.equal(texts.pt.keyList.length, texts.en.keyList.length)
  for (const l of Object.values(texts)) assert.ok(!JSON.stringify(l).includes('\u2014'))
})
