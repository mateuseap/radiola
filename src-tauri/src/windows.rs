//! Windows: the system's media transport controls. Polled; there is no volume and no URL here.

use std::{collections::HashMap, sync::Arc, time::SystemTime};

use windows::{
    Media::{
        Control::{
            GlobalSystemMediaTransportControlsSession as Session,
            GlobalSystemMediaTransportControlsSessionManager as Manager,
            GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
        },
        MediaPlaybackAutoRepeatMode as Mode,
    },
    Storage::Streams::{DataReader, IRandomAccessStreamReference},
};

use crate::model::{name, Art, Can, Open, Order, Repeat, Song};

const TICKS: f64 = 1e7; // WinRT time is in 100 ns
const EPOCH: i64 = 116_444_736_000_000_000; // 1970 in WinRT ticks

type Thumbnail = (String, u8, Option<Arc<Vec<u8>>>); // song id, looks so far, cover

#[derive(Default)]
pub struct System {
    manager: Option<Manager>,
    // per player
    art: HashMap<String, Thumbnail>,
}

impl System {
    pub fn new(_wake: impl Fn() + Clone + Send + 'static) -> System {
        System::default()
    }

    fn sessions(&mut self) -> Vec<(String, Session)> {
        if self.manager.is_none() {
            self.manager = Manager::RequestAsync().and_then(|op| op.get()).ok();
        }
        let Some(list) = self.manager.as_ref().and_then(|m| m.GetSessions().ok()) else { return Vec::new() };
        let mut out: Vec<(String, Session)> = Vec::new();
        for session in list {
            let Ok(app) = session.SourceAppUserModelId() else { continue };
            let app = app.to_string_lossy();
            let twins = out.iter().filter(|(id, _)| id.split('#').next() == Some(&app)).count();
            let id = if twins == 0 { app } else { format!("{app}#{twins}") };
            out.push((id, session));
        }
        out
    }

    pub fn players(&mut self) -> Vec<Open> {
        self.sessions().into_iter().filter_map(|(id, s)| self.read(id, &s).ok()).collect()
    }

    fn read(&mut self, id: String, s: &Session) -> windows::core::Result<Open> {
        let info = s.GetPlaybackInfo()?;
        let controls = info.Controls()?;
        let playing = info.PlaybackStatus()? == Status::Playing;
        let timeline = s.GetTimelineProperties()?;
        let start = timeline.StartTime()?.Duration;
        let mut position = (timeline.Position()?.Duration - start) as f64 / TICKS;
        let duration = (timeline.EndTime()?.Duration - start).max(0) as f64 / TICKS;
        // The position is as old as the last update of the timeline.
        let updated = timeline.LastUpdatedTime()?.UniversalTime;
        if playing && updated > EPOCH {
            let now = SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).map_or(0, |d| d.as_nanos() / 100);
            position += ((now as i64 + EPOCH - updated).max(0)) as f64 / TICKS;
        }
        if duration > 0.0 {
            position = position.min(duration);
        }

        let mut song = None;
        if let Ok(p) = s.TryGetMediaPropertiesAsync().and_then(|op| op.get()) {
            let title = p.Title()?.to_string_lossy();
            if !title.is_empty() {
                let mut found = Song {
                    title,
                    artist: p.Artist()?.to_string_lossy(),
                    album: p.AlbumTitle()?.to_string_lossy(),
                    album_artist: p.AlbumArtist()?.to_string_lossy(),
                    url: None,
                    duration,
                    art: None,
                };
                let key = found.id();
                let slot = self.art.entry(id.clone()).or_default();
                if slot.0 != key {
                    *slot = (key, 0, None);
                }
                // The thumbnail often lags behind the title, so look a few times.
                if slot.1 < 4 {
                    slot.1 += 1;
                    if let Ok(bytes) = p.Thumbnail().and_then(|t| thumbnail(&t)) {
                        slot.2 = Some(Arc::new(bytes));
                    }
                }
                found.art = slot.2.clone().map(Art::Bytes);
                song = Some(found);
            }
        }

        Ok(Open {
            name: name(id.split('#').next().unwrap_or(&id), None),
            id,
            playing,
            song,
            position: position.max(0.0),
            can: Can {
                toggle: controls.IsPlayPauseToggleEnabled()?
                    || controls.IsPlayEnabled()?
                    || controls.IsPauseEnabled()?,
                next: controls.IsNextEnabled()?,
                previous: controls.IsPreviousEnabled()?,
                seek: controls.IsPlaybackPositionEnabled()?,
            },
            shuffle: info.IsShuffleActive().and_then(|r| r.Value()).ok(),
            repeat: info.AutoRepeatMode().and_then(|r| r.Value()).ok().map(|m| match m {
                Mode::Track => Repeat::One,
                Mode::List => Repeat::All,
                _ => Repeat::Off,
            }),
            volume: None,
        })
    }

    pub fn order(&mut self, id: &str, order: Order) {
        let Some((_, s)) = self.sessions().into_iter().find(|(i, _)| i == id) else { return };
        let done = match order {
            Order::Toggle => s.TryTogglePlayPauseAsync(),
            Order::Next => s.TrySkipNextAsync(),
            Order::Previous => s.TrySkipPreviousAsync(),
            Order::Seek { to } => {
                let start = s.GetTimelineProperties().and_then(|t| t.StartTime()).map_or(0, |t| t.Duration);
                s.TryChangePlaybackPositionAsync(start + (to.max(0.0) * TICKS) as i64)
            }
            Order::Shuffle { to } => s.TryChangeShuffleActiveAsync(to),
            Order::Repeat { to } => s.TryChangeAutoRepeatModeAsync(match to {
                Repeat::Off => Mode::None,
                Repeat::All => Mode::List,
                Repeat::One => Mode::Track,
            }),
            Order::Volume { .. } => return,
        };
        if let Err(e) = done.and_then(|op| op.get()) {
            eprintln!("radiola: {id} refused {order:?}: {e}");
        }
    }

    /// Nothing to tell a player here: the caller uses the system opener.
    pub fn open(&mut self, _uri: &str) -> bool {
        false
    }
}

fn thumbnail(reference: &IRandomAccessStreamReference) -> windows::core::Result<Vec<u8>> {
    let stream = reference.OpenReadAsync()?.get()?;
    let size = stream.Size()?.min(crate::covers::LIMIT as u64) as u32;
    let reader = DataReader::CreateDataReader(&stream)?;
    let read = reader.LoadAsync(size)?.get()?;
    let mut bytes = vec![0; read as usize];
    reader.ReadBytes(&mut bytes)?;
    Ok(bytes)
}
