use super::*;
use crate::bridge_media::{
    ActivateBridgeOutputRequest, BridgeChannelAssignment, EnsureBridgeOutputEndpointRequest,
    ReserveBridgeOutputRequest,
};
use crate::video_picture::tests::rgb_at;

const PAYLOAD_TYPE: u8 = 101;
const SSRC: u32 = 0x1122_3344;
const RTX: (u8, u32) = (102, 0x5566_7788);
const FIRST_SIZE_FRAMES: usize = 12;

/// The VP8 test picture: 12 frames of 640x360, then 6 of 480x360. Both begin with
/// a key frame: eight colour bars above, black with a white field on the left below.
fn vp8_frames() -> Vec<Vec<u8>> {
    let file = include_bytes!("../../../test-fixtures/vp8-bars.ivf");
    let mut frames = Vec::new();
    let mut at = 32;
    while at < file.len() {
        let size = u32::from_le_bytes(file[at..at + 4].try_into().unwrap()) as usize;
        frames.push(file[at + 12..at + 12 + size].to_vec());
        at += 12 + size;
    }
    assert_eq!(frames.len(), 18);
    frames
}

fn rtp(payload_type: u8, ssrc: u32, sequence: u16, timestamp: u32, marker: bool) -> Vec<u8> {
    let mut packet = vec![0x80, payload_type | if marker { 0x80 } else { 0 }];
    packet.extend_from_slice(&sequence.to_be_bytes());
    packet.extend_from_slice(&timestamp.to_be_bytes());
    packet.extend_from_slice(&ssrc.to_be_bytes());
    packet
}

/// The RTP side of a Talktome server.
struct Server {
    socket: UdpSocket,
    client: Option<SocketAddr>,
    sequence: u16,
    sent: HashMap<u16, Vec<u8>>,
    answer_nacks: bool,
    key_frame_requests: usize,
    nacks: usize,
}
impl Server {
    fn new() -> Self {
        let socket = UdpSocket::bind("127.0.0.1:0").unwrap();
        socket.set_nonblocking(true).unwrap();
        Self {
            socket,
            client: None,
            sequence: 65530,
            sent: HashMap::new(),
            answer_nacks: true,
            key_frame_requests: 0,
            nacks: 0,
        }
    }
    fn address(&self) -> SocketAddr {
        self.socket.local_addr().unwrap()
    }
    fn read(&mut self) {
        let mut buffer = [0u8; 1500];
        while let Ok((size, from)) = self.socket.recv_from(&mut buffer) {
            self.client = Some(from);
            let packet = &buffer[..size];
            assert_eq!(packet[..4], [0x80, 201, 0, 1], "RTCP begins with a report");
            match packet.get(8..10) {
                Some([0x81, 206]) => self.key_frame_requests += 1,
                Some([0x81, 205]) => {
                    self.nacks += 1;
                    for entry in packet[20..].chunks(4) {
                        let first = u16::from_be_bytes([entry[0], entry[1]]);
                        let mask = u16::from_be_bytes([entry[2], entry[3]]);
                        for bit in 0..17u16 {
                            if bit == 0 || mask >> (bit - 1) & 1 == 1 {
                                self.send_again(first.wrapping_add(bit));
                            }
                        }
                    }
                }
                _ => {}
            }
        }
    }
    fn send_again(&mut self, sequence: u16) {
        if !self.answer_nacks {
            return;
        }
        let original = &self.sent[&sequence];
        let timestamp = u32::from_be_bytes(original[4..8].try_into().unwrap());
        let mut packet = rtp(RTX.0, RTX.1, 7, timestamp, original[1] & 0x80 != 0);
        packet.extend_from_slice(&sequence.to_be_bytes());
        packet.extend_from_slice(&original[12..]);
        self.transmit(&packet);
    }
    fn transmit(&self, packet: &[u8]) {
        if let Some(client) = self.client {
            self.socket.send_to(packet, client).unwrap();
        }
    }
    /// `lose`: the packets of this frame that do not arrive.
    fn send_vp8(&mut self, frame: &[u8], timestamp: u32, lose: &[usize]) {
        let count = frame.chunks(90).count();
        for (index, chunk) in frame.chunks(90).enumerate() {
            let mut packet = rtp(
                PAYLOAD_TYPE,
                SSRC,
                self.sequence,
                timestamp,
                index + 1 == count,
            );
            packet.push(if index == 0 { 0x10 } else { 0 });
            packet.extend_from_slice(chunk);
            if !lose.contains(&index) {
                self.transmit(&packet);
            }
            self.sent.insert(self.sequence, packet);
            self.sequence = self.sequence.wrapping_add(1);
        }
        // A bandwidth probe and a report share the port.
        let mut probe = rtp(RTX.0, 1234, 1, timestamp, false);
        probe.extend_from_slice(&[0; 200]);
        self.transmit(&probe);
        self.transmit(&[0x80, 200, 0, 6, 1, 2, 3, 4, 0, 0, 0, 0]);
    }
}

#[derive(Default)]
struct Recorder(Mutex<Vec<(Instant, Vec<u8>)>>);
impl PictureSender for Recorder {
    fn send(&self, uyvy: &[u8]) -> Result<(), String> {
        let mut pictures = self.0.lock().unwrap();
        // Only the newest picture is kept whole.
        if let Some((_, previous)) = pictures.last_mut() {
            previous.truncate(4);
        }
        pictures.push((Instant::now(), uyvy.to_vec()));
        Ok(())
    }
}
impl Recorder {
    fn newest(&self) -> Vec<u8> {
        self.0.lock().unwrap().last().unwrap().1.clone()
    }
    fn count(&self) -> usize {
        self.0.lock().unwrap().len()
    }
}

struct Bench {
    shared: Arc<Shared>,
    recorder: Arc<Recorder>,
    output: Option<JoinHandle<()>>,
    server: Server,
    source: Option<Source>,
}
impl Bench {
    fn new(codec: VideoCodec, decoder_delay: Duration) -> Self {
        let shared = Arc::new(Shared::default());
        let recorder = Arc::new(Recorder::default());
        let (output_shared, sender) = (Arc::clone(&shared), Arc::clone(&recorder));
        let output = thread::spawn(move || output_loop(&output_shared, sender.as_ref()));
        let mut bench = Self {
            shared,
            recorder,
            output: Some(output),
            server: Server::new(),
            source: None,
        };
        bench.connect(codec, decoder_delay);
        bench
    }
    fn connect(&mut self, codec: VideoCodec, decoder_delay: Duration) {
        let socket = UdpSocket::bind("127.0.0.1:0").unwrap();
        self.server.client = Some(socket.local_addr().unwrap());
        self.source = Some(
            Source::start(
                Arc::clone(&self.shared),
                socket,
                SourceSettings {
                    stream_id: "unit".into(),
                    codec,
                    server: self.server.address(),
                    payload_type: PAYLOAD_TYPE,
                    ssrc: SSRC,
                    rtx: Some(RTX),
                    orientation_id: 0,
                    sync: Arc::default(),
                    decoder_delay,
                },
            )
            .unwrap(),
        );
    }
    fn status(&self) -> FeedVideoStatus {
        self.shared.screen().status.clone()
    }
    /// Plays frames at 15 per second and answers requests in between.
    fn play(&mut self, frames: &[(Vec<u8>, Vec<usize>)], first_timestamp: u32) {
        let start = Instant::now();
        for (index, (frame, lose)) in frames.iter().enumerate() {
            let timestamp = first_timestamp.wrapping_add(index as u32 * 6000);
            self.server.send_vp8(frame, timestamp, lose);
            self.serve_until(start + Duration::from_micros(66_667 * (index as u64 + 1)));
        }
    }
    fn serve_until(&mut self, end: Instant) {
        while Instant::now() < end {
            self.server.read();
            thread::sleep(Duration::from_millis(2));
        }
    }
}
impl Drop for Bench {
    fn drop(&mut self) {
        self.source.take();
        self.shared.stop.store(true, Ordering::Relaxed);
        self.output.take().unwrap().join().unwrap();
    }
}

fn is_black(picture: &[u8]) -> bool {
    picture.chunks_exact(2).all(|pair| pair == [128, 16])
}
fn assert_bars(picture: &[u8], left: usize, tolerance: i32) {
    let width = video_picture::WIDTH - 2 * left;
    let bars = [
        [255, 255, 255],
        [255, 255, 0],
        [0, 255, 255],
        [0, 255, 0],
        [255, 0, 255],
        [255, 0, 0],
        [0, 0, 255],
        [128, 128, 128],
    ];
    for (bar, expected) in bars.iter().enumerate() {
        let seen = rgb_at(picture, left + width * (2 * bar + 1) / 16, 180);
        let worst = (0..3).map(|i| (seen[i] - expected[i]).abs()).max().unwrap();
        assert!(worst <= tolerance, "bar {bar}: {seen:?}, {expected:?}");
    }
    let place = |x: usize, y: usize| rgb_at(picture, left + width * x / 16, y)[1];
    assert!(place(1, 630) > 235 && place(15, 630) < 20 && place(1, 450) < 20);
    if left > 0 {
        assert!(rgb_at(picture, left / 2, 180)[1] < 3);
        assert!(rgb_at(picture, 1280 - left / 2, 180)[1] < 3);
    }
}
fn whole(frames: Vec<Vec<u8>>) -> Vec<(Vec<u8>, Vec<usize>)> {
    frames
        .into_iter()
        .map(|frame| (frame, Vec::new()))
        .collect()
}

#[test]
fn a_browser_picture_goes_out_steadily_and_black_follows_it() {
    let mut bench = Bench::new(VideoCodec::Vp8, Duration::ZERO);
    thread::sleep(Duration::from_millis(200));
    assert!(
        is_black(&bench.recorder.newest()),
        "black without a picture"
    );
    let frames = whole(vp8_frames());
    bench.play(&frames[..FIRST_SIZE_FRAMES], u32::MAX - 20_000);
    assert_bars(&bench.recorder.newest(), 0, 12);
    bench.play(
        &frames[FIRST_SIZE_FRAMES..],
        (u32::MAX - 20_000).wrapping_add(FIRST_SIZE_FRAMES as u32 * 6000),
    );
    assert_bars(&bench.recorder.newest(), 160, 12);
    let status = bench.status();
    assert_eq!((status.width, status.height), (480, 360));
    assert_eq!(status.pictures + status.pictures_skipped, 18, "{status:?}");
    assert!(
        status.pictures >= 15 && status.decoder_errors == 0,
        "{status:?}"
    );
    assert_eq!((status.packets_lost, status.key_frame_requests), (0, 0));
    assert!(status.delay_ms < 150.0, "{status:?}");
    // Nothing new comes: the last picture is held, then it is black.
    thread::sleep(Duration::from_millis(1000));
    assert_bars(&bench.recorder.newest(), 160, 12);
    thread::sleep(Duration::from_millis(900));
    assert!(is_black(&bench.recorder.newest()));
    // The source goes away and comes back.
    bench.source.take();
    bench.connect(VideoCodec::Vp8, Duration::ZERO);
    bench.play(&frames[..6], 0);
    assert_bars(&bench.recorder.newest(), 0, 12);
    bench.source.take();
    thread::sleep(Duration::from_millis(100));
    assert!(is_black(&bench.recorder.newest()), "black at once");
    let times = bench.recorder.0.lock().unwrap();
    let length = times.last().unwrap().0 - times[0].0;
    let expected = length.as_secs_f64() * f64::from(FRAME_RATE);
    assert!(
        (times.len() as f64 - 1.0 - expected).abs() < 3.0,
        "{} pictures in {length:?}",
        times.len()
    );
}

#[test]
fn lost_packets_come_again_and_lost_frames_bring_a_key_frame_request() {
    let mut bench = Bench::new(VideoCodec::Vp8, Duration::ZERO);
    let frames = vp8_frames();
    let lossy = frames[..FIRST_SIZE_FRAMES]
        .iter()
        .enumerate()
        .map(|(index, frame)| {
            (
                frame.clone(),
                if index % 3 == 1 { vec![0, 2] } else { vec![] },
            )
        })
        .collect::<Vec<_>>();
    bench.play(&lossy, 0);
    let status = bench.status();
    let decoded = |status: &FeedVideoStatus| status.pictures + status.pictures_skipped;
    assert_eq!(decoded(&status), FIRST_SIZE_FRAMES as u64, "{status:?}");
    assert!(status.packets_recovered >= 8 && status.packets_lost == 0);
    assert!(bench.server.nacks >= 4);
    assert_eq!(bench.server.key_frame_requests, 0);
    // Now they do not come again. The frames after the loss cannot be decoded.
    bench.server.answer_nacks = false;
    let mut next = lossy;
    for (index, frame) in next.iter_mut().enumerate() {
        frame.1 = if index == 3 { vec![1] } else { vec![] };
    }
    bench.play(&next, 72_000);
    let status = bench.status();
    assert_eq!(status.packets_lost, 1);
    assert_eq!(
        status.decoder_errors, 0,
        "no broken frame reached the decoder"
    );
    assert!(bench.server.key_frame_requests >= 1);
    assert!(status.key_frame_requests <= 2, "rate limited: {status:?}");
    let before = decoded(&status);
    bench.play(&whole(frames[FIRST_SIZE_FRAMES..].to_vec()), 144_000);
    assert_eq!(decoded(&bench.status()), before + 6);
    assert_bars(&bench.recorder.newest(), 160, 12);
}

#[test]
fn a_slow_computer_shows_fewer_pictures_but_not_older_ones() {
    // 15 frames per second come, the decoder manages 8.
    let mut bench = Bench::new(VideoCodec::Vp8, Duration::from_millis(125));
    let frames = vp8_frames();
    let mut pictures = 0;
    for round in 0..6u32 {
        for (index, frame) in frames[..FIRST_SIZE_FRAMES].iter().enumerate() {
            let number = round * FIRST_SIZE_FRAMES as u32 + index as u32;
            bench.play(&[(frame.clone(), Vec::new())], number * 6000);
            let screen = bench.shared.screen();
            assert!(screen.queue.len() <= 3, "{}", screen.queue.len());
        }
        let status = bench.status();
        assert!(
            status.pictures > pictures,
            "the picture stands still: {status:?}"
        );
        pictures = status.pictures;
        assert!(status.delay_ms < 620.0, "{status:?}");
    }
    assert!(bench.status().key_frame_requests > 0);
    let count = bench.recorder.count();
    thread::sleep(Duration::from_millis(500));
    assert!(bench.recorder.count() - count >= 13, "the output goes on");
}

#[test]
fn pictures_of_another_bridge_keep_their_colours() {
    use openh264::encoder::{Encoder, EncoderConfig, Profile};
    use openh264::formats::{BgraSliceU8, YUVBuffer};
    let mut bench = Bench::new(VideoCodec::H264, Duration::ZERO);
    let (width, height) = (1280, 720);
    let bars = [
        0xffffffu32,
        0xffff00,
        0x00ffff,
        0x00ff00,
        0xff00ff,
        0xff0000,
        0x0000ff,
        0x808080,
    ];
    let pixels = (0..width * height)
        .flat_map(|i| {
            let (x, y) = (i % width, i / width);
            let colour = if y < height / 2 {
                bars[x * 8 / width]
            } else if x < width / 8 && y >= height * 3 / 4 {
                0xffffff
            } else {
                0
            };
            [colour as u8, (colour >> 8) as u8, (colour >> 16) as u8, 255]
        })
        .collect::<Vec<u8>>();
    let yuv = YUVBuffer::from_bgra8_source(BgraSliceU8::new(&pixels, (width, height)));
    let mut encoder = Encoder::with_api_config(
        openh264::OpenH264API::from_source(),
        EncoderConfig::new().profile(Profile::Baseline),
    )
    .unwrap();
    let mut sequence = 65_000;
    for index in 0..6u32 {
        let encoded = encoder.encode(&yuv).unwrap().to_vec();
        for packet in crate::video_media::packetize_h264(
            &encoded,
            &mut sequence,
            index * 3600,
            SSRC,
            PAYLOAD_TYPE,
        ) {
            bench.server.transmit(&packet);
        }
        bench.serve_until(Instant::now() + Duration::from_millis(40));
    }
    bench.serve_until(Instant::now() + Duration::from_millis(300));
    let status = bench.status();
    assert_eq!((status.width, status.height), (1280, 720), "{status:?}");
    assert_eq!(status.pictures + status.pictures_skipped, 6, "{status:?}");
    assert_eq!(status.decoder_errors, 0);
    assert_bars(&bench.recorder.newest(), 0, 10);
}

#[test]
fn damaged_frames_do_not_stop_the_output() {
    let mut seed = 0x9e37_79b9_7f4a_7c15u64;
    let mut random = move || {
        seed ^= seed << 13;
        seed ^= seed >> 7;
        seed ^= seed << 17;
        seed
    };
    for codec in [VideoCodec::Vp8, VideoCodec::H264] {
        let mut bench = Bench::new(codec, Duration::ZERO);
        let frames = vp8_frames();
        for index in 0..400u32 {
            let mut frame = frames[random() as usize % frames.len()].clone();
            for _ in 0..random() % 4 {
                let at = random() as usize % frame.len();
                frame[at] ^= 1 << (random() % 8);
            }
            let mut packet = rtp(PAYLOAD_TYPE, SSRC, index as u16, index * 3000, true);
            if codec == VideoCodec::Vp8 {
                packet.push(0x10);
            } else {
                // Parameter sets and slices with random content.
                packet.push([0x67, 0x68, 0x65, 0x61][random() as usize % 4]);
                packet.push(random() as u8 | 0x80);
            }
            packet.extend_from_slice(&frame);
            bench.server.transmit(&packet);
            thread::sleep(Duration::from_millis(2));
        }
        // A good picture still comes through.
        bench.source.take();
        bench.connect(VideoCodec::Vp8, Duration::ZERO);
        bench.play(&whole(frames[..3].to_vec()), 0);
        assert_bars(&bench.recorder.newest(), 0, 20);
    }
}

#[test]
fn requests_for_ports_that_do_not_run_are_refused() {
    let (feed_video, media) = (FeedVideoManager::default(), BridgeMediaManager::default());
    assert!(feed_video.reserve("user-1", "a".into()).is_err());
    assert!(feed_video.stop_source("user-1", "a").is_ok());
    assert!(feed_video.stop_output("user-1", &media).is_ok());
    let start = |device: &str| {
        feed_video.start_output(
            StartFeedVideoOutputRequest {
                port_id: "user-1".into(),
                device_id: device.into(),
                label: "Comm cam".into(),
            },
            &media,
        )
    };
    assert!(start("bridge:none").unwrap_err().contains("NDI or OMT"));
    assert!(start("ndi:send:9").is_err());
    assert!(feed_video.status().unwrap().is_empty());
}

/// Runs the Bridge against a library that looks like the NDI Runtime and checks
/// what that got. The library is loaded in a process of its own, because the
/// Bridge keeps the first one that it finds.
#[cfg(unix)]
mod fake_ndi {
    use super::*;
    use std::io::Write;
    use std::path::{Path, PathBuf};
    use std::process::{Command, Stdio};

    struct Call {
        kind: String,
        fields: HashMap<String, String>,
    }
    impl Call {
        fn get(&self, field: &str) -> &str {
            self.fields.get(field).map_or("", String::as_str)
        }
        fn time(&self) -> f64 {
            self.get("at").parse::<f64>().unwrap() / 1e6
        }
        /// Mean luma of one of the 16x9 fields of a picture.
        fn luma(&self, x: usize, y: usize) -> u8 {
            let at = 2 * (y * 16 + x);
            u8::from_str_radix(&self.get("luma")[at..at + 2], 16).unwrap()
        }
    }

    fn folder(name: &str) -> PathBuf {
        static COUNT: AtomicUsize = AtomicUsize::new(0);
        let number = COUNT.fetch_add(1, Ordering::Relaxed);
        let process = std::process::id();
        let folder =
            std::env::temp_dir().join(format!("talktome-fake-ndi-{process}-{number}-{name}"));
        std::fs::create_dir_all(&folder).unwrap();
        folder
    }
    fn build(folder: &Path, options: &[&str]) -> PathBuf {
        let library = folder.join("libndi.so.6");
        let compiler = std::env::var("CC").unwrap_or_else(|_| "cc".into());
        let source = Path::new(env!("CARGO_MANIFEST_DIR")).join("../test-fixtures/fake_ndi.c");
        let status = Command::new(compiler)
            .args(["-shared", "-fPIC", "-pthread", "-o"])
            .arg(&library)
            .arg(source)
            .args(options)
            .status()
            .expect("a C compiler builds the stand-in for the NDI Runtime");
        assert!(status.success());
        library
    }
    /// Runs one of the ignored tests below and returns the calls that NDI got.
    fn run(scenario: &str, options: &[&str], environment: &[(&str, &str)]) -> Vec<Call> {
        let folder = folder(scenario);
        let log = folder.join("calls.txt");
        let output = Command::new(std::env::current_exe().unwrap())
            .args(["--ignored", "--exact", "--nocapture"])
            .arg(format!("feed_video::tests::fake_ndi::{scenario}"))
            .env("TALKTOME_NDI_RUNTIME", build(&folder, options))
            .env("FAKE_NDI_LOG", &log)
            .envs(environment.iter().copied())
            .output()
            .unwrap();
        assert!(
            output.status.success(),
            "{}\n{}",
            String::from_utf8_lossy(&output.stdout),
            String::from_utf8_lossy(&output.stderr)
        );
        let text = std::fs::read_to_string(log).unwrap();
        std::fs::remove_dir_all(folder).unwrap();
        assert!(!text.contains("ERROR"), "NDI was used wrongly");
        text.lines()
            .map(|line| {
                let (kind, mut rest) = line.split_once(' ').unwrap();
                let mut fields = HashMap::new();
                while let Some((field, value)) = rest.split_once('=') {
                    let (value, next) = match value.strip_prefix('"') {
                        Some(quoted) => quoted.split_once('"').unwrap(),
                        None => value.split_once(' ').unwrap_or((value, "")),
                    };
                    fields.insert(field.trim().to_string(), value.to_string());
                    rest = next;
                }
                Call {
                    kind: kind.to_string(),
                    fields,
                }
            })
            .collect()
    }
    fn of_kind<'a>(calls: &'a [Call], kind: &str) -> Vec<&'a Call> {
        calls.iter().filter(|call| call.kind == kind).collect()
    }

    fn managers() -> (FeedVideoManager, BridgeMediaManager) {
        (FeedVideoManager::default(), BridgeMediaManager::default())
    }
    fn open(
        feed_video: &FeedVideoManager,
        media: &BridgeMediaManager,
        port: &str,
        slot: &str,
    ) -> Result<(), String> {
        feed_video.start_output(
            StartFeedVideoOutputRequest {
                port_id: port.into(),
                device_id: slot.into(),
                label: format!("label of {port}"),
            },
            media,
        )
    }
    fn sound_slot(slot: &str) -> BridgeChannelAssignment {
        BridgeChannelAssignment {
            device_id: slot.into(),
            left_channel: 1,
            right_channel: 2,
        }
    }
    fn connect_picture(feed_video: &FeedVideoManager, server: &mut Server, port: &str) {
        feed_video.reserve(port, "picture".into()).unwrap();
        feed_video
            .activate(ActivateFeedVideoRequest {
                port_id: port.into(),
                stream_id: "picture".into(),
                codec: "video/VP8".into(),
                payload_type: PAYLOAD_TYPE,
                ssrc: SSRC,
                rtx_payload_type: Some(RTX.0),
                rtx_ssrc: Some(RTX.1),
                orientation_id: None,
                sync_group: format!("{port}:feed:1"),
                handshake_ip: "127.0.0.1".into(),
                handshake_port: server.address().port(),
            })
            .unwrap();
        server.read();
        assert!(server.client.is_some(), "the handshake names the port");
    }

    /// Opus packets of 20 ms: a tone for 0.8 s, silence for 0.4 s, like the size
    /// of the test picture, which changes at the same moments.
    fn opus_packets(rounds: usize) -> Vec<Vec<u8>> {
        let receiver = UdpSocket::bind("127.0.0.1:0").unwrap();
        receiver
            .set_read_timeout(Some(Duration::from_millis(1500)))
            .unwrap();
        let target = format!("rtp://{}?pkt_size=1200", receiver.local_addr().unwrap());
        let mut encoder = crate::bridge_media::ffmpeg_command()
            .args(["-hide_banner", "-loglevel", "error", "-re", "-f", "f32le"])
            .args([
                "-ar", "48000", "-ac", "2", "-i", "pipe:0", "-c:a", "libopus",
            ])
            .args([
                "-application",
                "voip",
                "-frame_duration",
                "20",
                "-vbr",
                "off",
            ])
            .args(["-payload_type", "100", "-f", "rtp", &target])
            .stdin(Stdio::piped())
            .spawn()
            .unwrap();
        let mut input = encoder.stdin.take().unwrap();
        let writer = thread::spawn(move || {
            for sample in 0..rounds * 57_600 {
                let on = sample % 57_600 < 38_400;
                let angle = sample as f32 * 440.0 * std::f32::consts::TAU / 48_000.0;
                let value = if on { angle.sin() * 0.3 } else { 0.0 };
                let bytes = value.to_le_bytes();
                if input
                    .write_all(&bytes)
                    .and(input.write_all(&bytes))
                    .is_err()
                {
                    break;
                }
            }
        });
        let mut packets = Vec::new();
        let mut buffer = [0u8; 1500];
        while let Ok(size) = receiver.recv(&mut buffer) {
            if buffer[1] & 0x7f == 100 {
                packets.push(buffer[12..size].to_vec());
            }
        }
        writer.join().unwrap();
        encoder.wait().unwrap();
        packets
    }

    #[test]
    fn sound_and_picture_share_one_source_and_are_in_step() {
        let calls = run("play_a_feed", &[], &[]);
        let created = of_kind(&calls, "create");
        assert_eq!(
            created.len(),
            3,
            "one for the sound and the picture of a slot"
        );
        for call in &created {
            assert_eq!(call.get("groups"), "-");
            assert_eq!(
                (call.get("clock_video"), call.get("clock_audio")),
                ("0", "1")
            );
        }
        assert_eq!(created[0].get("name"), "Talktome Bridge 2");
        assert_eq!(created[1].get("name"), "Talktome Bridge 3");
        assert_eq!(created[2].get("name"), "Talktome Bridge 2", "used again");
        assert_eq!(of_kind(&calls, "destroy").len(), 3);
        assert_eq!(calls.last().unwrap().get("senders"), "0");

        let video = of_kind(&calls, "video");
        for call in &video {
            for (field, value) in [
                ("size", "1280x720"),
                ("fourcc", "UYVY"),
                ("rate", "30/1"),
                ("aspect", "0"),
                ("format", "1"),
                ("timecode", "synthesize"),
                ("stride", "2560"),
                ("metadata", "-"),
                ("timestamp", "0"),
            ] {
                assert_eq!(call.get(field), value, "{field}");
            }
        }
        let audio = of_kind(&calls, "audio");
        for call in &audio {
            for (field, value) in [
                ("rate", "48000"),
                ("channels", "2"),
                ("samples", "480"),
                ("fourcc", "FLTp"),
                ("stride", "1920"),
                ("timecode", "synthesize"),
            ] {
                assert_eq!(call.get(field), value, "{field}");
            }
        }
        assert_ne!(video[0].get("thread"), audio[0].get("thread"));

        // The slot with the feed: steady, and the sound changes with the picture.
        let first = |calls: &[&Call]| -> Vec<(f64, bool)> {
            calls
                .iter()
                .filter(|call| call.get("name") == "Talktome Bridge 2")
                .map(|call| {
                    let on = if call.kind == "video" {
                        // White in the wide picture, a black bar in the narrow one.
                        call.luma(0, 2) > 200
                    } else {
                        call.get("peak").parse::<f32>().unwrap() > 0.05
                    };
                    (call.time(), on)
                })
                .collect()
        };
        let edges = |states: &[(f64, bool)]| -> Vec<(f64, bool)> {
            states
                .windows(2)
                .filter(|pair| pair[0].1 != pair[1].1)
                .map(|pair| pair[1])
                .collect()
        };
        let (pictures, sounds) = (first(&video), first(&audio));
        let (pictures, sounds) = (edges(&pictures), edges(&sounds));
        let mut offsets = pictures
            .iter()
            .filter_map(|(at, on)| {
                sounds
                    .iter()
                    .filter(|sound| sound.1 == *on)
                    .map(|sound| sound.0 - at)
                    .min_by(|a, b| a.abs().total_cmp(&b.abs()))
            })
            .skip(6) // the sound joins within a few seconds
            .collect::<Vec<_>>();
        assert!(offsets.len() >= 6, "{pictures:?} {sounds:?}");
        offsets.sort_by(f64::total_cmp);
        println!("sound after picture, ms: {offsets:?}");
        let middle = offsets[offsets.len() / 2];
        assert!(middle.abs() < 25.0, "sound after picture, ms: {offsets:?}");
    }

    #[test]
    #[ignore = "part of sound_and_picture_share_one_source_and_are_in_step"]
    fn play_a_feed() {
        if std::env::var_os("FAKE_NDI_LOG").is_none() {
            return;
        }
        let rounds = 10;
        let sound = opus_packets(rounds);
        assert!(sound.len() >= rounds * 60 - 2, "{}", sound.len());
        let (feed_video, media) = managers();
        // As the app does: the sound of the port opens the slot, the picture joins.
        media
            .ensure_output_endpoint(EnsureBridgeOutputEndpointRequest {
                endpoint_id: "user-1:network-output".into(),
                assignment: sound_slot("ndi:send:2"),
            })
            .unwrap();
        open(&feed_video, &media, "user-1", "ndi:send:2").unwrap();
        let taken = open(&feed_video, &media, "user-2", "ndi:send:2").unwrap_err();
        assert!(taken.contains("label of user-1"), "{taken}");
        open(&feed_video, &media, "user-2", "ndi:send:3").unwrap();

        let mut server = Server::new();
        connect_picture(&feed_video, &mut server, "user-1");
        let sound_server = UdpSocket::bind("127.0.0.1:0").unwrap();
        let stream_id = "user-1:consumer:sound".to_string();
        let port = media
            .reserve_output(ReserveBridgeOutputRequest {
                stream_id: stream_id.clone(),
                assignment: sound_slot("ndi:send:2"),
                audio_level: Default::default(),
                sync_group: Some("user-1:feed:1".into()),
            })
            .unwrap()
            .port;
        media
            .activate_output(ActivateBridgeOutputRequest {
                stream_id: stream_id.clone(),
                payload_type: 100,
                clock_rate: 48_000,
                channels: 2,
                fmtp: None,
                handshake_ip: Some("127.0.0.1".into()),
                handshake_port: Some(sound_server.local_addr().unwrap().port()),
                ssrc: Some(9),
            })
            .unwrap();
        thread::sleep(Duration::from_millis(300)); // FFmpeg starts

        let frames = vp8_frames();
        let start = Instant::now();
        let (mut sent_pictures, mut sent_sounds) = (0usize, 0usize);
        while sent_sounds < sound.len() {
            let now = start.elapsed().as_millis() as usize;
            // Sound and picture need the same time to get here.
            while sent_pictures * 200 / 3 + 20 <= now {
                let frame = &frames[sent_pictures % frames.len()];
                server.send_vp8(frame, 500_000 + sent_pictures as u32 * 6000, &[]);
                sent_pictures += 1;
            }
            while sent_sounds < sound.len() && (sent_sounds + 1) * 20 <= now {
                let mut packet = rtp(
                    100,
                    9,
                    sent_sounds as u16,
                    77 + sent_sounds as u32 * 960,
                    false,
                );
                packet.extend_from_slice(&sound[sent_sounds]);
                sound_server.send_to(&packet, ("127.0.0.1", port)).unwrap();
                sent_sounds += 1;
            }
            server.read();
            thread::sleep(Duration::from_millis(1));
        }
        let status = feed_video.status().unwrap();
        println!("{status:#?}");
        assert_eq!(status[0].state, "running");
        assert_eq!(status[0].codec, Some("VP8"));
        assert!((status[0].fps - 15.0).abs() < 1.0);
        assert!(status[0].sync_error_ms.unwrap().abs() < 10.0);
        assert_eq!(status[1].state, "waiting");

        // The feed ends and the port closes; another port takes the slot.
        feed_video.stop_source("user-1", "picture").unwrap();
        media.stop_output(stream_id).unwrap();
        assert_eq!(feed_video.status().unwrap()[0].state, "waiting");
        feed_video.stop_output("user-1", &media).unwrap();
        media
            .release_output_endpoint("user-1:network-output".into())
            .unwrap();
        open(&feed_video, &media, "user-2", "ndi:send:2").unwrap();
        thread::sleep(Duration::from_millis(200));
        feed_video.stop_all(&media).unwrap();
        media.stop_all().unwrap();
    }

    #[test]
    fn pictures_that_take_long_do_not_hold_up_the_sound() {
        let calls = run("keep_a_slot_open", &[], &[("FAKE_NDI_VIDEO_MS", "250")]);
        let audio = of_kind(&calls, "audio");
        let gaps = audio
            .windows(2)
            .map(|pair| pair[1].time() - pair[0].time())
            .collect::<Vec<_>>();
        let worst = gaps.iter().copied().fold(0.0, f64::max);
        assert!(audio.len() >= 180, "{}", audio.len());
        assert!(worst < 100.0, "a gap of {worst} ms");
        assert!(!of_kind(&calls, "video").is_empty());
    }

    #[test]
    fn a_runtime_without_video_keeps_the_sound_and_says_why() {
        let calls = run(
            "keep_a_slot_open",
            &["-DWITHOUT_VIDEO"],
            &[("NO_VIDEO", "1")],
        );
        assert!(of_kind(&calls, "video").is_empty());
        assert!(of_kind(&calls, "audio").len() >= 180);
    }

    #[test]
    #[ignore = "part of the tests above"]
    fn keep_a_slot_open() {
        if std::env::var_os("FAKE_NDI_LOG").is_none() {
            return;
        }
        let (feed_video, media) = managers();
        open(&feed_video, &media, "user-1", "ndi:send:1").unwrap();
        thread::sleep(Duration::from_millis(2000));
        let error = feed_video.status().unwrap().remove(0).error;
        if std::env::var_os("NO_VIDEO").is_some() {
            assert!(error.unwrap().contains("cannot send video"));
        } else {
            assert_eq!(error, None);
        }
        feed_video.stop_all(&media).unwrap();
    }
}

/// Sends the test picture through a real runtime. A receiver in another process
/// has to get 720p pictures at the full rate.
fn send_to_a_real_receiver(protocol: &str) {
    let (feed_video, media) = (FeedVideoManager::default(), BridgeMediaManager::default());
    feed_video
        .start_output(
            StartFeedVideoOutputRequest {
                port_id: "user-1".into(),
                device_id: format!("{protocol}:send:8"),
                label: String::new(),
            },
            &media,
        )
        .unwrap();
    let mut server = Server::new();
    feed_video.reserve("user-1", "picture".into()).unwrap();
    feed_video
        .activate(ActivateFeedVideoRequest {
            port_id: "user-1".into(),
            stream_id: "picture".into(),
            codec: "VP8".into(),
            payload_type: PAYLOAD_TYPE,
            ssrc: SSRC,
            rtx_payload_type: None,
            rtx_ssrc: None,
            orientation_id: None,
            sync_group: "real".into(),
            handshake_ip: "127.0.0.1".into(),
            handshake_port: server.address().port(),
        })
        .unwrap();
    let stop = Arc::new(AtomicBool::new(false));
    let stopping = Arc::clone(&stop);
    let player = thread::spawn(move || {
        let frames = vp8_frames();
        let mut number = 0usize;
        while !stopping.load(Ordering::Relaxed) {
            server.read();
            server.send_vp8(&frames[number % frames.len()], number as u32 * 6000, &[]);
            number += 1;
            thread::sleep(Duration::from_micros(66_000));
        }
    });
    thread::sleep(Duration::from_secs(1));
    let result = std::panic::catch_unwind(|| {
        crate::video_media::tests::run_external_video_probe(protocol, "Talktome Bridge 8");
    });
    stop.store(true, Ordering::Relaxed);
    player.join().unwrap();
    let status = feed_video.status().unwrap().remove(0);
    feed_video.stop_all(&media).unwrap();
    println!("{status:?}");
    result.unwrap();
    assert_eq!(status.error, None);
}

#[test]
#[ignore = "requires an installed NDI Runtime and local NDI networking"]
fn a_real_ndi_receiver_gets_the_picture() {
    send_to_a_real_receiver("ndi");
}

#[test]
#[ignore = "requires libomt and a free TCP port 6400"]
fn a_real_omt_receiver_gets_the_picture() {
    send_to_a_real_receiver("omt");
}

#[test]
fn a_missing_runtime_is_an_error_with_a_reason() {
    if crate::ndi::status(Duration::ZERO).available {
        return; // this computer has one
    }
    let (feed_video, media) = (FeedVideoManager::default(), BridgeMediaManager::default());
    let error = feed_video
        .start_output(
            StartFeedVideoOutputRequest {
                port_id: "user-1".into(),
                device_id: "ndi:send:1".into(),
                label: String::new(),
            },
            &media,
        )
        .unwrap_err();
    assert!(error.contains("NDI Runtime not found"), "{error}");
    assert!(feed_video.status().unwrap().is_empty());
}
