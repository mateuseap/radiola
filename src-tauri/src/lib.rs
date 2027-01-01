pub mod model;

#[cfg(target_os = "linux")]
#[path = "mpris.rs"]
pub mod system;
#[cfg(target_os = "windows")]
#[path = "windows.rs"]
pub mod system;
#[cfg(target_os = "macos")]
#[path = "macos.rs"]
pub mod system;

mod collection;
mod covers;
mod engine;
mod lyrics;
mod update;

use std::{
    path::PathBuf,
    sync::{mpsc, Arc, Mutex},
    time::{Duration, SystemTime},
};

use tauri::{http, Manager, State};
use tauri_plugin_opener::OpenerExt;

use crate::{
    collection::{Db, Disc},
    engine::Msg,
    model::Order,
};

struct App {
    db: Arc<Db>,
    engine: mpsc::Sender<Msg>,
    state: Arc<Mutex<model::State>>,
}

fn now() -> i64 {
    SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).map_or(0, |d| d.as_millis() as i64)
}

/// What the player is asked to open. Nothing but Spotify and YouTube Music.
fn playable(url: &str) -> Option<String> {
    if let Some(path) = url.strip_prefix("https://open.spotify.com/") {
        let path = path.split(['?', '#']).next().unwrap_or_default();
        return playable(&format!("spotify:{}", path.trim_end_matches('/').replace('/', ":")));
    }
    let spotify = url.strip_prefix("spotify:").is_some_and(|rest| {
        !rest.is_empty() && rest.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b':' | b'-' | b'_'))
    });
    (spotify || url.starts_with("https://music.youtube.com/")).then(|| url.to_string())
}

#[tauri::command]
fn current(app: State<App>) -> model::State {
    app.state.lock().unwrap_or_else(|e| e.into_inner()).clone()
}

#[tauri::command]
fn order(app: State<App>, order: Order) {
    let _ = app.engine.send(Msg::Order(order));
}

#[tauri::command]
fn choose(app: State<App>, source: Option<String>) {
    let _ = app.engine.send(Msg::Choose(source));
}

#[tauri::command(async)]
fn discs(app: State<App>) -> Result<Vec<Disc>, String> {
    app.db.discs(now()).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn forget(app: State<App>, disc: String) -> Result<(), String> {
    app.db.forget(&disc).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn put_on(handle: tauri::AppHandle, app: State<App>, disc: String) -> bool {
    let Some(uri) = app.db.url(&disc).as_deref().and_then(playable) else { return false };
    let (reply, told) = mpsc::channel();
    let _ = app.engine.send(Msg::Open(uri.clone(), reply));
    told.recv_timeout(Duration::from_secs(5)).unwrap_or(false) || handle.opener().open_url(uri, None::<&str>).is_ok()
}

#[tauri::command(async)]
fn lyrics(app: State<App>, track: lyrics::Wanted) -> Option<lyrics::Lyrics> {
    let base = std::env::var("RADIOLA_LRCLIB").unwrap_or_else(|_| "https://lrclib.net".into());
    lyrics::find(&app.db, base.trim_end_matches('/'), &track, now())
}

#[tauri::command(async)]
fn new_version(app: State<App>) -> Option<update::Release> {
    update::check(&app.db, now())
}

#[tauri::command(async)]
fn open_link(handle: tauri::AppHandle, url: String) -> bool {
    url.starts_with("https://") && handle.opener().open_url(url, None::<&str>).is_ok()
}

fn cover(dir: &std::path::Path, path: &str) -> http::Response<Vec<u8>> {
    let (status, body) = match covers::read(dir, path.trim_start_matches('/')) {
        Some(bytes) => (200, bytes),
        None => (404, Vec::new()),
    };
    http::Response::builder()
        .status(status)
        .header("Content-Type", "image/jpeg")
        .header("Access-Control-Allow-Origin", "*")
        .body(body)
        .expect("fixed headers")
}

pub fn run() {
    tauri::Builder::default()
        // First, so a second launch stops before doing anything else.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.show();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        // Used from Rust only: the page gets no opener permission.
        .plugin(tauri_plugin_opener::Builder::new().open_js_links_on_click(false).build())
        .register_uri_scheme_protocol("cover", |ctx, request| {
            let dir: PathBuf = ctx.app_handle().path().app_data_dir().unwrap_or_default().join("covers");
            cover(&dir, request.uri().path())
        })
        .setup(|app| {
            let data = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data)?;
            let db = Arc::new(Db::open(&data.join("radiola.db"))?);
            let covers = data.join("covers");
            covers::sweep(&covers, &db.covers()?);
            let state = Arc::new(Mutex::new(model::State::default()));
            let engine = engine::start(app.handle().clone(), db.clone(), covers, state.clone());
            app.manage(App { db, engine, state });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            current,
            order,
            choose,
            discs,
            put_on,
            forget,
            lyrics,
            new_version,
            open_link
        ])
        .run(tauri::generate_context!())
        .expect("Radiola could not start");
}

#[cfg(test)]
mod tests {
    use super::playable;

    #[test]
    fn only_known_addresses_are_played() {
        assert_eq!(playable("https://open.spotify.com/track/4abc?si=1").unwrap(), "spotify:track:4abc");
        assert_eq!(playable("spotify:album:9Z").unwrap(), "spotify:album:9Z");
        assert!(playable("https://music.youtube.com/watch?v=a").is_some());
        for bad in [
            "file:///etc/passwd",
            "http://music.youtube.com/watch",
            "https://music.youtube.com.evil.example/",
            "https://open.spotify.com.evil.example/track/1",
            "https://youtube.com/watch",
            "spotify:",
            "spotify:track:1 --flag",
            "javascript:alert(1)",
        ] {
            assert_eq!(playable(bad), None, "{bad}");
        }
    }

    #[test]
    fn the_cover_scheme_refuses_traversal() {
        let r = super::cover(std::path::Path::new("/tmp"), "/../etc/passwd");
        assert_eq!(r.status(), 404);
        assert_eq!(r.headers()["Access-Control-Allow-Origin"], "*");
    }
}
