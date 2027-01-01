//! The albums heard here (SQLite), and the counting of what was really heard.

use std::{path::Path, sync::Mutex, time::Duration};

use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;

use crate::model::hash;

const PLAY: f64 = 30.0;
// Looks are at most a second apart; a longer gap is a computer asleep or a stuck player.
const STEP: Duration = Duration::from_secs(2);

#[derive(Default)]
pub struct Counter {
    song: String,
    heard: f64,
    counted: bool,
    position: f64,
    last: Option<(Duration, bool)>,
}

#[derive(Debug, PartialEq)]
pub struct Heard {
    pub seconds: f64,
    pub play: bool,
}

impl Counter {
    /// `clock` is monotonic. Only the time between two looks counts, so seeking changes nothing.
    /// `album` says whether the song can enter the collection yet.
    pub fn step(
        &mut self,
        clock: Duration,
        song: &str,
        playing: bool,
        position: f64,
        duration: f64,
        album: bool,
    ) -> Option<Heard> {
        // The same song again, from the start (repeat one).
        let again = self.counted && position < 5.0 && duration > PLAY && self.position > duration - 5.0;
        let mut passed = 0.0;
        if self.song != song || again {
            *self = Counter { song: song.into(), ..Counter::default() };
        } else if let Some((then, true)) = self.last {
            passed = clock.saturating_sub(then).min(STEP).as_secs_f64();
        }
        (self.last, self.position) = (Some((clock, playing)), position);
        self.heard += passed;
        if self.counted {
            (passed > 0.0 && album).then_some(Heard { seconds: passed, play: false })
        } else if self.heard >= PLAY && album {
            self.counted = true;
            Some(Heard { seconds: self.heard, play: true })
        } else {
            None
        }
    }
}

#[derive(Serialize, Debug)]
pub struct Disc {
    pub id: String,
    pub album: String,
    pub artist: String,
    pub cover: Option<String>,
    pub url: Option<String>,
    pub first: i64,
    pub last: i64,
    pub plays: i64,
    pub seconds: f64,
    pub month: f64,
}

pub struct Album<'a> {
    pub album: &'a str,
    pub artist: &'a str,
    pub cover: Option<&'a str>,
    pub url: Option<&'a str>,
}

fn normal(s: &str) -> String {
    s.split_whitespace().collect::<Vec<_>>().join(" ").to_lowercase()
}

const MONTH: &str = "strftime('%Y-%m', ?1 / 1000, 'unixepoch', 'localtime')";

pub struct Db(Mutex<Connection>);

impl Db {
    pub fn open(file: &Path) -> rusqlite::Result<Db> {
        Db::with(Connection::open(file)?)
    }

    fn with(c: Connection) -> rusqlite::Result<Db> {
        c.execute_batch(
            "PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;
             CREATE TABLE IF NOT EXISTS disc (
               id TEXT PRIMARY KEY, album_key TEXT NOT NULL, album TEXT NOT NULL, artist TEXT NOT NULL,
               cover TEXT, url TEXT, first INTEGER NOT NULL, last INTEGER NOT NULL,
               plays INTEGER NOT NULL, seconds REAL NOT NULL, month_key TEXT NOT NULL, month REAL NOT NULL);
             CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, value TEXT, at INTEGER NOT NULL);",
        )?;
        Ok(Db(Mutex::new(c)))
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, Connection> {
        self.0.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// `now` is Date.now(). A disc is only born with a play, so a forgotten one stays gone until the next.
    pub fn heard(&self, a: &Album, h: &Heard, now: i64) -> rusqlite::Result<()> {
        let c = self.lock();
        let key = normal(a.album);
        let mut id = hash(format!("{key}\x1f{}", normal(a.artist)).as_bytes())[..16].to_string();
        // Songs of one album by different artists share the cover: one disc.
        let known: bool = c.query_row("SELECT EXISTS(SELECT 1 FROM disc WHERE id = ?)", [&id], |r| r.get(0))?;
        if !known {
            let same = c
                .query_row("SELECT id FROM disc WHERE album_key = ? AND cover = ?", params![key, a.cover], |r| r.get(0))
                .optional()?;
            if let Some(same) = same {
                id = same;
            }
        }
        if h.play {
            c.execute(
                &format!("INSERT OR IGNORE INTO disc VALUES (?2, ?3, ?4, ?5, NULL, NULL, ?1, ?1, 0, 0, {MONTH}, 0)"),
                params![now, id, key, a.album, a.artist],
            )?;
        }
        c.execute(
            &format!(
                "UPDATE disc SET cover = coalesce(?3, cover), url = coalesce(?4, url), last = ?1, plays = plays + ?5,
                 seconds = seconds + ?6, month = CASE WHEN month_key = {MONTH} THEN month ELSE 0 END + ?6,
                 month_key = {MONTH} WHERE id = ?2"
            ),
            params![now, id, a.cover, a.url, h.play as i64, h.seconds],
        )?;
        Ok(())
    }

    pub fn discs(&self, now: i64) -> rusqlite::Result<Vec<Disc>> {
        let c = self.lock();
        let mut q = c.prepare(&format!(
            "SELECT id, album, artist, cover, url, first, last, plays, seconds,
             CASE WHEN month_key = {MONTH} THEN month ELSE 0.0 END FROM disc ORDER BY last DESC"
        ))?;
        let rows = q.query_map([now], |r| {
            Ok(Disc {
                id: r.get(0)?,
                album: r.get(1)?,
                artist: r.get(2)?,
                cover: r.get(3)?,
                url: r.get(4)?,
                first: r.get(5)?,
                last: r.get(6)?,
                plays: r.get(7)?,
                seconds: r.get(8)?,
                month: r.get(9)?,
            })
        })?;
        rows.collect()
    }

    pub fn url(&self, disc: &str) -> Option<String> {
        self.lock().query_row("SELECT url FROM disc WHERE id = ?", [disc], |r| r.get(0)).ok().flatten()
    }

    pub fn forget(&self, disc: &str) -> rusqlite::Result<()> {
        self.lock().execute("DELETE FROM disc WHERE id = ?", [disc]).map(drop)
    }

    pub fn covers(&self) -> rusqlite::Result<Vec<String>> {
        let c = self.lock();
        let mut q = c.prepare("SELECT cover FROM disc WHERE cover IS NOT NULL")?;
        let rows = q.query_map([], |r| r.get(0))?;
        rows.collect()
    }

    /// The cached value (`None` inside = "there is none") and when it was written.
    pub fn cached(&self, key: &str) -> Option<(Option<String>, i64)> {
        let c = self.lock();
        c.query_row("SELECT value, at FROM cache WHERE key = ?", [key], |r| Ok((r.get(0)?, r.get(1)?))).ok()
    }

    pub fn cache(&self, key: &str, value: Option<&str>, now: i64) {
        let _ = self.lock().execute("INSERT OR REPLACE INTO cache VALUES (?, ?, ?)", params![key, value, now]);
    }

    #[cfg(test)]
    pub fn memory() -> Db {
        Db::with(Connection::open_in_memory().unwrap()).unwrap()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const DAY: i64 = 86_400_000;

    fn run(c: &mut Counter, from: u64, to: u64, playing: bool, position: impl Fn(u64) -> f64) -> (f64, u32) {
        (from..to).fold((0.0, 0), |(s, p), t| {
            match c.step(Duration::from_secs(t), "a", playing, position(t), 200.0, true) {
                Some(h) => (s + h.seconds, p + h.play as u32),
                None => (s, p),
            }
        })
    }

    #[test]
    fn a_play_takes_thirty_seconds_really_heard() {
        let mut c = Counter::default();
        assert_eq!(run(&mut c, 0, 30, true, |t| t as f64), (0.0, 0));
        assert_eq!(run(&mut c, 30, 41, true, |t| t as f64), (40.0, 1));
        // The pause is not heard: only the second that led up to it.
        assert_eq!(run(&mut c, 41, 100, false, |_| 40.0), (1.0, 0));
        assert_eq!(run(&mut c, 100, 101, true, |_| 40.0), (0.0, 0));
        // A seek forward adds nothing.
        assert_eq!(run(&mut c, 101, 102, true, |_| 180.0), (1.0, 0));
        // An hour asleep (or a clock jump) adds one capped step.
        assert_eq!(run(&mut c, 3700, 3701, true, |_| 181.0), (2.0, 0));
    }

    #[test]
    fn repeat_one_and_late_album() {
        let mut c = Counter::default();
        assert_eq!(run(&mut c, 0, 200, true, |t| t as f64).1, 1);
        assert_eq!(run(&mut c, 200, 240, true, |t| (t - 200) as f64).1, 1);
        let mut late = Counter::default();
        for t in 0..40 {
            assert_eq!(late.step(Duration::from_secs(t), "b", true, 0.0, 200.0, false), None);
        }
        assert!(late.step(Duration::from_secs(40), "b", true, 40.0, 200.0, true).unwrap().play);
    }

    fn album<'a>(album: &'a str, artist: &'a str, cover: Option<&'a str>) -> Album<'a> {
        Album { album, artist, cover, url: None }
    }

    #[test]
    fn what_is_the_same_disc() {
        let db = Db::memory();
        let play = Heard { seconds: 30.0, play: true };
        db.heard(&album("Paper Harbours", "The Invented", Some("c1")), &play, DAY).unwrap();
        db.heard(&album("  paper   HARBOURS ", "the invented", None), &play, DAY).unwrap();
        db.heard(&album("Paper Harbours", "A Guest", Some("c1")), &play, DAY).unwrap();
        db.heard(&album("Paper Harbours", "Somebody Else", Some("c2")), &play, DAY).unwrap();
        db.heard(&album("Paper Harbours", "Nobody", None), &play, DAY).unwrap();
        let discs = db.discs(DAY).unwrap();
        assert_eq!(discs.len(), 3);
        let first = discs.iter().find(|d| d.artist == "The Invented").unwrap();
        assert_eq!((first.plays, first.seconds, first.month), (3, 90.0, 90.0));
        assert_eq!(first.cover.as_deref(), Some("c1"));
    }

    #[test]
    fn months_and_forgetting() {
        let db = Db::memory();
        let a = album("One", "Two", None);
        db.heard(&a, &Heard { seconds: 30.0, play: true }, 10 * DAY).unwrap();
        db.heard(&a, &Heard { seconds: 5.0, play: false }, 50 * DAY).unwrap();
        let disc = &db.discs(50 * DAY).unwrap()[0];
        assert_eq!((disc.seconds, disc.month, disc.first, disc.last), (35.0, 5.0, 10 * DAY, 50 * DAY));
        assert_eq!(db.discs(100 * DAY).unwrap()[0].month, 0.0);
        db.forget(&disc.id).unwrap();
        db.heard(&a, &Heard { seconds: 1.0, play: false }, 50 * DAY).unwrap();
        assert!(db.discs(50 * DAY).unwrap().is_empty());
    }
}
