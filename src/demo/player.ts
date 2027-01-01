// The player of the page: records that do not exist, in real time. Nothing is asked to any service.
import type { Disc, Lyrics, Now, Order, Player, Source, Track } from '../player/types.ts'
import { records, url } from './covers.ts'

export interface Voice { start(record: number, song: number, at: number): void; stop(): void; volume(v: number): void } // who makes the sound, when there is one
const DAY = 86_400_000
const heard = [41, 63, 18, 27, 52, 9, 14, 33, 7, 22, 12, 4]

export function demoPlayer(voice: Voice | null = null, start = { record: 1, song: 0, at: 47, playing: true }): Player {
  let { record, song, playing } = start, at = start.at, since = Date.now(), seen: ((n: Now, s: Source[]) => void) | null = null, volume = 0.7, shuffle = false, repeat: Now['repeat'] = 'all'
  const sources: Source[] = [{ id: 'records', name: 'Discos', playing: true }, { id: 'files', name: 'Arquivos', playing: false }]
  const track = (r = record, s = song): Track => ({ id: `${r}.${s}`, title: records[r].songs[s][0], artist: records[r].artist, album: records[r].album, cover: url(records[r]), url: 'demo:' + r, duration: records[r].songs[s][1] })
  const where = () => (playing ? at + (Date.now() - since) / 1000 : at)
  const say = () => { sources[0].playing = playing; seen?.({ source: sources[0], track: track(), playing, position: where(), at: Date.now(), can: { toggle: true, next: true, previous: true, seek: true }, shuffle, repeat, volume }, sources.slice(0, 1)) }
  const go = (r: number, s: number, t = 0) => { record = r; song = s; at = t; since = Date.now(); if (playing) voice?.start(record, song, t); say() }
  const next = () => { if (shuffle) { const r = (record + 1 + Math.floor(Math.random() * (records.length - 1))) % records.length; go(r, Math.floor(Math.random() * records[r].songs.length)) } else if (song + 1 < records[record].songs.length) go(record, song + 1); else go((record + 1) % records.length, 0) }
  setInterval(() => { if (playing && where() >= track().duration) repeat === 'one' ? go(record, song) : next() }, 400)
  return {
    watch(f) { seen = f; say() },
    async order(o: Order) {
      if (o.do === 'toggle') { at = where(); since = Date.now(); playing = !playing; playing ? voice?.start(record, song, at) : voice?.stop(); say() }
      else if (o.do === 'next') next()
      else if (o.do === 'previous') where() > 4 ? go(record, song) : song ? go(record, song - 1) : go((record + records.length - 1) % records.length, 0)
      else if (o.do === 'seek') go(record, song, o.to)
      else if (o.do === 'volume') { volume = o.to; voice?.volume(volume); say() } else if (o.do === 'shuffle') { shuffle = o.to; say() } else if (o.do === 'repeat') { repeat = o.to; say() }
    },
    async choose() {},
    async discs() {
      const now = Date.now()
      return records.map((r, i): Disc => ({ id: String(i), album: r.album, artist: r.artist, cover: url(r), url: 'demo:' + i, first: now - DAY * (400 - i * 31), last: now - DAY * ((i * 17) % 90) - 3_600_000, plays: heard[i], seconds: heard[i] * 190, month: i % 3 === 2 ? 0 : heard[(i + 4) % 12] * 61 }))
    },
    async putOn(id) { playing = true; go(Number(id), 0); return true },
    async forget() {},
    async lyrics(t: Track): Promise<Lyrics | null> {
      const [r, s] = t.id.split('.').map(Number), verse = records[r].songs[s][2]
      if (!verse) return null
      const step = (t.duration - 30) / (verse.length * 2 + 1), twice = [...verse, '', ...verse]
      return { synced: true, lines: twice.map((text, i) => ({ at: 14 + i * step, text })) }
    },
  }
}
