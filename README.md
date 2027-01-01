<img src="public/icon.svg" width="96" alt="">

# Radiola

[Page](https://radiola.lab.mateuseap.com/en/) · [Download](https://github.com/mateuseap/radiola/releases/latest) · [Português](README.pt-BR.md)

A record player for what your computer is playing. Leave it open on the second monitor: the record spins with the cover of the song, the arm follows it, the sun crosses the wall through a cobogó, and every album you hear goes to the shelf.

![Radiola in the late afternoon](site/shots/hero.webp)

*Radiola* is what people in much of Brazil call the wooden cabinet that joined a radio and a record player in the living room.

## Install

| | |
|---|---|
| **Linux** x86-64, 2022 or newer | [AppImage](https://github.com/mateuseap/radiola/releases/latest/download/Radiola-linux-x86_64.AppImage) · [.deb](https://github.com/mateuseap/radiola/releases/latest/download/Radiola-linux-amd64.deb) · [.rpm](https://github.com/mateuseap/radiola/releases/latest/download/Radiola-linux-x86_64.rpm) |
| **Windows** 10 or 11 | [Installer](https://github.com/mateuseap/radiola/releases/latest/download/Radiola-windows-setup.exe) |
| **macOS** 14 or newer, Intel or Apple Silicon | [.dmg](https://github.com/mateuseap/radiola/releases/latest/download/Radiola-macos.dmg) |

The app has no paid certificate, so the system asks the first time. Windows: **More info**, then **Run anyway**. macOS: try to open it, then **System Settings, Privacy & Security, Open Anyway**. AppImage: `chmod +x`.

## What it does

- **Follows any player the system knows.** Spotify, YouTube Music, Firefox, mpv and the others on Linux (MPRIS) and Windows (the media controls). On macOS, Spotify and Apple Music. No sign-in and no API key.
- **Answers to the hand.** Click the record to pause, drag the arm to seek, click the lamp, pick the player on the dial.
- **Keeps a shelf.** After thirty seconds of a song, its album becomes a record, with the day it arrived and how much it played. Sort by this month, most played or forgotten.
- **Follows the clock.** Morning, noon, dusk and night, or the hour you prefer. Six colours of wall.
- **Shows the lyrics on the wall**, in time, when [LRCLIB](https://lrclib.net) has them.
- English and Portuguese. Keyboard: space, arrows, `E` shelf, `L` lyrics, `S` room, `F` full screen.

## What leaves your computer

The name of the song, the artist and the album go to LRCLIB, to find the lyrics: you can turn it off in Room. Once a day it asks GitHub about a new version. Covers come from the address the player gives. The shelf is an SQLite file on your computer and goes nowhere.

## How it is made

The room is a photograph that can be relit. [`scene/radiola.py`](scene/radiola.py) builds the furniture in Blender and renders it once for each light (sky, three positions of the sun, lamp, dial), always white. A WebGL 2 shader adds those pictures with the colour and the strength of the hour, and paints the cover, the label, the dial and the backs of the records in place. Most of the time only the record is drawn again, and with the music paused nothing is.

| | |
|---|---|
| `src/scene` | the lights, the deck and what is painted on things |
| `src/ui` | the words, the controls, the shelf and the room |
| `src-tauri` | the players of each system, the collection, the covers and the lyrics, in Rust with Tauri 2 |
| `scene` | the room in Blender, and the script that packs it |
| `site` | the page |

```sh
npm install
npm run dev          # the room in the browser, with invented records
npm run tauri dev    # the app (needs Rust and the Tauri prerequisites)
npm test             # cargo test in src-tauri for the native half
npm run site         # the page, in dist-site
```

Rendering the room again needs Blender 5.3 and the materials listed in [`scene/README.md`](scene/README.md).

## Known limits

- "Put it on" works when the player gives the address of the song: today, Spotify on Linux.
- A browser tab may show up with the name of the browser, because that is what it tells the system.
- Windows and macOS are built and opened in the cloud at each change, but were not used every day by who wrote this. Reports are welcome.

## License

[MIT](LICENSE). Wood, wall, plant and studio light by [Poly Haven](https://polyhaven.com) (CC0). Lettering: Yellowtail (Apache 2.0) and Jost (OFL). Not affiliated with Spotify, YouTube, Apple or LRCLIB.
