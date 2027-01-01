//! Covers: fetched, checked, shrunk and kept as `<sha256 of the JPEG>` in the app data folder.

use std::{
    fs,
    io::{Cursor, Read},
    path::Path,
    time::Duration,
};

use base64::Engine;
use image::{codecs::jpeg::JpegEncoder, ImageFormat, ImageReader, Limits};

use crate::model::{hash, Art};

pub const LIMIT: usize = 10 * 1024 * 1024;

pub fn agent() -> ureq::Agent {
    ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(8)))
        .user_agent(concat!("Radiola/", env!("CARGO_PKG_VERSION")))
        .build()
        .into()
}

/// What makes this art different from the last one seen. A file can be rewritten under the same name.
pub fn key(art: &Art) -> String {
    match art {
        Art::Bytes(b) => hash(b),
        Art::Url(u) => match url::Url::parse(u).ok().and_then(|u| u.to_file_path().ok()) {
            Some(p) => {
                let stamp = fs::metadata(p).map(|m| (m.len(), m.modified().ok()));
                format!("{u} {:?}", stamp.ok())
            }
            None => u.clone(),
        },
    }
}

fn fetch(url: &str) -> Option<Vec<u8>> {
    if url.starts_with("http://") || url.starts_with("https://") {
        let body = agent().get(url).call().ok()?.into_body();
        return body.into_with_config().limit(LIMIT as u64).read_to_vec().ok();
    }
    if let Some(data) = url.strip_prefix("data:") {
        let (kind, data) = data.split_once(',')?;
        if !kind.ends_with(";base64") || data.len() > LIMIT / 3 * 4 + 4 {
            return None;
        }
        return base64::engine::general_purpose::STANDARD.decode(data).ok();
    }
    let path = url::Url::parse(url).ok().filter(|u| u.scheme() == "file")?.to_file_path().ok()?;
    // Not a pipe, not /dev/zero.
    if !fs::metadata(&path).ok()?.is_file() {
        return None;
    }
    let mut bytes = Vec::new();
    fs::File::open(path).ok()?.take(LIMIT as u64 + 1).read_to_end(&mut bytes).ok()?;
    Some(bytes)
}

fn shrink(bytes: &[u8]) -> Option<Vec<u8>> {
    if bytes.len() > LIMIT {
        return None;
    }
    let mut reader = ImageReader::new(Cursor::new(bytes)).with_guessed_format().ok()?;
    if !matches!(reader.format()?, ImageFormat::Jpeg | ImageFormat::Png | ImageFormat::WebP) {
        return None;
    }
    let mut limits = Limits::default();
    limits.max_image_width = Some(8000);
    limits.max_image_height = Some(8000);
    limits.max_alloc = Some(256 * 1024 * 1024);
    reader.limits(limits);
    let mut image = reader.decode().ok()?;
    if image.width() > 640 || image.height() > 640 {
        image = image.thumbnail(640, 640);
    }
    let mut out = Vec::new();
    image.to_rgb8().write_with_encoder(JpegEncoder::new_with_quality(&mut out, 88)).ok()?;
    Some(out)
}

/// Returns the name under which the cover is now kept.
pub fn keep(dir: &Path, art: &Art) -> Option<String> {
    let jpeg = match art {
        Art::Bytes(b) => shrink(b),
        Art::Url(u) => shrink(&fetch(u)?),
    }?;
    let name = hash(&jpeg);
    let file = dir.join(&name);
    if !file.exists() {
        fs::create_dir_all(dir).ok()?;
        let half = dir.join(format!("{name}.part"));
        fs::write(&half, &jpeg).ok()?;
        fs::rename(half, file).ok()?;
    }
    Some(name)
}

/// Only a hash names a cover, so nothing else on the disk can be asked for.
pub fn read(dir: &Path, name: &str) -> Option<Vec<u8>> {
    let is_hash = name.len() == 64 && name.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'));
    is_hash.then(|| fs::read(dir.join(name)).ok()).flatten()
}

/// Drops the covers no disc uses (videos, radios, forgotten albums).
pub fn sweep(dir: &Path, used: &[String]) {
    for entry in fs::read_dir(dir).into_iter().flatten().flatten() {
        if !used.iter().any(|u| entry.file_name() == u.as_str()) {
            let _ = fs::remove_file(entry.path());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;

    fn png(side: u32) -> Vec<u8> {
        let mut out = Cursor::new(Vec::new());
        image::RgbImage::new(side, side).write_to(&mut out, ImageFormat::Png).unwrap();
        out.into_inner()
    }

    fn dir(name: &str) -> std::path::PathBuf {
        let d = std::env::temp_dir().join(format!("radiola-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        d
    }

    #[test]
    fn a_good_cover_is_shrunk_and_served() {
        let d = dir("good");
        let data = format!("data:image/png;base64,{}", base64::engine::general_purpose::STANDARD.encode(png(900)));
        let name = keep(&d, &Art::Url(data)).unwrap();
        let jpeg = read(&d, &name).unwrap();
        let image = image::load_from_memory_with_format(&jpeg, ImageFormat::Jpeg).unwrap();
        assert_eq!((image.width(), image.height()), (640, 640));

        let file = d.join("a picture.png");
        fs::write(&file, png(10)).unwrap();
        let url = url::Url::from_file_path(&file).unwrap().to_string();
        assert!(keep(&d, &Art::Url(url)).is_some());

        sweep(&d, std::slice::from_ref(&name));
        assert_eq!(fs::read_dir(&d).unwrap().count(), 1);
        fs::remove_dir_all(d).unwrap();
    }

    #[test]
    fn hostile_and_oversized_are_refused() {
        let d = dir("bad");
        let bytes = |b: Vec<u8>| keep(&d, &Art::Bytes(Arc::new(b)));
        assert!(bytes(b"<svg onload=alert(1)>".to_vec()).is_none());
        assert!(bytes(b"GIF89a\x01\x00\x01\x00".to_vec()).is_none());
        assert!(bytes(b"\x89PNG\r\n\x1a\ngarbage".to_vec()).is_none());
        let mut big = png(4);
        big.resize(LIMIT + 1, 0);
        assert!(bytes(big.clone()).is_none());
        assert!(bytes(png(9000)).is_none(), "too many pixels");
        fs::create_dir_all(&d).unwrap();
        fs::write(d.join("big"), big).unwrap();
        let url = url::Url::from_file_path(d.join("big")).unwrap().to_string();
        assert!(keep(&d, &Art::Url(url)).is_none());
        for url in ["file:///dev/zero", "ftp://host/a.png", "javascript:alert(1)", "/etc/passwd"] {
            assert!(keep(&d, &Art::Url(url.into())).is_none(), "{url}");
        }
        fs::remove_dir_all(d).unwrap();
    }

    #[test]
    fn only_hashes_are_served() {
        let d = dir("names");
        fs::create_dir_all(&d).unwrap();
        fs::write(d.join("secret"), "x").unwrap();
        for name in ["secret", "../secret", "..%2Fsecret", "/etc/passwd", &"A".repeat(64), &"../".repeat(22)[..64]] {
            assert!(read(&d, name).is_none(), "{name}");
        }
        fs::remove_dir_all(d).unwrap();
    }
}
