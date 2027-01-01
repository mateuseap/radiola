//! What the page sees (mirrors src/player/types.ts) and what each system reports.

use std::sync::Arc;

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

#[derive(Serialize, Clone, PartialEq, Debug)]
pub struct Source {
    pub id: String,
    pub name: String,
    pub playing: bool,
}

#[derive(Serialize, Clone, PartialEq, Debug)]
pub struct Track {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    /// The cover hash; tauri.ts makes the URL.
    pub cover: Option<String>,
    pub url: Option<String>,
    pub duration: f64,
}

#[derive(Serialize, Clone, Copy, PartialEq, Debug, Default)]
pub struct Can {
    pub toggle: bool,
    pub next: bool,
    pub previous: bool,
    pub seek: bool,
}

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Repeat {
    Off,
    All,
    One,
}

#[derive(Serialize, Clone, PartialEq, Debug, Default)]
pub struct Now {
    pub source: Option<Source>,
    pub track: Option<Track>,
    pub playing: bool,
    pub position: f64,
    pub at: i64,
    pub can: Can,
    pub shuffle: Option<bool>,
    pub repeat: Option<Repeat>,
    pub volume: Option<f64>,
}

#[derive(Serialize, Clone, Default)]
pub struct State {
    pub now: Now,
    pub sources: Vec<Source>,
}

impl State {
    /// False for a notification that changes nothing: the position only moved as time did.
    pub fn differs(&self, last: &State) -> bool {
        let (a, b) = (&self.now, &last.now);
        let passed = if b.playing { (a.at - b.at) as f64 / 1000.0 } else { 0.0 };
        self.sources != last.sources
            || (a.position - b.position - passed).abs() > 1.5
            || Now { position: 0.0, at: 0, ..a.clone() } != Now { position: 0.0, at: 0, ..b.clone() }
    }
}

#[derive(Deserialize, Clone, Copy, Debug)]
#[serde(tag = "do", rename_all = "lowercase")]
pub enum Order {
    Toggle,
    Next,
    Previous,
    Seek { to: f64 },
    Volume { to: f64 },
    Shuffle { to: bool },
    Repeat { to: Repeat },
}

#[derive(Clone, PartialEq, Debug)]
pub enum Art {
    Url(String),
    Bytes(Arc<Vec<u8>>),
}

#[derive(Clone, Debug, Default)]
pub struct Song {
    pub title: String,
    pub artist: String,
    pub album: String,
    pub album_artist: String,
    pub url: Option<String>,
    pub duration: f64,
    pub art: Option<Art>,
}

impl Song {
    /// Only title and artist: album, cover and URL often arrive a moment later for the same song.
    pub fn id(&self) -> String {
        hash(format!("{}\x1f{}", self.title, self.artist).as_bytes())[..16].to_string()
    }
}

/// One open player, as a system module reports it.
#[derive(Clone, Debug, Default)]
pub struct Open {
    pub id: String,
    pub name: String,
    pub playing: bool,
    pub song: Option<Song>,
    pub position: f64,
    pub can: Can,
    pub shuffle: Option<bool>,
    pub repeat: Option<Repeat>,
    pub volume: Option<f64>,
}

pub fn hash(bytes: &[u8]) -> String {
    Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
}

/// The picked player if it is open, else whoever is playing, else the last that played.
pub fn choose<'a>(open: &'a [Open], picked: Option<&str>, last: Option<&str>) -> Option<&'a Open> {
    let by = |id: Option<&str>| open.iter().find(|p| Some(p.id.as_str()) == id);
    by(picked)
        .or_else(|| by(last).filter(|p| p.playing))
        .or_else(|| open.iter().find(|p| p.playing))
        .or_else(|| by(last))
        .or_else(|| open.iter().find(|p| p.song.is_some()))
        .or_else(|| open.first())
}

/// A name for people, from whatever the system calls the player and from where the song lives.
pub fn name(raw: &str, url: Option<&str>) -> String {
    let url = url.unwrap_or_default();
    if url.starts_with("https://music.youtube.com/") {
        return "YouTube Music".into();
    }
    if url.starts_with("https://www.youtube.com/") {
        return "YouTube".into();
    }
    let low = raw.to_lowercase();
    let known = [
        ("spotify", "Spotify"),
        ("youtube music", "YouTube Music"),
        ("youtube-music", "YouTube Music"),
        ("youtubemusic", "YouTube Music"),
        ("chromium", "Chromium"),
        ("msedge", "Edge"),
        ("microsoftedge", "Edge"),
        ("chrome", "Chrome"),
        ("brave", "Brave"),
        ("firefox", "Firefox"),
        ("308046b0af4a39cb", "Firefox"), // Firefox's AppUserModelId on Windows
        ("zunemusic", "Media Player"),
        ("applemusic", "Apple Music"),
        ("vlc", "VLC"),
    ];
    match known.iter().find(|(k, _)| low.contains(k)) {
        Some((_, n)) => (*n).into(),
        None => raw.trim_end_matches(".exe").into(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn open(id: &str, playing: bool) -> Open {
        Open { id: id.into(), playing, ..Open::default() }
    }

    #[test]
    fn who_is_chosen() {
        let all = [open("a", false), open("b", true), open("c", false)];
        let id = |p, l| choose(&all, p, l).unwrap().id.clone();
        assert_eq!(id(Some("c"), None), "c");
        assert_eq!(id(Some("gone"), Some("c")), "b");
        let quiet = [open("a", false), open("c", false)];
        assert_eq!(choose(&quiet, None, Some("c")).unwrap().id, "c");
        assert!(choose(&[], None, None).is_none());
    }

    #[test]
    fn names() {
        assert_eq!(name("Mozilla Firefox", None), "Firefox");
        assert_eq!(name("Chromium", Some("https://music.youtube.com/watch?v=x")), "YouTube Music");
        assert_eq!(name("Spotify.exe", None), "Spotify");
        assert_eq!(name("Lark.exe", None), "Lark");
    }

    #[test]
    fn only_real_changes_are_told() {
        let now = Now { playing: true, position: 10.0, at: 1000, ..Now::default() };
        let a = State { now, sources: Vec::new() };
        let mut b = a.clone();
        (b.now.position, b.now.at) = (11.0, 2000);
        assert!(!b.differs(&a));
        b.now.position = 90.0;
        assert!(b.differs(&a));
    }
}
