//! Linux: MPRIS over D-Bus. Everything is read again on each look; signals only say when to look.

use std::{collections::HashMap, thread, time::Duration};

use zbus::{
    blocking::{connection::Builder, fdo::DBusProxy, Connection, MessageIterator},
    zvariant::{ObjectPath, OwnedValue, Value},
    MatchRule,
};

use crate::model::{name, Art, Can, Open, Order, Repeat, Song};

const PREFIX: &str = "org.mpris.MediaPlayer2.";
const PATH: &str = "/org/mpris/MediaPlayer2";
const ROOT: &str = "org.mpris.MediaPlayer2";
const PLAYER: &str = "org.mpris.MediaPlayer2.Player";

type Props = HashMap<String, OwnedValue>;

pub struct System {
    bus: Option<Connection>,
}

impl System {
    /// `wake` is called whenever a player appears, leaves, changes or seeks.
    pub fn new(wake: impl Fn() + Clone + Send + 'static) -> System {
        // A player that hangs must not hang the others.
        let bus = Builder::session()
            .and_then(|b| b.method_timeout(Duration::from_secs(2)).build())
            .map_err(|e| eprintln!("radiola: no session bus: {e}"))
            .ok();
        if let Some(bus) = &bus {
            let changes = MatchRule::builder().msg_type(zbus::message::Type::Signal).path(PATH).map(|b| b.build());
            let owners = MatchRule::builder()
                .msg_type(zbus::message::Type::Signal)
                .sender("org.freedesktop.DBus")
                .and_then(|b| b.member("NameOwnerChanged"))
                .and_then(|b| b.arg0ns("org.mpris.MediaPlayer2"))
                .map(|b| b.build());
            for rule in [changes, owners].into_iter().flatten() {
                let (bus, wake) = (bus.clone(), wake.clone());
                thread::spawn(move || {
                    if let Ok(signals) = MessageIterator::for_match_rule(rule, &bus, Some(64)) {
                        signals.for_each(|_| wake());
                    }
                });
            }
        }
        System { bus }
    }

    pub fn players(&mut self) -> Vec<Open> {
        let Some(bus) = &self.bus else { return Vec::new() };
        let Ok(names) = DBusProxy::new(bus).and_then(|p| Ok(p.list_names()?)) else { return Vec::new() };
        let mut ids: Vec<&str> = names
            .iter()
            .filter_map(|n| n.as_str().strip_prefix(PREFIX))
            .filter(|n| *n != "playerctld") // a mirror of another player
            .collect();
        ids.sort_unstable();
        ids.iter().filter_map(|id| read(bus, id)).collect()
    }

    pub fn order(&mut self, id: &str, order: Order) {
        let Some(bus) = &self.bus else { return };
        let done = match order {
            Order::Toggle => call(bus, id, "PlayPause", &()),
            Order::Next => call(bus, id, "Next", &()),
            Order::Previous => call(bus, id, "Previous", &()),
            Order::Seek { to } => seek(bus, id, (to.max(0.0) * 1e6) as i64),
            Order::Volume { to } => set(bus, id, "Volume", Value::from(to.clamp(0.0, 1.0))),
            Order::Shuffle { to } => set(bus, id, "Shuffle", Value::from(to)),
            Order::Repeat { to } => {
                let v = match to {
                    Repeat::Off => "None",
                    Repeat::All => "Playlist",
                    Repeat::One => "Track",
                };
                set(bus, id, "LoopStatus", Value::from(v))
            }
        };
        if let Err(e) = done {
            eprintln!("radiola: {id} refused {order:?}: {e}");
        }
    }

    /// Ask an open Spotify to play `uri`. False when there is none to ask.
    pub fn open(&mut self, uri: &str) -> bool {
        if !uri.starts_with("spotify:") {
            return false;
        }
        let ids: Vec<String> = self.players().into_iter().map(|p| p.id).collect();
        match (&self.bus, ids.iter().find(|i| i.starts_with("spotify"))) {
            (Some(bus), Some(id)) => call(bus, id, "OpenUri", &(uri,)).is_ok(),
            _ => false,
        }
    }
}

fn call<B>(bus: &Connection, id: &str, method: &str, body: &B) -> zbus::Result<()>
where
    B: serde::Serialize + zbus::zvariant::DynamicType,
{
    bus.call_method(Some(format!("{PREFIX}{id}")), PATH, Some(PLAYER), method, body)?;
    Ok(())
}

fn set(bus: &Connection, id: &str, property: &str, value: Value) -> zbus::Result<()> {
    let to = Some(format!("{PREFIX}{id}"));
    bus.call_method(to, PATH, Some("org.freedesktop.DBus.Properties"), "Set", &(PLAYER, property, value))?;
    Ok(())
}

fn get_all(bus: &Connection, id: &str, interface: &str) -> Option<Props> {
    let to = Some(format!("{PREFIX}{id}"));
    bus.call_method(to, PATH, Some("org.freedesktop.DBus.Properties"), "GetAll", &interface)
        .ok()?
        .body()
        .deserialize()
        .ok()
}

fn seek(bus: &Connection, id: &str, to: i64) -> zbus::Result<()> {
    let props = get_all(bus, id, PLAYER).unwrap_or_default();
    let meta = metadata(&props);
    match meta.get("mpris:trackid").and_then(|v| path(v)) {
        Some(track) => call(bus, id, "SetPosition", &(track, to)),
        // Without a track id only a relative seek is possible.
        None => call(bus, id, "Seek", &(to - props.get("Position").and_then(|v| number(v)).unwrap_or(0.0) as i64)),
    }
}

fn metadata(props: &Props) -> Props {
    props.get("Metadata").and_then(|v| v.try_clone().ok()).and_then(|v| Props::try_from(v).ok()).unwrap_or_default()
}

fn path<'a>(v: &'a Value<'a>) -> Option<ObjectPath<'a>> {
    match v {
        Value::ObjectPath(p) => Some(p.clone()),
        Value::Str(s) => ObjectPath::try_from(s.as_str()).ok(),
        _ => None,
    }
}

fn text(v: &Value) -> String {
    match v {
        Value::Str(s) => s.to_string(),
        Value::Array(a) => a.iter().map(text).filter(|s| !s.is_empty()).collect::<Vec<_>>().join(", "),
        Value::Value(v) => text(v),
        _ => String::new(),
    }
}

// Players disagree about the integer type of lengths and positions.
fn number(v: &Value) -> Option<f64> {
    match v {
        Value::I64(n) => Some(*n as f64),
        Value::U64(n) => Some(*n as f64),
        Value::I32(n) => Some(*n as f64),
        Value::U32(n) => Some(*n as f64),
        Value::F64(n) => Some(*n),
        _ => None,
    }
}

fn read(bus: &Connection, id: &str) -> Option<Open> {
    let props = get_all(bus, id, PLAYER)?;
    let meta = metadata(&props);
    let word = |m: &Props, k: &str| m.get(k).map(|v| text(v)).unwrap_or_default();
    let flag = |k: &str| matches!(props.get(k).map(|v| &**v), Some(Value::Bool(true)));
    let url = Some(word(&meta, "xesam:url")).filter(|s| !s.is_empty());
    let art = Some(word(&meta, "mpris:artUrl")).filter(|s| !s.is_empty()).map(Art::Url);
    let title = word(&meta, "xesam:title");
    let song = (!title.is_empty()).then(|| Song {
        title,
        artist: word(&meta, "xesam:artist"),
        album: word(&meta, "xesam:album"),
        album_artist: word(&meta, "xesam:albumArtist"),
        url: url.clone(),
        duration: meta.get("mpris:length").and_then(|v| number(v)).unwrap_or(0.0).max(0.0) / 1e6,
        art,
    });
    let identity = get_all(bus, id, ROOT).map(|p| word(&p, "Identity")).filter(|s| !s.is_empty());
    Some(Open {
        id: id.to_string(),
        name: name(identity.as_deref().unwrap_or(id), url.as_deref()),
        playing: word(&props, "PlaybackStatus") == "Playing",
        song,
        position: props.get("Position").and_then(|v| number(v)).unwrap_or(0.0).max(0.0) / 1e6,
        can: Can {
            toggle: flag("CanPause") || flag("CanPlay"),
            next: flag("CanGoNext"),
            previous: flag("CanGoPrevious"),
            seek: flag("CanSeek"),
        },
        shuffle: props.get("Shuffle").map(|_| flag("Shuffle")),
        repeat: match word(&props, "LoopStatus").as_str() {
            "None" => Some(Repeat::Off),
            "Playlist" => Some(Repeat::All),
            "Track" => Some(Repeat::One),
            _ => None,
        },
        volume: props.get("Volume").and_then(|v| number(v)),
    })
}
