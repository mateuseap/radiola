//! One thread: looks at the players when told to or once a second, picks one, tells the page and counts.

use std::{
    collections::HashMap,
    path::PathBuf,
    sync::{mpsc, Arc, Mutex},
    thread,
    time::{Duration, Instant},
};

use tauri::{AppHandle, Emitter};

use crate::{
    collection::{Album, Counter, Db},
    covers,
    model::{choose, Art, Now, Order, Source, State, Track},
    now,
    system::System,
};

pub enum Msg {
    Wake,
    Order(Order),
    Choose(Option<String>),
    Open(String, mpsc::Sender<bool>),
    Cover(String, Option<String>),
}

#[derive(Default)]
struct Covers {
    // art key: tries so far, kept name
    seen: HashMap<String, (u8, Option<String>)>,
    busy: Vec<String>,
}

impl Covers {
    /// The kept name if there is one; else fetch in the background so the players are not held up.
    fn get(&mut self, art: &Art, dir: &std::path::Path, tx: &mpsc::Sender<Msg>) -> Option<String> {
        let key = covers::key(art);
        let (tries, name) = self.seen.get(&key).cloned().unwrap_or_default();
        if name.is_none() && tries < 3 && !self.busy.contains(&key) {
            self.busy.push(key.clone());
            let (art, dir, tx) = (art.clone(), dir.to_path_buf(), tx.clone());
            thread::spawn(move || {
                let name = covers::keep(&dir, &art);
                let _ = tx.send(Msg::Cover(key, name));
            });
        }
        name
    }

    fn done(&mut self, key: String, name: Option<String>) {
        self.busy.retain(|k| *k != key);
        let slot = self.seen.entry(key).or_default();
        *slot = (slot.0 + 1, name);
    }
}

pub fn start(app: AppHandle, db: Arc<Db>, dir: PathBuf, shared: Arc<Mutex<State>>) -> mpsc::Sender<Msg> {
    let (tx, rx) = mpsc::channel();
    let own = tx.clone();
    thread::spawn(move || {
        let wake = own.clone();
        let mut system = System::new(move || drop(wake.send(Msg::Wake)));
        let (mut covers, mut counter) = (Covers::default(), Counter::default());
        let (mut picked, mut last) = (None::<String>, None::<String>);
        let mut told = State::default();
        let clock = Instant::now();
        let tick = Duration::from_millis(if cfg!(target_os = "windows") { 500 } else { 1000 });
        let mut due = clock;
        loop {
            match rx.recv_timeout(due.saturating_duration_since(Instant::now())) {
                Ok(Msg::Order(order)) => {
                    if let Some(s) = &told.now.source {
                        system.order(&s.id, order);
                    }
                }
                Ok(Msg::Choose(source)) => picked = source,
                Ok(Msg::Open(uri, reply)) => drop(reply.send(system.open(&uri))),
                Ok(Msg::Cover(key, name)) => covers.done(key, name),
                // Signals come in bursts: gather them for a moment.
                Ok(Msg::Wake) => {
                    due = due.min(Instant::now() + Duration::from_millis(40));
                    continue;
                }
                Err(mpsc::RecvTimeoutError::Timeout) => {}
                Err(mpsc::RecvTimeoutError::Disconnected) => return,
            }
            due = Instant::now() + tick;

            let open = system.players();
            let at = now();

            // What is heard is counted whether or not it is the one on screen.
            let heard = choose(&open, None, last.as_deref()).filter(|p| p.playing);
            if let Some(p) = heard {
                last = Some(p.id.clone());
            }
            let counted = heard.or_else(|| open.iter().find(|p| Some(&p.id) == last.as_ref()));
            match counted.and_then(|p| Some((p, p.song.as_ref()?))) {
                Some((p, song)) => {
                    let cover = song.art.as_ref().and_then(|a| covers.get(a, &dir, &own));
                    let album = !song.album.is_empty();
                    if let Some(h) =
                        counter.step(clock.elapsed(), &song.id(), p.playing, p.position, song.duration, album)
                    {
                        let artist = if song.album_artist.is_empty() { &song.artist } else { &song.album_artist };
                        let disc =
                            Album { album: &song.album, artist, cover: cover.as_deref(), url: song.url.as_deref() };
                        if let Err(e) = db.heard(&disc, &h, at) {
                            eprintln!("radiola: the collection was not written: {e}");
                        }
                    }
                }
                None => counter = Counter::default(),
            }

            let sources: Vec<Source> =
                open.iter().map(|p| Source { id: p.id.clone(), name: p.name.clone(), playing: p.playing }).collect();
            let shown = match choose(&open, picked.as_deref(), last.as_deref()) {
                None => Now { at, ..Now::default() },
                Some(p) => Now {
                    source: sources.iter().find(|s| s.id == p.id).cloned(),
                    track: p.song.as_ref().map(|s| Track {
                        id: s.id(),
                        title: s.title.clone(),
                        artist: s.artist.clone(),
                        album: s.album.clone(),
                        cover: s.art.as_ref().and_then(|a| covers.get(a, &dir, &own)),
                        url: s.url.clone(),
                        duration: s.duration,
                    }),
                    playing: p.playing,
                    position: p.position,
                    at,
                    can: p.can,
                    shuffle: p.shuffle,
                    repeat: p.repeat,
                    volume: p.volume,
                },
            };
            let state = State { now: shown, sources };
            let changed = state.differs(&told);
            *shared.lock().unwrap_or_else(|e| e.into_inner()) = state.clone();
            if changed {
                let _ = app.emit("now", &state);
                told = state;
            }
        }
    });
    tx
}
