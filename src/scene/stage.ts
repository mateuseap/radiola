// Joins the music to the room: who plays, what the arm does, which lights are on. The same for the app and for the page.
import type { Disc, Now, Player, Source, Track } from '../player/types.ts'
import { createDeck } from './deck.ts'
import { HOURS, moodAt, type RGB } from './mood.ts'
import * as paint from './paint.ts'
import { createRoom, type Scene } from './room.ts'
import { lightFor, LIMIT, shown as seen } from './tone.ts'

export const WALLS = { cal: [1.02, 0.97, 0.89], barro: [0.94, 0.6, 0.41], mata: [0.47, 0.62, 0.47], mar: [0.42, 0.62, 0.66], sol: [1, 0.74, 0.36], noite: [0.27, 0.31, 0.41] } satisfies Record<string, RGB>
export interface Settings { light: 'auto' | keyof typeof HOURS; wall: keyof typeof WALLS; lamp: 'auto' | 'on' | 'off'; tint: boolean; calm: boolean }

export const albumOf = (t: Track | null) => (t ? `${t.album || t.title}|${t.artist}` : null)
export const progressOf = (n: Now) => (n.track?.duration ? Math.min(1, positionOf(n) / n.track.duration) : n.track ? 0.35 : 0)
export const positionOf = (n: Now) => { const p = n.position + (n.playing ? (Date.now() - n.at) / 1000 : 0); return Math.max(0, n.track?.duration ? Math.min(p, n.track.duration) : p) }

const picture = (src: string) => new Promise<HTMLImageElement | null>((done) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => done(i); i.onerror = () => done(null); i.src = src })
const clock = (h: number | null) => h !== null ? `${String(Math.floor(h % 24)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}` : new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

export async function createStage(canvas: HTMLCanvasElement, settings: Settings, silence: () => string, base?: string, hero = false) {
  await document.fonts.load('600 40px "Jost Variable"').catch(() => 0)
  const room = await createRoom(canvas, base, hero)
  if (!room) return null
  const deck = createDeck(room.plan.arm.first, room.plan.arm.frames - 1), still = matchMedia('(prefers-reduced-motion: reduce)')
  const scene: Scene = { tints: { sky: [0, 0, 0], sun1: [0, 0, 0], sun2: [0, 0, 0], sun3: [0, 0, 0], lamp: [0, 0, 0], dial: [1, 0.55, 0.22] }, wall: [...WALLS[settings.wall]], exposure: 1.3, power: 0, turn: 0.6, spin: 0, lift: 1, pose: 0, drop: 0, away: 0, ink: [0, 0], wear: 0, full: 0, steam: 0, time: 0 }
  let now: Now | null = null, sources: Source[] = [], held: number | null = null, palette = paint.palette(null), shown: string | null = null, loading: string | null = null, running = false, asleep = false, quiet = false, before = 0, needle = 0.5, tuned = false, walling = false, alive = false, shelved = false, shelves = 0, drawn = '', dust = 0, hour: number | null = null
  const colours = new Map<string, paint.Palette>(), wears = new Map<string, number>(), ready = new Map<string, { cover: HTMLCanvasElement; label: HTMLCanvasElement; palette: paint.Palette }>(), heard = new Set<(p: paint.Palette) => void>()
  const calm = () => settings.calm || still.matches

  // ---- a new record
  async function prepare(t: Track, key: string) {
    const id = key + '|' + (t.cover ?? '')
    if (loading === id) return
    loading = id
    if (!t.cover) await new Promise((f) => setTimeout(f, 900)) // the picture often comes a moment after the name
    const pic = t.cover ? await picture(t.cover) : null
    if (loading !== id) return
    const face = pic ? paint.cover(pic) : paint.plain(t), p = paint.palette(face)
    ready.clear(); ready.set(key, { cover: face, label: paint.label(face, t, p), palette: p })
    if (shown === key) put(key) // the picture came after the song
    wake()
  }
  function put(key: string | null) {
    const r = key ? ready.get(key) : null
    if (key && !r) return // it goes up when it is ready
    const same = shown === key // the picture of this same record came late: it is not another record
    shown = key
    const face = r?.cover ?? paint.cover(null)
    palette = r?.palette ?? paint.palette(face); room!.paint('label', r?.label ?? paint.label(face, null, palette)); scene.wear = key ? Math.min(1, (wears.get(key) ?? 0) / 80) : 0
    if (calm() || !alive || same || document.hidden) { room!.paint('cover', face); scene.drop = 0 } else { room!.paint('next', face); scene.drop = 1; fall = 0 }
    light(); for (const f of heard) f(palette)
  }
  let fall = 0, pending: string | null = null
  const born = performance.now()
  let lastKey: string | null = null, lost = 0
  void room.ready.then(() => { alive = true })
  deck.onChange((album) => { pending = album })

  // ---- the lights
  function light() {
    const d = new Date(), m = moodAt(hour ?? (settings.light === 'auto' ? d.getHours() + d.getMinutes() / 60 : HOURS[settings.light])), lamp = settings.lamp === 'auto' ? m.lamp : settings.lamp === 'on' ? Math.max(0.8, m.lamp) : 0
    const warm: RGB = [1, 0.56, 0.25], t = settings.tint && now?.track ? 0.2 : 0, c = warm.map((v, i) => v * (1 - t) + palette.glow[i] * t * (0.55 + v * 0.45)) as RGB, k = 1 / Math.max(0.5, c[0] * 0.35 + c[1] * 0.6 + c[2] * 0.05)
    // What is written on the wall is light or dark, whichever this wall takes better, and the wall behind it gives the rest.
    queueMicrotask(read)
    Object.assign(scene.tints, { sky: m.sky, sun1: m.sun1, sun2: m.sun2, sun3: m.sun3, lamp: c.map((v) => v * lamp * k * 0.62) })
    scene.exposure = 2.75 + 0.35 * (1 - Math.min(1, (m.sky[1] + m.sun1[1] * 0.3 + m.sun2[1] * 0.3 + m.sun3[1] * 0.3) / 0.75)); wake()
  }
  let ink: 'dark' | 'light' = 'dark', inkTo: [number, number] = [0, 0]
  // From one ink to the other the wall passes by no limit at all, quickly, together with the letters.
  function wash(dt: number) { const m = (a: number, b: number, free: number) => { const x = a || free, y = b || free, n = y + (x - y) * Math.exp(-dt * 16); return Math.abs(n - y) < 0.002 ? b : n }, was = scene.ink; if (was[0] === inkTo[0] && was[1] === inkTo[1]) return false; scene.ink = [m(was[0], inkTo[0], 0.9), m(was[1], inkTo[1], 0)]; return true }
  function read() {
    const c = room!.camera
    if (!c) return
    let l = 0
    for (const n of ['sky', 'sun1', 'sun2', 'sun3', 'lamp'] as const) c.words[n].forEach((v, i) => { l += v * scene.tints[n][i] * scene.wall[i] * [0.2126, 0.7152, 0.0722][i] })
    // At night the lamp lights only a part of the wall: a shadow is natural there, a bright patch is not.
    const y = seen(l, scene.exposure), night = scene.tints.sky[1] < 0.3, edge = night ? 9 : 0.24; ink = y > edge + (ink === 'dark' ? -0.015 : 0.015) ? 'dark' : 'light'
    const k = ink === 'light' ? lightFor(LIMIT.light, scene.exposure) : 0, d = ink === 'dark' ? lightFor(LIMIT.dark, scene.exposure) : 0
    inkTo = [k, d]; if (!alive || calm()) scene.ink = [k, d]
    wake()
  }
  function radio(dt: number) {
    const i = sources.findIndex((s) => s.id === now?.source?.id), to = i < 0 ? 0.06 : paint.places(sources.length)[i], far = to - needle
    needle = Math.abs(far) < 0.0008 || calm() || !now || !tuned ? to : needle + far * (1 - Math.exp(-dt * 7))
    if (now) tuned = true
    const text = clock(hour), key = needle.toFixed(4) + text + silence() + sources.map((s) => s.name + s.playing).join()
    if (key !== drawn) { drawn = key; room!.paint('dial', paint.dial(sources, needle, text, silence())) }
    const on = now?.track ? (now.playing ? 1 : 0.62) : 0.3, step = on - scene.power
    if (!alive) { scene.power = on; room!.touch() }
    if (Math.abs(step) > 0.002) { scene.power += step * (1 - Math.exp(-dt * 4)); room!.touch() } else scene.power = on
    return needle !== to || scene.power !== on
  }

  // ---- time. When nothing moves, nothing is drawn.
  function tick(t: number, by = 0) { // by: a step of its own, for who films it
    if (!running && !by) return
    if (!by && quiet && before && t - before < 30) return void requestAnimationFrame(tick) // only the record turns: 30 pictures a second are enough, and the computer rests
    const dt = by || Math.min(0.05, before ? (t - before) / 1000 : 0.016)
    if (before && !by && (scene.drop > 0 || scene.away > 0 || walling)) room!.pace(t - before)
    before = t; scene.time += dt
    const heard_ = albumOf(now?.track ?? null); if (heard_) { lastKey = heard_; lost = t }
    const hush = !heard_ && !!lastKey && t - lost < 1400, key = heard_ ?? (hush ? lastKey : null) // players go silent for a moment between two songs: the record stays
    const want = { album: key, playing: !!now?.playing || hush, progress: held ?? (now ? progressOf(now) : 0), ready: !key || ready.has(key), wait: scene.drop > 0 || pending !== null }
    // The room opens as it is: the record already on, in its place. What moves is only what changes after that.
    const set_ = !key || ready.has(key), hold = !alive && t - born < 4000 && !(now && set_ && shelved)
    if (calm() || !alive) { if (set_) deck.place(want) } else deck.step(dt, want)
    const s = deck.state
    if (pending !== null || (pending === null && s.album === null && shown !== null)) { if (!s.album || ready.has(s.album)) { if (shown !== s.album) put(s.album); pending = null } }
    if (scene.drop > 0) { fall += dt; const k = Math.min(1, fall / 0.62); scene.drop = k < 0.72 ? 1 - (k / 0.72) ** 2 : 0.035 * Math.sin(((k - 0.72) / 0.28) * Math.PI); if (k >= 1) { scene.drop = 0; room!.land() } else if (scene.drop <= 0) scene.drop = 0.0001 }
    scene.turn = s.turn; scene.spin = calm() ? 0 : s.spin; scene.lift = s.lift; scene.pose = s.arm; scene.away = s.away
    dust += ((now?.playing && !calm() ? 0.16 : 0) - dust) * (1 - Math.exp(-dt * 1.5)); if (dust < 0.004) dust = 0
    scene.steam = dust
    const paintTo = WALLS[settings.wall], gap = Math.max(...paintTo.map((v, i) => Math.abs(v - scene.wall[i])))
    walling = gap > 0.004 && alive && !calm(); scene.wall = walling ? scene.wall.map((v, i) => v + (paintTo[i] - v) * (1 - Math.exp(-dt * 4.5))) as RGB : [...paintTo]
    if (walling) read()
    const washing = wash(dt), dialling = radio(dt), deckMoves = !s.still || held !== null, lights = room!.draw(dt, scene, { deck: deckMoves, all: scene.drop > 0 || s.away > 0 || walling || gap > 0 || washing, leaves: !calm() && !!now?.playing }, hold)
    quiet = !dialling && !lights && scene.drop === 0 && held === null && s.speed === 0 && (s.spin === 1 || s.spin === 0) && (s.lift === 0 || s.lift === 1) && s.away === 0 && !walling && !washing
    if (by) return
    if (hush || walling || washing || dialling || deckMoves || lights || scene.drop > 0 || dust > 0 || pending !== null) requestAnimationFrame(tick); else running = false
  }
  function wake() { if (!running && !asleep && !document.hidden) { running = true; before = before ? performance.now() : 0; requestAnimationFrame(tick) } }
  document.addEventListener('visibilitychange', () => { if (document.hidden) running = false; else wake() })
  new ResizeObserver(() => { room.resize(); wake() }).observe(canvas)
  setInterval(() => { if (!document.hidden) light() }, 30_000)
  still.addEventListener('change', wake)
  room.paint('cover', paint.cover(null)); room.paint('label', paint.label(null, null, palette)); room.resize(); light()

  return {
    room, deck,
    get palette() { return palette },
    get tints() { return scene.tints },
    get exposure() { return scene.exposure },
    get ink() { read(); return ink },
    get shown() { return shown },
    lampOn: () => scene.tints.lamp[0] > 0.05,
    onPalette(f: (p: paint.Palette) => void) { heard.add(f) },
    hear(n: Now, s: Source[]) {
      now = n; sources = s
      const key = albumOf(n.track)
      if (n.track && key) void prepare(n.track, key)
      light()
    },
    shelf(discs: Disc[]) { // the colour of each back comes from its cover
      const edges = room.plan.spines, mine = [...discs].sort((a, b) => a.first - b.first).slice(-(edges.length - 1)); wears.clear(); for (const d of discs) wears.set(`${d.album}|${d.artist}`, d.plays)
      const turn = ++shelves
      void (async () => { // one by one, so the page never stops
        const all: Parameters<typeof paint.backs>[0] = []
        for (const disc of mine) {
          const id = disc.id + disc.cover, face = colours.has(id) ? null : disc.cover ? await picture(disc.cover) : paint.plain({ ...disc, title: disc.album, duration: 0 })
          if (!colours.has(id)) { colours.set(id, paint.palette(face)); await new Promise((f) => setTimeout(f, 8)) }
          all.push({ disc, colours: colours.get(id)! })
        }
        if (turn !== shelves) return
        room.paint('back', paint.backs(all, edges)); scene.full = mine.length >= edges.length - 1 ? 1 : edges[mine.length]; shelved = true; wake()
      })()
    },
    hold(p: number | null) { held = p; wake() },
    settle() { light(); room.touch(); wake() },
    at(h: number | null) { if (h !== hour) { hour = h; light() } },
    advance(dt: number) { running = false; tick(performance.now(), dt) },
    rest(on: boolean) { asleep = on; if (on) running = false; else wake() }, // out of sight, nothing is drawn
    wake,
  }
}
export type Stage = NonNullable<Awaited<ReturnType<typeof createStage>>>
export type { Player }
