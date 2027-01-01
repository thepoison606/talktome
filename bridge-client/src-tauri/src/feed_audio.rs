//! Sound of a feed whose picture goes out too. The RTP packets pass through here
//! on their way to FFmpeg, so that the time of every decoded sample is known, and
//! the decoded sound is delayed to meet the picture. All other sound keeps its
//! direct way: it never waits for a picture.
use crate::av_sync::{self, AvSync, Window, MS};
use crate::bridge_media::StereoFrame;
use crate::video_rtp::{parse_rtp, receiver_report};
use std::collections::{BTreeMap, VecDeque};
use std::net::{SocketAddr, UdpSocket};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

const RTP_RATE: i64 = 48_000;
/// A missing packet is waited for from the one that shows the gap.
const REORDER_WAIT: Duration = Duration::from_millis(30);
const MAX_WAITING: usize = 64;
const KEEPALIVE: Duration = Duration::from_secs(1);
/// The mixers take sound in blocks of about this length.
const OUTPUT_BLOCK: i64 = 10 * MS;
const QUEUE_LIMIT: i64 = 900 * MS;
/// From here on the sound jumps; below, it is stretched by at most 0.5 %.
const JUMP: i64 = 40 * MS;
const TOLERANCE: i64 = 2 * MS;
/// Without a picture the sound may be this much later than it has to.
const SPARE: i64 = 10 * MS;
const FADE_FRAMES: usize = 96;
/// After a pause of this length the sound takes its delay at once.
const PAUSE: i64 = 150 * MS;
const STALE: i64 = 300 * MS;

#[derive(Clone, Copy)]
struct Packet {
    media: i64,
    duration: i64,
    forwarded: i64,
}

/// What went into the decoder and did not come out yet.
#[derive(Default)]
struct Timeline {
    packets: VecDeque<Packet>,
    arrivals: Window,
    next: Option<i64>,
    chunks: u32,
    youngest: i64,
    last_chunk: i64,
}
impl Timeline {
    /// The media time of the next `duration` of decoded sound.
    fn take(&mut self, now: i64, duration: i64) -> Option<i64> {
        while self
            .packets
            .front()
            .is_some_and(|packet| now - packet.forwarded > STALE)
        {
            self.packets.pop_front();
        }
        if now - self.last_chunk > STALE {
            // The decoder starts, or nothing came for a while: this is the newest.
            while self.packets.len() > 1 {
                self.packets.pop_front();
            }
            self.chunks = 0;
        }
        self.last_chunk = now;
        if let Some(front) = self.packets.front() {
            // The decoder gives a packet out within a few milliseconds. If it
            // always seems to take one packet longer, it dropped one.
            let age = now - front.forwarded;
            self.youngest = if self.chunks == 0 {
                age
            } else {
                self.youngest.min(age)
            };
            self.chunks += 1;
            if self.chunks >= 25 {
                let dropped = (self.youngest + front.duration / 4) / front.duration.max(1);
                for _ in 0..dropped {
                    self.packets.pop_front();
                }
                self.chunks = 0;
            }
        }
        let start = self
            .packets
            .front()
            .map(|packet| packet.media)
            .or(self.next)?;
        let mut rest = duration;
        while let Some(front) = self.packets.front_mut() {
            if front.duration > rest {
                front.media += rest;
                front.duration -= rest;
                break;
            }
            rest -= front.duration;
            self.packets.pop_front();
            if rest == 0 {
                break;
            }
        }
        self.next = Some(start + duration);
        Some(start)
    }
}

/// Length of an Opus packet in samples at 48 kHz (RFC 6716 3.1).
fn opus_samples(payload: &[u8]) -> i64 {
    let Some(&toc) = payload.first() else {
        return 0;
    };
    let config = usize::from(toc >> 3);
    let frame = match config {
        0..=11 => [480, 960, 1920, 2880][config % 4],
        12..=15 => [480, 960][config % 2],
        _ => [120, 240, 480, 960][config % 4],
    };
    let frames = match toc & 3 {
        0 => 1,
        1 | 2 => 2,
        _ => i64::from(payload.get(1).unwrap_or(&0) & 0x3f),
    };
    frame * frames
}

/// Receives the RTP of one feed and hands it to a decoder on this computer: in
/// order, and with new sequence numbers, so that the decoder never waits for a
/// packet that will not come.
pub struct FeedAudioRelay {
    pub decoder_port: u16,
    timeline: Arc<Mutex<Timeline>>,
    stop: Arc<AtomicBool>,
    thread: Option<JoinHandle<()>>,
}
impl FeedAudioRelay {
    pub fn start(
        socket: UdpSocket,
        server: Option<SocketAddr>,
        payload_type: u8,
        ssrc: Option<u32>,
    ) -> Result<Self, String> {
        let output = UdpSocket::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
        // Found free now, and used by the decoder in a moment.
        let decoder_port = UdpSocket::bind("0.0.0.0:0")
            .and_then(|socket| socket.local_addr())
            .map_err(|e| format!("failed to reserve decoder port: {e}"))?
            .port();
        socket
            .set_read_timeout(Some(Duration::from_millis(20)))
            .map_err(|e| e.to_string())?;
        let timeline = Arc::new(Mutex::new(Timeline::default()));
        let stop = Arc::new(AtomicBool::new(false));
        let mut relay = RelayLoop {
            socket,
            output,
            decoder: SocketAddr::from(([127, 0, 0, 1], decoder_port)),
            timeline: Arc::clone(&timeline),
            payload_type,
            ssrc,
            next: None,
            waiting: BTreeMap::new(),
            sequence: 0,
            last_timestamp: None,
        };
        let stopping = Arc::clone(&stop);
        let thread = thread::spawn(move || {
            let mut keepalive = Instant::now();
            while !stopping.load(Ordering::Relaxed) {
                relay.step();
                if let Some(server) = server.filter(|_| keepalive.elapsed() >= KEEPALIVE) {
                    let _ = relay.socket.send_to(&receiver_report(1), server);
                    keepalive = Instant::now();
                }
            }
        });
        Ok(Self {
            decoder_port,
            timeline,
            stop,
            thread: Some(thread),
        })
    }

    pub fn playout(&self, sync: Arc<AvSync>, sample_rate: u32) -> FeedAudioPlayout {
        FeedAudioPlayout {
            sync,
            timeline: Arc::clone(&self.timeline),
            rate: i64::from(sample_rate.max(1)),
            ready: Window::default(),
            error: 0,
            measured: 0,
            last_push: 0,
        }
    }
}
impl Drop for FeedAudioRelay {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
    }
}

struct RelayLoop {
    socket: UdpSocket,
    output: UdpSocket,
    decoder: SocketAddr,
    timeline: Arc<Mutex<Timeline>>,
    payload_type: u8,
    ssrc: Option<u32>,
    next: Option<i64>,
    waiting: BTreeMap<i64, (Instant, Vec<u8>)>,
    sequence: u16,
    last_timestamp: Option<i64>,
}
impl RelayLoop {
    fn step(&mut self) {
        let mut buffer = [0u8; 2048];
        match self.socket.recv(&mut buffer) {
            Ok(size) => self.accept(&buffer[..size]),
            Err(error)
                if matches!(
                    error.kind(),
                    std::io::ErrorKind::WouldBlock | std::io::ErrorKind::TimedOut
                ) => {}
            // Windows reports an unreachable port of the other side here.
            Err(_) => thread::sleep(Duration::from_millis(5)),
        }
        self.forward_ready(Instant::now());
    }

    fn accept(&mut self, packet: &[u8]) {
        let Some((header, payload)) = parse_rtp(packet) else {
            return;
        };
        if header.payload_type != self.payload_type
            || payload.is_empty()
            || self.ssrc.is_some_and(|ssrc| ssrc != header.ssrc)
        {
            return;
        }
        let last = self.last_timestamp.unwrap_or(i64::from(header.timestamp));
        let timestamp = last + i64::from(header.timestamp.wrapping_sub(last as u32) as i32);
        self.last_timestamp = Some(timestamp);
        let now = av_sync::now();
        if let Ok(mut timeline) = self.timeline.lock() {
            timeline
                .arrivals
                .add(now, now - timestamp * 1_000_000_000 / RTP_RATE);
        }
        let next = *self.next.get_or_insert(i64::from(header.sequence));
        let mut sequence = next + i64::from(header.sequence.wrapping_sub(next as u16) as i16);
        if (sequence - next).abs() > 1_000 {
            self.waiting.clear();
            sequence = i64::from(header.sequence);
            self.next = Some(sequence);
        } else if sequence < next {
            return; // too late, or twice
        }
        self.waiting
            .insert(sequence, (Instant::now(), packet.to_vec()));
    }

    fn forward_ready(&mut self, now: Instant) {
        while let Some((&sequence, (arrived, _))) = self.waiting.first_key_value() {
            let in_order = self.next.is_none_or(|next| next == sequence);
            if !in_order
                && now.saturating_duration_since(*arrived) < REORDER_WAIT
                && self.waiting.len() <= MAX_WAITING
            {
                break;
            }
            if let Some((_, mut packet)) = self.waiting.remove(&sequence) {
                self.forward(&mut packet);
            }
            self.next = Some(sequence + 1);
        }
    }

    fn forward(&mut self, packet: &mut [u8]) {
        let Some((header, payload)) = parse_rtp(packet) else {
            return;
        };
        let last = self.last_timestamp.unwrap_or_default();
        let timestamp = last + i64::from(header.timestamp.wrapping_sub(last as u32) as i32);
        let duration = opus_samples(payload) * 1_000_000_000 / RTP_RATE;
        packet[2..4].copy_from_slice(&self.sequence.to_be_bytes());
        self.sequence = self.sequence.wrapping_add(1);
        if let Ok(mut timeline) = self.timeline.lock() {
            if timeline.packets.len() >= 256 {
                timeline.packets.pop_front();
            }
            timeline.packets.push_back(Packet {
                media: timestamp * 1_000_000_000 / RTP_RATE,
                duration,
                forwarded: av_sync::now(),
            });
        }
        let _ = self.output.send_to(packet, self.decoder);
    }
}

/// Puts decoded sound into the queue of the mixer, as late as the picture needs.
pub struct FeedAudioPlayout {
    sync: Arc<AvSync>,
    timeline: Arc<Mutex<Timeline>>,
    rate: i64,
    ready: Window,
    error: i64,
    measured: u32,
    last_push: i64,
}
impl FeedAudioPlayout {
    pub fn push(&mut self, frames: Vec<StereoFrame>, queue: &Mutex<VecDeque<StereoFrame>>) {
        self.push_at(av_sync::now(), frames, queue);
    }

    fn push_at(
        &mut self,
        now: i64,
        mut frames: Vec<StereoFrame>,
        queue: &Mutex<VecDeque<StereoFrame>>,
    ) {
        let times = self.timeline.lock().ok().and_then(|mut timeline| {
            let media = timeline.take(now, self.nanos(frames.len()))?;
            Some((media, timeline.arrivals.earliest()?))
        });
        let Ok(mut queue) = queue.lock() else { return };
        let after_a_pause = queue.is_empty() && now - self.last_push > PAUSE;
        self.last_push = now;
        if let Some((media, arrival)) = times {
            self.ready.add(now, now - media + OUTPUT_BLOCK);
            let need = self.ready.latest().unwrap_or(now - media);
            // What is in the queue is heard first, and the mixer takes the next
            // block in half a block on average.
            let plays = now - media + self.nanos(queue.len()) + OUTPUT_BLOCK / 2;
            let change = match self.sync.audio(now, need, plays, arrival) {
                // Nothing is heard now, so nobody hears this step.
                Some(wanted) if after_a_pause && wanted > plays => {
                    self.measured = 0;
                    queue.extend(self.silence(wanted - plays));
                    0
                }
                Some(wanted) => self.follow(wanted - plays),
                // Without a picture the sound is as early as it can be.
                None if plays > need + SPARE => self.follow(need - plays),
                None => {
                    self.measured = 0;
                    0
                }
            };
            self.apply(change, &mut frames, &mut queue);
        }
        queue.extend(frames);
        let limit = self.frames(QUEUE_LIMIT) as usize;
        while queue.len() > limit {
            queue.pop_front();
        }
    }

    fn nanos(&self, frames: usize) -> i64 {
        frames as i64 * 1_000_000_000 / self.rate
    }
    fn frames(&self, nanos: i64) -> i64 {
        nanos * self.rate / 1_000_000_000
    }

    fn silence(&self, nanos: i64) -> impl Iterator<Item = StereoFrame> {
        let frame = StereoFrame {
            left: 0.0,
            right: 0.0,
        };
        std::iter::repeat_n(frame, self.frames(nanos).max(0) as usize)
    }

    /// Smooths the error. Returns the correction to make now.
    fn follow(&mut self, error: i64) -> i64 {
        self.error = if self.measured == 0 {
            error
        } else {
            self.error + (error - self.error) / 8
        };
        self.measured = self.measured.saturating_add(1);
        if self.error.abs() > JUMP && self.measured >= 5 {
            self.measured = 0;
            self.error
        } else if self.error.abs() > TOLERANCE && self.measured >= 10 {
            self.error.clamp(-JUMP, JUMP)
        } else {
            0
        }
    }

    fn apply(
        &mut self,
        change: i64,
        frames: &mut Vec<StereoFrame>,
        queue: &mut VecDeque<StereoFrame>,
    ) {
        let wanted = self.frames(change);
        if wanted == 0 {
            return;
        }
        if change.abs() <= JUMP {
            let most = (frames.len() as i64 / 200).max(1);
            let step = wanted.clamp(-most, most);
            stretch(frames, (frames.len() as i64 + step).max(1) as usize);
            self.error -= step * 1_000_000_000 / self.rate;
            return;
        }
        let count = wanted.unsigned_abs() as usize;
        if wanted < 0 {
            let from_queue = count.min(queue.len());
            queue.truncate(queue.len() - from_queue);
            frames.drain(..(count - from_queue).min(frames.len()));
        }
        let length = queue.len();
        for (index, frame) in queue
            .range_mut(length.saturating_sub(FADE_FRAMES)..)
            .enumerate()
        {
            let gain = 1.0 - (index + 1) as f32 / FADE_FRAMES as f32;
            frame.left *= gain;
            frame.right *= gain;
        }
        if wanted > 0 {
            queue.extend(self.silence(change));
        }
        for (index, frame) in frames.iter_mut().take(FADE_FRAMES).enumerate() {
            let gain = (index + 1) as f32 / FADE_FRAMES as f32;
            frame.left *= gain;
            frame.right *= gain;
        }
    }
}
impl Drop for FeedAudioPlayout {
    fn drop(&mut self) {
        self.sync.stop_audio();
    }
}

fn stretch(frames: &mut Vec<StereoFrame>, length: usize) {
    if frames.len() < 2 || length < 2 || length == frames.len() {
        return;
    }
    let step = (frames.len() - 1) as f64 / (length - 1) as f64;
    let out = (0..length)
        .map(|index| {
            let position = index as f64 * step;
            let at = (position as usize).min(frames.len() - 2);
            let share = (position - at as f64) as f32;
            let (a, b) = (frames[at], frames[at + 1]);
            StereoFrame {
                left: a.left + (b.left - a.left) * share,
                right: a.right + (b.right - a.right) * share,
            }
        })
        .collect();
    *frames = out;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn opus_packet_lengths_follow_the_table() {
        for (packet, samples) in [
            (&[0xf8u8, 1][..], 960),
            (&[0x08, 1], 960),
            (&[0x79, 1], 1920),
            (&[0xfb, 3, 1], 2880),
            (&[0x80, 1], 120),
            (&[0x18, 1], 2880),
            (&[], 0),
        ] {
            assert_eq!(opus_samples(packet), samples);
        }
    }

    fn rtp(sequence: u16, timestamp: u32) -> Vec<u8> {
        let mut packet = vec![0x80, 100];
        packet.extend_from_slice(&sequence.to_be_bytes());
        packet.extend_from_slice(&timestamp.to_be_bytes());
        packet.extend_from_slice(&9u32.to_be_bytes());
        packet.extend_from_slice(&[0xf8, 1, 2]);
        packet
    }

    #[test]
    fn relay_orders_packets_filters_strangers_and_hides_gaps_from_the_decoder() {
        let input = UdpSocket::bind("127.0.0.1:0").unwrap();
        let target = input.local_addr().unwrap();
        let server = UdpSocket::bind("127.0.0.1:0").unwrap();
        server
            .set_read_timeout(Some(Duration::from_secs(3)))
            .unwrap();
        let relay = FeedAudioRelay::start(input, server.local_addr().ok(), 100, Some(9)).unwrap();
        let decoder = UdpSocket::bind(("127.0.0.1", relay.decoder_port)).unwrap();
        decoder
            .set_read_timeout(Some(Duration::from_secs(2)))
            .unwrap();
        let mut probe = rtp(5, 0);
        probe[11] = 8; // another SSRC
        let report = [0x80, 200, 0, 6, 0, 0, 0, 9, 0, 0, 0, 0];
        server.send_to(&rtp(65534, 960), target).unwrap();
        server.send_to(&probe, target).unwrap();
        server.send_to(&report, target).unwrap();
        for index in [0u16, 65535, 2, 2] {
            // 1 is lost
            let position = index.wrapping_sub(65534);
            server
                .send_to(&rtp(index, 960 + 960 * u32::from(position)), target)
                .unwrap();
        }
        let started = Instant::now();
        let mut buffer = [0u8; 100];
        for (sequence, timestamp) in [(0u16, 960u32), (1, 1920), (2, 2880), (3, 4800)] {
            let size = decoder.recv(&mut buffer).unwrap();
            assert_eq!(&buffer[2..4], &sequence.to_be_bytes());
            assert_eq!(&buffer[4..8], &timestamp.to_be_bytes());
            assert_eq!(size, 15);
        }
        assert!(started.elapsed() < Duration::from_millis(500));
        let size = server.recv(&mut buffer).unwrap();
        assert_eq!(buffer[..size], receiver_report(1), "keeps the way open");
        decoder
            .set_read_timeout(Some(Duration::from_millis(100)))
            .unwrap();
        assert!(decoder.recv(&mut buffer).is_err(), "nothing twice");
        let timeline = relay.timeline.lock().unwrap();
        assert_eq!(timeline.packets.len(), 4);
        assert_eq!(timeline.packets[3].media, 100 * MS);
        assert_eq!(timeline.packets[3].duration, 20 * MS);
    }

    /// A simulated feed: 20 ms packets, a mixer that takes 10 ms blocks, and a
    /// sound that carries its own media time in the left channel.
    struct Simulation {
        playout: FeedAudioPlayout,
        queue: Mutex<VecDeque<StereoFrame>>,
        now: i64,
        media: i64,
        /// The mixer's clock against the sender's, in millionths.
        drift: i64,
        taken: i64,
        gaps: usize,
    }
    const LATENCY: i64 = 40 * MS;
    const START: i64 = 1_000_000 * MS;
    impl Simulation {
        fn new(sync: Arc<AvSync>) -> Self {
            Self {
                playout: FeedAudioPlayout {
                    sync,
                    timeline: Arc::default(),
                    rate: 48_000,
                    ready: Window::default(),
                    error: 0,
                    measured: 0,
                    last_push: 0,
                },
                queue: Mutex::default(),
                now: START,
                media: 0,
                drift: 0,
                taken: 0,
                gaps: 0,
            }
        }
        /// Runs one packet. Returns the delay of the sound that is heard, in ms.
        fn packet(&mut self, late: i64) -> Option<i64> {
            self.now += 20 * MS;
            let forwarded = self.now + late;
            let heard = self.mix(forwarded);
            {
                let mut timeline = self.playout.timeline.lock().unwrap();
                timeline.arrivals.add(forwarded, forwarded - self.media);
                timeline.packets.push_back(Packet {
                    media: self.media,
                    duration: 20 * MS,
                    forwarded,
                });
            }
            // The sound carries its own media time, in milliseconds.
            let frames = (0..960)
                .map(|index| StereoFrame {
                    left: ((self.media / MS) as f64 + f64::from(index) / 48.0) as f32,
                    right: 1.0,
                })
                .collect();
            self.media += 20 * MS;
            self.playout.push_at(forwarded + MS, frames, &self.queue);
            heard
        }
        /// The mixer takes a block every 10 ms.
        fn mix(&mut self, until: i64) -> Option<i64> {
            let mut heard = None;
            let mut queue = self.queue.lock().unwrap();
            while START + self.taken <= until {
                let at = START + self.taken;
                self.taken += 10 * MS + 10 * self.drift;
                let block = queue.len().min(480);
                self.gaps += usize::from(block < 480);
                if let Some(first) = queue.drain(..block).find(|frame| frame.right == 1.0) {
                    heard = Some((at - START) / MS - first.left as i64);
                }
            }
            heard
        }
    }

    #[test]
    fn the_sound_takes_the_delay_of_the_picture_keeps_it_and_gives_it_back() {
        for drift in [0, 200, -200] {
            let sync = Arc::new(AvSync::default());
            let mut simulation = Simulation::new(Arc::clone(&sync));
            simulation.drift = drift;
            let mut heard = 0;
            for _ in 0..200 {
                heard = simulation.packet(0).unwrap_or(heard);
            }
            assert!(heard <= LATENCY / MS, "no delay without a picture: {heard}");
            // A picture that is shown 150 ms after its first packet came.
            let gaps = simulation.gaps;
            for index in 0..3000 {
                let now = simulation.now;
                let arrival = -7_000 * MS;
                let plays = sync.video(now, arrival + 150 * MS, arrival);
                sync.shown(now, plays + [0, 10 * MS, -10 * MS][index % 3]);
                heard = simulation.packet(0).unwrap_or(heard);
                if index > 500 {
                    // The first packet came when its media time was 20 ms old.
                    assert!((heard - 20 - 150).abs() <= 8, "{drift} {index}: {heard}");
                }
            }
            assert!(simulation.gaps <= gaps + 2, "the sound has no gaps");
            sync.stop_video();
            let mut soon = 0;
            for index in 0..400 {
                heard = simulation.packet(0).unwrap_or(heard);
                soon = if index == 50 { heard } else { soon };
            }
            assert!(
                soon <= 20 + 50 && heard <= 20 + 25,
                "{drift}: {soon} {heard}"
            );
        }
    }

    #[test]
    fn after_a_pause_the_sound_has_its_delay_from_the_first_sample_on() {
        let sync = Arc::new(AvSync::default());
        let mut simulation = Simulation::new(Arc::clone(&sync));
        for index in 0..600 {
            if index == 500 {
                simulation.now += 800 * MS;
                simulation.media += 800 * MS;
                simulation.mix(simulation.now);
                assert!(simulation.queue.lock().unwrap().is_empty());
            }
            let now = simulation.now;
            let plays = sync.video(now, 150 * MS, 0);
            sync.shown(now, plays);
            if let (Some(heard), true) = (simulation.packet(0), index > 400) {
                assert!((heard - 170).abs() <= 10, "{index}: {heard}");
            }
        }
    }

    #[test]
    fn jitter_loss_and_pauses_do_not_add_delay() {
        let sync = Arc::new(AvSync::default());
        let mut simulation = Simulation::new(Arc::clone(&sync));
        let mut heard = 0;
        for index in 0..4000i64 {
            if index % 200 == 199 {
                // A pause of the sender: no packets, its clock goes on.
                simulation.now += 700 * MS;
                simulation.media += 700 * MS;
                simulation.taken = simulation.now - START;
                simulation.queue.lock().unwrap().clear();
            }
            if index % 50 == 30 {
                simulation.now += 20 * MS; // a lost packet
                simulation.media += 20 * MS;
            }
            heard = simulation.packet(index % 7 * 3 * MS).unwrap_or(heard);
            assert!(index < 20 || heard <= 130, "{index}: {heard}");
        }
        let length = simulation.queue.lock().unwrap().len();
        assert!(length < 48 * 130, "{length}");
    }

    #[test]
    fn a_decoder_that_swallows_packets_is_noticed() {
        let mut timeline = Timeline::default();
        let mut now = 0;
        // The decoder starts after 20 packets and later drops one of them.
        let mut wrong = 0;
        for index in 0..400i64 {
            now += 20 * MS;
            timeline.packets.push_back(Packet {
                media: index * 20 * MS,
                duration: 20 * MS,
                forwarded: now,
            });
            if index < 20 || index == 200 {
                continue;
            }
            let media = timeline.take(now + 2 * MS, 20 * MS).unwrap();
            if media != index * 20 * MS {
                wrong += 1;
                assert!(index > 200);
            }
        }
        assert!(wrong <= 50, "{wrong}");
    }
}
