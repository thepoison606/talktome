# Talktome Admin Guide

This guide is for people who install, configure and run a Talktome server.
End users should read the [User Guide](user-guide.md), intercom technicians the [Technician Guide](technician-guide.md). Detailed reference for
every setting, environment variable and API lives in the [README](../README.md);
this guide shows the order in which to do things and links to the details.

- [Concepts](#concepts)
- [Install the server](#install-the-server)
- [First start](#first-start)
- [Plan your setup](#plan-your-setup)
- [Admin pages](#admin-pages)
- [Give people access](#give-people-access)
- [Networking and firewall](#networking-and-firewall)
- [Operations](#operations)
- [Other components](#other-components)
- [Troubleshooting](#troubleshooting)

## Concepts

| Term | Meaning |
| --- | --- |
| **User** | A person (operator) who logs in and can talk to assigned targets. |
| **Conference** | A group channel. Members hear everyone who speaks to it. Membership also creates the conference's target button. |
| **Feed** | A program source (audio, optionally video, for example from NDI, OMT or a webcam). Feeds publish and cannot talk back. |
| **Target** | A button a user can talk to: another user, a conference or a feed. |
| **Matrix** | Who can talk to whom: target assignments and conference memberships. |
| **Production** | An optional separate matrix with its own users, conferences, feeds and production admins. |
| **Guest** | A shared, password-less profile for temporary participants. |
| **Bridge** | Desktop app that connects NDI, OMT, audio interfaces and hardware intercom systems. |
| **Headless client** | Raspberry Pi (or other Linux board) acting as an intercom panel with Stream Deck and GPIO. |

Talktome is a WebRTC intercom built on Node.js, mediasoup and Socket.IO.
Clients are the browser UI, the iOS/Android app, the Bridge and the headless client.

## Install the server

Choose one:

- **macOS / Windows release:** download from the
  [releases page](https://github.com/thepoison606/talktome/releases). Windows setup
  installs Talktome Server, Talktome Bridge, or both. On macOS open the DMG and
  drag the apps into Applications.
- **Docker:** see the [Docker section of the README](../README.md#docker). Use
  `--network host` with `PUBLIC_IP=<HOST-IP>`, or publish the ports explicitly.
  Persist `/data` in a volume.
- **Source:** for development (Node.js 24, `npm start`). See the README.

## First start

1. Start Talktome and open the shown HTTPS URL, for example `https://<HOST-IP>/`
   or `https://<HOST-IP>:8443/`.
2. Accept the browser warning for the self-signed certificate.
3. Open `/admin` and log in with the initial admin account (see the
   [README](../README.md#first-start) for the initial credentials).
4. **Change the admin password** when prompted.
5. Create users, conferences and feeds, then assign targets (see below).
6. Operators log in at `/` with their credentials and allow microphone access.

Login names are case-insensitive. User and feed names share one namespace, so a
name must be unique after lowercasing. Details are in the README.

## Plan your setup

Before clicking through the admin pages decide:

1. **Who talks to whom?** List your users and the conferences (for example
   *Production*, *Camera*, *Audio*).
2. **Do you need productions?** One show on one network: no, use the *Default*
   matrix. Several shows or teams sharing a server: enable *Multiple Productions*.
3. **How do clients connect?** LAN only, or over the internet (WAN)? WAN needs a
   directly reachable media address and forwarded UDP/TCP ports.
4. **Who needs the app?** Share server address plus account, or personal
   login links / QR codes.

## Admin pages

The top navigation has **Status, Users, Conferences, Feeds, Matrix, Config**.

### Status

Live overview of connected users, feeds, Bridge instances and Companion
connections, media CPU load, and the server version. Mobile clients report app
version, audio output, battery, network type, RTT and packet loss here, which
helps with remote diagnosis.

### Users

- **Add User:** name and password.
- **Rename**, **Reset Password**, **Delete**.
- **Make admin / Remove admin** (admin accounts cannot be deleted).
- **Copy Login URL** and **QR Code:** create a personal sign-in link for that user
  (see [Give people access](#give-people-access)).
- **Production** (when enabled), **Allow target add/remove** (lets the user edit
  their own targets), **Add target**, **Reset colors**.
- The generated **Guest** profile appears here when guest login is enabled.

### Conferences

Create conferences by name. Add members in the **Matrix**.

### Feeds

Create feeds with a name and password. A feed logs in at `/`, publishes its audio
(and optionally webcam video) and cannot talk back. See
[browser video feeds](browser-video-feeds.md). Bridge feeds are managed through
the Bridge.

### Matrix

- **Default:** a target-button matrix for users and a conference-membership
  matrix. Conference membership gives the user the conference target button
  automatically.
- **Multiple Productions:** switch on to add separate productions with their own
  users, conferences, feeds, memberships and button order. Users with several
  productions choose one after login. Production admins can manage only their
  own productions. Only global admins can enable the feature, create or delete
  productions and assign production admins.
- Gray crosspoints are managed automatically by Bridge Talk targets. Click one
  to open the Bridge configuration.

### Config

| Tab | What it covers |
| --- | --- |
| **Network** | Media network mode (automatic, selected adapters or manual announced IP/hostname), RTC ports and the **shared WebRTC port**, mDNS name, server restart, **Web access** (TLS mode, backend port, public HTTPS URL, trusted proxies) |
| **Access** | **Guest login** and the **API key** for Companion/HTTP API |
| **Backups** | **Export / Import config**, optional automatic JSON backups |
| **Client defaults** | Server-wide defaults for client settings such as audio profile and dim amount |

Changes to media network, RTC ports, ICE or SSO need a server restart (**Restart
server** in Config; Docker uses its restart policy).

**Network** tab:

<img src="images/admin-config-network.png" alt="Config Network tab with media network, RTC ports, mDNS, restart and web access" width="800">

**Access** tab (guest login and API key):

<img src="images/admin-config-access.png" alt="Config Access tab with guest login and API key" width="800">

**Backups** tab:

<img src="images/admin-config-backups.png" alt="Config Backups tab with export, import and automatic backups" width="800">

The **Users** and **Matrix** pages are shown in the [Technician Guide](technician-guide.md).

## Give people access

Pick the method that matches your audience:

| Method | How | Use for |
| --- | --- | --- |
| **Account** | Give username, password and server address. | Permanent operators. |
| **Personal login link** | Users → **Copy Login URL**. Paste it into the app (**Add profile → Login link**) or open it in a browser. | One-click access without typing a password. |
| **Personal QR code** | Users → **QR Code**. The user scans it with the app's **Scan QR code**. | Handing out access on set or on paper. |
| **Server QR code** | Config → Network → media network QR code(s). | Pre-filling the server address in the app. |
| **Guest** | Enable under Config → Access → **Guest login**. Share the Guest profile's login URL or QR code. | Visitors and temporary talent. |

Notes:

- A login link grants access like a password. Send it privately and do not post
  it in public channels.
- Each user (and feed) has **one** valid login link at a time. **Copy Login URL**
  and **QR Code** each create a new link and invalidate the previous one, so
  generate the link once and hand out exactly that link or QR code. **Reset
  Password** also invalidates the current link.
- The Guest profile uses a fixed URL without a personal token.
- Guests are password-less. All guests share the targets and memberships of the
  generated **Guest** profile. They cannot be admins, direct targets, deleted or
  password-reset. A guest login is kept in the browser session and cleared when
  the browser session closes.
- With a reverse proxy, set the **Public HTTPS URL** so that QR codes and login
  links point to the correct address.
- If the server uses a self-signed certificate, tell users to compare the
  fingerprint the app shows with the one you give them.

## Networking and firewall

- **LAN:** clients need the HTTPS port and the RTC UDP port(s). Use the default
  [shared WebRTC port](../README.md#shared-webrtc-port) (40000) to keep firewall
  rules simple.
- **WAN:** the announced media address must resolve directly to the Talktome
  server and the RTC UDP range (or shared port, UDP and TCP) must be forwarded.
  The native Bridge opens its return-audio mapping automatically.
- **Reverse proxy / HTTPS:** select **Web access → HTTPS via reverse proxy**,
  set **Public HTTPS URL** and **Trusted proxy IPs**. The proxy only carries the
  web UI and Socket.IO, media still needs the RTC ports. See
  [HTTPS reverse proxy](../README.md#https-reverse-proxy).
- **Multiple networks:** in automatic media-network mode every usable adapter is
  offered as a WebRTC candidate, so clients on different attached networks can
  all reach the server.
- If clients can open the page but audio does not connect, check Admin
  **Config**, the announced media address and the port range/firewall first.

## Operations

- **Data location:** SQLite `app.db`, certificates, `config.json` and generated
  keys live in the data directory (macOS `~/Library/Application Support/talktome`,
  Windows `%LOCALAPPDATA%\talktome` or `%ProgramData%\Talktome Server`, Linux
  `~/.local/share/talktome`, Docker `/data`).
- **Backups:** back up the data directory before upgrades. In Config → Backups
  you can export the configuration as JSON or enable automatic backups (off by
  default; every 1, 3, 7, 14 or 30 days).
- **Upgrades:** quit the apps from the tray (desktop), install the new version,
  restart. In Docker pull the new image and recreate the container with the same
  volume. Run only one server instance per data directory.
- **Security:** change the initial admin password, keep the backend private
  behind a reverse proxy, use a trusted certificate where possible, and review
  `TALKTOME_TRUSTED_PROXIES`. See the README for SSO and rate limits.
- **Integrations:** Bitfocus Companion module and HTTP API (API key in
  Config → Access), camera tally through `POST /cut-camera`. See the README
  sections *Companion and HTTP API* and *Camera Tally*.

## Other components

- **Mobile app** (iOS, Android): operator client. See the [User Guide](user-guide.md)
  and [mobile-app/README.md](../mobile-app/README.md).
- **Bridge** (macOS/Windows tray app): connects NDI®, OMT, Dante Virtual Soundcard
  and other audio devices. See [bridge-client/README.md](../bridge-client/README.md).
- **Headless client** (Raspberry Pi and other Linux boards): intercom panel with
  Stream Deck and GPIO. See [headless-client/README.md](../headless-client/README.md).
- **Companion module:** maintained in the
  [bitfocus companion repository](https://github.com/bitfocus/companion-module-talktome-intercom).

## Troubleshooting

| Symptom | Likely cause and fix |
| --- | --- |
| Users can open the page but there is no audio | Wrong announced media address, blocked RTC ports or NAT. Check Config → Network and the firewall. Use the shared WebRTC port. |
| Browser says the connection is not secure or microphone is blocked | Self-signed certificate or plain HTTP. Use HTTPS, install a trusted certificate or use a reverse proxy. |
| QR codes or login links point to the wrong address | Set **Public HTTPS URL** in Config → Web access. |
| A user cannot log in | Names are case-insensitive, passwords are not. Check for name collisions between users and feeds. Reset the password or send a new login link. An older link or QR code stops working as soon as a new one is generated or the password is reset. |
| Everybody is dropped after a change | Network, RTC and SSO changes need a server restart. |
| Behind a proxy all clients share one rate limit or one IP | Configure **Trusted proxy IPs** and make the proxy overwrite forwarded headers. |
| A Bridge endpoint is disconnected by a browser login | The account is a Bridge endpoint. Do not log in to it from a browser. |
| Something looks wrong on a client | Status page shows RTT, loss, battery and version reported by the client. |

For bugs and feature requests use
[GitHub issues](https://github.com/thepoison606/talktome/issues).
