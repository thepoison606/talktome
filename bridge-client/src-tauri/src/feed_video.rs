//! Feed video output: the picture of a received feed (the "comm cam") goes out as
//! NDI or OMT video, in the network source that also carries the sound of the slot.
//!
//! Three threads for each picture, none of them touches the sound threads:
//! - receive: RTP in, whole frames out, requests for lost packets and key frames
//! - decode: VP8 or H.264 into 1280x720 UYVY
//! - output: one picture for every tick of a steady clock, black without a source
//!
//! Every queue between them has a limit. What does not fit is dropped, so a slow
//! computer shows fewer pictures, not older ones.
use crate::av_sync::{self, AvSync, Window, MS, PICTURE_HOLD};
use crate::bridge_media::BridgeMediaManager;
use crate::network_audio::PictureSender;
use crate::video_picture::{self, Colour, Matrix, PictureConverter, I420};
use crate::video_rtp::{self, Depacketizer, DepacketizerStats, EncodedFrame, VideoCodec};
use openh264::formats::YUVSource;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::net::{SocketAddr, UdpSocket};
use std::panic::{catch_unwind, AssertUnwindSafe};
use std::sync::{
    atomic::{AtomicBool, AtomicUsize, Ordering},
    mpsc::{sync_channel, Receiver, RecvTimeoutError, SyncSender, TrySendError},
    Arc, Mutex, MutexGuard,
};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

/// Browsers send up to 15 pictures per second and Bridges up to 30: both fit
/// into 30 without uneven steps.
pub const FRAME_RATE: u32 = 30;
const TICK: i64 = 1_000 * MS / FRAME_RATE as i64;
/// Whole frames that wait for the decoder.
const MAX_ENCODED: usize = 8;
/// Pictures that wait for their time. Enough for `av_sync::MAX_WAIT` at 30 fps.
const MAX_PICTURES: usize = 18;
/// A decoder that cannot follow still shows this many pictures per second.
const BUSY_PICTURE_INTERVAL: Duration = Duration::from_millis(100);
/// A frame that waited this long is not decoded any more: the next key frame is.
const MAX_ENCODED_AGE: Duration = Duration::from_millis(400);
/// A picture is never delayed longer than this for late ones.
const MAX_LATENESS: i64 = 600 * MS;
const WAKE_UP_MARGIN: i64 = 2 * MS;
const KEY_FRAME_INTERVAL: Duration = Duration::from_millis(500);
/// While no packet comes at all, asking often is of no use.
const SILENT_KEY_FRAME_INTERVAL: Duration = Duration::from_secs(3);
const KEEPALIVE: Duration = Duration::from_secs(1);
const RECEIVE_BUFFER_BYTES: usize = 2 * 1024 * 1024;
const RTCP_SSRC: u32 = 0x5441_4c56;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartFeedVideoOutputRequest {
    pub port_id: String,
    /// The NDI or OMT slot, for example `ndi:send:1`.
    pub device_id: String,
    #[serde(default)]
    pub label: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivateFeedVideoRequest {
    pub port_id: String,
    pub stream_id: String,
    pub codec: String,
    pub payload_type: u8,
    pub ssrc: u32,
    pub rtx_payload_type: Option<u8>,
    pub rtx_ssrc: Option<u32>,
    pub orientation_id: Option<u8>,
    pub sync_group: String,
    pub handshake_ip: String,
    pub handshake_port: u16,
}

#[derive(Clone, Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FeedVideoStatus {
    pub port_id: String,
    pub device_id: String,
    /// waiting (no source), connecting, running, noPicture
    pub state: &'static str,
    pub stream_id: Option<String>,
    pub codec: Option<&'static str>,
    pub width: u32,
    pub height: u32,
    pub fps: f32,
    /// From the arrival of a picture to its output.
    pub delay_ms: f32,
    pub decode_ms: f32,
    pub audio_delay_ms: Option<f32>,
    pub sync_error_ms: Option<f32>,
    pub packets: u64,
    pub packets_lost: u64,
    pub packets_recovered: u64,
    pub packets_malformed: u64,
    pub frames_dropped: u64,
    pub pictures: u64,
    pub pictures_skipped: u64,
    pub decoder_errors: u64,
    pub key_frame_requests: u64,
    pub output_frames: u64,
    pub output_black_frames: u64,
    pub output_missed_frames: u64,
    pub error: Option<String>,
}

struct Picture {
    media: i64,
    data: Vec<u8>,
}

#[derive(Default)]
struct Screen {
    /// Counts the sources. Pictures of an older one are not shown any more.
    source: u64,
    stream_id: Option<String>,
    sync: Option<Arc<AvSync>>,
    playout: i64,
    queue: VecDeque<Picture>,
    spare: Vec<Vec<u8>>,
    shown_source: u64,
    shown_at: i64,
    status: FeedVideoStatus,
}

#[derive(Default)]
struct Shared {
    stop: AtomicBool,
    screen: Mutex<Screen>,
}
impl Shared {
    fn screen(&self) -> MutexGuard<'_, Screen> {
        self.screen
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

struct Source {
    stream_id: String,
    shared: Arc<Shared>,
    sync: Arc<AvSync>,
    stop: Arc<AtomicBool>,
    threads: Vec<JoinHandle<()>>,
}
impl Drop for Source {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
        {
            let mut screen = self.shared.screen();
            screen.source += 1;
            screen.stream_id = None;
            screen.sync = None;
            let pictures = std::mem::take(&mut screen.queue);
            screen.spare.extend(pictures.into_iter().map(|p| p.data));
            screen.spare.truncate(3);
        }
        for thread in self.threads.drain(..) {
            let _ = thread.join();
        }
        self.sync.stop_video();
    }
}

struct Output {
    device_id: String,
    label: String,
    shared: Arc<Shared>,
    reserved: Option<(String, UdpSocket)>,
    source: Option<Source>,
    thread: Option<JoinHandle<()>>,
}
impl Drop for Output {
    fn drop(&mut self) {
        self.source.take();
        self.shared.stop.store(true, Ordering::Relaxed);
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
    }
}

#[derive(Default)]
pub struct FeedVideoManager {
    outputs: Mutex<HashMap<String, Output>>,
}

fn endpoint_id(port_id: &str) -> String {
    format!("{port_id}:picture-output")
}

impl FeedVideoManager {
    fn lock(&self) -> Result<MutexGuard<'_, HashMap<String, Output>>, String> {
        self.outputs
            .lock()
            .map_err(|_| "feed video state lock poisoned".to_string())
    }

    /// Opens the slot and sends black until a source comes.
    pub fn start_output(
        &self,
        request: StartFeedVideoOutputRequest,
        media: &BridgeMediaManager,
    ) -> Result<(), String> {
        let device_id = request.device_id.trim().to_string();
        if request.port_id.trim().is_empty() {
            return Err("port id is required".into());
        }
        let mut outputs = self.lock()?;
        if let Some(other) = outputs
            .iter()
            .find(|(port, output)| **port != request.port_id && output.device_id == device_id)
            .map(|(_, output)| &output.label)
        {
            return Err(format!(
                "This output already shows the picture of {}",
                if other.is_empty() {
                    "another port"
                } else {
                    other
                }
            ));
        }
        if let Some(previous) = outputs.remove(&request.port_id) {
            drop(previous);
            let _ = media.release_output_endpoint(endpoint_id(&request.port_id));
        }
        let sender = media.open_picture_slot(&endpoint_id(&request.port_id), &device_id)?;
        let shared = Arc::new(Shared::default());
        let output_shared = Arc::clone(&shared);
        let thread = thread::Builder::new()
            .name("feed-video-output".into())
            .spawn(move || output_loop(&output_shared, sender.as_ref()))
            .map_err(|e| e.to_string())?;
        outputs.insert(
            request.port_id,
            Output {
                device_id,
                label: request.label,
                shared,
                reserved: None,
                source: None,
                thread: Some(thread),
            },
        );
        Ok(())
    }

    pub fn stop_output(&self, port_id: &str, media: &BridgeMediaManager) -> Result<(), String> {
        let mut outputs = self.lock()?;
        if let Some(output) = outputs.remove(port_id) {
            drop(output); // ends the thread that uses the slot
            media.release_output_endpoint(endpoint_id(port_id))?;
        }
        Ok(())
    }

    pub fn stop_all(&self, media: &BridgeMediaManager) -> Result<(), String> {
        let ports: Vec<String> = self.lock()?.keys().cloned().collect();
        for port in ports {
            self.stop_output(&port, media)?;
        }
        Ok(())
    }

    /// Opens the UDP port for a source. The server learns it from the handshake.
    pub fn reserve(&self, port_id: &str, stream_id: String) -> Result<u16, String> {
        let mut outputs = self.lock()?;
        let output = outputs
            .get_mut(port_id)
            .ok_or("The picture output of this port is not running")?;
        let socket = UdpSocket::bind("0.0.0.0:0")
            .map_err(|e| format!("failed to reserve RTP receive port: {e}"))?;
        let port = socket.local_addr().map_err(|e| e.to_string())?.port();
        output.reserved = Some((stream_id, socket));
        Ok(port)
    }

    pub fn activate(&self, request: ActivateFeedVideoRequest) -> Result<(), String> {
        let codec = VideoCodec::parse(&request.codec)
            .ok_or_else(|| format!("The Bridge cannot decode {}", request.codec))?;
        let mut outputs = self.lock()?;
        let output = outputs
            .get_mut(&request.port_id)
            .ok_or("The picture output of this port is not running")?;
        let socket = match output.reserved.take() {
            Some((stream_id, socket)) if stream_id == request.stream_id => socket,
            _ => return Err("RTP video port was not reserved".into()),
        };
        // A large key frame comes as one burst.
        let _ = socket2::SockRef::from(&socket).set_recv_buffer_size(RECEIVE_BUFFER_BYTES);
        let server = crate::bridge_media::send_output_handshake(
            &socket,
            request.handshake_ip.trim(),
            request.handshake_port,
        )?;
        output.source.take(); // one picture for each output
        output.source = Some(Source::start(
            Arc::clone(&output.shared),
            socket,
            SourceSettings {
                stream_id: request.stream_id,
                codec,
                server,
                payload_type: request.payload_type,
                ssrc: request.ssrc,
                rtx: request.rtx_payload_type.zip(request.rtx_ssrc),
                orientation_id: request.orientation_id.unwrap_or(0),
                sync: AvSync::for_group(&request.sync_group),
                #[cfg(test)]
                decoder_delay: Duration::ZERO,
            },
        )?);
        Ok(())
    }

    /// Ends one source; the output goes on in black.
    pub fn stop_source(&self, port_id: &str, stream_id: &str) -> Result<(), String> {
        let mut outputs = self.lock()?;
        if let Some(output) = outputs.get_mut(port_id) {
            if output
                .source
                .as_ref()
                .is_some_and(|source| source.stream_id == stream_id)
            {
                output.source.take();
            }
            if output
                .reserved
                .as_ref()
                .is_some_and(|(id, _)| id == stream_id)
            {
                output.reserved.take();
            }
        }
        Ok(())
    }

    pub fn status(&self) -> Result<Vec<FeedVideoStatus>, String> {
        let now = av_sync::now();
        let mut list: Vec<FeedVideoStatus> = self
            .lock()?
            .iter()
            .map(|(port_id, output)| {
                let screen = output.shared.screen();
                let mut status = screen.status.clone();
                status.port_id = port_id.clone();
                status.device_id = output.device_id.clone();
                status.stream_id = screen.stream_id.clone();
                status.state = match (&screen.stream_id, screen.shown_source == screen.source) {
                    (None, _) => "waiting",
                    (Some(_), false) => "connecting",
                    (Some(_), true) if now - screen.shown_at < PICTURE_HOLD => "running",
                    _ => "noPicture",
                };
                if status.state != "running" {
                    status.fps = 0.0;
                }
                if let Some(sync) = screen.sync.as_ref().and_then(|sync| sync.status(now)) {
                    status.audio_delay_ms = Some(sync.audio_delay_ms);
                    status.sync_error_ms = Some(sync.error_ms);
                }
                status
            })
            .collect();
        list.sort_by(|a, b| a.port_id.cmp(&b.port_id));
        Ok(list)
    }
}

/// Sends one picture for every tick, whatever the source does.
fn output_loop(shared: &Shared, sender: &dyn PictureSender) {
    let mut black = vec![0; video_picture::BYTES];
    video_picture::fill_black(&mut black);
    let start = av_sync::now();
    let mut tick = 0i64;
    let mut shown: Option<Picture> = None;
    let mut source = 0;
    while !shared.stop.load(Ordering::Relaxed) {
        let due = start + tick * 1_000 * MS / i64::from(FRAME_RATE);
        let now = av_sync::now();
        if due > now {
            thread::sleep(Duration::from_nanos((due - now) as u64));
            continue;
        }
        if now - due > 3 * TICK {
            // The computer stood still: go on from now without a burst.
            let missed = (now - due) / TICK;
            tick += missed;
            shared.screen().status.output_missed_frames += missed as u64;
            continue;
        }
        tick += 1;
        {
            let mut screen = shared.screen();
            if screen.source != source {
                source = screen.source;
                recycle(&mut screen, shown.take());
            }
            let mut playout = None;
            while screen
                .queue
                .front()
                .is_some_and(|picture| picture.media + screen.playout <= due + TICK / 2)
            {
                let picture = screen.queue.pop_front();
                recycle(&mut screen, shown.take());
                playout = picture.as_ref().map(|picture| due - picture.media);
                shown = picture;
            }
            if let Some(playout) = playout {
                screen.shown_source = source;
                screen.shown_at = now;
                if let Some(sync) = &screen.sync {
                    sync.shown(now, playout);
                }
            } else if shown.is_some() && now - screen.shown_at >= PICTURE_HOLD {
                recycle(&mut screen, shown.take());
            }
            screen.status.output_frames += 1;
            screen.status.output_black_frames += u64::from(shown.is_none());
        }
        let result = sender.send(shown.as_ref().map_or(&black, |picture| &picture.data));
        let mut screen = shared.screen();
        if screen.status.error.as_ref() != result.as_ref().err() {
            screen.status.error = result.err();
        }
    }
}

fn recycle(screen: &mut Screen, picture: Option<Picture>) {
    if let Some(picture) = picture {
        if screen.spare.len() < 3 {
            screen.spare.push(picture.data);
        }
    }
}

struct SourceSettings {
    stream_id: String,
    codec: VideoCodec,
    server: SocketAddr,
    payload_type: u8,
    ssrc: u32,
    rtx: Option<(u8, u32)>,
    orientation_id: u8,
    sync: Arc<AvSync>,
    #[cfg(test)]
    decoder_delay: Duration,
}

/// What the receive and the decode thread of one source tell each other.
#[derive(Default)]
struct Link {
    waiting: AtomicUsize,
    decoder_failed: AtomicBool,
}

impl Source {
    fn start(
        shared: Arc<Shared>,
        socket: UdpSocket,
        settings: SourceSettings,
    ) -> Result<Self, String> {
        // Packets set the pace; this only bounds the wait for a lost one.
        socket
            .set_read_timeout(Some(Duration::from_millis(10)))
            .map_err(|e| e.to_string())?;
        let decoder = PictureDecoder::new(settings.codec)?;
        let source = {
            let mut screen = shared.screen();
            screen.source += 1;
            screen.stream_id = Some(settings.stream_id.clone());
            screen.sync = Some(Arc::clone(&settings.sync));
            let previous = std::mem::take(&mut screen.status);
            screen.status = FeedVideoStatus {
                codec: Some(settings.codec.name()),
                output_frames: previous.output_frames,
                output_black_frames: previous.output_black_frames,
                output_missed_frames: previous.output_missed_frames,
                error: previous.error,
                ..FeedVideoStatus::default()
            };
            screen.source
        };
        let stop = Arc::new(AtomicBool::new(false));
        let (frames, encoded) = sync_channel(MAX_ENCODED);
        let link = Arc::new(Link::default());
        let stream_id = settings.stream_id.clone();
        let sync = Arc::clone(&settings.sync);
        let settings = Arc::new(settings);
        let decode = DecodeLoop {
            shared: Arc::clone(&shared),
            settings: Arc::clone(&settings),
            link: Arc::clone(&link),
            source,
            decoder,
            converter: PictureConverter::default(),
            ready: Window::default(),
            arrivals: Window::default(),
            need_key: true,
            last_picture: None,
            rate: (Instant::now(), 0),
        };
        let (decode_stop, receive_stop) = (Arc::clone(&stop), Arc::clone(&stop));
        let receive_shared = Arc::clone(&shared);
        let threads = vec![
            thread::Builder::new()
                .name("feed-video-decode".into())
                .spawn(move || decode.run(&encoded, &decode_stop)),
            thread::Builder::new()
                .name("feed-video-receive".into())
                .spawn(move || {
                    receive_loop(
                        &receive_shared,
                        &settings,
                        &socket,
                        &link,
                        &frames,
                        &receive_stop,
                    );
                }),
        ];
        let mut started = Self {
            stream_id,
            shared,
            sync,
            stop,
            threads: Vec::new(),
        };
        for thread in threads {
            started.threads.push(thread.map_err(|e| e.to_string())?);
        }
        Ok(started)
    }
}

fn receive_loop(
    shared: &Shared,
    settings: &SourceSettings,
    socket: &UdpSocket,
    link: &Link,
    frames: &SyncSender<EncodedFrame>,
    stop: &AtomicBool,
) {
    let mut depacketizer = Depacketizer::new(settings.codec);
    let mut buffer = [0u8; 2048];
    let mut keepalive = Instant::now();
    // The server asks for a key frame itself when a receiver starts.
    let mut asked = Instant::now();
    let mut packets_when_asked = 0;
    let mut requests = 0u64;
    let mut reported = DepacketizerStats::default();
    let send = |packet: Vec<u8>| {
        let _ = socket.send_to(&packet, settings.server);
    };
    while !stop.load(Ordering::Relaxed) {
        match socket.recv(&mut buffer) {
            Ok(size) => accept_packet(settings, &mut depacketizer, &mut buffer[..size]),
            Err(error)
                if matches!(
                    error.kind(),
                    std::io::ErrorKind::WouldBlock | std::io::ErrorKind::TimedOut
                ) => {}
            // Windows reports an unreachable port of the other side here.
            Err(_) => thread::sleep(Duration::from_millis(5)),
        }
        let now = Instant::now();
        depacketizer.poll(now);
        if link.decoder_failed.swap(false, Ordering::Relaxed) {
            depacketizer.require_key_frame();
        }
        while let Some(frame) = depacketizer.pop() {
            link.waiting.fetch_add(1, Ordering::Relaxed);
            match frames.try_send(frame) {
                Ok(()) => {}
                Err(TrySendError::Full(_)) => {
                    // The decoder cannot follow: go on at the next key frame.
                    link.waiting.fetch_sub(1, Ordering::Relaxed);
                    depacketizer.stats.dropped += 1;
                    depacketizer.require_key_frame();
                }
                Err(TrySendError::Disconnected(_)) => return,
            }
        }
        if now.saturating_duration_since(keepalive) >= KEEPALIVE {
            keepalive = now;
            send(video_rtp::receiver_report(RTCP_SSRC));
        }
        let missing = depacketizer.take_missing(now);
        if !missing.is_empty() {
            send(video_rtp::negative_acknowledgement(
                RTCP_SSRC,
                settings.ssrc,
                &missing,
            ));
        }
        let pause = if depacketizer.stats.packets == packets_when_asked {
            SILENT_KEY_FRAME_INTERVAL
        } else {
            KEY_FRAME_INTERVAL
        };
        if depacketizer.needs_key_frame() && now.saturating_duration_since(asked) >= pause {
            asked = now;
            packets_when_asked = depacketizer.stats.packets;
            requests += 1;
            send(video_rtp::picture_loss_indication(RTCP_SSRC, settings.ssrc));
        }
        if depacketizer.stats != reported || requests > 0 {
            reported = depacketizer.stats;
            let mut screen = shared.screen();
            if screen.stream_id.as_ref() == Some(&settings.stream_id) {
                let status = &mut screen.status;
                status.packets = reported.packets;
                status.packets_lost = reported.lost;
                status.packets_recovered = reported.recovered;
                status.packets_malformed = reported.malformed;
                status.frames_dropped = reported.dropped;
                status.key_frame_requests = requests;
            }
        }
    }
}

fn accept_packet(settings: &SourceSettings, depacketizer: &mut Depacketizer, packet: &mut [u8]) {
    if video_rtp::is_rtcp(packet) {
        return;
    }
    let rotation = video_rtp::video_rotation(packet, settings.orientation_id);
    let Some((mut header, mut payload)) = video_rtp::parse_rtp(packet) else {
        return;
    };
    if settings.rtx == Some((header.payload_type, header.ssrc)) {
        // Sent again (RFC 4588): the number of the packet comes first. Without
        // more it is a bandwidth probe.
        if payload.len() <= 2 {
            return;
        }
        header.sequence = u16::from_be_bytes([payload[0], payload[1]]);
        header.ssrc = settings.ssrc;
        header.payload_type = settings.payload_type;
        payload = &payload[2..];
    }
    if header.ssrc == settings.ssrc && header.payload_type == settings.payload_type {
        depacketizer.push(header, payload, rotation, Instant::now());
    }
}

struct DecodeLoop {
    shared: Arc<Shared>,
    settings: Arc<SourceSettings>,
    link: Arc<Link>,
    source: u64,
    decoder: PictureDecoder,
    converter: PictureConverter,
    ready: Window,
    arrivals: Window,
    need_key: bool,
    last_picture: Option<Instant>,
    rate: (Instant, u32),
}

impl DecodeLoop {
    fn run(mut self, encoded: &Receiver<EncodedFrame>, stop: &AtomicBool) {
        while !stop.load(Ordering::Relaxed) {
            match encoded.recv_timeout(Duration::from_millis(100)) {
                Ok(frame) => {
                    let waiting = self.link.waiting.fetch_sub(1, Ordering::Relaxed) - 1;
                    self.decode(&frame, waiting);
                }
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => break,
            }
        }
    }

    fn decode(&mut self, frame: &EncodedFrame, waiting: usize) {
        let began = Instant::now();
        // 90 kHz into nanoseconds
        let media = (i128::from(frame.timestamp) * 100_000 / 9) as i64;
        if let Some(arrived) = frame.arrived {
            let arrived = av_sync::time_of(arrived);
            self.arrivals.add(arrived, arrived - media);
        }
        if !frame.key {
            if self.need_key {
                return;
            }
            if frame
                .arrived
                .is_some_and(|at| at.elapsed() > MAX_ENCODED_AGE)
            {
                self.need_key = true;
                self.link.decoder_failed.store(true, Ordering::Relaxed);
                self.shared.screen().status.pictures_skipped += 1;
                return;
            }
        }
        // Newer pictures wait: this one is only decoded, because they build on it.
        let wanted = waiting == 0
            || self
                .last_picture
                .is_none_or(|last| last.elapsed() >= BUSY_PICTURE_INTERVAL);
        let mut data = {
            let mut screen = self.shared.screen();
            screen.spare.pop()
        }
        .unwrap_or_else(|| vec![0; video_picture::BYTES]);
        let (decoder, converter) = (&mut self.decoder, &mut self.converter);
        #[cfg(test)]
        thread::sleep(self.settings.decoder_delay);
        // The data comes from the network. A decoder that panics must not take
        // the output with it.
        let result = catch_unwind(AssertUnwindSafe(|| {
            decoder.decode(frame, |picture, colour| {
                if wanted {
                    converter.convert(picture, frame.rotation, colour, &mut data)
                } else {
                    Ok(())
                }
            })
        }))
        .unwrap_or_else(|_| Err("decoder panicked".into()));
        let size = match result {
            Ok(size) => size,
            Err(_) => {
                self.need_key = true;
                self.link.decoder_failed.store(true, Ordering::Relaxed);
                if let Ok(decoder) = PictureDecoder::new(self.settings.codec) {
                    self.decoder = decoder;
                }
                self.converter = PictureConverter::default();
                self.shared.screen().status.decoder_errors += 1;
                return;
            }
        };
        self.need_key = false;
        let Some((width, height)) = size else { return };
        self.rate.1 += 1;
        let ready = av_sync::now();
        let mut playout = None;
        if wanted {
            self.last_picture = Some(Instant::now());
            self.ready
                .add(ready, ready - media + TICK / 2 + WAKE_UP_MARGIN);
            if let (Some(need), Some(arrival)) = (self.ready.latest(), self.arrivals.earliest()) {
                let need = need.min(arrival + MAX_LATENESS);
                let plays = self.settings.sync.video(ready, need, arrival);
                playout = Some((plays, arrival));
            }
        }
        let mut screen = self.shared.screen();
        if screen.source != self.source {
            return;
        }
        let status = &mut screen.status;
        status.width = width as u32;
        status.height = height as u32;
        let work = began.elapsed().as_secs_f32() * 1000.0;
        status.decode_ms +=
            (work - status.decode_ms) / if status.pictures == 0 { 1.0 } else { 16.0 };
        let (window, pictures) = self.rate;
        if window.elapsed() >= Duration::from_secs(2) {
            status.fps = pictures as f32 / window.elapsed().as_secs_f32();
            self.rate = (Instant::now(), 0);
        }
        let Some((plays, arrival)) = playout else {
            status.pictures_skipped += 1;
            if screen.spare.len() < 3 {
                screen.spare.push(data);
            }
            return;
        };
        status.pictures += 1;
        status.delay_ms = (plays - arrival) as f32 / MS as f32;
        screen.playout = plays;
        if screen.queue.len() >= MAX_PICTURES {
            let oldest = screen.queue.pop_front();
            recycle(&mut screen, oldest);
        }
        screen.queue.push_back(Picture { media, data });
    }
}

enum PictureDecoder {
    Vp8(Box<vp8_decoder::Decoder>),
    H264(Box<openh264::decoder::Decoder>),
}
impl PictureDecoder {
    fn new(codec: VideoCodec) -> Result<Self, String> {
        Ok(match codec {
            VideoCodec::Vp8 => Self::Vp8(Box::new(vp8_decoder::Decoder::new())),
            VideoCodec::H264 => Self::H264(Box::new(
                openh264::decoder::Decoder::new().map_err(|e| e.to_string())?,
            )),
        })
    }

    /// Hands the picture to `use_picture` and returns its size. `None` when the
    /// frame has no picture to show.
    fn decode(
        &mut self,
        frame: &EncodedFrame,
        use_picture: impl FnOnce(I420, Colour) -> Result<(), String>,
    ) -> Result<Option<(usize, usize)>, String> {
        match self {
            Self::Vp8(decoder) => {
                let Some(picture) = decoder.decode(&frame.data).map_err(|e| e.to_string())? else {
                    return Ok(None);
                };
                let picture = I420 {
                    width: picture.width as usize,
                    height: picture.height as usize,
                    y: picture.y,
                    u: picture.u,
                    v: picture.v,
                    y_stride: picture.y_stride,
                    uv_stride: picture.uv_stride,
                };
                // The only colours that VP8 has (RFC 6386 9.2).
                let colour = Colour {
                    matrix: Matrix::Bt601,
                    full_range: false,
                };
                use_picture(picture, colour)?;
                Ok(Some((picture.width, picture.height)))
            }
            Self::H264(decoder) => {
                let Some(picture) = decoder.decode(&frame.data).map_err(|e| e.to_string())? else {
                    return Ok(None);
                };
                let (width, height) = picture.dimensions();
                let (y_stride, uv_stride, _) = picture.strides();
                let view = I420 {
                    width,
                    height,
                    y: picture.y(),
                    u: picture.u(),
                    v: picture.v(),
                    y_stride,
                    uv_stride,
                };
                let colour = Colour {
                    // Without a description it is BT.601 at every size: that is
                    // what WebRTC senders and the encoder of this Bridge mean.
                    matrix: match frame.colour.matrix {
                        Some(1) => Matrix::Bt709,
                        Some(9 | 10) => Matrix::Bt2020,
                        _ => Matrix::Bt601,
                    },
                    full_range: frame.colour.full_range,
                };
                use_picture(view, colour)?;
                Ok(Some((width, height)))
            }
        }
    }
}

#[cfg(test)]
mod tests;
