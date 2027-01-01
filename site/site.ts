import type { Source } from '../src/player/types.ts'
import { dial, places } from '../src/scene/paint.ts'
import './site.css'

const $ = <T extends Element>(s: string, e: ParentNode = document) => e.querySelector<T>(s)!, all = <T extends Element>(s: string, e: ParentNode = document) => [...e.querySelectorAll<T>(s)]
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const seen = (e: Element, f: (on: boolean) => void, at = 0.35) => new IntersectionObserver((x) => f(x.at(-1)!.isIntersecting), { threshold: at }).observe(e)

// ---- the system of who is reading
const ua = navigator.userAgent, system = /Android|iPhone|iPad|Mobile/.test(ua) ? null : /Windows/.test(ua) ? 'windows' : /Mac OS/.test(ua) ? 'macos' : /Linux|X11/.test(ua) ? 'linux' : null, get = $<HTMLAnchorElement>('#get')
if (system) { get.textContent = get.dataset[system]!; get.href = $<HTMLAnchorElement>(`.files .row:nth-of-type(${{ linux: 1, windows: 2, macos: 3 }[system]}) .btn`).href }

// ---- the dial: the same one of the app
const radio = $('.radio'), face = $<HTMLCanvasElement>('canvas', radio).getContext('2d')!, stations = all<HTMLButtonElement>('button', radio); let on = 0, needle = places(stations.length)[0], moving = false
function draw() {
  const sources: Source[] = stations.map((b, i) => ({ id: String(i), name: b.textContent!, playing: i === on })), to = places(sources.length)[on]
  needle = calm || Math.abs(to - needle) < 0.0006 ? to : needle + (to - needle) * 0.085
  face.drawImage(dial(sources, needle, new Date().toLocaleTimeString(document.documentElement.lang, { hour: '2-digit', minute: '2-digit', hour12: false }), '', 1536), 0, 0)
  if (needle !== to) requestAnimationFrame(draw); else moving = false
}
const tune = (i: number) => { on = i; stations.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); if (!moving) { moving = true; requestAnimationFrame(draw) } }
stations.forEach((b, i) => b.addEventListener('click', () => tune(i)))
void document.fonts.load('600 40px "Jost Variable"').then(draw); let tuned = false; seen(radio, (v) => { if (v && !tuned) { tuned = true; needle = 0.06; tune(0) } }) // it finds the station when somebody is looking

// ---- the shelf
const list = $<HTMLUListElement>('.records'), tabs = all<HTMLButtonElement>('.collection .kinds button')
for (const b of tabs) b.addEventListener('click', () => {
  const by = b.dataset.by, n = (e: HTMLElement, k: string) => Number(e.dataset[k]); for (const t of tabs) t.setAttribute('aria-pressed', String(t === b))
  const order = all<HTMLLIElement>('li', list).sort((x, y) => (by === 'most' ? n(y, 'plays') - n(x, 'plays') : by === 'lost' ? n(y, 'age') - n(x, 'age') : n(x, 'age') - n(y, 'age')))
  const was = new Map(order.map((e) => [e, e.getBoundingClientRect()])); list.append(...order)
  if (!calm) for (const e of order) { const a = was.get(e)!, z = e.getBoundingClientRect(); e.animate([{ transform: `translate(${a.x - z.x}px, ${a.y - z.y}px)` }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(.2,.8,.2,1)' }) }
})

// ---- the light of the day
const HOURS = [6.4, 8.5, 12.5, 16.9, 18.3, 22], hour = $<HTMLInputElement>('#hour'), shots = all<HTMLImageElement>('.hours img'), clock = $<HTMLOutputElement>('.when output'); let touched = false
function light(h: number) {
  const x = h < HOURS[0] - 1.4 ? h + 24 : h, line = [...HOURS, 29]; let i = 0; while (i < HOURS.length - 1 && x >= line[i + 1]) i++
  const t = x < line[0] ? 0 : Math.min(1, Math.max(0, (x - line[i]) / (Math.min(line[i + 1], line[i] + 4) - line[i]))), next = i === HOURS.length - 1 ? i : i + 1
  shots.forEach((s, k) => { s.style.opacity = k === i || k < i ? '1' : k === next ? String(t) : '0' }); clock.textContent = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`; hour.style.setProperty('--p', `${(h / 24) * 100}%`)
}
for (const k of ['pointerdown', 'keydown'] as const) hour.addEventListener(k, () => { touched = true }); hour.addEventListener('input', () => light(Number(hour.value))); light(16.9)
seen($('.hours'), (v) => { // once, by itself, the afternoon becomes night
  if (!v || touched || calm) return; touched = true; let t0 = 0; let stop = false; hour.addEventListener('pointerdown', () => { stop = true }, { once: true })
  const step = (t: number) => { t0 ||= t; const k = Math.min(1, (t - t0) / 5200), h = 16.9 + 5 * (k * k * (3 - 2 * k)); if (stop) return; hour.value = String(h); light(h); if (k < 1) requestAnimationFrame(step) }; setTimeout(() => requestAnimationFrame(step), 700)
}, 0.6)

// ---- the change of a record
const film = $<HTMLVideoElement>('video'); if (!calm) seen(film, (v) => { if (v) void film.play().catch(() => {}); else film.pause() }); else film.controls = true

// ---- the radiola itself, after the page is there
const live = $<HTMLElement>('.live'), saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData
async function start() {
  const [{ mount }, { demoPlayer }, { createVoice }] = await Promise.all([import('../src/ui/radiola.ts'), import('../src/demo/player.ts'), import('../src/demo/voice.ts')]), voice = createVoice(), lang = live.dataset.lang as 'pt' | 'en'
  const r = await mount(live, demoPlayer(voice, { record: 1, song: 0, at: 47, playing: true }), { kind: 'page', hero: true, lang, light: 'dusk', start: { words: false } as never, full: async (f) => { await (f ? live.requestFullscreen() : document.exitFullscreen()) }, isFull: async () => !!document.fullscreenElement })
  if (!r) { document.documentElement.classList.remove('mine'); return live.remove() }
  const b = $<HTMLButtonElement>('.sound'); let loud = false; b.hidden = false
  b.addEventListener('click', async () => { loud = !loud; b.classList.toggle('on', loud); $('span', b).textContent = loud ? b.dataset.off! : b.dataset.on!; await (loud ? voice.on() : voice.off()) })
  await r.stage.room.ready; await new Promise((f) => setTimeout(f, 60)); document.documentElement.classList.add('alive'); seen(live, (v) => r.stage.rest(!v), 0.02)
}
if (saving) document.documentElement.classList.remove('mine')
// The photograph is the same picture, so there is no hurry: the page is free first, and the room starts at the first touch or a moment later.
if (!saving) {
  let began = false; const go = () => { if (!began) { began = true; start().catch(() => document.documentElement.classList.remove('mine')) } }, signs = ['pointermove', 'pointerdown', 'keydown', 'scroll'] as const
  if (document.documentElement.classList.contains('mine')) go()
  for (const k of signs) addEventListener(k, go, { once: true, passive: true })
  const later = () => setTimeout(() => ('requestIdleCallback' in window ? requestIdleCallback(go, { timeout: 1500 }) : go()), 2000)
  if (document.readyState === 'complete') later(); else addEventListener('load', later, { once: true })
}
