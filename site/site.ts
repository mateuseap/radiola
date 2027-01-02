// The first screen is the radiola itself, and everything to touch is at hand. Nothing on this page is tied to the scroll.
import type { Now, Player, Source } from '../src/player/types.ts'
import './site.css'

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

const DUSK = 17.5, FIRST = 1, AT = 47, stage = $<HTMLElement>('.stage'), live = $<HTMLElement>('.live'), move = $<HTMLVideoElement>('.move'), arts = all<HTMLElement>('.art'), play = $<HTMLButtonElement>('[data-do=play]'), paints = all<HTMLButtonElement>('.paints button'), sun = $<HTMLInputElement>('.sun input'), sound = $<HTMLButtonElement>('.sound')
let room: Mounted | null = null, hour = DUSK, shownHour = DUSK, wall = 'cal', moving = false, loud = false
const record = () => Number(told?.track?.id.split('.')[0] ?? FIRST), enterB = $<HTMLButtonElement>('.enter'), leaveB = $<HTMLButtonElement>('.leave')
const keep = () => { try { localStorage.setItem('radiola.page', JSON.stringify({ wall, hour })) } catch { /* private window */ } }
try { const s = JSON.parse(localStorage.getItem('radiola.page') ?? '{}'); if (paints.some((b) => b.dataset.wall === s.wall)) wall = s.wall; if (typeof s.hour === 'number' && s.hour >= 5 && s.hour < 24) { hour = shownHour = s.hour; sun.value = String(hour) } } catch { /* the same */ }
const clock = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`
function dress() { paints.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.wall === wall))); sun.style.setProperty('--p', String((+sun.value - 5) / 18.9)); sun.setAttribute('aria-valuetext', clock(+sun.value)) }
function glide(t0: number) { moving = true; requestAnimationFrame((t) => { const d = hour - shownHour; shownHour = Math.abs(d) < 0.01 || calm ? hour : shownHour + d * (1 - Math.exp(-Math.min(0.05, (t - t0) / 1000) * 7)); room?.stage.at(shownHour); dress(); if (shownHour !== hour) glide(t); else moving = false }) }

// ---- up close. The record is a photograph and only the label turns, at 33 turns a minute, so nothing here can stutter.
const TURN = 1800, tilts = arts.map((e) => e.style.transform), turned = (from: number, to: number, o: KeyframeAnimationOptions) => arts.map((e, i) => e.animate([from, to].map((a) => ({ transform: `${tilts[i]} rotate(${a}deg)` })), o)), spins = calm ? [] : turned(0, 360, { duration: TURN, iterations: Infinity })
let turning = !calm
const halt = (on: boolean) => { turning = !on; play.classList.toggle('halt', on); swap(play, on ? play.dataset.play! : play.dataset.pause!); for (const s of spins) if (on || stage.dataset.at !== 'near') s.pause(); else s.play() }

// ---- the room is prepared while the record turns, so it is there when somebody asks for it
let starting: Promise<void> | null = null, labelled = FIRST, relabel: (() => Promise<void>) | null = null
const begin = () => (starting ??= start().catch((e) => { root.classList.add('still'); console.warn(e) }))
async function start() {
  const [{ mount }, { demoPlayer }, { createVoice }, paint] = await Promise.all([import('../src/ui/radiola.ts'), import('../src/demo/player.ts'), import('../src/demo/voice.ts'), import('../src/scene/paint.ts')]), voice = createVoice()
  const r = await mount(live, dialled(demoPlayer(voice, { record: FIRST, song: 0, at: AT, playing: turning || calm })), { kind: 'page', lang: live.dataset.lang as 'pt' | 'en', start: { lamp: 'auto', wall: wall as never, tint: false }, full: async () => {}, isFull: async () => false })
  if (!r) { root.classList.add('still'); return live.remove() }
  r.stage.at(hour); await r.stage.room.ready; room = r; shownHour = hour
  sound.addEventListener('click', async () => { loud = !loud; sound.classList.toggle('on', loud); sound.setAttribute('aria-pressed', String(loud)); swap(sound, loud ? sound.dataset.off! : sound.dataset.on!); await (loud ? voice.on() : voice.off()) })
  setInterval(() => { if (r.playing !== turning) halt(!r.playing) }, 200)
  relabel = async () => { // another record was put on in the room: up close it is that one
    const t = told?.track, now = record(); if (!t || now === labelled) return
    const pic = new Image(); pic.src = t.cover!; await pic.decode(); const face = paint.cover(pic), own = paint.label(face, t, paint.palette(face)), x = own.getContext('2d')!; x.globalAlpha = 0.1; x.fillStyle = '#fff0ff'; x.fillRect(0, 0, own.width, own.height) // the ink gives back a little light, see scene/near.py
    const src = now === FIRST ? '/film/label.webp' : own.toDataURL('image/webp', 0.9)
    await Promise.all(arts.map((a) => { (a as HTMLImageElement).src = src; return (a as HTMLImageElement).decode().catch(() => {}) })); labelled = now
  }
  seen(stage, (v) => { near = v; rest() }, 0.04); rest()
}
let near = true
const rest = () => room?.stage.rest(!near || stage.dataset.at !== 'room') // under the film the room waits, so no picture of the film is lost

// ---- from the record to the room: the camera goes back, once, from the very picture that is on the screen
const shape = () => (matchMedia('(max-aspect-ratio: 95/100)').matches ? 'tall' : 'wide'), ready = (v: HTMLVideoElement) => v.readyState >= 4, wait = (ms: number) => new Promise((f) => setTimeout(f, ms))
function film() { const f = `/film/${shape()}.mp4`; if (!move.src.endsWith(f)) { move.src = f; move.preload = 'auto'; move.load() } }
const place = (at: string) => { stage.dataset.at = at; live.inert = at !== 'room'; rest(); for (const s of spins) if (at === 'near' && turning) s.play(); else s.pause() }
async function enter() {
  if (stage.dataset.at !== 'near') return
  const by = document.activeElement; place('leaving'); const soon = begin(), again = () => { if (!loud && record() === FIRST && turning) void room?.player.order({ do: 'seek', to: AT }) }; again() // the arm of the film is at this point of the song
  if (!calm && !saving && record() === FIRST) film()
  const spin = spins[shape() === 'wide' ? 0 : 1], left = spin ? 1 - (Number(spin.currentTime) % TURN) / TURN : 0
  if (spin && record() === FIRST) { // the film begins with the label upright: the record runs to it
    const run = turned(360 - left * 360, 360, { duration: 180 + left * 420, easing: 'cubic-bezier(.3, 0, .8, .8)', fill: 'forwards' }); await run[0].finished
    for (let i = 0; i < 20 && !ready(move); i++) await wait(50)
    if (ready(move)) { const over = new Promise((f) => { move.onended = f; move.onerror = f; setTimeout(f, 4000) }); move.currentTime = 0; try { await move.play(); stage.dataset.at = 'moving'; setTimeout(() => { if (stage.dataset.at === 'moving') { again(); room?.stage.rest(!near) } }, 1000); await over } catch { /* straight to the room */ } }
    for (const a of run) a.cancel(); for (const s of spins) s.currentTime = 0
  }
  await soon; if (!room) return place('near')
  place('room'); if (by === enterB) leaveB.focus({ preventScroll: true })
}
async function leave() { const by = document.activeElement; await relabel?.(); place('near'); if (by === leaveB || by === document.body) enterB.focus({ preventScroll: true }) }
enterB.addEventListener('click', () => void enter()); leaveB.addEventListener('click', () => void leave())
addEventListener('keydown', (e) => { if (e.key === 'Escape' && stage.dataset.at === 'room' && !live.classList.contains('opened')) void leave() })

// ---- what the hand does, from any of the two places
for (const b of paints) b.addEventListener('click', () => { wall = b.dataset.wall!; if (room) { room.set.wall = wall as never; room.stage.settle() } keep(); dress(); void enter() })
sun.addEventListener('input', () => { hour = +sun.value; if (!moving) glide(performance.now()); keep(); dress() }); sun.addEventListener('change', () => void enter())
play.addEventListener('click', async () => { const on = !turning; halt(!on); await begin(); if (room && room.playing !== on) void room.player.order({ do: 'toggle' }) })
$<HTMLButtonElement>('[data-do=next]').addEventListener('click', async () => { await enter(); void room?.player.putOn(String((record() + 5) % 12)) })
sound.addEventListener('click', async () => { if (!room) { await begin(); sound.click() } })
const later = () => setTimeout(() => { if (!saving) { if (!calm) film(); void begin() } }, 50); if (document.readyState === 'complete') later(); else addEventListener('load', later, { once: true })
halt(calm); dress(); live.inert = true
// until the photograph and every piece of the label are here, nothing is laid over it. The card builds the room in the first moment, and nothing moves during it. Then the record starts as a motor does, and is at its speed after one second.
if (!calm) void Promise.all([wait(700), ...all<HTMLImageElement>('.near img').map((i) => i.decode())]).then(() => { root.classList.add('turns'); for (const s of spins) s.currentTime = TURN - 500; turned(0, 100, { duration: 1000, easing: 'cubic-bezier(.333, 0, .667, .333)' }) }).catch(() => {})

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
