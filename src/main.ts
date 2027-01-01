// The app. In a browser, while it is being made, the demo plays in the place of the computer.
import { mount, type Home } from './ui/radiola.ts'

const host = document.getElementById('radiola')!
if ('__TAURI_INTERNALS__' in window) {
  const [{ tauriPlayer, newVersion, openLink }, { getCurrentWindow }, { version }] = await Promise.all([import('./player/tauri.ts'), import('@tauri-apps/api/window'), import('../package.json')]), me = getCurrentWindow()
  addEventListener('contextmenu', (e) => e.preventDefault())
  await mount(host, tauriPlayer, { kind: 'app', version, fresh: newVersion, link: (u) => void openLink(u), full: (on) => me.setFullscreen(on), isFull: () => me.isFullscreen(), top: (on) => me.setAlwaysOnTop(on) })
} else {
  const { demoPlayer } = await import('./demo/player.ts')
  const home: Home = { kind: 'app', version: '1.0.0', full: async (on) => { await (on ? document.documentElement.requestFullscreen() : document.exitFullscreen()) }, isFull: async () => !!document.fullscreenElement }
  const r = await mount(host, demoPlayer(), home)
  const q = new URLSearchParams(location.search); if (r && q.has('h')) r.stage.at(+q.get('h')!)
  Object.assign(window, { radiola: r })
}
