//! The Linux source against the fake player, on a private bus: the person's own players are never touched.
#![cfg(target_os = "linux")]

#[allow(dead_code)]
#[path = "../examples/fake_player.rs"]
mod fake_player;

use std::{
    process::Command,
    sync::mpsc,
    thread,
    time::{Duration, Instant},
};

use radiola_lib::{
    model::{Art, Open, Order, Repeat},
    system::System,
};

#[test]
fn follows_and_commands_a_player() {
    if std::env::var_os("RADIOLA_PRIVATE_BUS").is_none() {
        let again = Command::new("dbus-run-session")
            .arg("--")
            .arg(std::env::current_exe().unwrap())
            .env("RADIOLA_PRIVATE_BUS", "1")
            .status();
        match again {
            Ok(status) => assert!(status.success(), "failed on the private bus"),
            Err(e) => eprintln!("SKIPPED: dbus-run-session is not available ({e})"),
        }
        return;
    }

    let (tx, rx) = mpsc::channel();
    let mut system = System::new(move || {
        let _ = tx.send(());
    });
    assert!(system.players().is_empty());
    thread::sleep(Duration::from_millis(200)); // let the signal threads subscribe

    let cover = fake_player::fake::file_url(std::path::Path::new("/tmp/a cover.png"));
    let bus = fake_player::fake::serve("spotify", "Spotify", vec![cover.clone()]).unwrap();
    rx.recv_timeout(Duration::from_secs(5)).expect("told of a new player");

    let mut wait = |ok: &dyn Fn(&Open) -> bool| {
        let end = Instant::now() + Duration::from_secs(5);
        loop {
            if let Some(p) = system.players().pop().filter(|p| ok(p)) {
                return p;
            }
            assert!(Instant::now() < end, "never happened: {:?}", system.players());
            thread::sleep(Duration::from_millis(20));
        }
    };

    let p = wait(&|p| p.song.is_some());
    let song = p.song.clone().unwrap();
    assert_eq!((p.id.as_str(), p.name.as_str(), p.playing), ("spotify", "Spotify", true));
    assert_eq!(
        (song.title.as_str(), song.album.as_str(), song.duration),
        ("Low Tide Letters", "Paper Harbours", 214.0)
    );
    assert_eq!(song.artist, "The Quiet Lanterns");
    assert_eq!(song.art, Some(Art::Url(cover)));
    assert_eq!((p.shuffle, p.repeat, p.volume), (Some(false), Some(Repeat::Off), Some(0.8)));
    assert!(p.can.toggle && p.can.next && p.can.previous && p.can.seek);

    let mut other = System::new(|| {});
    while rx.try_recv().is_ok() {}
    other.order("spotify", Order::Toggle);
    rx.recv_timeout(Duration::from_secs(5)).expect("told of the pause");
    wait(&|p| !p.playing);
    other.order("spotify", Order::Seek { to: 100.0 });
    wait(&|p| (p.position - 100.0).abs() < 0.1);
    other.order("spotify", Order::Next);
    wait(&|p| p.song.as_ref().is_some_and(|s| s.title == "Salt on the Windowsill"));
    other.order("spotify", Order::Previous);
    wait(&|p| p.song.as_ref().is_some_and(|s| s.title == "Low Tide Letters"));
    other.order("spotify", Order::Volume { to: 0.25 });
    wait(&|p| p.volume == Some(0.25));
    other.order("spotify", Order::Shuffle { to: true });
    wait(&|p| p.shuffle == Some(true));
    other.order("spotify", Order::Repeat { to: Repeat::One });
    wait(&|p| p.repeat == Some(Repeat::One));
    assert!(other.open("spotify:track:fake3x2"));
    wait(&|p| p.playing && p.song.as_ref().is_some_and(|s| s.title == "Meridian"));

    while rx.try_recv().is_ok() {}
    drop(bus);
    rx.recv_timeout(Duration::from_secs(5)).expect("told of a player leaving");
    assert!(system.players().is_empty());
    assert!(!other.open("spotify:track:fake0x0"));
}
