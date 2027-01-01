// The first screen is the radiola itself, and everything to touch is at hand. Nothing on this page is tied to the scroll.
import type { Now, Player, Source } from '../src/player/types.ts'
import { frame } from '../src/scene/geometry.ts'
import './site.css'

const SIZE = { wide: { size: [2880, 1800] as [number, number] }, tall: { size: [1320, 2860] as [number, number] } }

const $ = <T extends Element>(s: string, e: ParentNode = document) => e.querySelector<T>(s)!, all = <T extends Element>(s: string, e: ParentNode = document) => [...e.querySelectorAll<T>(s)]
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true, root = document.documentElement
const seen = (e: Element, f: (on: boolean) => void, at = 0.35) => new IntersectionObserver((x) => f(x.at(-1)!.isIntersecting), { threshold: at }).observe(e), swap = (b: HTMLElement, text: string) => { b.setAttribute('aria-label', text); b.title = text }
root.classList.add('js')

// ---- the system of who is reading
const ua = navigator.userAgent, touchMac = /Mac OS/.test(ua) && navigator.maxTouchPoints > 1, system = touchMac || /Android|iPhone|iPad|Mobile/.test(ua) ? null : /Windows/.test(ua) ? 'windows' : /Mac OS/.test(ua) ? 'macos' : /Linux|X11/.test(ua) ? 'linux' : null, get = $<HTMLAnchorElement>('#get')
if (system) { const mine = $(`.shop [data-os=${system}]`); mine.classList.add('mine'); get.textContent = get.dataset[system]!; get.href = $<HTMLAnchorElement>('.btn', mine).href }

// ---- the radiola. The demo plays records; on its dial they come from the players people use.
type Mounted = NonNullable<Awaited<ReturnType<(typeof import('../src/ui/radiola.ts'))['mount']>>>
const STATIONS = ['Spotify', 'YouTube Music', 'Firefox']; let station = 0, told: Now | null = null, tell: ((n: Now, s: Source[]) => void) | null = null
const say = () => { if (told) { const s = STATIONS.map((name, i): Source => ({ id: name, name, playing: told!.playing && i === station })); tell?.({ ...told, source: s[station] }, s) } }
const dialled = (p: Player): Player => ({ ...p, watch(f) { tell = f; p.watch((n) => { told = n; say() }) }, async choose(id) { const i = STATIONS.indexOf(id ?? ''); station = i < 0 ? 0 : i; say() } })

const DUSK = 17.5, stage = $<HTMLElement>('.stage'), live = $<HTMLElement>('.live'), opening = $<HTMLVideoElement>('.opening'), play = $<HTMLButtonElement>('[data-do=play]'), paints = all<HTMLButtonElement>('.paints button'), sun = $<HTMLInputElement>('.sun input'), sound = $<HTMLButtonElement>('.sound')
let room: Mounted | null = null, album = 1, hour = DUSK, shownHour = DUSK, wall = 'cal', moving = false
const keep = () => { try { localStorage.setItem('radiola.page', JSON.stringify({ wall, hour })) } catch { /* private window */ } }
try { const s = JSON.parse(localStorage.getItem('radiola.page') ?? '{}'); if (paints.some((b) => b.dataset.wall === s.wall)) wall = s.wall; if (typeof s.hour === 'number' && s.hour >= 5 && s.hour < 24) { hour = shownHour = s.hour; sun.value = String(hour) } } catch { /* the same */ }
const clock = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`
function dress() { paints.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.wall === wall))); sun.style.setProperty('--p', String((+sun.value - 5) / 18.9)); sun.setAttribute('aria-valuetext', clock(+sun.value)); stage.dataset.ink = room?.stage.ink ?? 'light' }
function glide(t0: number) { moving = true; requestAnimationFrame((t) => { const d = hour - shownHour; shownHour = Math.abs(d) < 0.01 || calm ? hour : shownHour + d * (1 - Math.exp(-Math.min(0.05, (t - t0) / 1000) * 7)); room?.stage.at(shownHour); dress(); if (shownHour !== hour) glide(t); else moving = false }) }
for (const b of paints) b.addEventListener('click', () => { wall = b.dataset.wall!; if (room) { room.set.wall = wall as never; room.stage.settle() } keep(); dress(); void begin() })
sun.addEventListener('input', () => { hour = +sun.value; if (!moving) glide(performance.now()); keep(); dress(); void begin() })
play.addEventListener('click', async () => { await begin(); void room?.player.order({ do: 'toggle' }) })
$<HTMLButtonElement>('[data-do=next]').addEventListener('click', async () => { await begin(); album = (album + 5) % 12; void room?.player.putOn(String(album)) })

// The tall picture is framed as the room frames it, so nothing jumps when one becomes the other.
function fit() { const W = stage.clientWidth, H = stage.clientHeight, f = frame(W, H, SIZE, W / H >= 0.95), own = f.shape === 'tall' ? SIZE.tall.size : [1600, 1000], k = W / (f.box.w * own[0]); for (const k2 of ['--w', '--h', '--x', '--y'] as const) stage.style.setProperty(k2, `${{ '--w': own[0] * k, '--h': own[1] * k, '--x': -f.box.x * own[0] * k, '--y': -f.box.y * own[1] * k }[k2]}px`) }
fit(); new ResizeObserver(fit).observe(stage)

let starting: Promise<void> | null = null
const begin = () => (starting ??= start().catch((e) => { root.classList.add('still'); root.classList.remove('mine'); console.warn(e) }))
async function start() {
  const [{ mount }, { demoPlayer }, { createVoice }] = await Promise.all([import('../src/ui/radiola.ts'), import('../src/demo/player.ts'), import('../src/demo/voice.ts')]), voice = createVoice(); let loud = false
  const r = await mount(live, dialled(demoPlayer(voice, { record: 1, song: 0, at: 47, playing: true })), { kind: 'page', hero: true, lang: live.dataset.lang as 'pt' | 'en', start: { words: false, lamp: 'auto', wall: wall as never, tint: false }, full: async () => {}, isFull: async () => false })
  if (!r) { root.classList.add('still'); return live.remove() }
  r.stage.at(hour); await r.stage.room.ready; room = r; shownHour = hour
  const spot = () => { const a = $('.say').getBoundingClientRect(), b = stage.getBoundingClientRect(); r.stage.room.words(a.x - b.x, a.y - b.y, a.width, a.height); dress() }; spot(); new ResizeObserver(spot).observe(stage)
  sound.addEventListener('click', async () => { loud = !loud; sound.classList.toggle('on', loud); sound.setAttribute('aria-pressed', String(loud)); swap(sound, loud ? sound.dataset.off! : sound.dataset.on!); await (loud ? voice.on() : voice.off()) })
  setInterval(() => { const on = r.playing; if (play.classList.contains('halt') === on) { play.classList.toggle('halt', !on); swap(play, on ? play.dataset.pause! : play.dataset.play!) } const i = r.stage.ink; if (stage.dataset.ink !== i) stage.dataset.ink = i }, 200)
  let near = true; seen(stage, (v) => { near = v; r.stage.rest(!v) }, 0.04); if (near) r.stage.rest(false); reveal()
}

// ---- the opening: once, by itself, from the needle to the room. Any touch ends it.
let over = calm || saving || scrollY > 200 || root.classList.contains('mine')
function reveal() { if (over && room) { root.classList.add('alive'); opening.pause() } }
const end = () => { over = true; reveal() }
if (!over) {
  opening.src = `/film/${matchMedia('(max-aspect-ratio: 95/100)').matches ? 'tall' : 'wide'}.mp4`; opening.addEventListener('playing', () => root.classList.add('rolling'), { once: true }); opening.addEventListener('ended', () => { end(); void begin() }); opening.addEventListener('error', end)
  void opening.play().catch(end) // the room is only prepared when the film is over: the last picture waits, and no picture is lost
  setTimeout(() => { if (!root.classList.contains('rolling')) end() }, 4000)
  for (const k of ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const) addEventListener(k, () => { end(); void begin() }, { once: true, passive: true })
}
if (root.classList.contains('mine')) void begin()
const later = () => setTimeout(() => { if (over || !root.classList.contains('rolling')) void begin() }, over ? 300 : 4200); if (document.readyState === 'complete') later(); else addEventListener('load', later, { once: true })
dress()

// ---- the four scenes: one plays after the other, and each is one click away
const acts = all<HTMLButtonElement>('.acts button'), films = all<HTMLVideoElement>('.screen video'), still = $<HTMLButtonElement>('.still-it'); let act = 0, here = false, halted = calm
const run = () => { const v = films[act]; if (here && !v.src) v.src = v.dataset.src!; if (here && !halted) void v.play().catch(() => {}); else v.pause(); still.classList.toggle('halt', halted); swap(still, halted ? still.dataset.go! : still.dataset.stop!) }
function turn(i: number) { films[act].pause(); act = i; films.forEach((v, k) => { v.hidden = k !== i }); films[i].currentTime = 0; acts.forEach((b, k) => { b.setAttribute('aria-pressed', String(k === i)); b.parentElement!.classList.toggle('on', k === i) }); run() }
acts.forEach((b, i) => b.addEventListener('click', () => { halted = false; turn(i) })); films.forEach((v, i) => { v.addEventListener('ended', () => turn((i + 1) % films.length)); v.addEventListener('timeupdate', () => acts[i].style.setProperty('--t', String(v.currentTime / (v.duration || 1)))) })
still.addEventListener('click', () => { halted = !halted; run() }); seen($('.screen'), (v) => { here = v; run() }, 0.3)

// ---- the shelf
const shelf = $<HTMLUListElement>('.records'), tabs = all<HTMLButtonElement>('.kinds button')
for (const b of tabs) b.addEventListener('click', () => {
  const by = b.dataset.by, n = (e: HTMLElement, k: string) => Number(e.dataset[k]); for (const t of tabs) t.setAttribute('aria-pressed', String(t === b))
  const order = all<HTMLLIElement>('li', shelf).sort((x, y) => (by === 'most' ? n(y, 'plays') - n(x, 'plays') : by === 'lost' ? n(y, 'age') - n(x, 'age') : n(x, 'age') - n(y, 'age')))
  const was = new Map(order.map((e) => [e, e.getBoundingClientRect()])); shelf.append(...order)
  if (!calm) for (const e of order) { const a = was.get(e)!, z = e.getBoundingClientRect(); e.animate([{ transform: `translate(${a.x - z.x}px, ${a.y - z.y}px)` }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(.2,.8,.2,1)' }) }
})

const top = $('.top'), bar = () => top.classList.toggle('solid', scrollY > stage.offsetHeight - 80); addEventListener('scroll', bar, { passive: true }); bar()
