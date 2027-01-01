import * as glsl from './shaders.ts'
import { frame, inverse, project, type Box, type Camera, type Grid, type Plan, type Shape } from './geometry.ts'
import { NAMES, type Light, type RGB } from './mood.ts'

export type Tints = Record<Light, RGB>
export type Plane = 'disc' | 'sleeve' | 'dial' | 'spines' | 'wall'
export interface Scene {
  tints: Tints; wall: RGB; exposure: number; power: number
  turn: number; spin: number; lift: number; pose: number // the deck
  drop: number; wear: number; full: number; steam: number; time: number
}
type Picture = TexImageSource

const DARK: RGB = [0, 0, 0]
const WORDS: Record<Shape, number[]> = { wide: [0.27, 0.06, 0.28, 0.44], tall: [0.02, 0.05, 0.96, 0.36], hero: [0.03, 0.1, 0.43, 0.62] } // where the sun is softer, for who reads
const lit = (c: RGB) => c[0] + c[1] + c[2] > 0.004

export async function createRoom(canvas: HTMLCanvasElement, base = '/scene/', hero = false) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'low-power' })
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return null
  const plan: Plan = await (await fetch(base + 'scene.json')).json()

  const program = (fragment: string) => {
    const p = gl.createProgram()
    for (const [kind, code] of [[gl.VERTEX_SHADER, glsl.vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const s = gl.createShader(kind)!
      gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(p, s)
    }
    gl.linkProgram(p)
    const at = new Map<string, WebGLUniformLocation | null>()
    return { p, u: (n: string) => { if (!at.has(n)) at.set(n, gl.getUniformLocation(p, n)); return at.get(n)! } }
  }
  const one = program(glsl.light), last = program(glsl.last), aside = gl.getExtension('KHR_parallel_shader_compile')
  for (const { p } of [one, last]) { // asking too early would stop the page until the driver ends
    while (aside && !gl.getProgramParameter(p, aside.COMPLETION_STATUS_KHR) && !gl.isContextLost()) await new Promise((f) => setTimeout(f, 12))
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error([gl.getProgramInfoLog(p), ...(gl.getAttachedShaders(p) ?? []).map((s) => gl.getShaderInfoLog(s))].join('\n'))
  }
  gl.bindVertexArray(gl.createVertexArray())

  const texture = (mips = false, wrap: number = gl.CLAMP_TO_EDGE) => {
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
    return t
  }
  const fill = (t: WebGLTexture, p: Picture, mips = false) => {
    gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, p)
    if (mips) gl.generateMipmap(gl.TEXTURE_2D)
  }
  const picture = async (name: string, width?: number) => {
    let data: Blob | null = null
    for (let i = 0; !data; i++) { // the network may blink
      try { const r = await fetch(`${base}${name}.webp`); if (!r.ok) throw new Error(name); data = await r.blob() } catch (e) { if (i === 4) throw e; await new Promise((f) => setTimeout(f, 400 * 2 ** i)) }
    }
    return createImageBitmap(data, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...(width ? { resizeWidth: width, resizeQuality: 'high' } : {}) })
  }
  const load = async (name: string, mips = true, width?: number) => { const p = await picture(name, width), t = texture(mips); fill(t, p, mips); p.close(); return t }

  // ---- what the app paints
  const paint = { cover: texture(true), next: texture(true), label: texture(true), back: texture(true), dial: texture(true) }
  for (const t of Object.values(paint)) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([30, 26, 24, 255])); gl.generateMipmap(gl.TEXTURE_2D) }

  // ---- the photographs of one shape of window
  interface Set { shape: Shape; width?: number; cam: Camera; mask: WebGLTexture; arm: WebGLTexture; shade: WebGLTexture; lights: Map<Light, { plate: WebGLTexture; bare: WebGLTexture } | 'coming'>; inv: Record<Plane, Grid> }
  let set: Set | null = null, box: Box = { x: 0, y: 0, w: 1, h: 1 }, asked = ''
  const room = texture(), fbo = gl.createFramebuffer()
  const now: Tints = { sky: DARK, sun1: DARK, sun2: DARK, sun3: DARK, lamp: DARK, dial: DARK }
  let dirty = true, clock = 0, started = false, first: (() => void) | null = null
  const ready = new Promise<void>((done) => { first = done })

  async function use(shape: Shape, small: boolean) { // a small window gets half the photograph: a quarter of the memory
    const key = shape + small
    if (asked === key) return
    asked = key
    const cam = plan[shape]!, width = small ? cam.size[0] / 2 : undefined, [mask, arm, shade] = await Promise.all([load(shape + '-mask', true, width), load(shape + '-arm', false), load(shape + '-arm-shadow', false)])
    if (asked !== key) { for (const t of [mask, arm, shade]) gl!.deleteTexture(t); return }
    const old = set
    set = { shape, width, cam, mask, arm, shade, lights: new Map(), inv: { disc: inverse(cam.disc), sleeve: inverse(cam.sleeve), dial: inverse(cam.dial), spines: inverse(cam.spines), wall: inverse(cam.wall) } }
    if (old) { drop(old); for (const n of NAMES) now[n] = DARK }
    place(); dirty = true
  }
  const drop = (s: Set) => { for (const t of [s.mask, s.arm, s.shade]) gl.deleteTexture(t); for (const l of s.lights.values()) if (l !== 'coming') { gl.deleteTexture(l.plate); gl.deleteTexture(l.bare) } }
  async function need(s: Set, n: Light) {
    s.lights.set(n, 'coming')
    try { const [plate, bare] = await Promise.all([load(`${s.shape}-${n}`, true, s.width), load(`${s.shape}-empty-${n}`)]); if (set === s) s.lights.set(n, { plate, bare }); else { gl!.deleteTexture(plate); gl!.deleteTexture(bare) } }
    catch { setTimeout(() => s.lights.delete(n), 4000) } // no network for a moment
  }

  function place() {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight), k = Math.min(window.devicePixelRatio || 1, 2, 2880 / Math.max(w, h)), f = frame(w, h, plan, hero && !!plan.hero)
    const W = Math.round(w * k), H = Math.round(h * k)
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W; canvas.height = H
      gl!.bindTexture(gl!.TEXTURE_2D, room); gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA16F, W, H, 0, gl!.RGBA, gl!.HALF_FLOAT, null)
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, fbo); gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, room, 0)
    }
    if (!set || set.shape === f.shape) box = f.box
    void use(f.shape, W / f.box.w <= plan[f.shape]!.size[0] / 2 * 1.04); dirty = true
  }

  const grid = (u: WebGLUniformLocation | null, g: Grid) => gl.uniformMatrix3fv(u, true, g)
  const bind = (u: WebGLUniformLocation | null, unit: number, t: WebGLTexture) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u, unit) }

  // Adds every light that is on. Costs the whole window, so it only runs when a light changes or the leaves move.
  function addLights(s: Set, sc: Scene) {
    const { u } = one, c = s.cam, e = c.sleeve, [ax, ay] = project(e, 0, 0), [bx, by] = project(e, 1, 1)
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, fbo); gl!.viewport(0, 0, canvas.width, canvas.height); gl!.disable(gl!.SCISSOR_TEST); gl!.clearColor(0, 0, 0, 1); gl!.clear(gl!.COLOR_BUFFER_BIT)
    gl!.useProgram(one.p); gl!.enable(gl!.BLEND); gl!.blendFunc(gl!.ONE, gl!.ONE)
    gl!.uniform4f(u('view'), box.x, box.y, box.w, box.h); gl!.uniform4fv(u('shelf'), c.boxBox); gl!.uniform4f(u('art'), ax, ay, bx - ax, by - ay); gl!.uniform4fv(u('words'), WORDS[s.shape])
    grid(u('spines'), s.inv.spines); grid(u('glass'), s.inv.dial); gl!.uniform1f(u('full'), sc.full); gl!.uniform1f(u('time'), sc.time); gl!.uniform1f(u('power'), sc.power); bind(u('mask'), 2, s.mask); bind(u('dial'), 3, paint.dial)
    for (const n of NAMES) {
      const l = s.lights.get(n)
      if (!l || l === 'coming' || (n === 'dial' ? sc.power < 0.002 : !lit(now[n]))) continue
      bind(u('plate'), 0, l.plate); bind(u('bare'), 1, l.bare); gl!.uniform3fv(u('tint'), now[n]); gl!.uniform1f(u('scale'), c.scale[n]); gl!.uniform1i(u('kind'), n === 'dial' ? 2 : n.startsWith('sun') ? 1 : 0)
      gl!.drawArrays(gl!.TRIANGLES, 0, 3)
    }
    gl!.disable(gl!.BLEND)
  }

  function finish(s: Set, sc: Scene, parts: Box[] | null) {
    const { u } = last, c = s.cam, k = c.arm.scale, sun: RGB = [0, 1, 2].map((i) => now.sun1[i] + now.sun2[i] + now.sun3[i]) as RGB, by = (v: RGB, n: number): RGB => [v[0] * n, v[1] * n, v[2] * n]
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, null); gl!.viewport(0, 0, canvas.width, canvas.height); gl!.useProgram(last.p)
    gl!.uniform4f(u('view'), box.x, box.y, box.w, box.h)
    bind(u('room'), 0, room); bind(u('mask'), 1, s.mask); bind(u('cover'), 2, paint.cover); bind(u('next'), 3, paint.next); bind(u('back'), 4, paint.back); bind(u('label'), 5, paint.label); bind(u('arm'), 6, s.arm); bind(u('shade'), 7, s.shade)
    gl!.uniform4fv(u('cell'), c.armBox); gl!.uniform4f(u('armGrid'), c.arm.cols, c.arm.rows, c.arm.cell[0], c.arm.cell[1]); grid(u('sleeve'), s.inv.sleeve); grid(u('sleeveOut'), c.sleeve); grid(u('disc'), s.inv.disc); grid(u('spines'), s.inv.spines)
    gl!.uniform3fv(u('wall'), sc.wall); gl!.uniform3fv(u('k0'), by(now.sky, k[0])); gl!.uniform3fv(u('k1'), by(sun, k[1] * 0.55)); gl!.uniform3fv(u('k2'), by(now.lamp, k[2])); gl!.uniform2fv(u('cup'), c.cup); gl!.uniform2f(u('pixel'), 1 / canvas.width, 1 / canvas.height)
    const f = (n: string, v: number) => gl!.uniform1f(u(n), v)
    f('turn', sc.turn); f('spin', sc.spin); f('lift', sc.lift); f('pose', sc.pose); f('drop', sc.drop); f('labelSize', c.label); f('wear', sc.wear); f('time', sc.time); f('full', sc.full); f('exposure', sc.exposure); f('steam', sc.steam); f('grain', 1.6 / 255); f('armBlend', 1); gl!.uniform1i(u('frames'), plan.arm.frames)
    if (!parts) { gl!.disable(gl!.SCISSOR_TEST); gl!.drawArrays(gl!.TRIANGLES, 0, 3); return }
    gl!.enable(gl!.SCISSOR_TEST)
    for (const b of parts) { // only what moves: a small part of the window
      const x = Math.floor(((b.x - box.x) / box.w) * canvas.width), y = Math.floor((1 - (b.y + b.h - box.y) / box.h) * canvas.height)
      gl!.scissor(x, y, Math.ceil((b.w / box.w) * canvas.width) + 1, Math.ceil((b.h / box.h) * canvas.height) + 1); gl!.drawArrays(gl!.TRIANGLES, 0, 3)
    }
  }

  let lost = false
  addEventListener('pagehide', (e) => { if (!e.persisted) gl.getExtension('WEBGL_lose_context')?.loseContext() }) // the photographs are heavy: give them back now, not when the browser remembers
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true })
  canvas.addEventListener('webglcontextrestored', () => location.reload()) // rare, and the music does not live here

  return {
    plan, ready,
    get shape() { return set?.shape ?? null },
    get box() { return box },
    get camera() { return set?.cam ?? null },
    now,
    resize: place,
    // from a thing of the room to the window, and back. In CSS pixels.
    at(p: Plane | Grid, u: number, v: number): [number, number] { const c = set?.cam ?? plan.wide, [x, y] = project(typeof p === 'string' ? c[p] : p, u, v); return [((x - box.x) / box.w) * canvas.clientWidth, ((y - box.y) / box.h) * canvas.clientHeight] },
    spot([x, y]: [number, number]): [number, number] { return [((x - box.x) / box.w) * canvas.clientWidth, ((y - box.y) / box.h) * canvas.clientHeight] },
    under(p: Plane, x: number, y: number): [number, number] { return set ? project(set.inv[p], box.x + (x / canvas.clientWidth) * box.w, box.y + (y / canvas.clientHeight) * box.h) : [-9, -9] },
    paint(what: keyof typeof paint, p: Picture) { fill(paint[what], p, true); dirty = true },
    land() { const t = paint.cover; paint.cover = paint.next; paint.next = t; dirty = true },
    touch() { dirty = true },
    // Returns whether a light is still on its way to where it should be.
    draw(dt: number, sc: Scene, moving: { deck: boolean; all: boolean; leaves: boolean }, hold = false): boolean {
      if (!set || lost) return true
      let going = false
      for (const n of NAMES) {
        const to = sc.tints[n], l = set.lights.get(n)
        if ((lit(to) || n === 'dial') && !l) void need(set, n)
        if (!l || l === 'coming') { going ||= lit(to); continue }
        const k = started ? 1 - Math.exp(-dt * 2.6) : 1, far = Math.max(...to.map((v, i) => Math.abs(v - now[n][i])))
        if (far > 0.0015) { now[n] = to.map((v, i) => now[n][i] + (v - now[n][i]) * k) as RGB; going = dirty = true } else now[n] = to
        if (!lit(to) && !lit(now[n]) && n !== 'dial') { gl.deleteTexture(l.plate); gl.deleteTexture(l.bare); set.lights.delete(n) }
      }
      if (!started) { // the first picture is whole or it is nothing
        if (hold || NAMES.some((n) => lit(sc.tints[n]) && typeof set!.lights.get(n) !== 'object')) return true
        started = true; for (const n of NAMES) now[n] = sc.tints[n]; dirty = true
      }
      clock += dt
      const leaves = moving.leaves && lit([now.sun1[0] + now.sun2[0] + now.sun3[0], 0, 0]) && clock > 1 / 8
      if (dirty || leaves) { addLights(set, sc); clock = 0 }
      if (dirty || leaves || moving.all) finish(set, sc, null)
      else if (moving.deck || sc.steam > 0) {
        const a = set.cam.armBox, [x0, y0] = project(set.cam.disc, 0, 0), [x1, y1] = project(set.cam.disc, 1, 1), l = Math.min(x0, project(set.cam.disc, 0, 1)[0], a[0]), t = Math.min(y0, a[1]), parts: Box[] = []
        if (moving.deck) parts.push({ x: l, y: t, w: Math.max(x1, a[0] + a[2]) - l, h: Math.max(y1, a[1] + a[3]) - t })
        if (sc.steam > 0) parts.push({ x: set.cam.cup[0] - 0.04, y: set.cam.cup[1] - 0.115, w: 0.08, h: 0.12 })
        finish(set, sc, parts)
      }
      dirty = false
      if (first) { first(); first = null }
      return going
    },
  }
}
export type Room = NonNullable<Awaited<ReturnType<typeof createRoom>>>
