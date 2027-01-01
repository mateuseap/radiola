// Scrolling the page is spending a day with the radiola: a film from the needle to the room, and then the room of the app itself, where each sentence happens.
import { frame, type Box } from '../src/scene/geometry.ts'
import type { Now, Player, Source } from '../src/player/types.ts'
import './site.css'

const $ = <T extends Element>(s: string, e: ParentNode = document) => e.querySelector<T>(s)!, all = <T extends Element>(s: string, e: ParentNode = document) => [...e.querySelectorAll<T>(s)]
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true, root = document.documentElement
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), soft = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t) }, near = (a: number, b: number, dt: number, rate: number) => a + (b - a) * (1 - Math.exp(-dt * rate))
const seen = (e: Element, f: (on: boolean) => void, at = 0.35) => new IntersectionObserver((x) => f(x.at(-1)!.isIntersecting), { threshold: at }).observe(e)
root.classList.add('js')

// ---- the system of who is reading
const ua = navigator.userAgent, touchMac = /Mac OS/.test(ua) && navigator.maxTouchPoints > 1, system = touchMac || /Android|iPhone|iPad|Mobile/.test(ua) ? null : /Windows/.test(ua) ? 'windows' : /Mac OS/.test(ua) ? 'macos' : /Linux|X11/.test(ua) ? 'linux' : null, get = $<HTMLAnchorElement>('#get')
if (system) { const mine = $(`.shop [data-os=${system}]`); mine.classList.add('mine'); get.textContent = get.dataset[system]!; get.href = $<HTMLAnchorElement>('.btn', mine).href }

// ---- the film: pictures kept as files, and only the ones close by are opened
type Shape = 'wide' | 'tall'
const COUNT = { wide: 72, tall: 48 }, SIZE = { wide: { size: [1600, 1000] as [number, number] }, tall: { size: [780, 1690] as [number, number] } }
const stage = $<HTMLElement>('.stage'), sticky = $<HTMLElement>('.sticky'), film = $<HTMLCanvasElement>('.film'), pen = film.getContext('2d', { alpha: false })!, live = $<HTMLElement>('.live')
let shape: Shape = 'wide', box: Box = { x: 0, y: 0, w: 1, h: 1 }, W = 1, H = 1, FLY = 1.6, STEP = 0.95, files: (Blob | undefined)[] = [], open = new Map<number, ImageBitmap | null>(), drawn = '', fetching = ''
async function fetchFilm() {
  const s = shape; if (fetching === s || calm || saving) return
  fetching = s; files = []; for (const b of open.values()) b?.close(); open.clear()
  const room_ = new Promise<void>((f) => { const t = setInterval(() => { if (ready || root.classList.contains('still')) { clearInterval(t); f() } }, 200) }), rough = (i: number) => i % 4 === 0 || i === COUNT[s] - 1
  const order = [...new Set([8, 4, 2, 1].flatMap((k) => [...Array(COUNT[s]).keys()].filter((i) => i % k === 0 || i === COUNT[s] - 1)))]
  await Promise.all([...Array(6)].map(async () => { for (let i = order.shift(); i !== undefined && fetching === s; i = order.shift()) { if (!rough(i)) await room_; const r = await fetch(`/film/${s}-${String(i).padStart(3, '0')}.webp`).catch(() => null); if (r?.ok && fetching === s) { files[i] = await r.blob(); wake() } } }))
}
function picture(at: number): ImageBitmap | null {
  for (const [i, b] of open) if (Math.abs(i - at) > 7) { b?.close(); open.delete(i) }
  for (let d = 0; d < 6; d++) for (const i of [at + d, at - d]) if (files[i] && !open.has(i)) { open.set(i, null); void createImageBitmap(files[i]!).then((b) => { if (open.has(i)) { open.set(i, b); drawn = ''; wake() } else b.close() }).catch(() => open.delete(i)) }
  let best: ImageBitmap | null = null, far = 99; for (const [i, b] of open) if (b && Math.abs(i - at) < far) { far = Math.abs(i - at); best = b }
  return best
}
let held: { b: HTMLCanvasElement; t: number } | null = null
function roll(t: number) {
  const at = Math.round(t * (COUNT[shape] - 1)), b = picture(at), key = `${at} ${W} ${H} ${b?.width}`; if (!b || key === drawn) return
  drawn = key; paintFilm(b, t); film.classList.add('on')
  const c = held?.b ?? document.createElement('canvas'); if (c.width !== b.width || c.height !== b.height) { c.width = b.width; c.height = b.height } c.getContext('2d')!.drawImage(b, 0, 0); held = { b: c, t }
}
function paintFilm(b: CanvasImageSource & { width: number; height: number }, t: number) { // from a picture that covers the window to the frame of the app
  const own = b.width / b.height, a = W / H, w = Math.min(1, a / own), h = Math.min(1, own / a), k = soft(t), m = (x: number, y: number) => x + (y - x) * k
  pen.drawImage(b, m(1 - w, box.x) * b.width, m((1 - h) * 0.7, box.y) * b.height, m(w, box.w) * b.width, m(h, box.h) * b.height, 0, 0, film.width, film.height)
}

// ---- the words on the wall, and the day
const say = $<HTMLElement>('.say'), wall = $<HTMLElement>('.wall'), list = $<HTMLElement>('.wall ol'), verses = all<HTMLLIElement>('.wall li'), dock = $<HTMLElement>('.dock'), wait = $<HTMLElement>('.wait'), notes = all('.notes p'), line = $<HTMLElement>('.track i'), playB = $<HTMLButtonElement>('[data-do=play]'), paints = all<HTMLButtonElement>('.paints button'), walls = paints.map((b) => b.dataset.wall!)
// The demo plays records; on the dial of the page they come from the players people use.
const STATIONS = ['Spotify', 'YouTube Music', 'Firefox']; let station = 0, told: Now | null = null, tellRoom: ((n: Now, s: Source[]) => void) | null = null
const sources = (on: boolean): Source[] => STATIONS.map((name, i) => ({ id: name, name, playing: on && i === station }))
const say_ = () => { if (told) { const s = sources(told.playing); tellRoom?.({ ...told, source: s[station] }, s) } }, tune = (i: number) => { if (i !== station) { station = i; say_() } }
const dialled = (p: Player): Player => ({ ...p, watch(f) { tellRoom = f; p.watch((n) => { told = n; say_() }) }, async choose(id) { tune(Math.max(0, STATIONS.indexOf(id ?? ''))) } })
type Mounted = NonNullable<Awaited<ReturnType<(typeof import('../src/ui/radiola.ts'))['mount']>>>
let room: Mounted | null = null, ready = false, p = 0, beat = -2, last = 0, running = false, here = true, picked: string | null = null, wallNow = 'cal', disc = '1'
const LONG = [1, 1, 1.5, 1.2, 1.2, 0.8], FROM = LONG.map((_, i) => LONG.slice(0, i).reduce((a, x) => a + x, 0)), ALL = LONG.reduce((a, x) => a + x, 0) // how long each sentence stays
const where = (x: number): [number, number] => { if (x < 0) return [-1, 0]; let i = 5; while (i && x < FROM[i]) i--; return [i, clamp((x - FROM[i]) / LONG[i])] }
const ALBUMS = ['1', '1', '5', '5', '5', '5'], target = () => clamp((scrollY - stage.offsetTop) / H, 0, stage.offsetHeight / H - 1)
const ordered = (on: boolean) => { if (room && room.playing !== on) void room.player.order({ do: 'toggle' }) }

function layout() {
  W = sticky.clientWidth; H = sticky.clientHeight; const css = getComputedStyle(stage), f = frame(W, H, SIZE), was = shape; shape = f.shape; box = f.box; FLY = parseFloat(css.getPropertyValue('--fly')); STEP = parseFloat(css.getPropertyValue('--step'))
  const k = Math.min(devicePixelRatio || 1, 2, 1920 / Math.max(W, H)); const fw = Math.round(W * k), fh = Math.round(H * k); if (film.width !== fw || film.height !== fh) { held = held && film.width > 1 ? held : null; film.width = fw; film.height = fh; drawn = ''; if (held) paintFilm(held.b, held.t) } // a new size empties it: what was there goes back at once
  if (was !== shape && fetching) void fetchFilm()
  const spot = (x: number, y: number) => [((x - box.x) / box.w) * W, ((y - box.y) / box.h) * H], tall = shape === 'tall', [x0, y0] = spot(tall ? 0.085 : 0.296, tall ? 0.13 : 0.1), [x1, y1] = spot(tall ? 0.915 : 0.53, tall ? 0.36 : 0.4), x = Math.max(20, x0), y = Math.max(tall ? 84 : 66, y0), w = Math.min(W - 20, x1) - x, h = Math.max(120, y1 - y)
  Object.assign(wall.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px`, fontSize: `${clamp(Math.min(w * 0.112, h * 0.2), 20, 62)}px` }); room?.stage.room.words(x, y, w, h); wake()
}
function tell(b: number) { // what each sentence does to the room, once
  beat = b; verses.forEach((v, i) => { v.classList.toggle('on', i === Math.max(0, b)); v.inert = i !== b }); notes.forEach((n, i) => n.classList.toggle('on', i === b)); picked = null
  if (!room) return
  const want = ALBUMS[Math.max(0, b)]; if (want !== disc) { disc = want; void room.player.putOn(want) } ordered(b !== 5)
}
function frameOf(now: number) {
  if (!running) return
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now; const to = target(); p = calm ? to : near(p, to, dt, 9); if (Math.abs(p - to) < 3e-4) p = to
  const t = calm || saving ? (p > FLY * 0.4 ? 1 : 0) : clamp((p - 0.03) / (FLY - 0.12)), [b, q] = where((p - FLY) / STEP), along = (p - FLY) / STEP
  if (t < 1 || !ready) roll(t); const gone = ready ? soft((t - 0.9) / 0.1) : 0; sticky.style.setProperty('--film', String(1 - gone)); sticky.classList.toggle('inside', gone === 1)
  const up = 1 - soft((p - 0.05) / 0.36); sticky.style.setProperty('--say', String(up)); say.style.visibility = up > 0.01 ? '' : 'hidden'; sticky.style.setProperty('--rise', `${-p * 120}px`)
  if (b !== beat) tell(b)
  wait.classList.toggle('on', !ready && b > 1 && !root.classList.contains('still'))
  const on = soft((p - FLY + 0.16) / 0.26); wall.style.opacity = String(on); wall.style.visibility = on ? 'visible' : 'hidden'; dock.style.setProperty('--on', String(on)); dock.style.visibility = on > 0.01 ? 'visible' : 'hidden'; line.style.transform = `scaleX(${clamp(along / ALL)})`
  const v = verses[Math.max(0, b)], words = v.firstElementChild!.children, lit = b < 0 ? 0 : calm ? 99 : Math.ceil(soft(q / 0.42) * words.length + 0.001); list.style.transform = `translateY(${wall.clientHeight / 2 - v.offsetTop - v.offsetHeight / 2}px)`; for (let i = 0; i < words.length; i++) words[i].classList.toggle('lit', i < lit)
  if (room) {
    const s = room.stage, w = picked ?? (b === 3 ? walls[Math.min(5, Math.floor(soft((q - 0.06) / 0.86) * 5.99))] : 'cal'); if (w !== wallNow) { wallNow = w; room.set.wall = w as never; s.settle(); paints.forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.wall === w))) }
    if (b < 1) tune(b < 0 ? 0 : Math.min(2, Math.floor(q * 3)))
    s.at(b < 4 ? 7 : b === 4 ? 7 + 14.5 * soft((q - 0.05) / 0.9) : 21.5); wall.dataset.ink = s.ink; s.rest(!(here && gone > 0)) // behind the film nobody sees it
    playB.classList.toggle('halt', !room.playing); playB.setAttribute('aria-label', room.playing ? playB.dataset.pause! : playB.dataset.play!)
  }
  if (p !== to || (b >= 0 && here)) requestAnimationFrame(frameOf); else running = false
}
function wake() { if (!running && here && !document.hidden) { running = true; last = 0; requestAnimationFrame(frameOf) } }
const seek = (b: number) => scrollTo({ top: stage.offsetTop + (b < 0 ? 0 : (FLY + (FROM[clamp(b, 0, 5)] + LONG[clamp(b, 0, 5)] * 0.5) * STEP) * H), behavior: calm ? 'auto' : 'smooth' })
$<HTMLButtonElement>('[data-do=prev]').onclick = () => seek(beat - 1); $<HTMLButtonElement>('[data-do=next]').onclick = () => { if (beat >= 5) $('.allday').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); else seek(beat + 1) }
playB.onclick = () => { if (room) void room.player.order({ do: 'toggle' }) }
for (const b of paints) b.onclick = () => { picked = b.dataset.wall!; wake() }
addEventListener('scroll', wake, { passive: true }); new ResizeObserver(layout).observe(sticky); seen(stage, (v) => { here = v; room?.stage.rest(!v); wake() }, 0); document.addEventListener('visibilitychange', wake)

// ---- the door is alive before anybody scrolls
const door = $<HTMLVideoElement>('.door'); if (!calm && !saving) { door.src = `/film/door-${frame(innerWidth, innerHeight, SIZE).shape}.mp4`; door.addEventListener('playing', () => door.classList.add('on'), { once: true }); seen(door, (v) => { if (v) void door.play().catch(() => {}); else door.pause() }, 0) }

// ---- the radiola itself comes when somebody shows up
async function start() {
  void fetchFilm()
  const [{ mount }, { demoPlayer }, { createVoice }] = await Promise.all([import('../src/ui/radiola.ts'), import('../src/demo/player.ts'), import('../src/demo/voice.ts')]), voice = createVoice(), sound = $<HTMLButtonElement>('.sound'); let loud = false
  const r = await mount(live, dialled(demoPlayer(voice, { record: 1, song: 0, at: 47, playing: true })), { kind: 'page', lang: live.dataset.lang as 'pt' | 'en', start: { words: false, lamp: 'auto', wall: 'cal', tint: false }, full: async () => {}, isFull: async () => false })
  if (!r) { root.classList.add('still'); return live.remove() }
  r.stage.at(7); await r.stage.room.ready; room = r; ready = true; root.classList.add('alive'); layout(); const b = beat; beat = -2; tell(b)
  sound.onclick = async () => { loud = !loud; sound.classList.toggle('on', loud); sound.setAttribute('aria-pressed', String(loud)); sound.title = loud ? sound.dataset.off! : sound.dataset.on!; sound.setAttribute('aria-label', sound.title); await (loud ? voice.on() : voice.off()) }
}
let began = false; const go = () => { if (!began) { began = true; start().catch((e) => { root.classList.add('still'); console.warn(e) }) } }
for (const k of ['pointermove', 'pointerdown', 'keydown', 'scroll', 'touchstart'] as const) addEventListener(k, go, { once: true, passive: true })
if (scrollY > 40) go()

// ---- the shelf
const shelf = $<HTMLUListElement>('.records'), tabs = all<HTMLButtonElement>('.kinds button')
for (const b of tabs) b.addEventListener('click', () => {
  const by = b.dataset.by, n = (e: HTMLElement, k: string) => Number(e.dataset[k]); for (const t of tabs) t.setAttribute('aria-pressed', String(t === b))
  const order = all<HTMLLIElement>('li', shelf).sort((x, y) => (by === 'most' ? n(y, 'plays') - n(x, 'plays') : by === 'lost' ? n(y, 'age') - n(x, 'age') : n(x, 'age') - n(y, 'age')))
  const was = new Map(order.map((e) => [e, e.getBoundingClientRect()])); shelf.append(...order)
  if (!calm) for (const e of order) { const a = was.get(e)!, z = e.getBoundingClientRect(); e.animate([{ transform: `translate(${a.x - z.x}px, ${a.y - z.y}px)` }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(.2,.8,.2,1)' }) }
})

// ---- the change of a record, and the bar that turns solid after the story
const change = $<HTMLVideoElement>('.hand video'); if (calm) change.controls = true; else seen(change, (v) => { if (v) void change.play().catch(() => {}); else change.pause() })
const top = $('.top'), bar = () => top.classList.toggle('solid', scrollY > stage.offsetTop + stage.offsetHeight - innerHeight * 0.5); addEventListener('scroll', bar, { passive: true }); bar()
