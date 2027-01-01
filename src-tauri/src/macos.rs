//! macOS: AppleScript for Spotify and Music, once a second, and only while they are running.
//! A `tell` would launch the app, so `pgrep` is asked first.

use std::{collections::HashMap, path::PathBuf, process::Command, sync::Arc};

use crate::model::{Art, Can, Open, Order, Repeat, Song};

// Fields are separated by the unit separator: titles can hold anything else.
const SPOTIFY: &str = r#"
tell application "Spotify"
  set d to character id 31
  set s to (player state as text) & d & sound volume & d & (shuffling as text) & d & (repeating as text) & d & player position
  try
    set t to current track
    set s to s & d & name of t & d & artist of t & d & album of t & d & album artist of t & d & ((duration of t) / 1000) & d & spotify url of t & d & artwork url of t
  end try
  return s
end tell"#;

const MUSIC: &str = r#"
tell application "Music"
  set d to character id 31
  set s to (player state as text) & d & sound volume & d & (shuffle enabled as text) & d & (song repeat as text) & d
  try
    set s to s & player position
  end try
  try
    set t to current track
    set s to s & d & name of t & d & artist of t & d & album of t & d & album artist of t & d & duration of t
  end try
  return s
end tell"#;

const ARTWORK: &str = r#"
on run argv
  tell application "Music" to set bytes to raw data of artwork 1 of current track
  set f to open for access (POSIX file (item 1 of argv)) with write permission
  set eof f to 0
  write bytes to f
  close access f
end run"#;

#[derive(Default)]
pub struct System {
    // Music has no artwork URL: the bytes of the current song are kept here.
    art: HashMap<String, Option<Arc<Vec<u8>>>>,
}

impl System {
    pub fn new(_wake: impl Fn() + Clone + Send + 'static) -> System {
        System::default()
    }

    pub fn players(&mut self) -> Vec<Open> {
        ["Spotify", "Music"].iter().filter(|app| running(app)).filter_map(|app| self.read(app)).collect()
    }

    fn read(&mut self, app: &str) -> Option<Open> {
        let spotify = app == "Spotify";
        let out = osascript(if spotify { SPOTIFY } else { MUSIC }, &[])?;
        let f: Vec<&str> = out.split('\x1f').collect();
        let get = |i: usize| f.get(i).copied().filter(|s| *s != "missing value").unwrap_or_default();
        // AppleScript writes decimals in the person's locale.
        let num = |i: usize| get(i).replace(',', ".").parse::<f64>().unwrap_or(0.0);

        let mut song = (!get(5).is_empty()).then(|| Song {
            title: get(5).into(),
            artist: get(6).into(),
            album: get(7).into(),
            album_artist: get(8).into(),
            duration: num(9),
            url: Some(get(10).to_string()).filter(|s| s.starts_with("spotify:track:")),
            art: Some(get(11).to_string()).filter(|s| !s.is_empty()).map(Art::Url),
        });
        if let (false, Some(song)) = (spotify, song.as_mut()) {
            let key = song.id();
            if !self.art.contains_key(&key) {
                self.art.clear();
                self.art.insert(key.clone(), artwork());
            }
            song.art = self.art[&key].clone().map(Art::Bytes);
        }

        Some(Open {
            id: app.to_lowercase(),
            name: if spotify { "Spotify" } else { "Apple Music" }.into(),
            playing: get(0) == "playing",
            song,
            position: num(4),
            can: Can { toggle: true, next: true, previous: true, seek: true },
            shuffle: Some(get(2) == "true"),
            repeat: Some(match get(3) {
                "true" | "all" => Repeat::All,
                "one" => Repeat::One,
                _ => Repeat::Off,
            }),
            volume: Some(num(1) / 100.0),
        })
    }

    pub fn order(&mut self, id: &str, order: Order) {
        let (app, spotify) = if id == "spotify" { ("Spotify", true) } else { ("Music", false) };
        if !running(&app) {
            return;
        }
        let what = match order {
            Order::Toggle => "playpause".into(),
            Order::Next => "next track".into(),
            Order::Previous => "previous track".into(),
            Order::Seek { to } => format!("set player position to {}", to.max(0.0).round() as i64),
            Order::Volume { to } => format!("set sound volume to {}", (to.clamp(0.0, 1.0) * 100.0).round() as i64),
            Order::Shuffle { to } if spotify => format!("set shuffling to {to}"),
            Order::Shuffle { to } => format!("set shuffle enabled to {to}"),
            // Spotify has no "repeat one".
            Order::Repeat { to } if spotify => format!("set repeating to {}", to != Repeat::Off),
            Order::Repeat { to } => format!(
                "set song repeat to {}",
                match to {
                    Repeat::Off => "off",
                    Repeat::All => "all",
                    Repeat::One => "one",
                }
            ),
        };
        osascript(&format!("tell application \"{app}\" to {what}"), &[]);
    }

    /// Nothing to tell a player here: the caller uses the system opener.
    pub fn open(&mut self, _uri: &str) -> bool {
        false
    }
}

fn running(app: &&str) -> bool {
    Command::new("/usr/bin/pgrep").args(["-x", app]).output().is_ok_and(|o| o.status.success())
}

fn osascript(script: &str, args: &[&str]) -> Option<String> {
    let out = Command::new("/usr/bin/osascript").arg("-e").arg(script).args(args).output().ok()?;
    out.status.success().then(|| String::from_utf8_lossy(&out.stdout).trim_end_matches('\n').to_string())
}

fn artwork() -> Option<Arc<Vec<u8>>> {
    // TMPDIR is private to the user on macOS.
    let file: PathBuf = std::env::temp_dir().join("radiola-artwork");
    osascript(ARTWORK, &[file.to_str()?])?;
    let bytes = std::fs::read(&file).ok();
    let _ = std::fs::remove_file(&file);
    bytes.map(Arc::new)
}
