# Talktome Technician Guide

This guide is for intercom technicians who run Talktome during a production:
preparing the routing for a show, monitoring the system, helping operators and
fixing problems live. It assumes the server is already installed and configured.
For installation and server configuration see the [Admin Guide](admin-guide.md).
For the operator view see the [User Guide](user-guide.md).

- [Your tools](#your-tools)
- [Before the show](#before-the-show)
- [Routing with the Matrix](#routing-with-the-matrix)
- [Onboarding crew](#onboarding-crew)
- [Monitoring during the show](#monitoring-during-the-show)
- [Helping an operator remotely](#helping-an-operator-remotely)
- [Feeds, Bridge and tally](#feeds-bridge-and-tally)
- [Productions](#productions)
- [Live troubleshooting](#live-troubleshooting)
- [After the show](#after-the-show)
- [Quick reference](#quick-reference)

## Your tools

You work in the web Admin at `https://<server>/admin` with an admin or
production-admin account. The top navigation has:

| Page | Use it for |
| --- | --- |
| **Status** | Who is online, client health, talk state, Bridges, Companion, feeds, media CPU |
| **Users** | Accounts, login links / QR codes, per-user targets, audio settings, remote **Panel** |
| **Conferences** | Group channels |
| **Feeds** | Program sources |
| **Matrix** | Who talks to whom, conference membership, button order, productions |
| **Config** | Guest login and server settings (usually left to the admin) |

Keep a Talktome client of your own logged in (browser or app) so you can hear
and test the channels yourself.

> A **production admin** can manage only the users, conferences, feeds and matrix
> of their own productions. Global settings are reserved for global admins.

## Before the show

1. **Check the server.** Open **Status**: server uptime and media CPU should be
   normal, expected Bridges and Companion instances connected.
2. **Create or review users** for every position (for example *Director*,
   *Cam 1*, *Audio*, *Floor*). Use position names, not personal names, if crew
   rotates.
3. **Create conferences** for the groups (for example *Production*, *Cameras*,
   *Technical*).
4. **Set up the routing** in the **Matrix** (next section).
5. **Order the buttons** so the most important targets come first. Keys 1–9 on a
   keyboard follow this order.
6. **Prepare access**: login links or QR codes per position, guest login if
   needed (see [Onboarding crew](#onboarding-crew)).
7. **Set audio defaults** for special positions with the user's **Audio
   settings** (for example a fixed audio profile or gain).
8. **Line check:** have every position talk to each target once. Watch the
   **Status** page and listen on your own client.

## Routing with the Matrix

The **Matrix** page defines who can talk to whom.

<img src="images/tech-matrix.png" alt="Matrix page with target buttons for users, conferences and feeds" width="480">

Rows are the users, columns are the targets (users, conferences, feeds). A blue dot
is a talk button.

- **Target buttons:** a crosspoint gives a user a talk button to another user,
  a conference or a feed.
- **Conference membership:** a member hears everything sent to the conference
  and automatically gets the conference's talk button, so you do not need to
  assign it twice.
- **Connect all / Disconnect all:** fill or clear a whole row or column at once.
  Existing points are kept when connecting. Bridge-managed points are kept when
  disconnecting.
- **Gray points** are managed by a Bridge's automatic talk targets. Click one to
  open that Bridge configuration instead of editing it by hand.
- **Button order** is saved per production and shown the same way in the
  browser and the app.

You can also manage a single user's targets on **Users** (**Add target**,
remove, **Reset colors**). With **Allow target add/remove** a user can add and
remove targets themselves from **Edit targets** in their client.

<img src="images/tech-users.png" alt="User detail with login, panel and target controls" width="800">

| | Button | Use |
| --- | --- | --- |
| **1** | **Copy Login URL** | Personal sign-in link |
| **2** | **QR Code** | Personal sign-in QR code |
| **3** | **Panel** | Remote control of this user's client |
| **4** | **Audio** | Audio defaults for this user |
| **5** | **Add target** | Add a talk button. Drag the handles to reorder, trash can to remove. |

Changes apply live: operators see new buttons without logging in again.

### Typical layouts

| Need | Setup |
| --- | --- |
| Party line for the whole crew | One conference, everybody is a member. |
| Director talks to everyone, crew answers only the director | Director gets all user targets and the crew conference. Crew members get the director as target. |
| Camera group | Conference *Cameras*, members: cameras + director + vision engineer. |
| Listen-only program | A feed as target for the positions that need program audio. |
| Private line | Two users with each other as target. |

## Onboarding crew

| Situation | What to give them |
| --- | --- |
| Crew with the app | Personal **QR Code** from **Users**. They scan it with **Scan QR code** in the app. |
| Crew who will type | Server address, username and password. |
| Remote crew, no QR scanner | **Copy Login URL** and send it privately. They paste it under **Add profile → Login link** or open it in a browser. |
| Visitors, talent, short-term help | Ask the admin to enable **Guest login** and share the Guest profile's link / QR code. All guests share the Guest profile's targets. |

<img src="images/tech-qr.png" alt="Login QR code dialog with download button" width="320">

Show the QR code on screen, or **Download** it and print it for the position.

Important:

- Each user has **one** valid login link. Generating a new link or QR code, or
  resetting the password, **invalidates the old one**. Create the link once and
  hand out exactly that one.
- Treat login links like passwords. Do not post them in group chats.
- If the server uses a self-signed certificate, tell the crew to accept it in the
  browser or trust the fingerprint in the app.
- Point the crew to the [User Guide](user-guide.md) for the basics (hold to
  talk, slide to lock, Reply).

## Monitoring during the show

The **Status** page is your main screen during a show.

<img src="images/tech-status.png" alt="Status page with users, feeds, Bridges and Companion connections" width="800">

In this example *Director* has locked talk to *Camera 1* (purple dot, lock icon).
**1** opens the remote panel for a user, **2** stops a transmission.

**Summary:** number of users, Bridges, Companion connections, feeds and guests
online, media CPU (percent of one core used by the media worker) and server
uptime.

**Users table** (filter by production):

| Column | What to look for |
| --- | --- |
| **Name** + icons | Lock icon = talk locked. Microphone button = currently talking. |
| **Client / Version** | Browser, app or headless client and its version. Old versions can explain odd behavior. |
| **Audio output** | The device the mobile app plays to (speaker, headset, Bluetooth). |
| **BATT** | Battery of mobile clients. Warn the operator before it runs out. |
| **Network** | Wi-Fi, cellular or wired. |
| **RTT** | Round-trip time. Rising RTT means a slow or congested network. |
| **Loss** | Audio packet loss. A few percent is audible. |
| **Connected / Last seen** | When the client connected, or when it was last online. |

**Bridge instances:** connected Bridges with their RTT and input loss.
**Companion connections:** connected control surfaces.
**Feeds:** which feeds are publishing and their media ports.

### Useful actions on Status

- **Stop transmission:** if someone is stuck talking (for example a forgotten
  talk lock or a jammed PTT button), use the microphone button next to the user
  to stop their transmission.
- **Open panel:** opens a remote panel for that user (see below).

## Helping an operator remotely

On **Users** or **Status**, open **Panel** for a user. A new tab shows that
user's intercom screen and lets you control their client from your browser:

- see and change their targets, volumes and mutes,
- lock or release talk,
- change their client settings such as microphone, gain, audio profile or main
  button target.

<img src="images/tech-panel.png" alt="Remote panel for Camera 1 showing Remote control - no audio" width="800">

The panel shows **Remote control – no audio**: you control the operator's
client but you do not hear or send audio yourself. Use your own client to listen.
The panel works only while the operator's client is online.

For lasting audio defaults use the user's **Audio settings** on **Users**.
They are pushed to the client when you save.

## Feeds, Bridge and tally

- **Feeds** carry program audio (and optionally video) from a browser, the
  Bridge, NDI or OMT. Operators can start and stop receiving a feed and dim it.
  Remind operators of **Dim feeds while speaking / when addressed** if program
  audio masks intercom.
- **Bridge** connects audio interfaces, Dante Virtual Soundcard, NDI, OMT or a
  hardware intercom. Its ports appear as users/feeds. Bridge automatic talk
  targets (*Audio level* / *Always on*) create the gray Matrix points. Do not log
  in to a Bridge endpoint account from a browser, it can disconnect the Bridge.
- **Tally:** a vision mixer or Companion can send `pgm` (red) or `prv` (green)
  for a user. The operator's screen border changes color, and on headless panels
  the GPIO tally lights follow. See [Camera Tally](../README.md#camera-tally).
- **Companion:** Stream Deck buttons through the Bitfocus Companion module can
  talk, lock and switch targets. Check the **Companion connections** on Status if
  buttons stop working.
- **Headless panels** (Raspberry Pi with Stream Deck): they log in as normal users,
  so you route them like any other user. Their local web UI shows status and
  settings. See [headless-client/README.md](../headless-client/README.md).

## Productions

When **Multiple Productions** is enabled you work in separate layouts:

- Each production has its own users, conferences, feeds, memberships and button
  order.
- A user assigned to several productions picks one after login and can switch in
  the menu. Filter the Status table by production to see only your show.
- Conferences can span productions: talking to a conference reaches every active
  member, whatever production they have loaded.
- Personal volume and mute settings, Bridge endpoints and Bridge feeds are global.

## Live troubleshooting

| Symptom | Check | Fix |
| --- | --- | --- |
| Operator cannot hear anything | Status: online? Panel: target muted or volume down? Feed dimmed? | Unmute or raise in the panel. Ask them to check device volume and output (Status → Audio output). In a browser the Talktome page must stay open. |
| Nobody hears an operator | Panel: correct microphone? Mic meter moving? Talking to the right target? | Select the right microphone, raise gain. Check that the target is in their matrix. |
| Someone is stuck talking | Status: lock icon or talk indicator | **Stop transmission**, then release the lock in the panel. |
| Audio is choppy | Status: RTT and Loss for that user | Move to a better network. Set the audio profile to *Standard* in Audio settings. |
| Echo in a conference | Which member has no headset? | Ask them to use a headset, or turn on **Audio auto processing** for that user. |
| Button missing for an operator | Matrix row of that user, production | Add the crosspoint or membership. Check the user loaded the right production. |
| Login link does not work | Was a new link generated or password reset? | Create one new link and send exactly that one. |
| Page loads but audio never connects | Several users affected? | Network or firewall issue on the server side, call the admin (media address, RTC ports). |
| Bridge audio missing | Status: Bridge instance connected, RTT and loss | Restart the Bridge port or app. Check the gray Matrix points. |
| Companion buttons dead | Status: Companion connections | Reconnect Companion. Check the API key with the admin. |
| Mobile app stops in the background | Battery and background settings on the phone | Allow background audio / foreground service, disable battery saving for Talktome. |

When many clients drop at the same moment, the problem is usually the server or
the network, not the clients: check server uptime and media CPU on Status and
contact the admin.

## After the show

- Disable guest login or ask the admin to do it.
- Reset passwords or regenerate login links for positions that should no longer
  have access. Old links stop working at once.
- Remove temporary users and conferences, or keep the production for the next
  show.
- Ask the admin for a configuration backup if you changed a lot of routing.

## Quick reference

| Task | Where |
| --- | --- |
| See who is online and their health | Status |
| Stop a stuck talker | Status → microphone button |
| Control an operator's client | Users or Status → Panel |
| Add a button for a user | Matrix, or Users → Add target |
| Add someone to a group | Matrix → conference membership |
| Fill or clear a row | Matrix → Connect all / Disconnect all |
| Hand out access | Users → QR Code / Copy Login URL |
| Change a user's audio defaults | Users → Audio settings |
| Switch production view | Status filter / Matrix production |
