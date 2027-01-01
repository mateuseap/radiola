import type { Disc, Line, Now, Player, Source, Track } from '../player/types.ts'
import { HOURS } from '../scene/mood.ts'
import { places } from '../scene/paint.ts'
import { createStage, positionOf, progressOf, WALLS, type Settings } from '../scene/stage.ts'
import { h, store } from './dom.ts'
import { icons } from './icons.ts'
import { clock, firstLang, locale, long, texts, type Lang } from './text.ts'
import './style.css'

export interface Home {
  kind: 'app' | 'page'
  lang?: Lang
  base?: string
  light?: Settings['light']
  hero?: boolean // the camera of the page, with a wall for its words
  start?: Partial<Settings>
  full(on: boolean): Promise<void> // takes the whole screen
  isFull(): Promise<boolean>
  top?(on: boolean): Promise<void>
  version?: string
  fresh?(): Promise<{ version: string; url: string } | null>
  link?(url: string): void
}
interface Chosen extends Settings { lang: Lang; words: boolean; top: boolean }
const DAY = 86_400_000

export async function mount(host: HTMLElement, player: Player, home: Home) {
  const app = home.kind === 'app', saved = store.get<Partial<Chosen>>(home.kind, {})
  const set: Chosen = { light: home.light ?? 'auto', wall: 'cal', lamp: 'auto', tint: true, calm: false, ...home.start, lang: home.lang ?? firstLang(), words: true, top: false, ...saved, ...(home.lang ? { lang: home.lang } : {}) }
  let t = texts[set.lang], now: Now | null = null, sources: Source[] = [], discs: Disc[] = [], lines: Line[] = [], line = -2, awake = 0, sought: number | null = null, closeOpen: (() => void) | null = null, lastVolume = 0.6
  const keep = () => store.set(home.kind, set)

  // ---- the pieces
  const canvas = h('canvas', { 'aria-hidden': 'true' }), tip = h('p', { class: 'tip', 'aria-hidden': 'true' }), said = h('p', { class: 'sr', role: 'status' })
  const title = h('h2', { class: 'title' }), by = h('p', { class: 'by' }), verse = h('ol', { class: 'verse' }), wordsBox = h('section', { class: 'words' }, h('div', { class: 'song' }, title, by), h('div', { class: 'lines' }, verse))
  const button = (icon: keyof typeof icons, act: () => void, cls = '') => h('button', { type: 'button', class: 'b ' + cls, html: icons[icon], onclick: act })
  const name = (b: HTMLElement, text: string, key = '') => { if (b.getAttribute('aria-label') !== text) { b.setAttribute('aria-label', text); b.title = key ? `${text} (${key})` : text } }
  const range = (cls: string, max: number, input: (v: number) => void, done: (v: number) => void) => { const r = h('input', { type: 'range', class: cls, min: 0, max, step: 'any', value: 0 }); r.addEventListener('input', () => { fill(r); input(+r.value) }); r.addEventListener('change', () => done(+r.value)); return r }
  const fill = (r: HTMLInputElement) => r.style.setProperty('--p', `${(+r.value / +r.max) * 100}%`)
  const order = (o: Parameters<Player['order']>[0]) => void player.order(o).catch(() => {})
  const toggle = button('play', () => order({ do: 'toggle' }), 'big'), prev = button('previous', () => order({ do: 'previous' })), next = button('next', () => order({ do: 'next' }))
  const shuffle = button('shuffle', () => order({ do: 'shuffle', to: !now?.shuffle }), 'small'), repeat = button('repeat', () => order({ do: 'repeat', to: now?.repeat === 'off' ? 'all' : now?.repeat === 'all' ? 'one' : 'off' }), 'small')
  const seek = range('seek', 1, (v) => { sought = v; stage?.hold(v); tickText() }, (v) => seekTo(v)), past = h('span', { class: 'time' }), total = h('span', { class: 'time' })
  const mute = button('volume', () => order({ do: 'volume', to: now?.volume ? ((lastVolume = now.volume), 0) : lastVolume })), loud = range('loud', 1, (v) => order({ do: 'volume', to: v }), () => {})
  const wordsB = button('words', () => { set.words = !set.words; keep(); paintWords(); dress() }), shelfB = button('shelf', () => openShelf()), roomB = button('room', () => openRoom()), fullB = button('full', () => void goFull())
  const bar = h('div', { class: 'bar' }, h('div', { class: 'keys' }, shuffle, prev, toggle, next, repeat), h('div', { class: 'line' }, past, seek, total), h('div', { class: 'more' }, h('div', { class: 'vol' }, mute, loud), wordsB, shelfB, roomB, fullB))
  const panel = h('div', { class: 'panel', hidden: true })
  host.classList.add('radiola'); host.dataset.home = home.kind; host.append(canvas, wordsBox, tip, bar, panel, said)

  const stage = await createStage(canvas, set, () => t.idle, home.base, home.hero)
  if (!stage) { host.classList.add('flat'); title.textContent = t.noGl; return null }
  const { room } = stage

  // ---- where things are in this window
  function layout() {
    const c = room.camera, wide = room.shape !== 'tall', W = host.clientWidth, H = host.clientHeight
    if (!c) return
    const [x0, y0] = room.spot(wide ? [0.296, 0.1] : [0.075, 0.09]), [x1, y1] = room.spot(wide ? [0.524, 0.408] : [0.925, 0.372]), left = Math.max(20, x0), top = Math.max(wide ? 20 : 28, y0)
    Object.assign(wordsBox.style, { left: `${left}px`, top: `${top}px`, width: `${Math.min(W - 20, x1) - left}px`, height: `${Math.max(60, y1 - top)}px` })
    host.classList.toggle('tall', !wide); host.classList.toggle('small', W < 740); host.classList.toggle('mid', W < 1000); host.classList.toggle('short', H < 520); move(true); ink()
  }
  // Ink that reads on the wall as it is lit now.
  function ink() {
    const c = room.camera
    if (!c) return
    const wall = WALLS[set.wall]; let l = 0
    for (const n of ['sky', 'sun1', 'sun2', 'sun3', 'lamp'] as const) c.words[n].forEach((v, i) => { l += v * stage!.tints[n][i] * wall[i] * [0.21, 0.72, 0.07][i] })
    host.dataset.ink = l * stage!.exposure > 0.17 ? 'dark' : 'light'
  }

  // ---- what is playing
  const playing = () => !!now?.playing
  function dress() {
    const n = now, tr = n?.track ?? null
    title.textContent = tr?.title ?? (app ? t.idle : t.idle); by.textContent = tr ? [tr.artist, tr.album].filter(Boolean).join(' · ') : app ? t.idleHint : t.idleDemo
    title.classList.toggle('lengthy', (tr?.title.length ?? 0) > 26)
    toggle.innerHTML = playing() ? icons.pause : icons.play; name(toggle, playing() ? t.pause : t.play, set.lang === 'pt' ? 'espaço' : 'space'); name(prev, t.previous); name(next, t.next); name(shuffle, t.shuffle); name(repeat, n?.repeat === 'one' ? t.repeatOne : t.repeat)
    name(mute, t.volume); name(wordsB, t.words, 'L'); name(shelfB, t.shelf, 'E'); name(roomB, t.room, 'S'); seek.setAttribute('aria-label', t.position); loud.setAttribute('aria-label', t.volume)
    toggle.disabled = !n?.can.toggle; prev.disabled = !n?.can.previous; next.disabled = !n?.can.next; seek.disabled = !n?.can.seek || !tr?.duration
    shuffle.hidden = n?.shuffle == null; repeat.hidden = n?.repeat == null; shuffle.setAttribute('aria-pressed', String(!!n?.shuffle)); repeat.setAttribute('aria-pressed', String(!!n?.repeat && n.repeat !== 'off')); repeat.classList.toggle('one', n?.repeat === 'one')
    wordsB.setAttribute('aria-pressed', String(set.words)); const v = n?.volume; (mute.parentElement as HTMLElement).hidden = v == null; if (v != null) { mute.innerHTML = v ? icons.volume : icons.mute; if (document.activeElement !== loud || !loud.matches(':active')) { loud.value = String(v); fill(loud) } }
    host.classList.toggle('silent', !tr); host.classList.toggle('playing', playing())
  }
  function tickText() {
    const d = now?.track?.duration ?? 0, p = sought !== null ? sought * d : now ? positionOf(now) : 0
    past.textContent = now?.track ? clock(p) : ''; total.textContent = d ? clock(d) : ''
    if (sought === null) { seek.value = String(d ? Math.min(1, p / d) : 0); fill(seek) }
    seek.setAttribute('aria-valuetext', `${clock(p)} / ${clock(d)}`)
    if (lines.length) { let i = -1; while (i + 1 < lines.length && lines[i + 1].at <= p + 0.25) i++; if (i !== line) { line = i; move() } }
  }
  const seekTo = (v: number) => { const d = now?.track?.duration ?? 0; if (d && now) { now = { ...now, position: v * d, at: Date.now() }; order({ do: 'seek', to: v * d }) } sought = null; stage.hold(null); tickText() }

  // ---- the lyrics, on the wall
  let asked = ''
  async function fetchWords(tr: Track | null) {
    const id = tr && set.words ? tr.id : ''
    if (id === asked) return
    asked = id; lines = []; line = -2; paintWords()
    if (!tr || !id) return
    const got = await player.lyrics(tr).catch(() => null)
    if (asked === id && got?.synced) { lines = got.lines; paintWords(); tickText() }
  }
  function paintWords() {
    if (set.words && now?.track && asked !== now.track.id) return void fetchWords(now.track)
    const on = set.words && lines.some((l) => l.text)
    host.classList.toggle('sung', on); line = -2
    verse.replaceChildren(...(on ? lines.map((l) => h('li', {}, l.text ? h('button', { type: 'button', tabindex: '-1', onclick: () => seekTo(l.at / (now?.track?.duration || 1)) }, l.text) : h('span', { class: 'rest' }, '· · ·'))) : []))
  }
  function move(now_ = false) {
    const all = verse.children, i = Math.max(0, line), li = all[i] as HTMLElement | undefined
    if (!li) return
    for (const [k, e] of [...all].entries()) e.className = k === line ? 'on' : k < line ? 'gone' : ''
    verse.style.transition = now_ ? 'none' : ''; verse.style.transform = `translateY(${-(li.offsetTop + li.offsetHeight / 2)}px)`
  }

  // ---- the room answers to the hand
  type Spot = { id: string; tip: string; act?: () => void; drag?: boolean }
  function spotAt(x: number, y: number): Spot | null {
    const c = room.camera, [u, v] = room.under('disc', x, y), r = Math.hypot(u - 0.5, v - 0.5) * 2
    if (!c) return null
    if (r < 1.02) return { id: 'disc', tip: now?.track ? `${playing() ? t.pause : t.play}. ${now.can.seek && now.track.duration ? t.drag : ''}` : t.play, act: () => order({ do: 'toggle' }), drag: !!now?.can.seek && !!now.track?.duration }
    const [a, b] = room.under('dial', x, y)
    if (a > -0.02 && a < 1.02 && b > -0.08 && b < 1.08 && sources.length > 1) { const at = places(sources.length), i = at.reduce((m, p, k) => (Math.abs(p - a) < Math.abs(at[m] - a) ? k : m), 0), s = sources[i]; return { id: 'dial' + s.id, tip: t.listenTo(s.name), act: () => void player.choose(s.id) } }
    const B = c.boxBox, [px, py] = [room.box.x + (x / canvas.clientWidth) * room.box.w, room.box.y + (y / canvas.clientHeight) * room.box.h], k = room.shape === 'tall' ? [0.13, 0.1] : [0.068, 0.15]
    if (px > B[0] && px < B[0] + B[2] && py > B[1] && py < B[1] + B[3]) return { id: 'shelf', tip: t.openShelf, act: openShelf }
    if (Math.abs(px - c.lamp[0]) < k[0] && Math.abs(py - c.lamp[1]) < k[1]) { const on = stage!.lampOn(); return { id: 'lamp', tip: on ? t.lampOff : t.lampOn, act: () => { set.lamp = on ? 'off' : 'on'; keep(); stage!.settle() } } }
    for (const [i, g] of c.knobs.entries()) { const [x0, y0] = room.at(g, 0, 0), [x1, y1] = room.at(g, 1, 1); if (x > x0 && x < x1 && y > y0 && y < y1) return i ? (sources.length > 1 ? { id: 'tune', tip: t.tune, act: tune } : null) : now?.volume != null ? { id: 'vol', tip: `${t.volume} ${Math.round(now.volume * 100)}%`, act: () => mute.click() } : null }
    return null
  }
  const tune = () => { const i = sources.findIndex((s) => s.id === now?.source?.id); void player.choose(sources[(i + 1) % sources.length]?.id ?? null) }
  const local = (e: PointerEvent | WheelEvent) => { const b = host.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] as const }
  let down: { x: number; y: number; spot: Spot | null; moved: boolean } | null = null
  const grooves = (x: number, y: number) => { const [u, v] = room.under('disc', x, y), r = Math.hypot(u - 0.5, v - 0.5) * 2; return Math.min(1, Math.max(0, (0.971 - r) / 0.563)) }
  function hint(x: number, y: number, s: Spot | null) { canvas.style.cursor = s ? 'pointer' : ''; tip.textContent = s?.tip ?? ''; tip.classList.toggle('on', !!s && !down?.moved); if (s) { tip.style.left = `${Math.min(host.clientWidth - 130, Math.max(130, x))}px`; tip.style.top = `${Math.max(46, y)}px` } }
  canvas.addEventListener('pointermove', (e) => { const [x, y] = local(e)
    if (down) { if (!down.moved && Math.hypot(x - down.x, y - down.y) > 7) down.moved = true; if (down.moved && down.spot?.drag) { sought = grooves(x, y); seek.value = String(sought); fill(seek); stage.hold(sought); tickText() } }
    if (e.pointerType === 'mouse') hint(x, y, spotAt(x, y)) })
  canvas.addEventListener('pointerdown', (e) => { if (e.button) return; const [x, y] = local(e), spot = spotAt(x, y); down = { x, y, spot, moved: false }; if (spot?.drag) canvas.setPointerCapture(e.pointerId) })
  canvas.addEventListener('pointerup', () => { const d = down; down = null; if (!d) return; if (d.moved && d.spot?.drag && sought !== null) seekTo(sought); else if (!d.moved) d.spot?.act?.() })
  canvas.addEventListener('pointercancel', () => { down = null; if (sought !== null) { sought = null; stage.hold(null) } })
  canvas.addEventListener('pointerleave', () => hint(0, 0, null))
  const louder = (d: number) => { if (now?.volume != null) { now.volume = Math.min(1, Math.max(0, now.volume + d)); order({ do: 'volume', to: now.volume }); dress() } }
  if (app) host.addEventListener('wheel', (e) => { if (!closeOpen && !(e.target as Element).closest('.panel')) { louder(e.deltaY < 0 ? 0.04 : -0.04); wake() } }, { passive: true })
  const wake = () => { host.classList.add('awake'); clearTimeout(awake); awake = window.setTimeout(() => { if (bar.matches(':hover') || bar.querySelector(':focus-visible') || closeOpen) wake(); else { host.classList.remove('awake'); hint(0, 0, null) } }, 2800) }
  for (const k of ['pointermove', 'pointerdown', 'focusin'] as const) host.addEventListener(k, wake)
  ;(app ? window : host).addEventListener('keydown', (ev) => {
    const e = ev as KeyboardEvent, on = e.target as HTMLElement, typing = on.matches('input:not([type=range]), select, textarea')
    if (e.key === 'Escape' && closeOpen) { e.preventDefault(); return closeOpen() }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return
    const d = now?.track?.duration ?? 0, step = (s: number) => d && now && seekTo(Math.min(1, Math.max(0, (positionOf(now) + s) / d))), k = e.key.toLowerCase(), slide = on.matches('input[type=range]')
    const act: Record<string, () => unknown> = { e: () => (closeOpen ? closeOpen() : openShelf()), s: () => (closeOpen ? closeOpen() : openRoom()), l: () => wordsB.click(), f: () => void goFull() }
    if (!closeOpen) Object.assign(act, { arrowup: () => louder(0.05), arrowdown: () => louder(-0.05), arrowleft: () => (e.shiftKey ? order({ do: 'previous' }) : step(-10)), arrowright: () => (e.shiftKey ? order({ do: 'next' }) : step(10)) }, on.matches('button, a') ? {} : { ' ': () => order({ do: 'toggle' }) })
    if (act[k] && !(slide && k.startsWith('arrow'))) { e.preventDefault(); act[k](); wake() }
  })
  async function goFull() { await home.full(!(await home.isFull())); void dressFull() }
  async function dressFull() { const f = await home.isFull(); fullB.innerHTML = f ? icons.leave : icons.full; name(fullB, f ? t.leave : t.full, 'F') }
  document.addEventListener('fullscreenchange', () => void dressFull())

  // ---- windows: whole from the first frame, gone at once
  function open(cls: string, label: string, ...kids: Node[]) {
    closeOpen?.()
    const back = document.activeElement as HTMLElement | null, rest = [wordsBox, bar, canvas], shut = button('close', () => closeOpen?.(), 'shut'); name(shut, t.close, 'Esc')
    const sheet = h('div', { class: 'sheet ' + cls, role: 'dialog', 'aria-modal': 'true', 'aria-label': label, tabindex: '-1' }, shut, ...kids)
    panel.replaceChildren(sheet); panel.hidden = false; panel.onclick = (e) => { if (e.target === panel) closeOpen?.() }; for (const r of rest) r.inert = true
    host.classList.add('opened'); sheet.focus({ preventScroll: true }); hint(0, 0, null)
    closeOpen = () => { closeOpen = null; panel.hidden = true; panel.replaceChildren(); for (const r of rest) r.inert = false; host.classList.remove('opened'); back?.focus?.({ preventScroll: true }); wake() }
    return sheet
  }

  // ---- the shelf
  const day = (ms: number) => new Date(ms).toLocaleDateString(locale[set.lang], { day: 'numeric', month: 'long', year: 'numeric' }), age = (ms: number) => (Date.now() - ms) / DAY
  const wear = (d: Disc) => Math.min(0.9, d.plays / 70)
  const face = (d: Disc, cls = '') => h('span', { class: 'face ' + cls, style: `--wear:${wear(d)}` }, h('span', { class: 'lp' }, d.cover ? h('img', { src: d.cover, alt: '', loading: 'lazy' }) : ''), d.cover ? h('img', { class: 'cover', src: d.cover, alt: '', loading: 'lazy' }) : h('span', { class: 'cover blank' }, d.album))
  type View = 'recent' | 'month' | 'most' | 'lost'
  let view: View = 'recent'
  function openShelf() {
    const body = h('div', { class: 'in' }), sheet = open('shelf', t.shelf, body)
    void loadDiscs().then(() => list())
    function list(find = '') {
      const sum = discs.reduce((a, d) => a + d.seconds, 0)
      const views: Record<View, [Disc[], (d: Disc) => string, string]> = {
        recent: [[...discs].sort((a, b) => b.last - a.last), (d) => t.ago(age(d.last)), ''], month: [discs.filter((d) => d.month > 0).sort((a, b) => b.month - a.month), (d) => long(d.month), t.monthEmpty],
        most: [[...discs].sort((a, b) => b.plays - a.plays), (d) => String(d.plays), ''], lost: [discs.filter((d) => age(d.last) > 60).sort((a, b) => a.last - b.last), (d) => t.ago(age(d.last)), t.lostEmpty],
      }
      if (!discs.length) return body.replaceChildren(h('div', { class: 'none' }, h('h2', {}, t.empty), h('p', {}, t.emptyHint)))
      const grid = h('div', { class: 'grid' }), show = (q: string) => {
        const [all, note, none] = views[view], k = q.trim().toLowerCase(), some = k ? discs.filter((d) => `${d.album} ${d.artist}`.toLowerCase().includes(k)) : all
        grid.replaceChildren(...(some.length ? some.map((d) => h('button', { type: 'button', class: 'disc', 'data-id': d.id, onclick: () => detail(d) }, face(d), h('span', { class: 'n' }, d.album), h('span', { class: 'a' }, d.artist), h('span', { class: 'm' }, note(d)))) : [h('p', { class: 'nothing' }, k ? t.nothing : none)]))
      }
      const tabs = h('div', { class: 'tabs', role: 'group', 'aria-label': t.shelf }, ...(['recent', 'month', 'most', 'lost'] as View[]).map((v) => h('button', { type: 'button', 'aria-pressed': String(v === view), onclick: (e: Event) => { view = v; for (const b of tabs.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); field.value = ''; show('') } }, t[v])))
      const field = h('input', { type: 'search', placeholder: t.search, 'aria-label': t.search, value: find, oninput: () => show(field.value) })
      body.replaceChildren(h('header', {}, h('div', {}, h('h2', {}, t.shelf), h('p', {}, `${t.discs(discs.length)}, ${t.heard(long(sum))}`)), h('label', { class: 'find' }, h('span', { html: icons.search }), field)), tabs, grid); show(find)
    }
    function detail(d: Disc) {
      const y = sheet.scrollTop, on = now?.track && now.track.album === d.album && now.track.artist === d.artist && playing(), back = button('back', () => { list(); sheet.scrollTop = y; body.querySelector<HTMLElement>(`[data-id="${CSS.escape(d.id)}"]`)?.focus({ preventScroll: true }) }, 'return'); name(back, t.shelf)
      const fact = (a: string, b: string) => h('div', {}, h('dt', {}, a), h('dd', {}, b)), why = h('p', { class: 'why', role: 'status' }); let sure = false
      const play = h('button', { type: 'button', class: 'act', onclick: async () => { if (await player.putOn(d.id).catch(() => false)) closeOpen?.(); else why.textContent = t.cant } }, t.again)
      const off = h('button', { type: 'button', class: 'quiet', onclick: async () => { if (!sure) { sure = true; off.textContent = t.forgetSure; return } await player.forget(d.id); await loadDiscs(); list() } }, t.forget)
      body.replaceChildren(back, h('article', { class: 'one' }, face(d, on ? 'out turning' : 'out'), h('div', { class: 'about' }, h('h2', {}, d.album), h('p', { class: 'a' }, d.artist), h('dl', {}, fact(t.first, day(d.first)), fact(t.last, t.ago(age(d.last))), fact(t.times, String(d.plays)), fact(t.time, long(d.seconds))), h('div', { class: 'do' }, d.url ? play : '', app ? off : ''), why))); sheet.scrollTop = 0; back.focus({ preventScroll: true })
    }
  }
  async function loadDiscs() { discs = await player.discs().catch(() => discs); stage!.shelf(discs) }

  // ---- the room
  function openRoom() {
    const change = () => { keep(); stage!.settle(); ink() }
    const choice = <K extends 'light' | 'lamp' | 'lang'>(label: string, key: K, all: [Chosen[K], string][], then = change) => h('fieldset', {}, h('legend', {}, label), h('div', { class: 'pick' }, ...all.map(([v, text]) => h('label', {}, h('input', { type: 'radio', name: key, checked: set[key] === v, onchange: () => { set[key] = v; then() } }), h('span', {}, text)))))
    const flip = (label: string, key: 'tint' | 'calm' | 'words' | 'top', then = change, note = '') => h('label', { class: 'flip' }, h('span', {}, label, note ? h('small', {}, note) : ''), h('input', { type: 'checkbox', role: 'switch', checked: set[key], onchange: (e: Event) => { set[key] = (e.target as HTMLInputElement).checked; then() } }))
    const walls = h('fieldset', {}, h('legend', {}, t.wall), h('div', { class: 'walls' }, ...(Object.keys(WALLS) as (keyof typeof WALLS)[]).map((w) => h('label', { title: t.walls[w] }, h('input', { type: 'radio', name: 'wall', checked: set.wall === w, onchange: () => { set.wall = w; change() } }), h('i', { style: `--c:rgb(${WALLS[w].map((v) => Math.round(Math.min(1, v * 0.86) ** (1 / 2.2) * 245)).join(' ')})` }), h('span', {}, t.walls[w])))))
    const link = (text: string, url: string) => h('a', { href: url, target: '_blank', rel: 'noopener', onclick: (e: Event) => { if (home.link) { e.preventDefault(); home.link(url) } } }, text), foot = h('footer', {}, link(t.code, 'https://github.com/mateuseap/radiola'))
    if (home.version) { foot.prepend(h('span', {}, t.version(home.version))); void home.fresh?.().then((f) => { if (f) foot.prepend(h('p', { class: 'fresh' }, link(t.fresh(f.version), f.url))) }).catch(() => {}) }
    const pickPlayer = () => h('fieldset', {}, h('legend', {}, t.player), h('div', { class: 'pick' }, ...[[null, t.whoever] as const, ...sources.map((s) => [s.id, s.name] as const)].map(([id, text]) => h('label', {}, h('input', { type: 'radio', name: 'player', checked: id === null, onchange: () => void player.choose(id) }), h('span', {}, text)))))
    open('room', t.room, h('div', { class: 'in' }, h('h2', {}, t.room),
      choice(t.light, 'light', [['auto', t.auto], ...(Object.keys(HOURS) as (keyof typeof HOURS)[]).map((k): [Settings['light'], string] => [k, t[k]])]), walls, choice(t.lamp, 'lamp', [['auto', t.lampAuto], ['on', t.on], ['off', t.off]]), flip(t.tint, 'tint'),
      app && sources.length > 1 ? pickPlayer() : '' as never, flip(t.showWords, 'words', () => { keep(); paintWords(); dress() }, app ? t.wordsHint : ''),
      ...(home.top ? [flip(t.top, 'top', () => { keep(); void home.top!(set.top) })] : []), flip(t.calm, 'calm'),
      ...(home.lang ? [] : [choice(t.language, 'lang', [['pt', 'Português'], ['en', 'English']], () => { keep(); t = texts[set.lang]; document.documentElement.lang = locale[set.lang]; dress(); paintWords(); stage!.wake(); openRoom() })]),
      h('details', {}, h('summary', {}, t.keys), h('dl', { class: 'keylist' }, ...t.keyList.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))))), app ? h('p', { class: 'note' }, t.local) : '' as never, foot))
  }

  // ---- everything starts
  new ResizeObserver(layout).observe(host)
  let song = '', shelfAt = 0
  player.watch((n, all) => {
    now = n; sources = all; stage.hear(n, all); dress(); tickText()
    const id = n.track?.id ?? ''
    if (id !== song) { song = id; if (n.track) said.textContent = `${n.track.title}, ${n.track.artist}`; void fetchWords(n.track); shelfAt = Date.now() + 34_000 }
  })
  setInterval(() => { if (document.hidden) return; if (playing()) tickText(); if (playing() && shelfAt && Date.now() > shelfAt) { shelfAt = Date.now() + 60_000; void loadDiscs() } ink() }, 250)
  if (app) document.documentElement.lang = locale[set.lang]
  if (set.top) void home.top?.(true)
  void loadDiscs(); dress(); void dressFull(); void room.ready.then(() => { layout(); host.classList.add('ready') })
  return { stage, player, wake, openShelf, openRoom, get progress() { return now ? progressOf(now) : 0 } }
}
