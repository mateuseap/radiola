// How a record player moves. A change of record is what a hand does: the arm goes to sleep, the platter stops,
// the record leaves with its cover, the other one comes down, the platter turns and only then the needle lands.
export interface Want { album: string | null; playing: boolean; progress: number; ready?: boolean; wait?: boolean } // ready: the new cover is already painted. wait: it is still coming down
export const REST = 0

export function createDeck(first: number, last: number) {
  const s = { arm: REST, speed: 0, lift: 1, spin: 0, turn: 0, away: 0, album: null as string | null, still: true } // away: 0 on the platter, 1 out of the room
  let change: ((album: string | null) => void) | null = null
  const toward = (v: number, to: number, step: number) => (Math.abs(to - v) <= step ? to : v + Math.sign(to - v) * step)
  return {
    state: s,
    onChange(f: (album: string | null) => void) { change = f },
    // Puts everything in place at once: the first picture, or nobody wants movement.
    place(w: Want) {
      const swap = w.album !== s.album
      s.album = w.album; s.arm = w.album ? first + (last - first) * w.progress : REST; s.speed = 0; s.lift = w.playing ? 0 : 1; s.spin = w.playing ? 1 : 0; s.away = 0
      if (swap) change?.(w.album)
    },
    step(dt: number, w: Want) {
      const before = s.arm + s.lift * 7 + s.spin * 13 + s.away * 17
      const swap = w.album !== s.album, busy = swap || s.away > 0, at = busy || !w.album ? REST : first + (last - first) * w.progress
      const far = Math.abs(at - s.arm), travelling = far > 0.6 || (s.lift > 0.98 && far > 0.02)
      const ready = s.spin > 0.55 || !w.playing // the record turns before the needle comes
      s.lift = toward(s.lift, travelling || !w.playing || busy ? 1 : ready ? 0 : 1, dt / (travelling || busy ? 0.28 : 0.55))
      if (travelling) {
        if (s.lift > 0.98 && (ready || at === REST)) { // a hand that starts slow and lands slow
          const top = 34, reach = Math.sign(at - s.arm) * Math.min(top, Math.sqrt(2 * 62 * far) + 0.35)
          s.speed += Math.max(-90 * dt, Math.min(90 * dt, reach - s.speed))
          const next = s.arm + s.speed * dt
          s.arm = Math.sign(at - next) !== Math.sign(at - s.arm) ? at : next
          if (s.arm === at) s.speed = 0
        }
      } else { s.arm = at; s.speed = 0 }
      const free = s.arm === REST && s.spin === 0
      if (swap && s.away < 1) { if (free) s.away = toward(s.away, 1, dt / 0.62) }
      else if (swap) { if (w.ready !== false) { s.album = w.album; change?.(w.album) } }
      else if (s.away > 0 && !w.wait) s.away = toward(s.away, 0, dt / 0.78)
      s.spin = toward(s.spin, w.playing && !busy ? 1 : 0, dt / (busy ? 0.8 : w.playing ? 1.1 : 1.9))
      s.turn = (s.turn + s.spin * s.spin * (3 - 2 * s.spin) * dt * ((100 / 3 / 60) * Math.PI * 2)) % (Math.PI * 2)
      s.still = s.spin === 0 && before === s.arm + s.lift * 7 + s.spin * 13 + s.away * 17
    },
  }
}
