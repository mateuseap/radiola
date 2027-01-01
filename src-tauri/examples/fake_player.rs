//! A fake MPRIS player with invented albums, for filming and for tests.
//! `cargo run --example fake_player -- <folder with cover images> [bus name suffix] [identity]`
//! Covers are given to the albums in the order of their file names.

#[cfg(not(target_os = "linux"))]
fn main() {
    eprintln!("MPRIS is Linux only");
}

#[cfg(target_os = "linux")]
fn main() -> zbus::Result<()> {
    let mut args = std::env::args().skip(1);
    let mut covers: Vec<String> = args
        .next()
        .and_then(|dir| std::fs::read_dir(std::fs::canonicalize(dir).ok()?).ok())
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| matches!(e.path().extension().and_then(|x| x.to_str()), Some("jpg" | "jpeg" | "png" | "webp")))
        .map(|e| fake::file_url(&e.path()))
        .collect();
    covers.sort();
    let suffix = args.next().unwrap_or_else(|| "spotify.radiolafake".into());
    let identity = args.next().unwrap_or_else(|| "Spotify".into());
    let bus = fake::serve(&suffix, &identity, covers)?;
    println!("playing as org.mpris.MediaPlayer2.{suffix}; Ctrl+C to stop");
    fake::run(&bus)
}

#[cfg(target_os = "linux")]
pub mod fake {
    use std::{collections::HashMap, path::Path, thread, time::Duration, time::Instant};

    use zbus::{
        blocking::{connection::Builder, Connection},
        interface,
        object_server::SignalEmitter,
        zvariant::{ObjectPath, Value},
    };

    const PATH: &str = "/org/mpris/MediaPlayer2";

    // album, artist, songs with their length in seconds
    #[allow(clippy::type_complexity)]
    const ALBUMS: &[(&str, &str, &[(&str, u32)])] = &[
        (
            "Paper Harbours",
            "The Quiet Lanterns",
            &[("Low Tide Letters", 214), ("Salt on the Windowsill", 187), ("Harbour Lights Out", 241)],
        ),
        (
            "Velvet Static",
            "Marlow Vane",
            &[("Night Bus Aquarium", 198), ("Copper Telephone", 223), ("Soft Alarm", 176)],
        ),
        (
            "Orchard Radio",
            "Juniper & the Slow Clocks",
            &[("Windfall", 205), ("Kitchen Weather", 232), ("Last Apple of October", 260)],
        ),
        (
            "Glass Meridian",
            "Ilse Fontaine Trio",
            &[("Blue Hour Ledger", 318), ("Map Without North", 284), ("Meridian", 402)],
        ),
        (
            "Small Constellations",
            "Otto Brindle",
            &[("Porch Astronomy", 169), ("Moth and Bulb", 194), ("Nine Volt Moon", 211)],
        ),
    ];

    pub fn file_url(path: &Path) -> String {
        let bytes = path.to_string_lossy();
        let escaped: String = bytes
            .bytes()
            .map(|b| match b {
                b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'/' | b'.' | b'-' | b'_' | b'~' => (b as char).to_string(),
                _ => format!("%{b:02X}"),
            })
            .collect();
        format!("file://{escaped}")
    }

    struct Root(String);

    #[interface(name = "org.mpris.MediaPlayer2")]
    impl Root {
        #[zbus(property)]
        fn identity(&self) -> &str {
            &self.0
        }
    }

    struct Player {
        covers: Vec<String>,
        album: usize,
        song: usize,
        playing: bool,
        base: f64, // position when `since` was set
        since: Instant,
        shuffle: bool,
        repeat: String,
        volume: f64,
    }

    impl Player {
        fn at(&self) -> f64 {
            self.base + if self.playing { self.since.elapsed().as_secs_f64() } else { 0.0 }
        }

        fn length(&self) -> f64 {
            ALBUMS[self.album].2[self.song].1 as f64
        }

        fn jump(&mut self, to: f64) {
            self.base = to.clamp(0.0, self.length());
            self.since = Instant::now();
        }

        fn step(&mut self, by: isize) {
            if self.shuffle {
                let n = self.since.elapsed().subsec_nanos() as usize;
                self.album = (self.album + 1 + n % (ALBUMS.len() - 1)) % ALBUMS.len();
                self.song = n / 7 % ALBUMS[self.album].2.len();
            } else {
                let total: usize = ALBUMS.iter().map(|a| a.2.len()).sum();
                let here: usize = ALBUMS[..self.album].iter().map(|a| a.2.len()).sum::<usize>() + self.song;
                let mut next = (here as isize + by).rem_euclid(total as isize) as usize;
                self.album = 0;
                while next >= ALBUMS[self.album].2.len() {
                    next -= ALBUMS[self.album].2.len();
                    self.album += 1;
                }
                self.song = next;
            }
            self.jump(0.0);
        }

        fn play_or_pause(&mut self, play: bool) {
            let at = self.at();
            self.playing = play;
            self.jump(at);
        }
    }

    #[interface(name = "org.mpris.MediaPlayer2.Player")]
    impl Player {
        async fn play_pause(&mut self, #[zbus(signal_emitter)] e: SignalEmitter<'_>) -> zbus::fdo::Result<()> {
            let play = !self.playing;
            self.play_or_pause(play);
            Ok(self.playback_status_changed(&e).await?)
        }

        async fn play(&mut self, #[zbus(signal_emitter)] e: SignalEmitter<'_>) -> zbus::fdo::Result<()> {
            self.play_or_pause(true);
            Ok(self.playback_status_changed(&e).await?)
        }

        async fn pause(&mut self, #[zbus(signal_emitter)] e: SignalEmitter<'_>) -> zbus::fdo::Result<()> {
            self.play_or_pause(false);
            Ok(self.playback_status_changed(&e).await?)
        }

        async fn next(&mut self, #[zbus(signal_emitter)] e: SignalEmitter<'_>) -> zbus::fdo::Result<()> {
            self.step(1);
            Ok(self.metadata_changed(&e).await?)
        }

        async fn previous(&mut self, #[zbus(signal_emitter)] e: SignalEmitter<'_>) -> zbus::fdo::Result<()> {
            self.step(-1);
            Ok(self.metadata_changed(&e).await?)
        }

        async fn set_position(
            &mut self,
            _track: ObjectPath<'_>,
            to: i64,
            #[zbus(signal_emitter)] e: SignalEmitter<'_>,
        ) -> zbus::fdo::Result<()> {
            self.jump(to as f64 / 1e6);
            Ok(Self::seeked(&e, (self.base * 1e6) as i64).await?)
        }

        async fn seek(&mut self, by: i64, #[zbus(signal_emitter)] e: SignalEmitter<'_>) -> zbus::fdo::Result<()> {
            self.jump(self.at() + by as f64 / 1e6);
            Ok(Self::seeked(&e, (self.base * 1e6) as i64).await?)
        }

        /// `spotify:track:fake<album>x<song>`, as given in xesam:url.
        async fn open_uri(&mut self, uri: &str, #[zbus(signal_emitter)] e: SignalEmitter<'_>) -> zbus::fdo::Result<()> {
            let found = uri.strip_prefix("spotify:track:fake").and_then(|r| r.split_once('x'));
            let (album, song) = found
                .and_then(|(a, s)| Some((a.parse::<usize>().ok()?, s.parse::<usize>().ok()?)))
                .filter(|(a, s)| ALBUMS.get(*a).is_some_and(|al| *s < al.2.len()))
                .ok_or_else(|| zbus::fdo::Error::InvalidArgs("unknown song".into()))?;
            (self.album, self.song, self.playing) = (album, song, true);
            self.jump(0.0);
            self.metadata_changed(&e).await?;
            Ok(self.playback_status_changed(&e).await?)
        }

        #[zbus(signal)]
        async fn seeked(e: &SignalEmitter<'_>, position: i64) -> zbus::Result<()>;

        #[zbus(property)]
        fn playback_status(&self) -> &str {
            if self.playing {
                "Playing"
            } else {
                "Paused"
            }
        }

        #[zbus(property)]
        fn metadata(&self) -> HashMap<&str, Value<'_>> {
            let (album, artist, songs) = ALBUMS[self.album];
            let (title, length) = songs[self.song];
            let id = format!("/radiola/fake/a{}s{}", self.album, self.song);
            let mut m = HashMap::from([
                ("mpris:trackid", Value::from(ObjectPath::try_from(id).expect("a valid path"))),
                ("mpris:length", Value::from(length as i64 * 1_000_000)),
                ("xesam:title", Value::from(title)),
                ("xesam:artist", Value::from(vec![artist])),
                ("xesam:album", Value::from(album)),
                ("xesam:url", Value::from(format!("spotify:track:fake{}x{}", self.album, self.song))),
            ]);
            if !self.covers.is_empty() {
                m.insert("mpris:artUrl", Value::from(self.covers[self.album % self.covers.len()].as_str()));
            }
            m
        }

        #[zbus(property(emits_changed_signal = "false"))]
        fn position(&self) -> i64 {
            (self.at().min(self.length()) * 1e6) as i64
        }

        #[zbus(property)]
        fn shuffle(&self) -> bool {
            self.shuffle
        }

        #[zbus(property)]
        fn set_shuffle(&mut self, to: bool) {
            self.shuffle = to;
        }

        #[zbus(property)]
        fn loop_status(&self) -> &str {
            &self.repeat
        }

        #[zbus(property)]
        fn set_loop_status(&mut self, to: String) {
            self.repeat = to;
        }

        #[zbus(property)]
        fn volume(&self) -> f64 {
            self.volume
        }

        #[zbus(property)]
        fn set_volume(&mut self, to: f64) {
            self.volume = to.clamp(0.0, 1.0);
        }

        #[zbus(property)]
        fn can_play(&self) -> bool {
            true
        }

        #[zbus(property)]
        fn can_pause(&self) -> bool {
            true
        }

        #[zbus(property)]
        fn can_go_next(&self) -> bool {
            true
        }

        #[zbus(property)]
        fn can_go_previous(&self) -> bool {
            true
        }

        #[zbus(property)]
        fn can_seek(&self) -> bool {
            true
        }
    }

    pub fn serve(suffix: &str, identity: &str, covers: Vec<String>) -> zbus::Result<Connection> {
        let player = Player {
            covers,
            album: 0,
            song: 0,
            playing: true,
            base: 0.0,
            since: Instant::now(),
            shuffle: false,
            repeat: "None".into(),
            volume: 0.8,
        };
        Builder::session()?
            .serve_at(PATH, Root(identity.into()))?
            .serve_at(PATH, player)?
            .name(format!("org.mpris.MediaPlayer2.{suffix}"))?
            .build()
    }

    /// Moves to the next song when one ends.
    pub fn run(bus: &Connection) -> zbus::Result<()> {
        let player = bus.object_server().interface::<_, Player>(PATH)?;
        loop {
            thread::sleep(Duration::from_millis(250));
            let mut p = player.get_mut();
            if p.at() < p.length() {
                continue;
            }
            match p.repeat.as_str() {
                "Track" => p.jump(0.0),
                "None" if p.album == ALBUMS.len() - 1 && p.song == ALBUMS[p.album].2.len() - 1 && !p.shuffle => {
                    p.step(1);
                    p.play_or_pause(false);
                }
                _ => p.step(1),
            }
            let e = player.signal_emitter();
            zbus::block_on(p.metadata_changed(e))?;
            zbus::block_on(p.playback_status_changed(e))?;
        }
    }
}
