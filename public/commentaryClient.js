/* Browser client: commentary position view (picture, On Air A/B, Cough, comm cam). */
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
    return `${label} muted · ${state.mutedBy === 'intercom' ? 'intercom' : 'cough'}`;
  }

  function createView({ doc = globalThis.document, feedVideo, onIntent = () => {}, onLayoutChange = () => {} } = {}) {
    const stage = doc.getElementById('commentary-stage');
    let config = null;
    let state = null;
    let built = false;
    let area, picture, status, camBox, buttons = {}, pinnedKey = null;
    const moved = []; // camera controls borrowed from the feed banner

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
      camBox = el('div', 'commentary-cam');
      camBox.id = 'commentary-cam';
      picture.append(status);
      // The area takes all free height; the picture is the largest 16:9 box
      // that fits next to the comm cam column, so they never overlap.
      area = el('div', 'commentary-picture-area');
      area.append(picture, camBox);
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
      stage.append(area, row);
    }

    // Moves the feed banner's camera controls into the stage (and back).
    function borrowCameraControls(active) {
      if (active && !moved.length) {
        for (const id of ['feed-video-preview', 'feed-video-status']) {
          const node = doc.getElementById(id);
          if (!node) continue;
          moved.push({ node, parent: node.parentNode, next: node.nextSibling });
          camBox.append(node);
        }
      } else if (!active && moved.length) {
        for (const { node, parent, next } of moved.splice(0)) parent?.insertBefore(node, next);
      }
    }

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
        button.classList.toggle('live', selected && next.live === output);
        button.setAttribute('aria-pressed', String(selected));
      }
      buttons.cough.classList.toggle('active', Boolean(next.cough));
      status.textContent = tallyText(next);
      picture.classList.toggle('live', Boolean(next.live));
      picture.classList.toggle('held', Boolean(next.selected && !next.live));
      stage.dataset.camAudio = next.camAudioLive ? 'live' : 'off';
    }

    function apply(next) {
      const active = Boolean(next?.enabled);
      if (!active) {
        if (!config) return;
        config = null; state = null;
        if (pinnedKey) feedVideo?.unpin(pinnedKey);
        pinnedKey = null;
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
      const key = next.pictureFeedId != null ? `feed-${next.pictureFeedId}` : null;
      if (key !== pinnedKey) {
        if (pinnedKey) feedVideo?.unpin(pinnedKey);
        pinnedKey = key;
        if (key) feedVideo?.pin(key, picture);
      }
      picture.classList.toggle('no-picture', !key);
      camBox.hidden = next.camFeedId == null;
      borrowCameraControls(next.camFeedId != null);
      feedVideo?.setPublishFeed(next.camFeedId ?? null, next.camFeedId != null && next.camVideoAllowed === true);
      setState(next.state);
      onLayoutChange();
    }

    return {
      apply,
      setState,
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
