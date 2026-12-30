/* Browser client: commentary position view (picture, extra feed, comm cam,
   On Air A/B, Cough). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TalktomeCommentary = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Tally text for a state pushed by the server (commentaryStatePayload).
  function tallyText(state) {
    if (!state?.selected) return 'OFF AIR';
    const label = state.outputs?.[state.selected]?.label || `On Air ${state.selected.toUpperCase()}`;
    if (state.live) return `ON AIR · ${label}`;
    return `${label} muted · ${{ intercom: 'intercom', connection: 'no connection' }[state.mutedBy] || 'cough'}`;
  }

  // Styles of the separate picture window (it has no page stylesheet).
  const POPUP_CSS = `
    html, body { margin: 0; height: 100%; background: #000; overflow: hidden; }
    [hidden] { display: none !important; }
    .commentary-picture { position: relative; width: 100vw; height: 100vh; background: #000; }
    .feed-video-panel { position: absolute; inset: 0; }
    .feed-video-panel video { display: block; width: 100%; height: 100%; object-fit: contain; }
    .feed-video-panel > span { position: absolute; inset: 0; display: grid; place-items: center;
      color: #cbd5e1; font: 14px system-ui, sans-serif; pointer-events: none; }
    .commentary-status { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  `;

  function createView({
    doc = globalThis.document, feedVideo, onIntent = () => {}, onLayoutChange = () => {},
    onToggleWindow = () => {}, onModeChange = () => {},
  } = {}) {
    const stage = doc.getElementById('commentary-stage');
    const win = doc.defaultView || globalThis;
    let config = null;
    let state = null;
    let built = false;
    let mode = 'docked'; // 'docked' | 'window' (separate browser window)
    let popup = null;
    let popupTimer = null;
    let area, picture, status, side, extra, camBox, micAlert, buttons = {};
    let micAvailable = true;
    const pinned = { picture: null, extra: null };
    const moved = []; // camera preview borrowed from the feed banner
    let previewObserver = null;

    function el(tag, className, text) {
      const node = doc.createElement(tag);
      if (className) node.className = className;
      if (text != null) node.textContent = text;
      return node;
    }

    function build() {
      if (built || !stage) return;
      built = true;
      picture = el('div', 'commentary-picture');
      picture.id = 'commentary-picture';
      // No overlay on the picture; the state is announced for screen readers only.
      status = el('span', 'commentary-status', 'OFF AIR');
      status.id = 'commentary-status';
      status.setAttribute('role', 'status');
      picture.append(status);
      // Double-click opens the picture in a separate window (a click is
      // required for browsers to allow it).
      picture.addEventListener('dblclick', () => { if (mode === 'docked') onToggleWindow(); });
      // Right of the picture: the extra feed above the comm cam, same size.
      extra = el('div', 'commentary-tile commentary-extra');
      extra.id = 'commentary-extra';
      camBox = el('div', 'commentary-tile commentary-cam');
      camBox.id = 'commentary-cam';
      side = el('div', 'commentary-side');
      side.id = 'commentary-side';
      side.append(extra, camBox);
      // The area takes all free height. The picture is the largest 16:9 box
      // that fits next to the side column, so nothing overlaps.
      area = el('div', 'commentary-picture-area');
      area.append(picture, side);
      const row = el('div', 'commentary-buttons');
      for (const output of ['a', 'b']) {
        const button = el('button', 'commentary-btn commentary-onair');
        button.type = 'button';
        button.id = `commentary-onair-${output}`;
        button.dataset.output = output;
        button.setAttribute('aria-pressed', 'false');
        button.append(el('strong', '', `ON AIR ${output.toUpperCase()}`));
        button.addEventListener('click', () => onIntent({ type: 'toggle', output }));
        buttons[output] = button;
        row.append(button);
      }
      const cough = el('button', 'commentary-btn commentary-cough');
      cough.type = 'button';
      cough.id = 'commentary-cough';
      cough.append(el('strong', '', 'COUGH'));
      let coughDown = false;
      const press = (active) => {
        if (coughDown === active) return;
        coughDown = active;
        cough.classList.toggle('pressed', active);
        onIntent({ type: 'cough', active });
      };
      cough.addEventListener('pointerdown', (event) => {
        event.preventDefault?.();
        try { cough.setPointerCapture?.(event.pointerId); } catch {}
        press(true);
      });
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) cough.addEventListener(type, () => press(false));
      cough.addEventListener('keydown', (event) => {
        if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) { event.preventDefault?.(); press(true); }
      });
      cough.addEventListener('keyup', (event) => {
        if (event.key === ' ' || event.key === 'Enter') { event.preventDefault?.(); press(false); }
      });
      cough.addEventListener('blur', () => press(false));
      buttons.cough = cough;
      row.append(cough);
      micAlert = el('div', 'commentary-alert', 'No microphone: you are not heard. Check the microphone in the settings.');
      micAlert.id = 'commentary-mic-alert';
      micAlert.setAttribute('role', 'alert');
      micAlert.hidden = true;
      stage.append(area, micAlert, row);
    }

    // The comm cam tile shows only while the camera sends (preview visible).
    function syncLayout() {
      if (!area) return;
      const preview = moved[0]?.node;
      const hasCam = Boolean(config?.camFeedId != null && preview && !preview.hidden);
      const hasExtra = Boolean(config?.extraFeedId != null);
      camBox.hidden = !hasCam;
      extra.hidden = !hasExtra;
      side.hidden = !hasCam && !hasExtra;
      area.classList.toggle('has-cam', hasCam);
      area.classList.toggle('has-extra', hasExtra);
      area.classList.toggle('has-side', hasCam || hasExtra);
      // The extra feed and comm cam share the area while the picture is in
      // its separate window.
      area.classList.toggle('floating', mode !== 'docked');
      onLayoutChange();
    }

    // Moves the feed banner's camera preview into the comm cam tile (and back).
    function borrowCameraControls(active) {
      if (active && !moved.length) {
        const node = doc.getElementById('feed-video-preview');
        if (node) {
          moved.push({ node, parent: node.parentNode, next: node.nextSibling });
          camBox.append(node);
          if (typeof win.MutationObserver === 'function') {
            previewObserver = new win.MutationObserver(syncLayout);
            previewObserver.observe(node, { attributes: true, attributeFilter: ['hidden'] });
          }
        }
      } else if (!active && moved.length) {
        previewObserver?.disconnect();
        previewObserver = null;
        for (const { node, parent, next } of moved.splice(0)) parent?.insertBefore(node, next);
      }
    }

    function pin(slot, feedId, container) {
      const key = feedId != null ? `feed-${feedId}` : null;
      if (key === pinned[slot]) return;
      if (pinned[slot]) feedVideo?.unpin(pinned[slot]);
      pinned[slot] = key;
      if (key) feedVideo?.pin(key, container);
    }

    function playPicture() {
      // Moving a playing video element can pause it in some browsers.
      picture.querySelector('video')?.play?.()?.catch?.(() => {});
    }

    function closePopup() {
      if (popupTimer) clearInterval(popupTimer);
      popupTimer = null;
      const closing = popup;
      popup = null;
      if (closing && !closing.closed) { try { closing.close(); } catch {} }
    }

    // Separate browser window: can be moved to another screen. Must be
    // called from a click (browsers block other pop-ups).
    function openPictureWindow() {
      const opened = win.open?.('', 'talktome-commentary-picture', 'popup=yes,width=1280,height=720');
      if (!opened) return false;
      popup = opened;
      const pdoc = opened.document;
      pdoc.title = 'Talktome · Picture';
      const style = pdoc.createElement('style');
      style.textContent = POPUP_CSS;
      pdoc.head?.append(style);
      pdoc.body.replaceChildren?.();
      pdoc.body.append(picture);
      pdoc.addEventListener?.('dblclick', () => {
        if (pdoc.fullscreenElement) pdoc.exitFullscreen?.();
        else pdoc.documentElement?.requestFullscreen?.()?.catch?.(() => {});
      });
      // Closing the window puts the picture back.
      const closed = () => { if (popup === opened) setPictureMode('docked'); };
      opened.addEventListener?.('pagehide', closed);
      popupTimer = setInterval(() => { if (opened.closed) closed(); }, 1000);
      return true;
    }

    function setPictureMode(next) {
      const wanted = config && built && next === 'window' ? 'window' : 'docked';
      if (wanted === mode) return mode;
      if (mode === 'window') closePopup();
      if (wanted === 'window' && !openPictureWindow()) {
        // Pop-up blocked: stay docked.
        area.prepend(picture);
        mode = 'docked';
      } else if (wanted === 'docked') {
        area.prepend(picture);
        mode = 'docked';
      } else {
        mode = 'window';
      }
      playPicture();
      syncLayout();
      onModeChange(mode);
      return mode;
    }

    // Leaving the page closes the separate window.
    win.addEventListener?.('pagehide', closePopup);

    function setState(next) {
      if (!config || !next) return;
      state = next;
      for (const output of ['a', 'b']) {
        const button = buttons[output];
        const info = next.outputs?.[output] || {};
        button.hidden = !info.available;
        // The custom name is the button text.
        button.querySelector('strong').textContent = info.label || `ON AIR ${output.toUpperCase()}`;
        const selected = next.selected === output;
        button.classList.toggle('selected', selected);
        button.classList.toggle('live', selected && next.live === output && micAvailable);
        button.setAttribute('aria-pressed', String(selected));
      }
      buttons.cough.classList.toggle('active', Boolean(next.cough));
      status.textContent = tallyText(next);
    }

    // Without a microphone no button may look live.
    function setMicAvailable(available) {
      if (available === micAvailable) return;
      micAvailable = available;
      if (micAlert) micAlert.hidden = available;
      if (config && state) setState(state);
      onLayoutChange();
    }

    function apply(next) {
      const active = Boolean(next?.enabled);
      if (!active) {
        if (!config) return;
        setPictureMode('docked');
        config = null; state = null;
        pin('picture', null);
        pin('extra', null);
        borrowCameraControls(false);
        feedVideo?.setPublishFeed(null, false);
        if (stage) stage.hidden = true;
        doc.body?.classList.remove('commentary-mode');
        onLayoutChange();
        return;
      }
      build();
      config = next;
      stage.hidden = false;
      doc.body?.classList.add('commentary-mode');
      pin('picture', next.pictureFeedId ?? null, picture);
      pin('extra', next.extraFeedId ?? null, extra);
      picture.classList.toggle('no-picture', next.pictureFeedId == null);
      borrowCameraControls(next.camFeedId != null);
      feedVideo?.setPublishFeed(next.camFeedId ?? null, next.camFeedId != null && next.camVideoAllowed === true);
      setState(next.state);
      syncLayout();
    }

    return {
      apply,
      setState,
      setMicAvailable,
      setPictureMode,
      pictureMode: () => mode,
      isActive: () => Boolean(config),
      allowLatch: () => Boolean(config?.allowLatch),
      config: () => config,
      state: () => state,
    };
  }

  // Commentary mode hides the session bar. It slides in while the pointer is
  // at the top edge or over the bar, and stays while isPinnedOpen() is true
  // (settings menu). On touch screens a tap on the top edge opens it.
  function createTopbarAutoHide({ doc = globalThis.document, bar, isPinnedOpen = () => false, closeDelayMs = 700,
    setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = id => clearTimeout(id) } = {}) {
    if (!bar || !doc?.body) return null;
    const zone = doc.createElement('div');
    zone.className = 'commentary-topbar-zone';
    zone.setAttribute('aria-hidden', 'true');
    doc.body.append(zone);
    let timer = null;
    let hovering = false;
    const isOpen = () => doc.body.classList.contains('commentary-topbar-open');
    const open = () => {
      if (timer) { clearTimer(timer); timer = null; }
      doc.body.classList.add('commentary-topbar-open');
    };
    const scheduleClose = (delay = closeDelayMs) => {
      if (timer) clearTimer(timer);
      timer = setTimer(() => {
        timer = null;
        if (hovering || isPinnedOpen()) { scheduleClose(); return; }
        doc.body.classList.remove('commentary-topbar-open');
      }, delay);
    };
    zone.addEventListener('pointerenter', open);
    zone.addEventListener('pointerdown', open);
    bar.addEventListener('pointerenter', () => { hovering = true; open(); });
    bar.addEventListener('pointerleave', () => { hovering = false; scheduleClose(); });
    bar.addEventListener('focusin', (event) => {
      // Only keyboard focus opens it; focus left over from the login must not.
      if (event.target?.matches?.(':focus-visible')) open();
    });
    bar.addEventListener('focusout', () => { if (!hovering) scheduleClose(); });
    doc.addEventListener('pointerdown', (event) => {
      if (!isOpen() || bar.contains?.(event.target) || zone === event.target) return;
      hovering = false;
      scheduleClose(0);
    });
    return { open, scheduleClose, isOpen, zone };
  }

  return { createView, createTopbarAutoHide, tallyText };
});
