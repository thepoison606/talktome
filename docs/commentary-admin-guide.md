# Commentary position: admin guide

This guide is for administrators. It explains how to set up and run a
commentary position: a Talktome user who commentates from a browser, with a
large picture of the event, On Air outputs and a camera of their own. What the
commentator sees and does is described in the
[user guide](commentary-user-guide.md), wiring and line-up in the
[technician guide](commentary-technician-guide.md).

## Overview

A commentary position is a normal user with this switch on:
**Admin → Users → *user* → Use this user as commentary position**.

| Part | What it is |
|---|---|
| **Picture feed** | A feed with video, shown large in the commentator's view. |
| **Extra feed** (optional) | A second feed with video, shown small next to the picture. |
| **On Air A** | Where the commentary goes when On Air A is pressed: any user (including a Bridge endpoint, for example the line to the OB truck) or any conference. |
| **On Air B** (optional) | A second output, for example an interpreter booth. A and B are never on air at the same time. |
| **Cough** | Mutes the commentator while held. |
| **Comm cam** (optional) | The commentator's own camera and audio, sent as a Talktome feed. |

The commentary view is available in the browser client only. The mobile apps,
the headless client and the remote panel have no commentary controls.

## Step by step

### 1. Prepare the feeds

1. In **Admin → Feeds**, create the feeds you need:
   - the **picture feed** (for example the program or a clean feed of the
     event),
   - optionally an **extra feed**,
   - optionally a feed for the **comm cam** (for example "Comm Cam 1"). Nobody
     logs in as this feed: the commentator's browser sends it.
2. Switch on **Allow feed video** for each of these feeds. Feeds without video
   cannot be chosen.
3. If you use several productions: **add the feeds to the production** in
   which the commentator works. This is required: a feed that is not in the
   production does not reach the commentator.

The picture feed and the extra feed are sent by a normal feed login: a browser
logged in as that feed, with a camera chosen under *Video source*, or a Bridge
feed. The feed browser's camera is off after every page load, so choose it
again after a reload.

### 2. Make the user a commentary position

1. Open **Admin → Users** and select the user.
2. Switch on **Use this user as commentary position**.

A user can be a commentary position or a Bridge endpoint, not both: while one
is switched on, the other switch is disabled. Superadmins and the guest
profile cannot be commentary positions.

### 3. Fill in the settings

The settings are saved automatically as you change them. If something is
missing, the reason is shown next to the block and nothing is saved.

![Settings of a commentary position in Admin](images/commentary/admin-settings.png)

| Field | Meaning |
|---|---|
| **Picture feed** | The large picture. The list shows feeds with video allowed. The feed is assigned to the user automatically. |
| **Extra feed** | Optional second picture, shown in a small window above the comm cam. Must differ from the picture feed. |
| **Allow latching intercom targets** | Off (default): intercom buttons only talk while held; tap to lock, slide to lock and "lock multiple targets" are not available. On: latching works; a latched intercom button mutes On Air while it is latched. |
| **On Air A · target** | Required. Any user or conference. |
| **On Air A · Button label** | The text on the button, up to 24 characters, for example "Main language". Empty: "ON AIR A". |
| **On Air B · target** | Optional. Without a target, the B button is hidden. |
| **On Air B · Button label** | As for A. |
| **Comm cam** | Switch. Off: no camera, no comm cam feed, the commentator gets no camera choice. |
| **Comm cam feed** | The feed under which the comm cam is published. Every commentator needs their own feed: not the picture or extra feed, not a Bridge input, not the comm cam of someone else. |
| **Comm cam audio** | Which audio is sent with the comm cam (see below). |

### 4. Assign the comm cam feed to the people who need it

The comm cam is a normal feed for everyone else. Assign the comm cam feed to
the users who should see and hear it (for example the director), as with any
feed, and add it to their production.

### 5. Hand over the login

The commentator logs in at the normal Talktome address. Send them the
[user guide](commentary-user-guide.md).

## Feeds assigned automatically

The **picture feed** and the **extra feed** work like the targets of a Bridge
talk trigger:

- They are assigned to the commentary user automatically. You do not need to
  add them as target buttons.
- In the matrix they show as a **grey dot** ("Feed of the commentary
  position"). Clicking it opens the user.
- They can be arranged between the other buttons, in Admin or with **Edit
  targets** in the client.
- They cannot be removed by hand. Change the picture or extra feed in the
  commentary settings instead.
- **They still have to be in the production.** In a production without the
  feed, the commentator does not get it. Admin shows a yellow hint with the
  name of the production.

## How On Air works

The server decides what is heard. The browser, Companion and the keyboard
shortcuts only send requests, so the rules always apply:

| Rule | |
|---|---|
| A and B are exclusive | Selecting one switches the other off. Pressing the selected one again switches On Air off. |
| Cough | Mutes On Air (and the comm cam audio) while held. The selection stays. |
| Intercom mutes On Air | While the commentator talks to an intercom target, only that target hears them. On Air resumes on release. |
| Start | After logging in, On Air is off. |
| Lost connection | Nothing is heard. If the connection is back within one minute, the browser selects the same output again. After a longer loss or a page reload, On Air stays off. |
| Deleted target | If the user or conference behind an output is deleted, the output disappears. |

On Air uses the same microphone stream and Opus quality as intercom talk.
While a commentary user is logged in, their microphone is streamed to the
server continuously; the server forwards it only to the targets that may hear
it at that moment.

On Air targets need no conference membership: any user or conference can be
an output.

## The comm cam

The commentator chooses a camera in their settings. Their browser then
publishes the picture under the comm cam feed, together with audio. Video and
audio travel together, so they stay in sync.

### Comm cam audio

| Option | Audio on the comm cam feed |
|---|---|
| **On Air A** | The commentary, while On Air A is on air. |
| **On Air B** | The commentary, while On Air B is on air. |
| **Both On Air (A or B)** | The commentary, while either output is on air. |
| **Permanent mic** | The microphone all the time, also while off air and during intercom talk. |

Cough mutes the comm cam audio in every mode. In the first three modes the
comm cam audio is also muted while the commentator talks on the intercom.

### Rules for the comm cam feed

- While a commentator sends the comm cam feed, a normal feed login for the
  same feed is refused ("This feed is in use as comm cam by …").
- The status page shows the comm cam feed as online while the commentator
  sends it.
- If **Allow feed video** is switched off for the comm cam feed, the camera
  stops right away.

### Tally

The frame of the comm cam shows the user's normal Talktome tally: red for
program (PGM), green for preview (PRV). Set it as for any user, for example
with Companion or the tally API. A commentary position shows no tally border
around the whole screen.

## Companion and API

### On Air and Cough

```
POST /api/v1/companion/users/:id/commentary
Authorization: Bearer <API key>        (or  X-API-Key: <API key>)
Content-Type: application/json
```

| Body | Effect |
|---|---|
| `{"action": "toggle", "output": "a"}` | Like pressing On Air A (B with `"b"`). |
| `{"action": "select", "output": "a"}` | Selects A (`"b"`, or `"off"` to switch off). Pressing twice does not switch it off again. |
| `{"action": "cough", "active": true}` | Cough on. Send `false` to release. |

Responses: `200` with the new state, `400` for a wrong body, `404` if the user
is not logged in, `409` if the request is not possible (for example On Air B
without a target).

The Companion user state has a `commentary` field while the user is a logged-in
commentary position:

```json
{
  "selected": "a",
  "live": "a",
  "mutedBy": null,
  "cough": false,
  "intercomActive": false,
  "camAudioLive": true,
  "outputs": {
    "a": { "label": "Main language", "available": true },
    "b": { "label": "Interpreter", "available": true }
  }
}
```

`mutedBy` is `"cough"` or `"intercom"` while the selected output is muted.

Normal Companion talk commands (`/api/v1/companion/users/:id/talk`) act as
intercom talk for a commentary user. If latching is not allowed, `lock-toggle`
is refused with `409`.

### Configuration

The admin page saves through:

```
PUT /users/:id/commentary          (admin session)
```

```json
{
  "enabled": true,
  "pictureFeedId": 1,
  "extraFeedId": 3,
  "camFeedId": 2,
  "camAudio": "a",
  "onAirATarget": { "type": "user", "id": 7 },
  "onAirALabel": "Main language",
  "onAirBTarget": { "type": "conference", "id": 4 },
  "onAirBLabel": "Interpreter",
  "allowLatch": false
}
```

The answer contains `feedGaps`: productions of the user in which a picture or
extra feed is missing. `camAudio` is `"a"`, `"b"`, `"both"` or `"mic"`. `camFeedId: null` switches
the comm cam off. Errors return `400` with the reasons, `409` if the user is a
Bridge endpoint.

## Backup

The commentary settings are part of the normal configuration backup and are
restored with it.

## Troubleshooting

| Problem | Cause and fix |
|---|---|
| "Not saved: … is chosen as … and as …" | One feed is chosen twice, for example as extra feed (received) and as comm cam feed (sent). Create a separate feed for each. Until then **no** change of the block is saved. |
| Commentator sees "No picture" | The picture feed is not sending (feed browser without camera, feed stopped), **Allow feed video** is off, or the feed is not in the commentator's production. |
| Commentator sees "No picture feed configured" | No picture feed set in the commentary settings. |
| On Air A is pressed, but nobody hears it | Check the On Air A target. A user target must be logged in; a conference needs members who listen. |
| The director gets no comm cam | The comm cam feed is not assigned to the director or not in their production, the comm cam switch is off, or the commentator has not chosen a camera. |
| The comm cam is silent | Check **Comm cam audio**: in the On Air modes it is only live while the chosen output is on air and not muted. |
| A feed login for the comm cam feed is refused | The commentator is sending that feed. This is intended. |
| The settings do not save ("Not saved: …") | The message names the missing field, for example the On Air A target, or a feed without video. |
| The Bridge switch cannot be turned on | The user is a commentary position. Switch that off first (and the other way round). |
| A change in one admin tab undoes another | Each save sends the whole commentary block. Reload an old admin tab before editing in it. |
