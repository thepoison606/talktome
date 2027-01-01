//! Receiving side of feed video: RTP (VP8, RFC 7741; H.264, RFC 6184) in, whole
//! frames in order out, and the RTCP that asks for lost packets and key frames.
//! Everything here parses data from the network: every length is checked.
use std::collections::{BTreeMap, VecDeque};
use std::time::{Duration, Instant};

const MAX_WAITING: usize = 2048; // packets; far above one key frame
const SEQUENCE_JUMP: i64 = 3000; // farther away is another numbering, not a loss
const MAX_FRAME_BYTES: usize = 4 * 1024 * 1024;
const MAX_PARAMETER_SET_BYTES: usize = 4096;
const MAX_READY_FRAMES: usize = 32;
const NACK_INTERVAL: Duration = Duration::from_millis(30);
const NACK_ATTEMPTS: u8 = 4;
const MAX_NACKS: usize = 128;
/// How long a missing packet is waited for. Enough for one retransmission from
/// the Talktome server across a slow link.
pub const LOSS_WAIT: Duration = Duration::from_millis(100);

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum VideoCodec {
    Vp8,
    H264,
}
impl VideoCodec {
    pub fn parse(name: &str) -> Option<Self> {
        match name
            .trim()
            .to_ascii_lowercase()
            .trim_start_matches("video/")
        {
            "vp8" => Some(Self::Vp8),
            "h264" => Some(Self::H264),
            _ => None,
        }
    }
    pub fn name(self) -> &'static str {
        match self {
            Self::Vp8 => "VP8",
            Self::H264 => "H.264",
        }
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct RtpHeader {
    pub marker: bool,
    pub payload_type: u8,
    pub sequence: u16,
    pub timestamp: u32,
    pub ssrc: u32,
}

fn be16(data: &[u8], at: usize) -> Option<u16> {
    Some(u16::from_be_bytes(data.get(at..at + 2)?.try_into().ok()?))
}
fn be32(data: &[u8], at: usize) -> Option<u32> {
    Some(u32::from_be_bytes(data.get(at..at + 4)?.try_into().ok()?))
}

/// RTP and RTCP share the port (RFC 5761).
pub fn is_rtcp(packet: &[u8]) -> bool {
    packet.len() >= 2 && packet[0] >> 6 == 2 && (192..=223).contains(&packet[1])
}

pub fn parse_rtp(packet: &[u8]) -> Option<(RtpHeader, &[u8])> {
    if packet.len() < 12 || packet[0] >> 6 != 2 || is_rtcp(packet) {
        return None;
    }
    let mut start = 12 + 4 * usize::from(packet[0] & 0x0f);
    if packet[0] & 0x10 != 0 {
        start += 4 + 4 * usize::from(be16(packet, start + 2)?);
    }
    let mut end = packet.len();
    if packet[0] & 0x20 != 0 {
        let padding = usize::from(packet[end - 1]);
        if padding == 0 {
            return None;
        }
        end = end.checked_sub(padding)?;
    }
    let header = RtpHeader {
        marker: packet[1] & 0x80 != 0,
        payload_type: packet[1] & 0x7f,
        sequence: be16(packet, 2)?,
        timestamp: be32(packet, 4)?,
        ssrc: be32(packet, 8)?,
    };
    Some((header, packet.get(start..end)?))
}

/// Clockwise turn for the display (0, 90, 180, 270) from the 3GPP video
/// orientation header extension, which phones send.
pub fn video_rotation(packet: &[u8], extension_id: u8) -> Option<u16> {
    if extension_id == 0 || packet.len() < 12 || packet[0] & 0x10 == 0 {
        return None;
    }
    let start = 12 + 4 * usize::from(packet[0] & 0x0f);
    let profile = be16(packet, start)?;
    let length = 4 * usize::from(be16(packet, start + 2)?);
    let data = packet.get(start + 4..start + 4 + length)?;
    let one_byte = profile == 0xbede;
    if !one_byte && profile & 0xfff0 != 0x1000 {
        return None;
    }
    let mut at = 0;
    while at < data.len() {
        if data[at] == 0 {
            at += 1; // padding
            continue;
        }
        let (id, size, head) = if one_byte {
            (data[at] >> 4, usize::from(data[at] & 0x0f) + 1, 1)
        } else {
            (data[at], usize::from(*data.get(at + 1)?), 2)
        };
        if one_byte && id == 15 {
            return None;
        }
        let value = data.get(at + head..at + head + size)?;
        if id == extension_id {
            return value.first().map(|value| u16::from(value & 3) * 90);
        }
        at += head + size;
    }
    None
}

/// An empty receiver report. It keeps the return path open and starts every
/// compound RTCP packet.
pub fn receiver_report(ssrc: u32) -> Vec<u8> {
    let mut packet = vec![0x80, 201, 0, 1];
    packet.extend_from_slice(&ssrc.to_be_bytes());
    packet
}

/// Picture loss indication: "send a key frame" (RFC 4585).
pub fn picture_loss_indication(ssrc: u32, media_ssrc: u32) -> Vec<u8> {
    let mut packet = receiver_report(ssrc);
    packet.extend_from_slice(&[0x81, 206, 0, 2]);
    packet.extend_from_slice(&ssrc.to_be_bytes());
    packet.extend_from_slice(&media_ssrc.to_be_bytes());
    packet
}

/// Generic NACK: "send these packets again" (RFC 4585).
pub fn negative_acknowledgement(ssrc: u32, media_ssrc: u32, missing: &[u16]) -> Vec<u8> {
    let mut entries: Vec<(u16, u16)> = Vec::new();
    for &sequence in missing {
        match entries.last_mut() {
            Some((first, mask)) if (1..=16).contains(&sequence.wrapping_sub(*first)) => {
                *mask |= 1 << (sequence.wrapping_sub(*first) - 1);
            }
            _ => entries.push((sequence, 0)),
        }
    }
    let mut packet = receiver_report(ssrc);
    packet.extend_from_slice(&[0x81, 205]);
    packet.extend_from_slice(&(2 + entries.len() as u16).to_be_bytes());
    packet.extend_from_slice(&ssrc.to_be_bytes());
    packet.extend_from_slice(&media_ssrc.to_be_bytes());
    for (first, mask) in entries {
        packet.extend_from_slice(&first.to_be_bytes());
        packet.extend_from_slice(&mask.to_be_bytes());
    }
    packet
}

/// How the colours of an H.264 stream are coded, when its parameter set says so.
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub struct StreamColour {
    pub matrix: Option<u8>,
    pub full_range: bool,
}

/// One whole picture as a decoder takes it: a VP8 frame, or an H.264 access
/// unit in Annex B form.
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct EncodedFrame {
    /// RTP time (90 kHz), counted on over the 32-bit wrap.
    pub timestamp: i64,
    pub key: bool,
    pub rotation: u16,
    pub colour: StreamColour,
    /// When its first packet came.
    pub arrived: Option<Instant>,
    pub data: Vec<u8>,
}

#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub struct DepacketizerStats {
    pub packets: u64,
    /// Given up after the wait.
    pub lost: u64,
    /// Came late, but in time.
    pub recovered: u64,
    /// Payloads that break the RFCs.
    pub malformed: u64,
    pub frames: u64,
    /// Incomplete frames, and frames that needed a dropped one.
    pub dropped: u64,
}

struct Packet {
    header: RtpHeader,
    rotation: Option<u16>,
    arrived: Instant,
    payload: Vec<u8>,
}

/// Puts packets in order and builds frames. A frame with a lost packet is
/// dropped, and every frame after it up to the next key frame, because they
/// build on it. So a broken picture is never shown.
pub struct Depacketizer {
    codec: VideoCodec,
    next: Option<i64>,
    waiting: BTreeMap<i64, Packet>,
    requested: BTreeMap<i64, (Instant, u8)>,
    open: Option<u32>,
    frame: EncodedFrame,
    picture_seen: bool,
    starts_picture: bool,
    has_sps: bool,
    fragment: Option<Vec<u8>>,
    parameter_sets: BTreeMap<(u8, u32), Vec<u8>>,
    colour: StreamColour,
    last_timestamp: Option<i64>,
    rotation: u16,
    need_key: bool,
    frames: VecDeque<EncodedFrame>,
    pub stats: DepacketizerStats,
}

impl Depacketizer {
    pub fn new(codec: VideoCodec) -> Self {
        Self {
            codec,
            next: None,
            waiting: BTreeMap::new(),
            requested: BTreeMap::new(),
            open: None,
            frame: EncodedFrame::default(),
            picture_seen: false,
            starts_picture: false,
            has_sps: false,
            fragment: None,
            parameter_sets: BTreeMap::new(),
            colour: StreamColour::default(),
            last_timestamp: None,
            rotation: 0,
            need_key: true,
            frames: VecDeque::new(),
            stats: DepacketizerStats::default(),
        }
    }

    pub fn push(
        &mut self,
        header: RtpHeader,
        payload: &[u8],
        rotation: Option<u16>,
        arrived: Instant,
    ) {
        self.stats.packets += 1;
        let next = *self.next.get_or_insert(i64::from(header.sequence));
        let mut sequence = next + i64::from(header.sequence.wrapping_sub(next as u16) as i16);
        if (sequence - next).abs() > SEQUENCE_JUMP {
            // The sender numbers from somewhere else: start again here.
            self.waiting.clear();
            self.requested.clear();
            self.abandon();
            self.need_key = true;
            sequence = i64::from(header.sequence);
            self.next = Some(sequence);
        } else if sequence < next || self.waiting.contains_key(&sequence) {
            return; // given up already, or twice
        }
        if self
            .waiting
            .last_key_value()
            .is_some_and(|(last, _)| sequence < *last)
        {
            self.stats.recovered += 1;
        }
        self.waiting.insert(
            sequence,
            Packet {
                header,
                rotation,
                arrived,
                payload: payload.to_vec(),
            },
        );
        self.advance();
        self.poll(arrived);
    }

    fn advance(&mut self) {
        while let Some(next) = self.next {
            let Some(packet) = self.waiting.remove(&next) else {
                break;
            };
            self.next = Some(next + 1);
            self.consume(&packet);
        }
    }

    /// Gives up packets that were waited for long enough. Every gap counts from
    /// the packet that showed it, so several gaps never add up their waits.
    pub fn poll(&mut self, now: Instant) {
        while let Some((&first, packet)) = self.waiting.first_key_value() {
            if now.saturating_duration_since(packet.arrived) < LOSS_WAIT
                && self.waiting.len() <= MAX_WAITING
            {
                break;
            }
            self.stats.lost += (first - self.next.unwrap_or(first)) as u64;
            self.next = Some(first);
            self.abandon();
            self.need_key = true;
            self.advance();
        }
        if let Some(next) = self.next {
            self.requested = self.requested.split_off(&next);
        }
    }

    /// The missing packets to ask for now.
    pub fn take_missing(&mut self, now: Instant) -> Vec<u16> {
        let mut missing = Vec::new();
        let Some(mut sequence) = self.next else {
            return missing;
        };
        for &have in self.waiting.keys() {
            while sequence < have {
                if missing.len() >= MAX_NACKS {
                    return missing;
                }
                let entry = self.requested.entry(sequence).or_insert((now, 0));
                if entry.1 == 0
                    || (entry.1 < NACK_ATTEMPTS
                        && now.saturating_duration_since(entry.0) >= NACK_INTERVAL)
                {
                    *entry = (now, entry.1 + 1);
                    missing.push(sequence as u16);
                }
                sequence += 1;
            }
            sequence = have + 1;
        }
        missing
    }

    pub fn pop(&mut self) -> Option<EncodedFrame> {
        self.frames.pop_front()
    }

    pub fn needs_key_frame(&self) -> bool {
        self.need_key
    }

    /// The decoder failed or cannot follow: drop everything up to the next key frame.
    pub fn require_key_frame(&mut self) {
        self.stats.dropped += self.frames.len() as u64;
        self.frames.clear();
        self.need_key = true;
    }

    fn malformed(&mut self) {
        self.stats.malformed += 1;
        self.abandon();
        self.need_key = true;
    }

    fn abandon(&mut self) {
        if self.open.take().is_some() {
            self.stats.dropped += 1;
        }
        self.fragment = None;
        self.frame = EncodedFrame::default();
    }

    fn begin(&mut self, packet: &Packet) {
        self.open = Some(packet.header.timestamp);
        self.frame = EncodedFrame {
            arrived: Some(packet.arrived),
            ..EncodedFrame::default()
        };
        self.picture_seen = false;
        self.starts_picture = false;
        self.has_sps = false;
        self.fragment = None;
    }

    fn consume(&mut self, packet: &Packet) {
        if let Some(rotation) = packet.rotation {
            self.rotation = rotation;
        }
        if packet.payload.is_empty() {
            return; // padding: only its number counts
        }
        match self.codec {
            VideoCodec::Vp8 => self.consume_vp8(packet),
            VideoCodec::H264 => self.consume_h264(packet),
        }
        let fragment = self.fragment.as_ref().map_or(0, Vec::len);
        if self.frame.data.len() + fragment > MAX_FRAME_BYTES {
            self.malformed();
        }
        if self.open.is_some() && packet.header.marker {
            self.finish();
        }
    }

    fn consume_vp8(&mut self, packet: &Packet) {
        // RFC 7741 4.2: X R N S R PID | I L T K | PictureID | TL0PICIDX | TID Y KEYIDX
        let payload = &packet.payload;
        let mut at = 1;
        if payload[0] & 0x80 != 0 {
            let Some(&extended) = payload.get(1) else {
                return self.malformed();
            };
            at = 2;
            if extended & 0x80 != 0 {
                at += if payload.get(at).is_some_and(|id| id & 0x80 != 0) {
                    2
                } else {
                    1
                };
            }
            at += usize::from(extended & 0x40 != 0);
            at += usize::from(extended & 0x30 != 0);
        }
        let Some(data) = payload.get(at..).filter(|data| !data.is_empty()) else {
            return self.malformed();
        };
        if payload[0] & 0x10 != 0 && payload[0] & 0x07 == 0 {
            if self.open.is_some() {
                // The frame before it has no end although no packet is missing.
                self.abandon();
                self.need_key = true;
            }
            self.begin(packet);
            self.frame.key = data[0] & 1 == 0;
            if self.frame.key && data.get(3..6) != Some(&[0x9d, 0x01, 0x2a]) {
                return self.malformed();
            }
        } else if self.open.is_none() {
            return; // the rest of a frame that was dropped
        } else if self.open != Some(packet.header.timestamp) {
            return self.malformed();
        }
        self.frame.data.extend_from_slice(data);
    }

    fn consume_h264(&mut self, packet: &Packet) {
        let payload = &packet.payload;
        if self
            .open
            .is_some_and(|timestamp| timestamp != packet.header.timestamp)
        {
            self.finish(); // no marker bit on the last packet
        }
        if self.open.is_none() {
            self.begin(packet);
        }
        let kind = payload[0] & 0x1f;
        if self.fragment.is_some() && kind != 28 {
            return self.malformed();
        }
        match kind {
            1..=23 => self.add_nal(payload),
            24 => {
                // STAP-A: a 16-bit size and a NAL unit, again and again.
                let mut rest = &payload[1..];
                while !rest.is_empty() {
                    let size = usize::from(be16(rest, 0).unwrap_or(0));
                    let Some(nal) = rest.get(2..2 + size).filter(|nal| !nal.is_empty()) else {
                        return self.malformed();
                    };
                    self.add_nal(nal);
                    rest = &rest[2 + size..];
                }
            }
            28 => {
                // FU-A: indicator (F, NRI, 28), header (S, E, R, type), a piece of the unit.
                if payload.len() < 3 {
                    return self.malformed();
                }
                let (start, end) = (payload[1] & 0x80 != 0, payload[1] & 0x40 != 0);
                if start == self.fragment.is_some() || (start && end) {
                    return self.malformed();
                }
                let fragment = self
                    .fragment
                    .get_or_insert_with(|| vec![(payload[0] & 0xe0) | (payload[1] & 0x1f)]);
                fragment.extend_from_slice(&payload[2..]);
                if end {
                    let nal = self.fragment.take().unwrap_or_default();
                    self.add_nal(&nal);
                }
            }
            _ => self.malformed(), // not in packetization-mode 1
        }
    }

    fn add_nal(&mut self, nal: &[u8]) {
        let kind = nal[0] & 0x1f;
        if kind == 7 || kind == 8 {
            // Kept by id, for a key frame that comes without them.
            let id = if kind == 7 {
                BitReader::new(nal.get(4..).unwrap_or_default()).ue()
            } else {
                BitReader::new(&nal[1..]).ue()
            };
            let Some(id) = id.filter(|id| {
                *id <= if kind == 7 { 31 } else { 255 } && nal.len() <= MAX_PARAMETER_SET_BYTES
            }) else {
                self.stats.malformed += 1;
                return;
            };
            if kind == 7 {
                self.has_sps = true;
                self.colour = sps_colour(nal).unwrap_or_default();
            }
            self.parameter_sets.insert((kind, id), nal.to_vec());
        }
        if (kind == 1 || kind == 5) && !self.picture_seen {
            self.picture_seen = true;
            // first_mb_in_slice comes first: 0 is a single 1 bit. Otherwise the
            // start of the picture is missing.
            self.starts_picture = nal.len() > 1 && nal[1] & 0x80 != 0;
            self.frame.key = kind == 5;
        }
        self.frame.data.extend_from_slice(&[0, 0, 0, 1]);
        self.frame.data.extend_from_slice(nal);
    }

    fn finish(&mut self) {
        let Some(open) = self.open else { return };
        if self.codec == VideoCodec::H264 {
            if self.fragment.is_some() {
                return self.malformed();
            }
            if !self.picture_seen {
                self.open = None; // only parameter sets or SEI
                return;
            }
            if !self.starts_picture {
                return self.malformed();
            }
            if self.frame.key && !self.has_sps {
                if self.parameter_sets.is_empty() {
                    return self.malformed(); // nothing can be decoded without them
                }
                let mut data = Vec::new();
                for nal in self.parameter_sets.values() {
                    data.extend_from_slice(&[0, 0, 0, 1]);
                    data.extend_from_slice(nal);
                }
                data.append(&mut self.frame.data);
                self.frame.data = data;
            }
        }
        self.open = None;
        if self.need_key && !self.frame.key {
            self.stats.dropped += 1;
            return;
        }
        self.need_key = false;
        let timestamp = match self.last_timestamp {
            Some(last) => last + i64::from(open.wrapping_sub(last as u32) as i32),
            None => i64::from(open),
        };
        self.last_timestamp = Some(timestamp);
        let mut frame = std::mem::take(&mut self.frame);
        frame.timestamp = timestamp;
        frame.rotation = self.rotation;
        frame.colour = self.colour;
        if self.frames.len() >= MAX_READY_FRAMES {
            self.require_key_frame();
            self.stats.dropped += 1;
            return;
        }
        self.frames.push_back(frame);
        self.stats.frames += 1;
    }
}

/// Bits of a NAL unit payload, without its emulation prevention bytes.
struct BitReader {
    data: Vec<u8>,
    at: usize,
}
impl BitReader {
    fn new(data: &[u8]) -> Self {
        let mut clean = Vec::with_capacity(data.len().min(MAX_PARAMETER_SET_BYTES));
        let mut zeros = 0;
        for &byte in data.iter().take(MAX_PARAMETER_SET_BYTES) {
            if zeros >= 2 && byte == 3 {
                zeros = 0;
                continue;
            }
            zeros = if byte == 0 { zeros + 1 } else { 0 };
            clean.push(byte);
        }
        Self { data: clean, at: 0 }
    }
    fn bits(&mut self, count: usize) -> Option<u32> {
        let mut value = 0u32;
        for _ in 0..count {
            let byte = self.data.get(self.at / 8)?;
            value = (value << 1) | u32::from((byte >> (7 - self.at % 8)) & 1);
            self.at += 1;
        }
        Some(value)
    }
    fn flag(&mut self) -> Option<bool> {
        self.bits(1).map(|bit| bit == 1)
    }
    fn ue(&mut self) -> Option<u32> {
        let mut zeros = 0;
        while !self.flag()? {
            zeros += 1;
            if zeros > 31 {
                return None;
            }
        }
        Some(((1u64 << zeros) - 1) as u32 + self.bits(zeros)?)
    }
    /// Only the length counts where a signed value is skipped.
    fn skip_ue(&mut self, count: u32) -> Option<()> {
        for _ in 0..count {
            self.ue()?;
        }
        Some(())
    }
}

/// Reads the colour description from a sequence parameter set (H.264 7.3.2.1.1
/// and E.1.1). `None` when there is none or the set cannot be read.
fn sps_colour(nal: &[u8]) -> Option<StreamColour> {
    let profile = *nal.get(1)?;
    let mut bits = BitReader::new(nal.get(4..)?);
    bits.ue()?; // seq_parameter_set_id
    if matches!(
        profile,
        100 | 110 | 122 | 244 | 44 | 83 | 86 | 118 | 128 | 138 | 139 | 134 | 135
    ) {
        let chroma = bits.ue()?;
        if chroma == 3 {
            bits.flag()?;
        }
        bits.skip_ue(2)?; // bit depths
        bits.flag()?;
        if bits.flag()? {
            for list in 0..if chroma == 3 { 12 } else { 8 } {
                if !bits.flag()? {
                    continue;
                }
                let (mut last, mut next) = (8i64, 8i64);
                for _ in 0..if list < 6 { 16 } else { 64 } {
                    if next != 0 {
                        let code = i64::from(bits.ue()?);
                        let delta = if code % 2 == 0 {
                            -(code / 2)
                        } else {
                            (code + 1) / 2
                        };
                        next = (last + delta).rem_euclid(256);
                    }
                    last = if next == 0 { last } else { next };
                }
            }
        }
    }
    bits.ue()?; // log2_max_frame_num_minus4
    match bits.ue()? {
        0 => bits.skip_ue(1)?,
        1 => {
            bits.flag()?;
            bits.skip_ue(2)?;
            let count = bits.ue()?;
            if count > 255 {
                return None;
            }
            bits.skip_ue(count)?;
        }
        _ => {}
    }
    bits.ue()?; // max_num_ref_frames
    bits.flag()?;
    bits.skip_ue(2)?; // size
    if !bits.flag()? {
        bits.flag()?;
    }
    bits.flag()?;
    if bits.flag()? {
        bits.skip_ue(4)?; // cropping
    }
    if !bits.flag()? {
        return None; // no VUI
    }
    if bits.flag()? && bits.bits(8)? == 255 {
        bits.bits(32)?; // pixel aspect ratio
    }
    if bits.flag()? {
        bits.flag()?; // overscan
    }
    if !bits.flag()? {
        return None; // no video_signal_type
    }
    bits.bits(3)?;
    let full_range = bits.flag()?;
    let matrix = if bits.flag()? {
        bits.bits(16)?;
        Some(bits.bits(8)? as u8).filter(|matrix| *matrix != 2)
    } else {
        None
    };
    Some(StreamColour { matrix, full_range })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn header(sequence: u16, timestamp: u32, marker: bool) -> RtpHeader {
        RtpHeader {
            marker,
            payload_type: 101,
            sequence,
            timestamp,
            ssrc: 7,
        }
    }
    /// A VP8 frame of `packets` packets. The first byte of the data says key or not.
    fn vp8(first: u16, timestamp: u32, key: bool, packets: u16) -> Vec<(RtpHeader, Vec<u8>)> {
        (0..packets)
            .map(|index| {
                let mut payload = vec![if index == 0 { 0x10 } else { 0 }];
                if index == 0 {
                    payload.extend_from_slice(&[u8::from(!key), 0, 0, 0x9d, 0x01, 0x2a]);
                    payload.extend_from_slice(&[0, 5, 0xd0, 2]);
                }
                payload.extend_from_slice(&[index as u8; 20]);
                (
                    header(first.wrapping_add(index), timestamp, index + 1 == packets),
                    payload,
                )
            })
            .collect()
    }
    fn drain(from: &mut Depacketizer) -> Vec<EncodedFrame> {
        std::iter::from_fn(|| from.pop()).collect()
    }

    #[test]
    fn rtp_parser_handles_csrc_extensions_padding_and_rejects_bad_lengths() {
        let mut packet = vec![0xb1, 0x80 | 101, 0, 9, 0, 0, 0, 5, 0, 0, 0, 7];
        packet.extend_from_slice(&[1, 2, 3, 4]); // CSRC
        packet.extend_from_slice(&[0xbe, 0xde, 0, 1, 0x40, 0x01, 0, 0]); // orientation id 4
        packet.extend_from_slice(&[9, 8, 7, 0, 0, 3]);
        let (header, payload) = parse_rtp(&packet).unwrap();
        assert!(header.marker);
        assert_eq!(
            (
                header.payload_type,
                header.sequence,
                header.timestamp,
                header.ssrc
            ),
            (101, 9, 5, 7)
        );
        assert_eq!(payload, [9, 8, 7]);
        assert_eq!(video_rotation(&packet, 4), Some(90));
        assert_eq!(video_rotation(&packet, 5), None);
        for length in 0..packet.len() {
            let _ = parse_rtp(&packet[..length]);
            let _ = video_rotation(&packet[..length], 4);
        }
        let mut padded = packet.clone();
        *padded.last_mut().unwrap() = 200;
        assert!(parse_rtp(&padded).is_none());
        assert!(parse_rtp(&[0x80, 201, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]).is_none());
        assert!(is_rtcp(&[0x80, 201]));
    }

    #[test]
    fn rtcp_requests_follow_rfc_4585() {
        assert_eq!(
            picture_loss_indication(1, 2),
            [0x80, 201, 0, 1, 0, 0, 0, 1, 0x81, 206, 0, 2, 0, 0, 0, 1, 0, 0, 0, 2]
        );
        let nack = negative_acknowledgement(1, 2, &[65535, 0, 15, 16]);
        assert_eq!(nack[8..12], [0x81, 205, 0, 4]);
        assert_eq!(nack[20..24], [0xff, 0xff, 0x80, 0x01]); // 65535, +1, +16
        assert_eq!(nack[24..28], [0, 16, 0, 0]);
        assert_eq!(nack.len(), 28);
    }

    #[test]
    fn vp8_frames_survive_reordering_duplicates_and_sequence_wrap() {
        let now = Instant::now();
        let mut depacketizer = Depacketizer::new(VideoCodec::Vp8);
        let mut packets = vp8(65533, u32::MAX - 100, true, 4);
        packets.extend(vp8(1, 2900, false, 3));
        let first = packets.remove(0);
        depacketizer.push(first.0, &first.1, None, now);
        packets.swap(0, 2);
        packets.swap(3, 5);
        for (header, payload) in packets.iter().chain(&packets) {
            depacketizer.push(*header, payload, None, now);
        }
        let frames = drain(&mut depacketizer);
        assert_eq!(frames.len(), 2);
        assert!(frames[0].key && !frames[1].key);
        assert_eq!(frames[1].timestamp - frames[0].timestamp, 3001);
        assert_eq!(frames[0].data.len(), 10 + 4 * 20);
        assert_eq!(depacketizer.stats.lost, 0);
        assert!(!depacketizer.needs_key_frame());
    }

    #[test]
    fn a_lost_packet_drops_frames_up_to_the_next_key_frame() {
        let now = Instant::now();
        let mut depacketizer = Depacketizer::new(VideoCodec::Vp8);
        let mut sequence = 100;
        for (frame, key) in [true, false, false, true].into_iter().enumerate() {
            for (index, (header, payload)) in vp8(sequence, frame as u32 * 6000, key, 3)
                .into_iter()
                .enumerate()
            {
                if frame == 1 && index == 1 {
                    continue;
                }
                let at = now + Duration::from_millis(frame as u64 * 66);
                depacketizer.push(header, &payload, None, at);
            }
            if frame == 1 {
                assert_eq!(depacketizer.take_missing(now), [104]);
                assert!(depacketizer.take_missing(now).is_empty(), "rate limited");
            }
            sequence += 3;
        }
        depacketizer.poll(now + Duration::from_millis(198) + LOSS_WAIT);
        let frames = drain(&mut depacketizer);
        assert_eq!(
            frames
                .iter()
                .map(|f| (f.timestamp, f.key))
                .collect::<Vec<_>>(),
            [(0, true), (18000, true)]
        );
        assert_eq!(depacketizer.stats.lost, 1);
        assert!(!depacketizer.needs_key_frame());
    }

    #[test]
    fn a_retransmission_in_time_repairs_the_frame() {
        let now = Instant::now();
        let mut depacketizer = Depacketizer::new(VideoCodec::Vp8);
        let mut packets = vp8(10, 0, true, 5);
        let missing = packets.remove(2);
        for (header, payload) in &packets {
            depacketizer.push(*header, payload, None, now);
        }
        assert!(depacketizer.pop().is_none());
        assert_eq!(depacketizer.take_missing(now), [12]);
        let later = now + Duration::from_millis(60);
        assert_eq!(depacketizer.take_missing(later), [12]);
        depacketizer.push(missing.0, &missing.1, None, later);
        assert_eq!(drain(&mut depacketizer).len(), 1);
        assert_eq!(depacketizer.stats.lost, 0);
        assert_eq!(depacketizer.stats.recovered, 1);
    }

    #[test]
    fn waits_for_several_gaps_do_not_add_up() {
        // Every third packet is missing for a second; 15 key frames of one packet.
        let now = Instant::now();
        let mut depacketizer = Depacketizer::new(VideoCodec::Vp8);
        let mut worst = Duration::ZERO;
        for index in 0..300u64 {
            let at = now + Duration::from_millis(index * 10);
            depacketizer.poll(at);
            while let Some(frame) = depacketizer.pop() {
                let arrived = now + Duration::from_millis(frame.timestamp as u64 / 900 * 10);
                worst = worst.max(at.saturating_duration_since(arrived));
            }
            if index % 3 == 1 {
                continue;
            }
            let (header, payload) = vp8(index as u16, index as u32 * 900, true, 1).remove(0);
            depacketizer.push(header, &payload, None, at);
        }
        assert!(depacketizer.stats.lost > 80);
        assert!(worst <= LOSS_WAIT + Duration::from_millis(10), "{worst:?}");
    }

    #[test]
    fn a_new_numbering_starts_again_at_a_key_frame() {
        let now = Instant::now();
        let mut depacketizer = Depacketizer::new(VideoCodec::Vp8);
        for (header, payload) in vp8(10, 0, true, 2)
            .into_iter()
            .chain(vp8(30000, 90_000_000, false, 2))
            .chain(vp8(30002, 90_003_000, true, 2))
        {
            depacketizer.push(header, &payload, None, now);
        }
        let frames = drain(&mut depacketizer);
        assert_eq!(frames.len(), 2);
        assert!(frames[1].key);
    }

    #[test]
    fn h264_single_units_aggregates_and_fragments_become_annex_b() {
        let now = Instant::now();
        let mut depacketizer = Depacketizer::new(VideoCodec::H264);
        let sps = [0x67, 0x42, 0xe0, 0x1f, 0x80];
        let pps = [0x68, 0x80];
        let mut stap = vec![24, 0, 5];
        stap.extend_from_slice(&sps);
        stap.extend_from_slice(&[0, 2]);
        stap.extend_from_slice(&pps);
        depacketizer.push(header(1, 0, false), &stap, None, now);
        depacketizer.push(header(2, 0, false), &[0x7c, 0x85, 0x80, 1, 2], None, now);
        depacketizer.push(header(3, 0, false), &[0x7c, 0x05, 3, 4], None, now);
        depacketizer.push(header(4, 0, true), &[0x7c, 0x45, 5], None, now);
        depacketizer.push(header(5, 3000, true), &[0x61, 0x80, 9], None, now);
        // A key frame without parameter sets gets the ones from before.
        depacketizer.push(header(6, 6000, true), &[0x65, 0x80, 7], None, now);
        let frames = drain(&mut depacketizer);
        assert_eq!(frames.len(), 3);
        let mut expected = vec![0, 0, 0, 1];
        expected.extend_from_slice(&sps);
        expected.extend_from_slice(&[0, 0, 0, 1]);
        expected.extend_from_slice(&pps);
        let sets = expected.len();
        expected.extend_from_slice(&[0, 0, 0, 1, 0x65, 0x80, 1, 2, 3, 4, 5]);
        assert!(frames[0].key);
        assert_eq!(frames[0].data, expected);
        assert_eq!(
            (frames[1].key, &frames[1].data[..]),
            (false, &[0, 0, 0, 1, 0x61, 0x80, 9][..])
        );
        assert!(frames[2].key);
        assert_eq!(frames[2].data[..sets], expected[..sets]);
    }

    #[test]
    fn broken_payloads_are_counted_and_never_become_frames() {
        let now = Instant::now();
        for (codec, payloads) in [
            (
                VideoCodec::Vp8,
                vec![
                    vec![0x80],
                    vec![0x90, 0x80],
                    vec![0x90, 0xf0, 0x80, 1, 2],
                    vec![0x10],
                    vec![0x10, 0, 0, 0, 1, 2, 3],
                ],
            ),
            (
                VideoCodec::H264,
                vec![
                    vec![24, 0, 200, 0x65],
                    vec![24, 0, 0],
                    vec![0x7c, 0x85],
                    vec![0x7c, 0x45, 1],
                    vec![0x7c, 0xc5, 1],
                    vec![30, 1, 2],
                    vec![0x65, 0x00],
                ],
            ),
        ] {
            let mut depacketizer = Depacketizer::new(codec);
            for (index, payload) in payloads.iter().enumerate() {
                let head = header(index as u16, index as u32 * 3000, true);
                depacketizer.push(head, payload, None, now);
            }
            assert!(depacketizer.pop().is_none(), "{codec:?}");
            assert_eq!(
                depacketizer.stats.malformed,
                payloads.len() as u64,
                "{codec:?}"
            );
            assert!(depacketizer.needs_key_frame());
        }
    }

    #[test]
    fn random_packets_never_panic_and_memory_stays_bounded() {
        let mut seed = 0x1234_5678_9abc_def0u64;
        let mut random = move || {
            seed ^= seed << 13;
            seed ^= seed >> 7;
            seed ^= seed << 17;
            seed
        };
        let now = Instant::now();
        for codec in [VideoCodec::Vp8, VideoCodec::H264] {
            let mut depacketizer = Depacketizer::new(codec);
            for step in 0..60_000u64 {
                let mut packet = (0..random() % 80)
                    .map(|_| random() as u8)
                    .collect::<Vec<_>>();
                if packet.len() >= 12 && random() % 8 != 0 {
                    packet[0] = 0x80 | (packet[0] & 0x30);
                    packet[1] = 101 | (packet[1] & 0x80);
                    let sequence = (step as u16).wrapping_add((random() % 5) as u16);
                    packet[2..4].copy_from_slice(&sequence.to_be_bytes());
                    packet[4..8].copy_from_slice(&((step / 4) as u32).to_be_bytes());
                }
                let _ = video_rotation(&packet, 4);
                let at = now + Duration::from_millis(step);
                if let Some((header, payload)) = parse_rtp(&packet) {
                    depacketizer.push(header, payload, None, at);
                }
                depacketizer.poll(at);
                assert!(depacketizer.take_missing(at).len() <= MAX_NACKS);
                assert!(depacketizer.waiting.len() <= MAX_WAITING + 1);
                if step % 7 == 0 {
                    depacketizer.pop();
                }
                assert!(depacketizer.frames.len() <= MAX_READY_FRAMES);
            }
            assert!(depacketizer.requested.len() <= 4096);
        }
    }

    #[test]
    fn colour_description_is_read_from_the_parameter_set() {
        struct Bits(Vec<u8>, usize);
        impl Bits {
            fn put(&mut self, value: u32, count: usize) {
                for bit in (0..count).rev() {
                    if self.1 % 8 == 0 {
                        self.0.push(0);
                    }
                    *self.0.last_mut().unwrap() |= ((value >> bit & 1) as u8) << (7 - self.1 % 8);
                    self.1 += 1;
                }
            }
            fn ue(&mut self, value: u32) {
                let bits = 32 - (value + 1).leading_zeros() as usize;
                self.put(0, bits - 1);
                self.put(value + 1, bits);
            }
        }
        let build = |profile: u8, matrix: Option<u32>| {
            let mut bits = Bits(Vec::new(), 0);
            bits.ue(0);
            if profile == 100 {
                bits.ue(1);
                bits.ue(0);
                bits.ue(0);
                bits.put(0, 2);
            }
            bits.ue(0);
            bits.ue(0);
            bits.ue(4);
            bits.ue(1);
            bits.put(0, 1);
            bits.ue(79);
            bits.ue(44);
            bits.put(0b110, 3); // progressive, direct 8x8, no cropping
            bits.put(u32::from(matrix.is_some()), 1);
            if let Some(matrix) = matrix {
                bits.put(0, 2); // no aspect ratio, no overscan
                bits.put(1, 1);
                bits.put(5, 3);
                bits.put(1, 1); // full range
                bits.put(1, 1);
                bits.put(1, 8);
                bits.put(1, 8);
                bits.put(matrix, 8);
            }
            bits.put(1, 1);
            let mut nal = vec![0x67, profile, 0, 31];
            nal.extend_from_slice(&bits.0);
            nal
        };
        for profile in [66, 100] {
            assert_eq!(sps_colour(&build(profile, None)), None);
            assert_eq!(
                sps_colour(&build(profile, Some(1))),
                Some(StreamColour {
                    matrix: Some(1),
                    full_range: true
                })
            );
            assert_eq!(
                sps_colour(&build(profile, Some(2))).unwrap().matrix,
                None,
                "2 means unspecified"
            );
            let whole = build(profile, Some(1));
            for length in 0..whole.len() {
                let _ = sps_colour(&whole[..length]);
            }
        }
    }
}
