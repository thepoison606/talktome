# Talktome Bridge Client

This is the first native bridge-client spike for routing Talktome audio to
local multichannel audio interfaces such as Dante Virtual Soundcard.

The current bridge path includes:

- Tauri/Rust desktop app shell for macOS and Windows.
- Native audio device enumeration through CPAL.
- Native F32/48 kHz stream probe for a selected input channel pair.
- Optional local loopback from selected input pair to selected output pair.
- Multiple local bridge-port rows with independent native streams.
- Server registration and automatic loading of Admin bridge assignments.
- One managed headless user session per configured bridge endpoint.
- Native CPAL input/output on the exact configured channel pairs.
- Optional NDI® Audio receive/send through separately installed NDI Tools or NDI Runtime.
- Bundled Open Media Transport (OMT) Audio receive/send.
- Optional feed picture output: the video of a received feed as NDI (or OMT)
  video, in the same source as its sound.
- Opus/RTP transport to and from mediasoup through the server's plain RTP API.
- Companion press, release and lock commands for managed bridge users.
- Bundled FFmpeg sidecar support for Opus encoding/decoding.

FFmpeg is used for Opus encoding/decoding and for webcams; audio device and channel access
remain native through CPAL. Packaged builds use a platform-specific FFmpeg
sidecar. Development builds can also use `ffmpeg` from `PATH` or an explicit
binary path via `TALKTOME_FFMPEG`.

## NDI Audio

NDI support is optional and dynamically loaded at runtime. Talktome does not
bundle the NDI SDK, NDI Runtime or NDI Tools. Install the current
[NDI Tools](https://ndi.video/tools/) package or the
[NDI Runtime](https://ndi.video/for-developers/) separately, then use the
Bridge's `Refresh` action. The Bridge reports the loaded runtime version and
discovered source count in its window. Restart the Bridge after updating NDI so
that no previously loaded runtime remains active.

If no runtime is found, the Bridge shows an orange NDI status and a `Download
NDI Tools` button leading to NDI's official Tools download. While refreshing,
the button changes to `Refreshing…` and the status reads `Discovering NDI
sources…`; discovery can take a few seconds.

Discovered NDI sources are briefly probed for an audio frame and exposed as
Bridge input devices with only the detected channel choices, up to channel 32.
If a silent or video-only source does not provide an audio frame during the
bounded probe, the Bridge falls back to stereo choices until a later refresh
can detect its channel count. The selected channel is validated again when the
input starts. Eight stereo send slots named `Talktome Bridge 1` through
`Talktome Bridge 8` are exposed as Bridge output devices. Both use the existing
managed Bridge-port configuration, so no server-side NDI component is required.
The first implementation supports uncompressed planar floating-point audio at
48 kHz. It intentionally does not use NDI HX, compressed audio or Advanced SDK
functionality.

Runtime lookup honors `TALKTOME_NDI_RUNTIME` first, followed by the standard
`NDI_RUNTIME_DIR_V6`/`V5`/`V4` variables and common installation paths. The
Windows fallbacks include both the standalone NDI Runtime and the Runtime
included with NDI 6 Tools. An environment variable can point either to the
runtime library itself or its directory.

The macOS Bridge has library validation disabled in its signing entitlements so
that an independently signed NDI Runtime can be loaded. Keep this limited to the
Bridge process and install runtimes only from NDI's official distribution.

NDI® is a registered trademark of Vizrt NDI AB. Use and installation of the
runtime are governed by NDI's license terms.

### OBS routing

For Talktome to OBS, assign one of the `NDI network output · Talktome Bridge N`
devices to a managed Bridge user. That configured NDI sender remains visible
even while no one is speaking. In OBS, add an `NDI Source` and select the
network source named like `COMPUTER (Talktome Bridge N)`. The similarly named
macOS devices `System audio · NDI Audio` are NDI's virtual CoreAudio drivers,
not Talktome's native NDI network integration.

To show the comm cam in OBS, set up the [feed picture output](#feed-picture-output-ndi-and-omt-video)
and add one `NDI Source` for `COMPUTER (Talktome Bridge N)`: it brings picture and
sound. Without a camera the source is black. Leave the source's sync setting on
its default, so that OBS keeps both in step.

For OBS to Talktome, enable an NDI program output in OBS (usually under
`Tools > NDI Output Settings`) or add a `Dedicated NDI Output` filter to the
desired OBS source. Refresh the Bridge, then select the resulting
`NDI network input · COMPUTER (OBS source name)` as the managed Bridge input.
The OBS output must contain an audio track; a video-only NDI test signal is
discoverable but produces silence in this audio-only Bridge integration.

## Talk triggers and target groups

For each managed **user** endpoint, select **Talk trigger** and **Talk targets**
in the Bridge window or in Admin → Users → Bridge endpoint. The target list
contains all users and conferences on the server, regardless of Production or
Matrix assignments. Selecting several targets distributes the same input audio to all of them.
Selected targets appear as removable chips. The **+** beside them opens a searchable
dialog grouped by conferences and users. **Apply** updates the selection, while **Cancel** discards dialog
changes. In Admin, use **Save** afterwards to store the endpoint configuration;
the Bridge window saves applied changes automatically.
Each receiver retains their own mute and volume control for that source.
Selecting a conference also opens its return audio to the Bridge output; use the
Panel to mute it or adjust its volume. A listener reached both directly and via
a conference receives the input only once.

Selected targets appear as gray, Bridge-managed crosspoints in every Production
Matrix containing both endpoints. Clicking one opens the Bridge configuration.
Removing a selected target removes only its automatic routing; any underlying
manual Matrix assignment remains, including a previous listen-only assignment.

- **External API / Companion**: press/release and lock commands control talk.
  Targets come from each command, including explicit user/conference and Reply
  targets; this mode has no configured target group. Saved automatic targets are
  inactive in this mode. Individual remote Panel buttons address their own targets.
- **Audio level**: the input threshold opens and closes talk to all selected
  targets together. At least one target is required.
- **Always on**: continuously transmits to all selected targets whenever the
  server session and input device are ready, even during silence. The saved mode
  is restored after Bridge restarts, server reconnects and audio-device recovery.
  Manual releases do not close this permanent route; change Talk trigger or
  disable the endpoint to stop it. At least one target is required.

Always on applies to the input/send direction. Return audio uses the configured
conference memberships and output settings. Configuration backups include the mode
and full target group; older single-target configurations remain supported.

## NDI / OMT video feeds

Starting with v1.6.0, managed Feed ports also offer **Video source (optional)**. Choose a discovered webcam, NDI or OMT source here or in **Admin → Feeds**. The picture is sent to assigned browser users and video-capable iOS/Android apps; audio routing stays independent. Select **Off** to remove video without stopping audio. For the other direction, see [Feed picture output](#feed-picture-output-ndi-and-omt-video).

The software encoder targets up to 720p / 30 fps / 2.4 Mbit/s per Feed, preserving source cadence (50 fps → 25 fps, 60 fps → 30 fps). Multiple feeds add CPU and bandwidth load. OpenH264 and its Rust bindings use BSD-2-Clause licenses; notices are bundled under `licenses/`. See [video setup and validation](../docs/browser-video-feeds.md#send-an-ndi-or-omt-feed-through-the-bridge).

## Feed picture output (NDI and OMT video)

A user port can also output the **picture** of a feed that it receives, for
example the "comm cam" of a remote commentator who uses a browser. Picture and
sound then arrive in OBS, a mixer or an OB van as one NDI source.

1. Create a user for the output and make it a Bridge endpoint. Choose an
   `NDI network output · Talktome Bridge N` device as its output.
2. Assign the feed to this user, and nothing else: everything that the user
   receives goes to this output.
3. In the Bridge window, set **Feed picture output** of the port to
   **Same source as the sound**.

| Feed picture output | Meaning |
|---|---|
| **Off** (default) | No picture. The Bridge does not ask the server for video |
| **Same source as the sound** | The NDI or OMT source that is the output device of the port carries the picture, too |
| **NDI · Talktome Bridge 1–8** | The picture goes to this source. Use it when the sound goes to another device, for example Dante |
| **OMT · Talktome Bridge 1–8** | The same for OMT |

The setting belongs to this computer and this server address. It is not stored
on the server. It is off at first, because a picture needs more network and
processor load, and because a source that carried only sound would suddenly show
a picture. Switching it on for the first time renews the connection of the port:
its sound stops for a moment.

The line below the port shows the state:

| Text | Meaning |
|---|---|
| waiting for a feed with video | The output runs and is black. No assigned feed sends a picture |
| running · VP8 1280×720 · 15 fps … | What the sender sends now |
| the camera sends no picture | The feed is there, but no picture came for 1.5 seconds. The output is black |
| not possible | The reason follows: for example, the server is too old, the NDI Runtime is missing, or another port uses this output for its picture |

What comes out:

- Always 1280×720, 30 frames per second, progressive, BT.709, whatever the
  browser sends. Browsers change the size while they run; the output does not.
  The picture is never stretched: other shapes get black bars.
- Black, not a frozen picture, when the picture stops.
- Sound and picture of the feed in step: the sound of the feed waits for its
  picture, on a good network less than 50 ms. Intercom talk never waits, and without a picture
  the sound does not wait either. If the sound goes to another device than the
  picture, the delay of that device comes on top.
- One picture for each output. If several feeds with video are assigned, the
  first one is shown until it ends.
- If packets are lost, the picture stands still for a moment until the sender
  sends a new whole picture. A damaged picture is never shown.

The server must support feed video for Bridges. An older one does not know the
request; the sound works as before, and the port says why there is no picture.
The feed needs **Allow Feed-Video** in the server Admin.

The Bridge decodes VP8 and H.264 itself, in software. NDI gets uncompressed
UYVY frames through the same sender as the sound; the NDI Runtime compresses
them. VP8 is decoded by the crate `vp8-decoder`, H.264 by OpenH264; their
licences are in `licenses/`.

## OMT Audio

Open Media Transport support is bundled with the macOS and Windows Bridge, so
users do not need to install a separate runtime. The Bridge window reports the
bundled backend version and the number of discovered OMT sources. Its `Refresh`
button updates OMT discovery and the available Bridge devices.

Discovered OMT sources are exposed as `OMT network input` devices. Eight stereo
send slots named `Talktome Bridge 1` through `Talktome Bridge 8` are exposed as
`OMT network output` devices. OMT supports up to 32 input channels; the initial
Talktome output implementation remains stereo. Audio is transported as
uncompressed planar 32-bit floating point at 48 kHz.

For Talktome to OBS, install the official
[OMT plugin](https://github.com/openmediatransport/omtplugin), assign an
`OMT network output · Talktome Bridge N` device to a managed Bridge port, then
add an `OMT Source` in OBS and select the corresponding network source.

For OBS to Talktome, enable the OMT main output from OBS's OMT Output settings,
refresh the Bridge and select the resulting `OMT network input` device. The OBS
output must contain an audio track. OMT discovery uses DNS-SD/mDNS on UDP 5353;
active senders use a TCP port from OMT's default range 6400–6600.

The build pins the official `libomt`/`libvmx` binary release and verifies the
archive and individual library SHA256 hashes before packaging. Both libraries
are distributed under the MIT License; their license text is included in the
Bridge resources. `TALKTOME_OMT_RUNTIME` can point to a different `libomt`
library or directory for development and compatibility testing.

## Development

Install a Rust toolchain and Node.js dependencies, then run:

```bash
cd bridge-client
npm install
npm run dev
```

The app lists input/output devices, supported stream configs, max channel
counts, 48 kHz availability and possible stereo channel pairs. After Server URL,
API key and Bridge name are configured, `Announce` loads all bridge endpoints
assigned to this bridge and starts them automatically. The manual stream probe
remains available as a collapsed diagnostic tool.

Useful checks:

```bash
npm run build:ui
npm run prepare:ffmpeg -- --optional
npm run prepare:omt
npm run build:ffmpeg:macos
npm run build:ffmpeg:windows # requires an MSYS2 MinGW shell
npm run build:release
cd src-tauri
cargo check
cargo test --lib
```

The tests of the NDI output do not need the NDI Runtime. On macOS and Linux they
build `test-fixtures/fake_ndi.c`, a stand-in that the Bridge loads like the real
library and that checks every call.

## macOS Test Builds

Unsigned macOS builds downloaded from GitHub are blocked by Gatekeeper because
they are not Developer ID signed and notarized yet. For internal testing, copy
the app to Applications and remove the quarantine flag once:

```bash
xattr -dr com.apple.quarantine "/Applications/Talktome Bridge.app"
```

This is only a test-build workaround. User-facing macOS releases need Apple
Developer ID signing and notarization.

## FFmpeg Sidecar

The Tauri bundle expects the FFmpeg binary under `src-tauri/binaries` using the
target-specific sidecar name, for example:

- `ffmpeg-aarch64-apple-darwin`
- `ffmpeg-x86_64-apple-darwin`
- `ffmpeg-x86_64-pc-windows-msvc.exe`

`npm run build` runs `npm run prepare:ffmpeg` first. The prepare script copies
the binary from `FFMPEG_SIDECAR_SOURCE`, `TALKTOME_FFMPEG` or the first `ffmpeg`
found on `PATH`.

For release builds, use:

```bash
FFMPEG_SIDECAR_URL=https://example.invalid/ffmpeg-portable.zip \
FFMPEG_SIDECAR_ARCHIVE_SHA256=<expected-archive-sha256> \
FFMPEG_SIDECAR_SHA256=<expected-ffmpeg-binary-sha256> \
npm run build:release
```

To evaluate a candidate URL and print the exact hashes without copying it into
the Tauri sidecar directory, run:

```bash
FFMPEG_SIDECAR_URL=https://example.invalid/ffmpeg-portable.zip \
npm run prepare:ffmpeg -- --discover --force
```

`FFMPEG_SIDECAR_URL` can point to a direct binary, `.zip`, `.tar`, `.tar.gz`,
`.tgz`, `.tar.xz` or `.txz` archive. The script extracts the archive and uses
the first `ffmpeg`/`ffmpeg.exe` binary it finds. `FFMPEG_SIDECAR_SOURCE` can
still point to an already downloaded binary.

Target-specific variables override the generic ones, which is useful in CI:

- `FFMPEG_SIDECAR_URL_AARCH64_APPLE_DARWIN`
- `FFMPEG_SIDECAR_ARCHIVE_SHA256_AARCH64_APPLE_DARWIN`
- `FFMPEG_SIDECAR_SHA256_AARCH64_APPLE_DARWIN`
- `FFMPEG_SIDECAR_URL_X86_64_PC_WINDOWS_MSVC`
- `FFMPEG_SIDECAR_ARCHIVE_SHA256_X86_64_PC_WINDOWS_MSVC`
- `FFMPEG_SIDECAR_SHA256_X86_64_PC_WINDOWS_MSVC`

The `Bridge Client Builds` GitHub workflow builds minimal LGPL/libopus FFmpeg
sidecars from pinned source tarballs for macOS arm64 and Windows x64. No
prebuilt FFmpeg binary is downloaded for releases by default.

The source builds use official source archives by default:

- FFmpeg `8.1.2`,
  SHA256 `464beb5e7bf0c311e68b45ae2f04e9cc2af88851abb4082231742a74d97b524c`
- Opus `1.6.1`,
  SHA256 `6ffcb593207be92584df15b32466ed64bbec99109f007c82205f0194572411a1`

`build:release` refuses a PATH-only FFmpeg and validates that the binary exposes
the `libopus` encoder. It also fails when the binary looks unsuitable for
redistribution, for example when it links against Homebrew libraries or was
built with `--enable-gpl`. A Homebrew FFmpeg binary is useful for local
development, but it can depend on dynamic libraries that are not present on
other Macs.

The Windows source build must run inside an MSYS2 MinGW shell. The GitHub
workflow installs that toolchain automatically.

If a non-portable or GPL-enabled binary is intentionally used for a private test,
set `ALLOW_NON_PORTABLE_FFMPEG=1` explicitly.

## Next Milestones

1. Verify Dante Virtual Soundcard on macOS and Windows.
2. Decide whether parallel native streams are good enough or whether one shared
   stream per device is required.
3. Add per-return-path gain/mute handling for Companion volume commands.
4. Add device-reconnect recovery and long-running soak tests.
5. Add signed Bridge installer builds for macOS and Windows.
6. Add configurable NDI/OMT output names and multichannel network routing.

### Connection security

API keys and bridge tokens are stored in macOS Keychain, Windows Credential
Manager, or Linux Secret Service, scoped to the server URL. Existing WebView
credentials migrate on startup; the old copy is removed only after the secure
write succeeds. A locked/unavailable credential store reports an error instead
of falling back to plaintext storage.

TLS certificates are verified against the operating system trust store by
default. For a self-signed local server, either trust its certificate in the
operating system or explicitly select **Allow untrusted TLS for this local
server**. This exception is saved per server URL, restricted to local IPs and
local hostnames, and never follows redirects. Plain HTTP remains available.
Native event streams use Authorization headers; if streaming is unavailable,
the client uses authenticated polling rather than putting credentials in URLs.


### Remote port audio and diagnostics

The server Admin Users/Feeds page exposes input gain, output gain (users), mute,
and post-gain RMS meters for each Bridge endpoint. Gain/mute changes are stored
on the server and applied live through the existing port audio controls; changing
a device or the input test source rebuilds that port's media session.

Choose **None / silence** as input or **None / discard** as output to keep a port
connected without requiring physical audio devices. User and feed inputs also
support a Bridge-generated 400 Hz or 1 kHz test tone at -20 dBFS RMS before input
gain. The tone replaces capture and follows the configured routing/talk trigger;
for users in External mode, press PTT or use Companion to route it. Select Off to
restore the configured source. Tone selection is temporary and clears when the
Bridge quits or its presence expires; gain/mute settings persist.

Port errors (missing devices, unsupported formats and reconnection errors) appear
on their associated user/feed Status row. Bridge instance status describes only
the Bridge's presence. Normal Quit explicitly unregisters the instance before
exit (up to two seconds for the request). Native heartbeats run every three
seconds even with no ports or a hidden WebView; a lost instance expires after
15 seconds. Closing the main window still hides to the tray rather than quitting.

Both server and Bridge must be updated for the new remote diagnostics, virtual
sources and explicit quit notification.


### Optional input noise suppression

Each user/feed input has an independent **Noise suppression** switch in the
server Admin port audio controls and the Bridge input-audio popover. It defaults
to off and is stored with the endpoint's input gain/mute settings. It updates
live without reopening the device or RTP stream; older gain/mute editors retain
an already-enabled suppression setting.

The processor runs before gain/mute and Opus encoding. It applies only noise
suppression, with separate left/right channel state: no automatic gain control,
high-pass filter or echo cancellation is enabled. Input meters and audio-level
triggers therefore see the processed signal. Calibration test tones bypass it.
Disabled ports retain the existing unbuffered processing path. Enabled processing
uses 10 ms frames; a synthetic 48 kHz processor test measures about 7 ms of DSP
signal delay plus up to 10 ms of frame staging. This is not an end-to-end network
latency measurement. No additional output processing is applied.

### Network status in server admin

Bridge instances and their User/Feed rows show the connection address and the
network interface used to reach the server (Wi-Fi, Ethernet, VPN, or Local for a
same-machine connection). Network reports refresh independently of the WebView.
Port loss uses incoming RTP and available receiver reports. An idle port falls
back to its own Bridge instance's aggregate loss, identified in the Loss tooltip;
no loss value is invented when no packets have been measured.

Incomplete audio inventory scans retry after 30 seconds even without a device
hotplug. A **Retry** button appears only while the inventory is incomplete and
runs a new scan immediately; a failed scan preserves
the previous inventory rather than replacing it with an empty device list.
