//! Is there a newer release? Asked at most once a day; any failure is silence.

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::collection::Db;

const LATEST: &str = "https://api.github.com/repos/mateuseap/radiola/releases/latest";

#[derive(Serialize, Deserialize, Debug)]
pub struct Release {
    pub version: String,
    pub url: String,
}

fn numbers(v: &str) -> Vec<u32> {
    v.split('.').map(|n| n.parse().unwrap_or(0)).collect()
}

fn newer(json: &str) -> Option<Release> {
    let r: Release = serde_json::from_str(json).ok()?;
    (numbers(&r.version) > numbers(env!("CARGO_PKG_VERSION"))).then_some(r)
}

fn latest() -> Option<String> {
    let v: Value = crate::covers::agent().get(LATEST).call().ok()?.body_mut().read_json().ok()?;
    let url = v["html_url"].as_str().filter(|u| u.starts_with("https://github.com/"))?;
    let version = v["tag_name"].as_str()?.trim_start_matches('v');
    serde_json::to_string(&Release { version: version.into(), url: url.into() }).ok()
}

pub fn check(db: &Db, now: i64) -> Option<Release> {
    match db.cached("release") {
        Some((json, at)) if (0..86_400_000).contains(&(now - at)) => newer(&json?),
        _ => {
            let json = latest();
            db.cache("release", json.as_deref(), now);
            newer(&json?)
        }
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn only_a_higher_version_is_news() {
        let at = |v| super::newer(&format!(r#"{{"version":"{v}","url":"u"}}"#)).is_some();
        assert!(at("1.10.0") && at("2.0"));
        assert!(!at(env!("CARGO_PKG_VERSION")) && !at("0.9.9"));
    }
}
