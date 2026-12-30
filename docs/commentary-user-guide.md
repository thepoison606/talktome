# Commentary position: user guide

This guide is for the commentator. It explains the commentary view of the
Talktome browser client. How an administrator sets up a commentary position is
described in the [admin guide](commentary-admin-guide.md), wiring and line-up in
the [technician guide](commentary-technician-guide.md).

A commentary position is a normal Talktome user with an extra view: a large
picture of the event, big **On Air** and **Cough** buttons, and your intercom
targets below them. Optionally your own camera (the *comm cam*) and a second
video feed are shown next to the picture.

The commentary view works in the browser client. The mobile apps and the
headless client do not have it.

## Logging in

Log in at the Talktome address with the user name and password you were given,
like any Talktome user. The commentary view appears automatically.

If you are already logged in somewhere else with the same user, the browser
asks whether to take over the session. Confirm, and the other session is
logged out.

## The screen

![The commentary view](images/commentary/overview.jpg)

| | Area | What it shows |
|---|---|---|
| 1 | **Main picture** | The picture feed chosen by your administrator, as large as the screen allows. |
| 2 | **Extra feed** (optional) | A second video feed, in a small window to the right of the picture. |
| 3 | **Comm cam** (optional) | Your own camera, under the extra feed, while it is sending. Its frame shows the tally (see below). |
| 4–6 | **On Air A, On Air B, Cough** | The big buttons. The administrator names the On Air buttons, for example "Main language". On Air B only appears if it is set up. |
| 7 | **Intercom targets** | Your normal Talktome buttons (conferences, users, feeds). |
| 8 | **REPLY** | Answers the last person who talked to you. |

On a phone the extra feed and the comm cam are shown under the picture:

<img src="images/commentary/phone.jpg" alt="The commentary view on a phone" width="260">

### The top bar

The bar with your name and the settings is hidden, so the picture gets the
space. Move the mouse to the top edge of the window to show it. On a touch
screen, tap the top edge. It stays open while the mouse is over it or the
settings menu is open, and slides away when you leave it.

## Going on air

| Action | What happens |
|---|---|
| Press **On Air A** | Your microphone goes to output A. The button turns bright red. |
| Press **On Air B** | Your microphone goes to output B. A is switched off at the same time: only one output can be on air. |
| Press the lit button again | On Air is switched off. |
| Hold **Cough** | Your microphone is muted for as long as you hold the button. The On Air selection stays. |

After logging in, On Air is always off.

![On air on the main language](images/commentary/on-air.jpg)

### Button colours

| Colour | Meaning |
|---|---|
| Grey | Not selected. |
| **Bright red** | Selected and on air: you are heard. |
| **Dark red** | Selected, but muted right now: by Cough, because you are talking on the intercom, or because there is no connection. |

This is how it looks while you hold Cough:

![Cough is held: the On Air button is dark red](images/commentary/cough.jpg)

### If the connection is lost

The On Air button turns dark red: you are not heard. After a short interruption
(up to one minute) you are on air again by yourself, and the button turns bright
red. After a longer one, or after reloading the page, On Air is **off**. Press
the button again.

### Intercom while on air

Talk to the director or the crew with your normal intercom buttons. **While
you talk on the intercom, On Air is muted.** When you let go of the button, On
Air continues by itself. The listeners on air never hear what you say to the
intercom.

Whether you can latch (lock) intercom buttons is decided by the administrator.
If latching is not allowed, the buttons only work while you hold them; a short
tap does not lock them. A latched intercom button also mutes On Air for as long
as it is latched.

The level trigger (voice trigger) is not available on a commentary position.

## Your comm cam

If your administrator has switched on the comm cam, you can send your camera
picture (and your microphone) as a video feed, for example to the director.

1. Open the settings (top edge → gear icon).
2. Choose your camera under **Camera** (next to Microphone and Output).

![Settings of a commentary position](images/commentary/settings.jpg)

The choice is remembered on this computer. When the camera sends, its preview
appears under the extra feed. Choose **Off** to stop it.

The first time, the browser asks for permission to use the camera. Allow it.

### Tally on the comm cam

The frame of the comm cam shows your Talktome tally, as the whole screen does
for a normal user:

| Frame | Meaning |
|---|---|
| **Red** | You are on the program camera (PGM). |
| **Green** | You are on preview (PRV). |
| Grey | No tally. |

### Which audio goes with the comm cam

The administrator decides this. It is one of:

- the same audio as On Air A,
- the same audio as On Air B,
- the same audio as whichever On Air output is on,
- your microphone all the time ("permanent mic").

In every case, **Cough** also mutes the comm cam audio.

## Main picture on another screen

You can move the main picture into a separate browser window, for example to
put it on a second screen.

- **Open:** double-click the main picture, or choose **Settings → Main picture
  → Separate window**.
- Drag the new window to the other screen and make it as large as you like.
  **Double-click inside it for fullscreen.**
- **Close the window** and the picture jumps back into the main view.

While the picture is in its own window, the extra feed and the comm cam share
the space above the buttons:

![The main view while the picture is in its own window](images/commentary/window-main.jpg)

Good to know:

- The browser may ask the first time whether pop-up windows are allowed for
  this page. Allow them. If the window is blocked, you get a message and the
  picture stays where it is.
- After reloading the page, the picture is back in the main view. Browsers only
  open new windows on a click, so open it again by double-clicking.
- The separate window belongs to the main window. Leave the main window open
  (it can be in the background); closing it also closes the picture window.

## Keyboard shortcuts

You can put **On Air A**, **On Air B** and **Cough** on keys, like any
intercom target:

1. Open **Settings → Keyboard shortcuts**.
2. Find the entries named like your On Air buttons (type "On Air") and
   **Cough** (type "Commentary").
3. Click **Set key** and press the key.

On Air keys switch the output on and off with each press. The Cough key mutes
while it is held. These entries get no key by default, so your existing
shortcuts do not change. Shortcuts are saved in this browser.

<img src="images/commentary/shortcuts.png" alt="Keyboard shortcuts with On Air and Cough" width="480">

Keys only work while the Talktome window is the active window. If you switch to
another window while holding the Cough key, Cough is released.

## Problems

| Problem | What to do |
|---|---|
| The main picture says "No picture" | The picture feed is not sending, or it is not available to you. Ask your administrator. |
| The main picture says "No picture feed configured" | No picture feed is set up for your position. Ask your administrator. |
| "No microphone: you are not heard" | The headset was unplugged or the browser lost the microphone. Plug it in again, or choose another one in the settings. The sound returns by itself. |
| No camera to choose, or no comm cam preview | The comm cam is switched off for your position, or the browser has no camera permission. Check the camera permission in the browser's address bar. |
| An On Air button is missing | On Air B only appears when the administrator has set it up. |
| The separate picture window does not open | Allow pop-up windows for this page in the browser, then double-click the picture again. |
| The page looks like an older version | Reload completely: Ctrl+Shift+R (Windows/Linux) or Cmd+Shift+R (Mac). |
