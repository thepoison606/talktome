# Commentary position: technician guide

For intercom and sound engineers. This guide shows how to connect a commentary
position to an OB van or a studio, how to line it up and what to do when
something fails. The settings themselves are explained in the
[admin guide](commentary-admin-guide.md), the operation in the
[user guide](commentary-user-guide.md).

## Signal flow

![Wiring of a commentary position](images/commentary/wiring.svg)

| Signal | Direction | Carried by |
|---|---|---|
| **On Air A** (main commentary) | commentator → OB van | Bridge **user** 1, output channel(s) |
| **On Air B** (second language, interpreter) | commentator → OB van | Bridge **user** 2, output channel(s) |
| **Intercom** (director, producer) | both ways | normal Talktome users and conferences, or Bridge users into the matrix |
| **Return / IFB** | OB van → commentator | Bridge **user**, input channel(s), talk trigger to the commentator |
| **Picture and event sound** | OB van → commentator | Bridge **feed** (NDI, OMT, webcam input) or a browser feed |
| **Comm cam** (picture and sound) | commentator → director, OB van | a Talktome feed, sent by the commentator's browser |

At the commentary position you need a computer with a browser, a headset
(preferably USB or an audio interface), optionally a camera and a second
screen. On the other side you need a computer with **Talktome Bridge** and the
audio interface that leads to the mixer or the matrix (for example Dante
Virtual Soundcard, NDI, OMT or a sound card).

## Three rules before you start

1. **One Bridge user per On Air line, and nobody else talks to it.** The Bridge
   puts everything on the output that is addressed to its user. If "OB van
   line" is also a target button of other people, their intercom goes on air.
   Check the column of the line in **Admin → Matrix**: it must be empty.
2. **The return must not contain the commentator** (mix-minus, N-1). This also
   applies to the sound of the picture feed. Otherwise the commentators hear
   themselves with a delay.
3. **Close the desk fader, not only the On Air button.** On Air is switched by
   the commentator, and with Companion also from outside. Treat the line like
   any other open microphone line.

## Wiring step by step

### 1. On Air lines

For each output (A and, if used, B):

1. **Admin → Users**: create a user, for example "OB van line".
2. Switch on **Use this user as bridge endpoint** and choose the **Bridge
   device**, **Output device** and **Output channel**. This is the line to the
   mixer.
3. If the line is only an output, choose the talk trigger **External API /
   Companion**. Then nothing is sent back by itself.
4. In the settings of the commentary user, choose this user as the **On Air A
   target** (or B) and enter the button label.

The user does not need to be in the same production as the commentator, and it
needs no crosspoint in the matrix.

A conference can also be an On Air target, for example to feed several
listeners. Remember that every member who can talk is heard there as well.

### 2. Return to the commentator

Use a Bridge user with an **input** (it can be the same user as in step 1, with
input and output, or a separate one):

| Purpose | Talk trigger | Talk target |
|---|---|---|
| Permanent return: program sound N-1, IFB with its own ducking | **Always on** | the commentary user |
| Talkback line that is silent most of the time | **Audio level** (set the threshold) | the commentary user |
| Director with a key on the matrix that can send HTTP or Companion commands | **External API / Companion** | sent with each command |

The commentator can change the volume of each return and mute it.

### 3. Picture

1. Create a feed, switch on **Allow feed video** and **Use this feed as bridge
   input**.
2. Choose audio input and channels, and under **Video source** the NDI, OMT or
   camera source.
3. Choose the feed as **Picture feed** of the commentary user. If you use
   several productions, add it to the commentator's production.

Take picture and sound from the same NDI or OMT source if you can. Then they
stay in sync. If you take the sound from another device, nobody can align them
automatically. Feed video is limited to 1280 × 720 and has the delay of a
video connection: for live commentary, compare it with the venue.

### 4. Comm cam

Create a feed for each commentator, assign it to the director and choose it as
**Comm cam feed**. It must be another feed than the extra feed: the extra feed is
a picture the commentator receives, the comm cam feed is the one they send. Choose which sound goes with it (On Air A, B, both, or the
permanent microphone). A feed that is a Bridge input cannot be used.

**Back into the OB van.** A Bridge that supports feed video can output the comm
cam:

1. Create a user for the output, for example "Comm cam out", and make it a
   Bridge endpoint with an output on that Bridge.
2. Assign the comm cam feed to this user in the matrix, and nothing else: the
   sound of the feed goes to the same output.

| Bridge | Comm cam |
|---|---|
| [mxl-talktome-bridge](https://github.com/LeeO86/mxl-talktome-bridge) with the feed video return (`VIDEO_RETURN_CHANNELS`) | Picture as an MXL video flow, sound in the return audio, both in step |
| Talktome Bridge (macOS, Windows) with **Feed picture output** | Picture and sound in one NDI source, both in step (see below) |
| Older Talktome Bridge (macOS, Windows) | Sound only |

**With Talktome Bridge on a Mac or PC:** install the NDI Tools. Choose
`NDI network output · Talktome Bridge 1` as the output device of the user, and set
**Feed picture output** of this port in the Bridge window to **Same source as the
sound**. In OBS, NDI Studio Monitor or the mixer, take the source
`COMPUTER (Talktome Bridge 1)`. It has 1280 × 720 and 30 frames per second, and it
is black as long as no camera runs. If the sound has to go to Dante, choose the
Dante device as the output device and an NDI output for the picture.

Without such a Bridge, open Talktome in a browser as a user who has the feed and
capture that window. Browsers send the camera with up to 1280 × 720 and 15
pictures per second, so movements are less smooth than those of a broadcast
camera.

### 5. Tally and Companion

The frame of the comm cam shows the tally of the commentary user. Set it like
the tally of a camera operator:

```bash
curl -X POST https://<server>/cut-camera -H "Content-Type: application/json" \
  -d '{"user":"Commentary 1","bus":"pgm"}'
```

On Air and Cough can be operated from Companion or any device that sends HTTP
requests, for example a cough box with a GPIO converter:

```bash
curl -X POST https://<server>/api/v1/companion/users/<id>/commentary \
  -H "X-API-Key: <key>" -H "Content-Type: application/json" \
  -d '{"action":"cough","active":true}'
```

Always send `"active": false` when the key is released: the server keeps cough
until then. For On Air, use `select` with `a`, `b` or `off` instead of `toggle`
when the button has two states. All commands are in the
[admin guide](commentary-admin-guide.md#companion-and-api).

## Network

| Connection | Ports |
|---|---|
| Browser → server, web page and signalling | the HTTPS port of the server |
| Browser ↔ server, audio and video | the RTC ports, UDP (and TCP as a fallback), or the shared WebRTC port |
| Bridge ↔ server | HTTPS port, and the plain RTP range, UDP |

The ports are in **Admin → Config → Network**. Use a wired connection for the
commentary position. Expected upload of the commentator: the microphone, plus
up to 1.2 Mbit/s with a comm cam. Download: up to 1.2 Mbit/s for a browser
feed or 2.4 Mbit/s for a Bridge feed, for each picture.

## Settings at the position

- **Browser:** a current Chrome or Edge is recommended, because the feature was
  tested in Chromium.
- **Audio auto processing: off** with a headset. It adds about 50 ms and changes
  the sound. Set the level with **Manual mic gain**.
- **Audio profile:** "Low" or "Ultra low" for a good wired network. "Standard"
  uses longer packets and tolerates a worse network, with more delay.
- **Energy saving and screen lock: off.** Do not let the computer sleep.
- **Keys:** put On Air and Cough on keys if the commentator prefers them. Keys
  only work while the Talktome window has the focus.

## Line-up

Do this before every production, with someone at the position and someone at the
desk.

| # | Test | Expected |
|---|---|---|
| 1 | Open the page of the commentator | Picture and extra feed run, no "No picture" |
| 2 | On Air off, commentator speaks | **Silence** on both lines |
| 3 | On Air A, normal speech | Signal on line A only. Set the level at the position, then at the desk |
| 4 | On Air B | Signal changes to line B, A is silent |
| 5 | Hold Cough | Silence while held, also on the comm cam |
| 6 | On air, commentator talks to the director | The director hears it, **the line is silent** |
| 7 | Speak into the return | The commentator hears it, without an echo of their own voice |
| 8 | Director opens the comm cam | Picture and the chosen sound, in sync |
| 9 | Unplug the network cable for 10 seconds while on air | The button turns dark red, then On Air comes back by itself |
| 10 | Reload the page | On Air is **off**, camera and shortcuts are still set |

## During the production

- **Connection lost:** after an interruption of up to one minute, On Air comes
  back by itself. After a longer one, or after the page was reloaded, the
  commentator has to press On Air again. Agree on who checks this.
- **Changing settings while on air:** labels, feeds and targets can be changed
  in Admin at any time. A selected output stays on air as long as it has a
  target.
- **Second login:** if the same user logs in elsewhere, the first session ends
  and On Air is off. Use one user per position.
- **Backup:** plan a second path for important productions, for example a phone
  line or a second Talktome user on another computer. A commentary position
  has no automatic changeover.

## Troubleshooting

| Problem | Check |
|---|---|
| No signal on the line although the button is red | Is the Bridge connected (**Admin → Status**)? Output device and channel? Is the user of the line the On Air target? |
| Button is dark red | Muted: Cough is held (also from Companion), the commentator talks on the intercom, or there is no connection |
| "No microphone" at the position | Headset unplugged or taken by the system. The position checks its microphone every second and goes on by itself when it is back |
| Other voices on the line | Somebody has the line as a target. Clear its column in the matrix |
| Commentators hear themselves | The return or the picture sound is not N-1 |
| Sound has gaps | Network: use a cable, choose the "Standard" audio profile, check **Admin → Status** for lost packets |
| Voice sounds hollow or pumps | Audio auto processing is on, or the wrong microphone is chosen |
| No picture | See the [admin guide](commentary-admin-guide.md#troubleshooting). With several productions, Admin shows a yellow hint if the feed is missing in one |
| Comm cam is black at the output of the Bridge | Is the feed assigned to the Bridge user, and does the camera run? The port in the window of Talktome Bridge, or the status page of the MXL bridge, names the reason |
| Cough stays on | Released from Companion? Send `{"action":"cough","active":false}`, or press and release Cough at the position |
