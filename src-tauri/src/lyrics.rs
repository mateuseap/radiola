//! Lyrics from lrclib.net, cached. "None found" is remembered for a day.

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::collection::Db;

const DAY: i64 = 86_400_000;

#[derive(Serialize, Deserialize, Debug, PartialEq)]
pub struct Line {
    pub at: f64,
    pub text: String,
}

#[derive(Serialize, Deserialize, Debug, PartialEq)]
pub struct Lyrics {
    pub synced: bool,
    pub lines: Vec<Line>,
}

#[derive(Deserialize)]
pub struct Wanted {
    pub title: String,
    pub artist: String,
    pub album: String,
    pub duration: f64,
}

fn stamp(tag: &str) -> Option<f64> {
    let (m, s) = tag.split_once(':')?;
    let s = s.replacen(':', ".", 1); // some files write mm:ss:cc
    if !s.starts_with(|c: char| c.is_ascii_digit()) {
        return None;
    }
    Some(m.parse::<u32>().ok()? as f64 * 60.0 + s.parse::<f64>().ok()?)
}

pub fn lrc(text: &str) -> Vec<Line> {
    let mut lines = Vec::new();
    let mut offset = 0.0;
    for mut rest in text.lines().map(str::trim) {
        let mut stamps = Vec::new();
        while let Some((tag, after)) = rest.strip_prefix('[').and_then(|r| r.split_once(']')) {
            if let Some(at) = stamp(tag) {
                stamps.push(at);
            } else if let Some(ms) = tag.strip_prefix("offset:") {
                offset = ms.trim().parse::<f64>().unwrap_or(0.0) / 1000.0;
            } else if stamps.is_empty() && tag.contains(':') {
                // another header: [ar:...], [ti:...]
            } else {
                break; // "[Chorus]" is part of the words
            }
            rest = after;
        }
        let words = rest.trim();
        lines.extend(stamps.into_iter().map(|at| Line { at, text: words.to_string() }));
    }
    // A positive offset shows the words sooner.
    lines.iter_mut().for_each(|l| l.at = (l.at - offset).max(0.0));
    lines.sort_by(|a, b| a.at.total_cmp(&b.at));
    lines
}

fn parse(v: &Value) -> Option<Lyrics> {
    let field = |k: &str| v[k].as_str().filter(|s| !s.trim().is_empty());
    if let Some(lines) = field("syncedLyrics").map(lrc).filter(|l| !l.is_empty()) {
        return Some(Lyrics { synced: true, lines });
    }
    let lines = field("plainLyrics")?.lines().map(|l| Line { at: 0.0, text: l.trim().into() }).collect();
    Some(Lyrics { synced: false, lines })
}

/// `Ok(None)`: the service has nothing. `Err`: it could not be asked.
fn ask(base: &str, w: &Wanted) -> Result<Option<Lyrics>, ureq::Error> {
    let agent = crate::covers::agent();
    let duration = w.duration.round().to_string();
    let mut get = agent.get(format!("{base}/api/get")).query("artist_name", &w.artist).query("track_name", &w.title);
    if !w.album.is_empty() {
        get = get.query("album_name", &w.album);
    }
    if w.duration > 0.0 {
        get = get.query("duration", &duration);
    }
    match get.call() {
        Ok(mut r) => {
            if let Some(found) = parse(&r.body_mut().read_json()?) {
                return Ok(Some(found));
            }
        }
        Err(ureq::Error::StatusCode(400 | 404)) => {}
        Err(e) => return Err(e),
    }
    let found: Vec<Value> = agent
        .get(format!("{base}/api/search"))
        .query("artist_name", &w.artist)
        .query("track_name", &w.title)
        .call()?
        .body_mut()
        .read_json()?;
    // A different length is a different recording, and its stamps would be off.
    let close = |v: &&Value| w.duration <= 0.0 || v["duration"].as_f64().is_none_or(|d| (d - w.duration).abs() <= 3.0);
    let found: Vec<Lyrics> = found.iter().filter(close).filter_map(parse).collect();
    let best = found.iter().position(|l| l.synced).unwrap_or(0);
    Ok(found.into_iter().nth(best))
}

pub fn find(db: &Db, base: &str, w: &Wanted, now: i64) -> Option<Lyrics> {
    let key = format!("lyrics\x1f{}\x1f{}\x1f{}\x1f{}", w.artist, w.title, w.album, w.duration.round()).to_lowercase();
    match db.cached(&key) {
        Some((Some(json), _)) => return serde_json::from_str(&json).ok(),
        Some((None, at)) if now - at < DAY => return None,
        _ => {}
    }
    let found = ask(base, w).ok()?;
    let json = found.as_ref().and_then(|l| serde_json::to_string(l).ok());
    db.cache(&key, json.as_deref(), now);
    found
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        io::{BufRead, BufReader, Write},
        net::TcpListener,
        sync::{Arc, Mutex},
    };

    #[test]
    fn lrc_parsing() {
        let lines =
            lrc("[ar:Nobody]\n[offset:+500]\n[00:12.50][01:00.250] Twice\n[00:05]\n[00:20.00][Chorus]\nno stamp\n");
        let got: Vec<(f64, &str)> = lines.iter().map(|l| (l.at, l.text.as_str())).collect();
        assert_eq!(got, [(4.5, ""), (12.0, "Twice"), (19.5, "[Chorus]"), (59.75, "Twice")]);
    }

    /// A local stand-in for the service; the real one is never asked in tests.
    fn server(answers: Vec<(u16, &'static str)>) -> (String, Arc<Mutex<Vec<String>>>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        let seen = Arc::new(Mutex::new(Vec::new()));
        let log = seen.clone();
        std::thread::spawn(move || {
            for ((status, body), stream) in answers.into_iter().zip(listener.incoming()) {
                let mut stream = stream.unwrap();
                let mut head = String::new();
                let mut reader = BufReader::new(stream.try_clone().unwrap());
                while reader.read_line(&mut head).unwrap() > 2 {}
                log.lock().unwrap().push(head);
                let reply =
                    format!("HTTP/1.1 {status} X\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len());
                stream.write_all(reply.as_bytes()).unwrap();
            }
        });
        (base, seen)
    }

    fn wanted(title: &str) -> Wanted {
        Wanted { title: title.into(), artist: "The Invented".into(), album: "Paper Harbours".into(), duration: 200.4 }
    }

    #[test]
    fn asks_then_searches_then_remembers() {
        let (base, seen) = server(vec![
            (404, "{}"),
            (
                200,
                r#"[{"duration":90,"syncedLyrics":"[00:01.00]wrong"},{"duration":201,"plainLyrics":"a"},{"duration":199,"syncedLyrics":"[00:01.00]made up"}]"#,
            ),
            (404, "{}"),
            (200, "[]"),
            (500, ""),
        ]);
        let db = Db::memory();
        let found = find(&db, &base, &wanted("One"), 0).unwrap();
        assert_eq!(found.lines, [Line { at: 1.0, text: "made up".into() }]);
        assert_eq!(find(&db, &base, &wanted("One"), 0), Some(found));
        assert_eq!(find(&db, &base, &wanted("Two"), 0), None);
        assert_eq!(find(&db, &base, &wanted("Two"), DAY - 1), None);
        // A failure is not remembered as "none".
        assert_eq!(find(&db, &base, &wanted("Three"), 0), None);
        assert!(db.cached("lyrics\x1fthe invented\x1fthree\x1fpaper harbours\x1f200").is_none());
        let seen = seen.lock().unwrap();
        assert_eq!(seen.len(), 5);
        assert!(
            seen[0].starts_with(
                "GET /api/get?artist_name=The%20Invented&track_name=One&album_name=Paper%20Harbours&duration=200 "
            ),
            "{}",
            seen[0]
        );
        assert!(seen[0].to_lowercase().contains(concat!("user-agent: radiola/", env!("CARGO_PKG_VERSION"))));
    }
}
