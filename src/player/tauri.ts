import { convertFileSrc, invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import type { Disc, Lyrics, Now, Player, Source } from './types'

interface State { now: Now; sources: Source[] }

// The app keeps covers by hash; the page wants a URL.
const url = <T extends { cover: string | null }>(it: T): T =>
  ({ ...it, cover: it.cover && convertFileSrc(it.cover, 'cover') })

export const tauriPlayer: Player = {
  watch(seen) {
    let told = false
    const tell = ({ now, sources }: State) => seen({ ...now, track: now.track && url(now.track) }, sources)
    void listen<State>('now', ({ payload }) => {
      told = true
      tell(payload)
    }).then(async () => {
      const state = await invoke<State>('current')
      if (!told && state.now.at) tell(state) // at 0: nothing looked at yet
    })
  },
  order: (order) => invoke('order', { order }),
  choose: (source) => invoke('choose', { source }),
  discs: async () => (await invoke<Disc[]>('discs')).map(url),
  putOn: (disc) => invoke('put_on', { disc }),
  forget: (disc) => invoke('forget', { disc }),
  lyrics: (track) => invoke<Lyrics | null>('lyrics', { track }),
}

export const newVersion = () => invoke<{ version: string; url: string } | null>('new_version')

// Opens https links in the person's browser; anything else is refused.
export const openLink = (link: string) => invoke<boolean>('open_link', { url: link })
