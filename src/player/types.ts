// The contract between the page and whoever plays the music: the app (Rust), the demo or a file dropped on the page.
// Times are in seconds, moments are Date.now().

export interface Source {
  id: string // stable while the player is open: "spotify", "chromium.instance3407"
  name: string // what people call it: "Spotify", "YouTube Music", "Chromium"
  playing: boolean
}

export interface Track {
  id: string // changes when the song changes, and only then
  title: string
  artist: string
  album: string // empty when the player does not say: a video, a radio
  cover: string | null // ready for <img src> and for a texture
  url: string | null // where the song lives, when the player says it
  duration: number // 0 when nobody knows
}

export interface Now {
  source: Source | null
  track: Track | null
  playing: boolean
  position: number
  at: number // when `position` was true
  can: { toggle: boolean; next: boolean; previous: boolean; seek: boolean }
  shuffle: boolean | null // null: the player has no such thing
  repeat: 'off' | 'all' | 'one' | null
  volume: number | null // 0 to 1
}

// An album that was heard here. Only what has the name of an album becomes a disc.
export interface Disc {
  id: string
  album: string
  artist: string
  cover: string | null
  url: string | null // the last song heard, to put the disc on again
  first: number
  last: number
  plays: number // songs heard for 30 seconds or more
  seconds: number
  month: number // seconds heard in this calendar month
}

export interface Line { at: number; text: string }
export interface Lyrics { synced: boolean; lines: Line[] }

export type Order =
  | { do: 'toggle' | 'next' | 'previous' }
  | { do: 'seek'; to: number }
  | { do: 'volume'; to: number }
  | { do: 'shuffle'; to: boolean }
  | { do: 'repeat'; to: 'off' | 'all' | 'one' }

export interface Player {
  watch(seen: (now: Now, sources: Source[]) => void): void
  order(order: Order): Promise<void>
  choose(source: string | null): Promise<void> // null: whoever is playing
  discs(): Promise<Disc[]>
  putOn(disc: string): Promise<boolean> // false: this player cannot be told what to play
  forget(disc: string): Promise<void>
  lyrics(track: Track): Promise<Lyrics | null>
}
