//! Turns decoded pictures of any size into the one picture format that the
//! Bridge sends over NDI and OMT: 1280x720, UYVY, BT.709 limited range. NDI
//! reads UYVY of this size as BT.709; the format has no field to say otherwise.
pub const WIDTH: usize = 1280;
pub const HEIGHT: usize = 720;
pub const STRIDE: usize = WIDTH * 2;
pub const BYTES: usize = STRIDE * HEIGHT;

const FRACTION: u32 = 6; // bits behind the point of a sample between the steps
const ONE: u16 = 1 << FRACTION;
const COEFFICIENT: u32 = 14; // bits behind the point of a colour coefficient
const SHIFT: u32 = COEFFICIENT + FRACTION;

/// A decoded 8-bit 4:2:0 picture.
#[derive(Clone, Copy)]
pub struct I420<'a> {
    pub width: usize,
    pub height: usize,
    pub y: &'a [u8],
    pub u: &'a [u8],
    pub v: &'a [u8],
    pub y_stride: usize,
    pub uv_stride: usize,
}
impl I420<'_> {
    fn chroma(&self) -> (usize, usize) {
        (self.width.div_ceil(2), self.height.div_ceil(2))
    }
    fn is_valid(&self) -> bool {
        let (cw, ch) = self.chroma();
        let fits = |plane: &[u8], stride: usize, width: usize, height: usize| {
            stride >= width && plane.len() >= stride * (height - 1) + width
        };
        (1..=8192).contains(&self.width)
            && (1..=8192).contains(&self.height)
            && fits(self.y, self.y_stride, self.width, self.height)
            && fits(self.u, self.uv_stride, cw, ch)
            && fits(self.v, self.uv_stride, cw, ch)
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Matrix {
    Bt601,
    Bt709,
    Bt2020,
}
impl Matrix {
    fn weights(self) -> (f64, f64) {
        match self {
            Self::Bt601 => (0.299, 0.114),
            Self::Bt709 => (0.2126, 0.0722),
            Self::Bt2020 => (0.2627, 0.0593),
        }
    }
}

/// How the colours of a source are coded.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Colour {
    pub matrix: Matrix,
    pub full_range: bool,
}

/// From one kind of Y'CbCr into BT.709 limited range. Cb and Cr count around 0.
#[derive(Clone, Copy)]
struct Transform {
    y: [i32; 3],
    cb: [i32; 2],
    cr: [i32; 2],
    y_offset: i32,
}
impl Transform {
    fn new(colour: Colour) -> Self {
        let ((in_kr, in_kb), (out_kr, out_kb)) = (colour.matrix.weights(), Matrix::Bt709.weights());
        // R'G'B' from y (0..1), pb and pr (-0.5..0.5), then the BT.709 sums of
        // them. Grey stays grey, so y is not part of the colour differences.
        let (r_pr, b_pb) = (2.0 * (1.0 - in_kr), 2.0 * (1.0 - in_kb));
        let in_kg = 1.0 - in_kr - in_kb;
        let (g_pr, g_pb) = (-r_pr * in_kr / in_kg, -b_pb * in_kb / in_kg);
        let out_kg = 1.0 - out_kr - out_kb;
        let y_pb = out_kg * g_pb + out_kb * b_pb;
        let y_pr = out_kr * r_pr + out_kg * g_pr;
        let (b_scale, r_scale) = (1.0 / (2.0 * (1.0 - out_kb)), 1.0 / (2.0 * (1.0 - out_kr)));
        let (y_step, c_step, black) = if colour.full_range {
            (1.0 / 255.0, 1.0 / 255.0, 0.0)
        } else {
            (1.0 / 219.0, 1.0 / 224.0, 16.0)
        };
        let fixed = |value: f64| (value * f64::from(1 << COEFFICIENT)).round() as i32;
        let y_scale = fixed(219.0 * y_step);
        Self {
            y: [
                y_scale,
                fixed(219.0 * y_pb * c_step),
                fixed(219.0 * y_pr * c_step),
            ],
            cb: [
                fixed(224.0 * (b_pb - y_pb) * b_scale * c_step),
                fixed(224.0 * -y_pr * b_scale * c_step),
            ],
            cr: [
                fixed(224.0 * -y_pb * r_scale * c_step),
                fixed(224.0 * (r_pr - y_pr) * r_scale * c_step),
            ],
            y_offset: (16 << SHIFT) - ((black as i32 * y_scale) << FRACTION) + (1 << (SHIFT - 1)),
        }
    }
}

/// Where the picture sits: as big as possible, centred, never distorted.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
struct Placement {
    x: usize,
    y: usize,
    width: usize,
    height: usize,
}
impl Placement {
    fn fit(width: usize, height: usize) -> Self {
        let (mut w, mut h) = (WIDTH, HEIGHT);
        if width * HEIGHT < WIDTH * height {
            // Bars at the sides; x and width stay even for 4:2:2.
            w = ((width * HEIGHT + 2 * height) / (4 * height) * 4).clamp(4, WIDTH);
        } else {
            h = ((height * WIDTH + width) / (2 * width) * 2).clamp(2, HEIGHT);
        }
        Self {
            x: (WIDTH - w) / 2,
            y: (HEIGHT - h) / 2,
            width: w,
            height: h,
        }
    }
}

/// For every output sample the input sample before it and the share of the next one.
#[derive(Clone, Copy, Default)]
struct Step {
    at: usize,
    share: u16,
}
impl Step {
    /// `position` in 1/65536 input samples.
    fn new(position: i64, samples: usize) -> Self {
        let position = position.clamp(0, (samples as i64 - 1) << 16);
        let rounded = (position + (1 << (15 - FRACTION))) >> (16 - FRACTION);
        Self {
            at: (rounded >> FRACTION) as usize,
            share: (rounded & i64::from(ONE - 1)) as u16,
        }
    }
}
/// Centre of output sample `index` in the input, in 1/65536 input samples.
fn position(index: usize, output: usize, input: usize) -> i64 {
    ((index as i64 * 2 + 1) * ((input as i64) << 16)) / (2 * output as i64) - (1 << 15)
}

fn blend_rows(plane: &[u8], stride: usize, width: usize, step: Step, out: &mut [u16]) {
    let first = &plane[step.at * stride..][..width];
    if step.share == 0 {
        for (out, a) in out[..width].iter_mut().zip(first) {
            *out = u16::from(*a) << FRACTION;
        }
    } else {
        let second = &plane[(step.at + 1) * stride..][..width];
        let (a_share, b_share) = (ONE - step.share, step.share);
        for ((out, a), b) in out[..width].iter_mut().zip(first).zip(second) {
            *out = u16::from(*a) * a_share + u16::from(*b) * b_share;
        }
    }
}
fn blend_columns(row: &[u16], steps: &[Step], out: &mut [u16]) {
    for (out, step) in out.iter_mut().zip(steps) {
        let a = u32::from(row[step.at]) * u32::from(ONE - step.share);
        let b = u32::from(row[(step.at + 1).min(row.len() - 1)]) * u32::from(step.share);
        *out = ((a + b) >> FRACTION) as u16;
    }
}

fn turn_plane(
    plane: &[u8],
    stride: usize,
    width: usize,
    height: usize,
    degrees: u16,
    out: &mut Vec<u8>,
) {
    let start = out.len();
    out.resize(start + width * height, 0);
    let out = &mut out[start..];
    for (row, line) in plane.chunks(stride).take(height).enumerate() {
        for (x, value) in line[..width].iter().enumerate() {
            let at = match degrees {
                90 => x * height + height - 1 - row,
                180 => (height - 1 - row) * width + width - 1 - x,
                _ => (width - 1 - x) * height + row,
            };
            out[at] = *value;
        }
    }
}

pub fn fill_black(out: &mut [u8]) {
    for pair in out.chunks_exact_mut(2) {
        pair.copy_from_slice(&[128, 16]);
    }
}

/// Keeps its tables and buffers between pictures of the same size.
#[derive(Default)]
pub struct PictureConverter {
    size: (usize, usize),
    luma_steps: Vec<Step>,
    chroma_steps: Vec<Step>,
    rows: [Vec<u16>; 3],
    columns: [Vec<u16>; 3],
    turned: Vec<u8>,
}

impl PictureConverter {
    /// Writes the picture, turned clockwise by `rotation` degrees, scaled and
    /// with black bars, into `out` (`BYTES` long).
    pub fn convert(
        &mut self,
        picture: I420,
        rotation: u16,
        colour: Colour,
        out: &mut [u8],
    ) -> Result<(), String> {
        if !picture.is_valid() || out.len() != BYTES {
            return Err("Unsupported picture size".into());
        }
        if !matches!(rotation, 90 | 180 | 270) {
            return self.scale(picture, colour, out);
        }
        let mut turned = std::mem::take(&mut self.turned);
        turned.clear();
        let (cw, ch) = picture.chroma();
        turn_plane(
            picture.y,
            picture.y_stride,
            picture.width,
            picture.height,
            rotation,
            &mut turned,
        );
        for plane in [picture.u, picture.v] {
            turn_plane(plane, picture.uv_stride, cw, ch, rotation, &mut turned);
        }
        let (width, height) = if rotation == 180 {
            (picture.width, picture.height)
        } else {
            (picture.height, picture.width)
        };
        let (y, rest) = turned.split_at(width * height);
        let (u, v) = rest.split_at(cw * ch);
        let result = self.scale(
            I420 {
                width,
                height,
                y,
                u,
                v,
                y_stride: width,
                uv_stride: width.div_ceil(2),
            },
            colour,
            out,
        );
        self.turned = turned;
        result
    }

    fn scale(&mut self, picture: I420, colour: Colour, out: &mut [u8]) -> Result<(), String> {
        let place = Placement::fit(picture.width, picture.height);
        let pairs = place.width / 2;
        let (chroma_width, chroma_height) = picture.chroma();
        if self.size != (picture.width, picture.height) {
            self.size = (picture.width, picture.height);
            self.luma_steps = (0..place.width)
                .map(|x| Step::new(position(x, place.width, picture.width), picture.width))
                .collect();
            // Cb and Cr sit on the even pixels, in the input and in the output.
            self.chroma_steps = (0..pairs)
                .map(|x| {
                    let luma = position(2 * x, place.width, picture.width);
                    Step::new(luma / 2, chroma_width)
                })
                .collect();
            for (index, row) in self.rows.iter_mut().enumerate() {
                row.resize(
                    if index == 0 {
                        picture.width
                    } else {
                        chroma_width
                    },
                    0,
                );
            }
            for (index, column) in self.columns.iter_mut().enumerate() {
                column.resize(if index == 0 { place.width } else { pairs + 1 }, 0);
            }
        }
        let transform = Transform::new(colour);
        let bottom = place.y + place.height;
        fill_black(&mut out[..place.y * STRIDE]);
        fill_black(&mut out[bottom * STRIDE..]);
        for row in 0..place.height {
            let line = position(row, place.height, picture.height);
            let luma = Step::new(line, picture.height);
            // A row of Cb and Cr sits between two rows of luma.
            let chroma = Step::new((line - (1 << 15)) >> 1, chroma_height);
            for (index, (plane, stride, width, step)) in [
                (picture.y, picture.y_stride, picture.width, luma),
                (picture.u, picture.uv_stride, chroma_width, chroma),
                (picture.v, picture.uv_stride, chroma_width, chroma),
            ]
            .into_iter()
            .enumerate()
            {
                let (wide, steps) = if index == 0 {
                    (place.width, &self.luma_steps)
                } else {
                    (pairs, &self.chroma_steps)
                };
                let column = &mut self.columns[index];
                if place.width == picture.width {
                    blend_rows(plane, stride, wide, step, column);
                } else {
                    blend_rows(plane, stride, width, step, &mut self.rows[index]);
                    blend_columns(&self.rows[index], steps, &mut column[..wide]);
                }
                if index > 0 {
                    column[pairs] = column[pairs - 1];
                }
            }
            let line = &mut out[(place.y + row) * STRIDE..][..STRIDE];
            let (left, rest) = line.split_at_mut(place.x * 2);
            let (middle, right) = rest.split_at_mut(place.width * 2);
            fill_black(left);
            fill_black(right);
            let [y, cb, cr] = &self.columns;
            pack_line(&transform, y, cb, cr, middle);
        }
        Ok(())
    }
}

/// One line of UYVY. `cb` and `cr` have one sample more than there are pairs.
fn pack_line(transform: &Transform, y: &[u16], cb: &[u16], cr: &[u16], out: &mut [u8]) {
    const MIDDLE: i32 = 128 << FRACTION;
    const ROUND: i32 = (128 << SHIFT) + (1 << (SHIFT - 1));
    // 0 and 255 are kept for the timing in SDI.
    let legal = |value: i32| (value >> SHIFT).clamp(1, 254) as u8;
    let Transform {
        y: [y_scale, y_cb, y_cr],
        cb: [cb_cb, cb_cr],
        cr: [cr_cb, cr_cr],
        y_offset,
    } = *transform;
    let pairs = out.len() / 4;
    let (cb, cb_next) = (&cb[..pairs], &cb[1..=pairs]);
    let (cr, cr_next) = (&cr[..pairs], &cr[1..=pairs]);
    for ((((out, y), cb), cr), (cb_next, cr_next)) in out
        .chunks_exact_mut(4)
        .zip(y.chunks_exact(2))
        .zip(cb)
        .zip(cr)
        .zip(cb_next.iter().zip(cr_next))
    {
        let (b, r) = (i32::from(*cb) - MIDDLE, i32::from(*cr) - MIDDLE);
        let (b_next, r_next) = (i32::from(*cb_next) - MIDDLE, i32::from(*cr_next) - MIDDLE);
        let here = y_cb * b + y_cr * r;
        let next = y_cb * b_next + y_cr * r_next;
        out[0] = legal(cb_cb * b + cb_cr * r + ROUND);
        out[1] = legal(y_scale * i32::from(y[0]) + here + y_offset);
        out[2] = legal(cr_cb * b + cr_cr * r + ROUND);
        out[3] = legal(y_scale * i32::from(y[1]) + (here + next) / 2 + y_offset);
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    /// RGB of a BT.709 limited range UYVY pixel.
    pub(crate) fn rgb_at(picture: &[u8], x: usize, y: usize) -> [i32; 3] {
        let pair = &picture[y * STRIDE + x / 2 * 4..][..4];
        let luma = (f64::from(pair[1 + x % 2 * 2]) - 16.0) / 219.0;
        let (pb, pr) = (
            (f64::from(pair[0]) - 128.0) / 224.0,
            (f64::from(pair[2]) - 128.0) / 224.0,
        );
        let r = luma + 1.5748 * pr;
        let b = luma + 1.8556 * pb;
        let g = (luma - 0.2126 * r - 0.0722 * b) / 0.7152;
        [r, g, b].map(|v| (v * 255.0).round() as i32)
    }

    struct Owned {
        width: usize,
        height: usize,
        data: [Vec<u8>; 3],
    }
    impl Owned {
        fn paint(
            width: usize,
            height: usize,
            colour: Colour,
            pixel: impl Fn(usize, usize) -> [f64; 3],
        ) -> Self {
            let (kr, kb) = colour.matrix.weights();
            let code = |x: usize, y: usize| {
                let [r, g, b] = pixel(x.min(width - 1), y.min(height - 1));
                let luma = kr * r + (1.0 - kr - kb) * g + kb * b;
                let (pb, pr) = (
                    (b - luma) / (2.0 * (1.0 - kb)),
                    (r - luma) / (2.0 * (1.0 - kr)),
                );
                if colour.full_range {
                    [luma * 255.0, 128.0 + pb * 255.0, 128.0 + pr * 255.0]
                } else {
                    [16.0 + luma * 219.0, 128.0 + pb * 224.0, 128.0 + pr * 224.0]
                }
                .map(|v| v.round().clamp(0.0, 255.0) as u8)
            };
            let (cw, ch) = (width.div_ceil(2), height.div_ceil(2));
            let plane = |index: usize| {
                (0..ch)
                    .flat_map(|y| (0..cw).map(move |x| (x, y)))
                    .map(|(x, y)| code(2 * x, 2 * y)[index])
                    .collect()
            };
            let luma = (0..height)
                .flat_map(|y| (0..width).map(move |x| (x, y)))
                .map(|(x, y)| code(x, y)[0])
                .collect();
            Self {
                width,
                height,
                data: [luma, plane(1), plane(2)],
            }
        }
        fn view(&self) -> I420<'_> {
            I420 {
                width: self.width,
                height: self.height,
                y: &self.data[0],
                u: &self.data[1],
                v: &self.data[2],
                y_stride: self.width,
                uv_stride: self.width.div_ceil(2),
            }
        }
    }

    const BARS: [[f64; 3]; 8] = [
        [1.0, 1.0, 1.0],
        [1.0, 1.0, 0.0],
        [0.0, 1.0, 1.0],
        [0.0, 1.0, 0.0],
        [1.0, 0.0, 1.0],
        [1.0, 0.0, 0.0],
        [0.0, 0.0, 1.0],
        [0.5, 0.5, 0.5],
    ];

    #[test]
    fn colours_are_right_for_every_matrix_range_and_size() {
        let mut converter = PictureConverter::default();
        let mut out = vec![0; BYTES];
        for matrix in [Matrix::Bt601, Matrix::Bt709, Matrix::Bt2020] {
            for full_range in [false, true] {
                for (width, height) in [(1280, 720), (640, 360), (320, 180), (1920, 1080)] {
                    let colour = Colour { matrix, full_range };
                    let picture = Owned::paint(width, height, colour, |x, _| BARS[x * 8 / width]);
                    converter
                        .convert(picture.view(), 0, colour, &mut out)
                        .unwrap();
                    for (bar, expected) in BARS.iter().enumerate() {
                        let seen = rgb_at(&out, bar * 160 + 80, 360);
                        for (seen, expected) in seen.iter().zip(expected) {
                            let error = (f64::from(*seen) - expected * 255.0).abs();
                            assert!(
                                error <= 4.0,
                                "{colour:?} {width}x{height} bar {bar}: {seen}"
                            );
                        }
                    }
                }
            }
        }
    }

    #[test]
    fn the_aspect_ratio_stays_and_the_rest_is_black() {
        let colour = Colour {
            matrix: Matrix::Bt601,
            full_range: false,
        };
        let mut converter = PictureConverter::default();
        let mut out = vec![0; BYTES];
        for (width, height, x, y) in [
            (640, 480, 160, 0),
            (720, 1280, 438, 0),
            (1280, 536, 0, 92),
            (321, 181, 2, 0),
            (16, 2, 0, 280),
        ] {
            let picture = Owned::paint(width, height, colour, |_, _| [1.0; 3]);
            converter
                .convert(picture.view(), 0, colour, &mut out)
                .unwrap();
            let place = Placement::fit(width, height);
            assert_eq!((place.x, place.y), (x, y), "{width}x{height}");
            let wanted = width as f64 / height as f64;
            let seen = place.width as f64 / place.height as f64;
            assert!((seen / wanted - 1.0).abs() < 0.01, "{width}x{height}");
            for row in 0..HEIGHT {
                for column in 0..WIDTH {
                    let inside = (x..WIDTH - x).contains(&column) && (y..HEIGHT - y).contains(&row);
                    let luma = out[row * STRIDE + column * 2 + 1];
                    assert_eq!(luma, if inside { 235 } else { 16 }, "{column},{row}");
                }
            }
        }
    }

    #[test]
    fn phones_in_portrait_are_turned_upright() {
        let colour = Colour {
            matrix: Matrix::Bt709,
            full_range: false,
        };
        // White in the top left corner of the upright picture.
        for (rotation, corner) in [(0, (0, 0)), (90, (0, 1)), (180, (1, 1)), (270, (1, 0))] {
            let (width, height) = (640, 360);
            let picture = Owned::paint(width, height, colour, |x, y| {
                if (x * 4 / width, y * 4 / height) == (corner.0 * 3, corner.1 * 3) {
                    [1.0; 3]
                } else {
                    [0.0, 0.0, 1.0]
                }
            });
            let mut out = vec![0; BYTES];
            PictureConverter::default()
                .convert(picture.view(), rotation, colour, &mut out)
                .unwrap();
            let place = if rotation % 180 == 0 {
                Placement::fit(width, height)
            } else {
                Placement::fit(height, width)
            };
            let at = |x: usize, y: usize| {
                rgb_at(
                    &out,
                    place.x + place.width * x / 8,
                    place.y + place.height * y / 8,
                )
            };
            assert!(at(1, 1).iter().all(|v| *v > 245), "{rotation}");
            for (x, y) in [(7, 1), (1, 7), (7, 7)] {
                assert!(at(x, y)[0] < 10, "{rotation}: {x},{y}");
            }
        }
    }

    #[test]
    fn a_sharp_edge_stays_where_it_is_and_odd_sizes_work() {
        let colour = Colour {
            matrix: Matrix::Bt709,
            full_range: false,
        };
        let picture = Owned::paint(1280, 720, colour, |x, y| {
            [f64::from(u8::from((x + y) % 2 == 0)); 3]
        });
        let mut out = vec![0; BYTES];
        let mut converter = PictureConverter::default();
        converter
            .convert(picture.view(), 0, colour, &mut out)
            .unwrap();
        for (x, y) in [(0, 0), (1, 0), (1279, 719), (640, 333)] {
            let wanted = if (x + y) % 2 == 0 { 235 } else { 16 };
            assert_eq!(out[y * STRIDE + x * 2 + 1], wanted);
        }
        for (width, height) in [(1, 1), (3, 5), (1279, 719), (2, 720), (1281, 3)] {
            for rotation in [0, 90, 180, 270] {
                let picture = Owned::paint(width, height, colour, |_, _| [0.5; 3]);
                converter
                    .convert(picture.view(), rotation, colour, &mut out)
                    .unwrap();
            }
        }
        let short = I420 {
            y: &[0; 10],
            ..picture.view()
        };
        assert!(converter.convert(short, 0, colour, &mut out).is_err());
        assert!(converter
            .convert(picture.view(), 0, colour, &mut out[1..])
            .is_err());
    }
}
