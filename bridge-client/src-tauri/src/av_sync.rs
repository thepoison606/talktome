//! Lip sync between the picture and the sound of one received feed.
//!
//! Words used here, all in nanoseconds:
//! - media time: the RTP time of a stream, from any origin
//! - playout: the local time at which something is shown or heard, minus its media time
//! - arrival: the local time at which packets arrive, minus their media time. The
//!   smallest one of the last seconds is the same moment for both streams of a
//!   feed, whatever origin their media times have. (The sender reports of the
//!   Talktome server hold nothing better: mediasoup writes them from its own
//!   arrival times, and for sound only every five seconds.)
//!
//! Sound and picture of the same moment are `playout - arrival` after it. The
//! stream that needs longer sets that delay, the other one waits for it. Only the
//! sound of the same feed takes part; other talkers never come here.
use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, Mutex, OnceLock, Weak};
use std::time::Instant;

pub const MS: i64 = 1_000_000;
/// The most that one stream waits for the other.
pub const MAX_WAIT: i64 = 500 * MS;
/// A picture stays this long without a new one, then the output goes to black.
pub const PICTURE_HOLD: i64 = 1_500 * MS;
const SIDE_TIMEOUT: i64 = 2_000 * MS;
const WINDOW: i64 = 10_000 * MS;
const FIRST_WINDOW: i64 = 2_000 * MS;
const MEDIA_JUMP: i64 = 2_000 * MS;
const EARLIER_STEP: i64 = 12 * MS;
const EARLIER_AFTER: i64 = 3_000 * MS;
const SHOWN_JUMP: i64 = 50 * MS;

/// Nanoseconds of a clock that never jumps.
pub fn now() -> i64 {
    time_of(Instant::now())
}
pub fn time_of(instant: Instant) -> i64 {
    static START: OnceLock<Instant> = OnceLock::new();
    let start = *START.get_or_init(Instant::now);
    instant.saturating_duration_since(start).as_nanos() as i64
}

/// Watches `local time - media time` of one stream over the last seconds.
#[derive(Default)]
pub struct Window {
    values: VecDeque<(i64, i64)>,
    started: i64,
}
impl Window {
    pub fn add(&mut self, now: i64, value: i64) {
        if self
            .values
            .back()
            .is_some_and(|(_, last)| (value - last).abs() > MEDIA_JUMP)
        {
            self.values.clear(); // the sender's media time started again
        }
        if self.values.is_empty() {
            self.started = now;
        }
        self.values.push_back((now, value));
        // At the start of a stream look back less: its first packets come late
        // and say nothing about the rest.
        let length = ((now - self.started) / 2).clamp(FIRST_WINDOW, WINDOW);
        while self.values.front().is_some_and(|(at, _)| now - at > length) {
            self.values.pop_front();
        }
    }
    /// The earliest: what the way through the network takes when nothing is in it.
    pub fn earliest(&self) -> Option<i64> {
        self.values.iter().map(|(_, value)| *value).min()
    }
    /// Nearly the latest, without the 2 % that come latest: one stall must not
    /// delay a stream for ten seconds.
    pub fn latest(&self) -> Option<i64> {
        let mut sorted: Vec<i64> = self.values.iter().map(|(_, value)| *value).collect();
        let rank = sorted.len().checked_sub(1 + sorted.len() / 50)?;
        Some(*sorted.select_nth_unstable(rank).1)
    }
}

#[derive(Clone, Copy)]
struct Side {
    at: i64,
    /// The smallest playout at which everything is there in time.
    need: i64,
    plays: i64,
    arrival: i64,
}

#[derive(Default)]
struct State {
    video: Option<Side>,
    audio: Option<Side>,
    shown: Option<(i64, i64)>,
    earlier_since: Option<i64>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct SyncStatus {
    pub audio_delay_ms: f32,
    pub video_delay_ms: f32,
    /// Sound minus picture: above 0 the sound is late.
    pub error_ms: f32,
}

#[derive(Default)]
pub struct AvSync(Mutex<State>);

impl AvSync {
    /// The object that the picture and the sound of one feed at one port share.
    pub fn for_group(group: &str) -> Arc<Self> {
        static GROUPS: OnceLock<Mutex<HashMap<String, Weak<AvSync>>>> = OnceLock::new();
        let mut groups = GROUPS
            .get_or_init(Default::default)
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        groups.retain(|_, sync| sync.strong_count() > 0);
        if let Some(sync) = groups.get(group).and_then(Weak::upgrade) {
            return sync;
        }
        let sync = Arc::new(Self::default());
        groups.insert(group.to_owned(), Arc::downgrade(&sync));
        sync
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, State> {
        self.0
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// The picture side, for every picture that is ready. Returns its playout.
    pub fn video(&self, now: i64, need: i64, arrival: i64) -> i64 {
        let mut state = self.lock();
        let audio = state.audio.filter(|side| now - side.at < SIDE_TIMEOUT);
        let want = audio.map_or(need, |audio| {
            (audio.need - audio.arrival + arrival).clamp(need, need + MAX_WAIT)
        });
        let before = state
            .video
            .filter(|side| now - side.at < SIDE_TIMEOUT && (want - side.plays).abs() < MEDIA_JUMP)
            .map(|side| side.plays);
        // Later at once, so that nothing is missed. Earlier only when it is worth
        // a jump and holds for a while.
        let plays = match before {
            Some(plays) if want < plays => {
                if plays - want < EARLIER_STEP {
                    state.earlier_since = None;
                    plays
                } else if now - *state.earlier_since.get_or_insert(now) >= EARLIER_AFTER {
                    state.earlier_since = None;
                    want
                } else {
                    plays
                }
            }
            _ => {
                state.earlier_since = None;
                want
            }
        };
        if let (Some(before), Some((_, shown))) = (before, state.shown.as_mut()) {
            *shown += plays - before;
        }
        state.video = Some(Side {
            at: now,
            need,
            plays,
            arrival,
        });
        plays
    }

    /// The playout at which a picture really went out. The sound follows the mean
    /// of it, and only while pictures go out.
    pub fn shown(&self, now: i64, playout: i64) {
        let mut state = self.lock();
        let mean = match state.shown {
            Some((_, mean)) if (playout - mean).abs() < SHOWN_JUMP => mean + (playout - mean) / 32,
            _ => playout,
        };
        state.shown = Some((now, mean));
    }

    /// The sound side, for every piece of sound. `plays` is its playout now.
    /// Returns the one it should have; nothing when no picture goes out.
    pub fn audio(&self, now: i64, need: i64, plays: i64, arrival: i64) -> Option<i64> {
        let mut state = self.lock();
        state.audio = Some(Side {
            at: now,
            need,
            plays,
            arrival,
        });
        let (_, shown) = state.shown.filter(|(at, _)| now - at < PICTURE_HOLD)?;
        let video = state.video?;
        Some((shown - video.arrival + arrival).clamp(need, need + MAX_WAIT))
    }

    /// The picture stream ended or is not output any more.
    pub fn stop_video(&self) {
        let mut state = self.lock();
        state.video = None;
        state.shown = None;
        state.earlier_since = None;
    }
    pub fn stop_audio(&self) {
        self.lock().audio = None;
    }

    /// Nothing unless both streams run.
    pub fn status(&self, now: i64) -> Option<SyncStatus> {
        let state = self.lock();
        let (_, shown) = state.shown.filter(|(at, _)| now - at < PICTURE_HOLD)?;
        let video = state.video?;
        let audio = state.audio.filter(|side| now - side.at < SIDE_TIMEOUT)?;
        let ms = |value: i64| value as f32 / MS as f32;
        Some(SyncStatus {
            audio_delay_ms: ms(audio.plays - audio.need),
            video_delay_ms: ms(video.plays - video.need),
            error_ms: ms((audio.plays - audio.arrival) - (shown - video.arrival)),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn windows_find_the_earliest_and_ignore_rare_stalls() {
        let mut window = Window::default();
        assert!(window.earliest().is_none() && window.latest().is_none());
        for index in 0..500i64 {
            let late = if index % 100 == 50 {
                400
            } else {
                index % 5 * 4
            };
            window.add(index * 20 * MS, (1_000 + late) * MS);
        }
        assert_eq!(window.earliest(), Some(1_000 * MS));
        assert_eq!(window.latest(), Some(1_016 * MS));
        // The sender starts again with another media time.
        window.add(10_020 * MS, 90_000 * MS);
        assert_eq!(window.earliest(), Some(90_000 * MS));
        // Old values leave.
        window.add(10_030 * MS, 89_950 * MS);
        for index in 0..600i64 {
            window.add((10_040 + index * 20) * MS, 90_100 * MS);
        }
        assert_eq!(window.earliest(), Some(90_100 * MS));
    }

    /// Media times of sound and picture with different origins.
    const AUDIO_ORIGIN: i64 = 77_000 * MS;
    const VIDEO_ORIGIN: i64 = -5_000 * MS;

    #[test]
    fn the_sound_waits_for_the_picture_and_only_while_it_is_shown() {
        let sync = AvSync::default();
        let (audio_arrival, video_arrival) = (AUDIO_ORIGIN + 20 * MS, VIDEO_ORIGIN + 20 * MS);
        let audio_need = audio_arrival + 10 * MS;
        let video_need = video_arrival + 90 * MS;
        assert_eq!(sync.audio(0, audio_need, audio_need, audio_arrival), None);
        let plays = sync.video(0, video_need, video_arrival);
        assert_eq!(
            plays, video_need,
            "the picture never waits for earlier sound"
        );
        // Decoded, but not on the output yet: no delay.
        assert_eq!(sync.audio(MS, audio_need, audio_need, audio_arrival), None);
        sync.shown(2 * MS, plays);
        let target = sync
            .audio(3 * MS, audio_need, audio_need, audio_arrival)
            .unwrap();
        assert_eq!(target - audio_arrival, 90 * MS);
        sync.audio(4 * MS, audio_need, target, audio_arrival);
        let status = sync.status(5 * MS).unwrap();
        assert_eq!((status.audio_delay_ms, status.error_ms), (80.0, 0.0));
        // The picture stopped: the delay goes away.
        let later = 2 * MS + PICTURE_HOLD;
        assert_eq!(sync.audio(later, audio_need, target, audio_arrival), None);
        sync.shown(later, plays);
        assert!(sync
            .audio(later, audio_need, target, audio_arrival)
            .is_some());
        sync.stop_video();
        assert_eq!(sync.audio(later, audio_need, target, audio_arrival), None);
        assert!(sync.status(later).is_none());
    }

    #[test]
    fn the_picture_waits_for_later_sound_and_comes_back_slowly() {
        let sync = AvSync::default();
        sync.audio(0, AUDIO_ORIGIN + 200 * MS, 0, AUDIO_ORIGIN);
        let need = VIDEO_ORIGIN + 50 * MS;
        assert_eq!(sync.video(0, need, VIDEO_ORIGIN), VIDEO_ORIGIN + 200 * MS);
        sync.audio(10 * MS, AUDIO_ORIGIN + 20 * MS, 0, AUDIO_ORIGIN);
        assert_eq!(
            sync.video(20 * MS, need, VIDEO_ORIGIN),
            VIDEO_ORIGIN + 200 * MS
        );
        let mut plays = 0;
        for step in 1..=40 {
            let now = step * 100 * MS;
            sync.audio(now, AUDIO_ORIGIN + 20 * MS, 0, AUDIO_ORIGIN);
            plays = sync.video(now, need, VIDEO_ORIGIN);
        }
        assert_eq!(plays, need);
        // Waiting has a limit.
        sync.audio(5_000 * MS, AUDIO_ORIGIN + 3_000 * MS, 0, AUDIO_ORIGIN);
        assert_eq!(sync.video(5_000 * MS, need, VIDEO_ORIGIN), need + MAX_WAIT);
    }

    #[test]
    fn groups_are_shared_by_name_and_end_with_their_users() {
        let first = AvSync::for_group("unit:feed:1");
        assert!(Arc::ptr_eq(&first, &AvSync::for_group("unit:feed:1")));
        assert!(!Arc::ptr_eq(&first, &AvSync::for_group("unit:feed:2")));
        first.shown(0, 5);
        drop(first);
        assert!(AvSync::for_group("unit:feed:1").lock().shown.is_none());
    }
}
