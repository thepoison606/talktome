const test = require('node:test');
const assert = require('node:assert/strict');
const { createView, createTopbarAutoHide, tallyText } = require('../public/commentaryClient');

// Small fake DOM, in the style of tests/feedVideo.test.js.
function element(tag) {
  const listeners = new Map();
  const node = {
    tagName: tag, children: [], parentNode: null, hidden: false, dataset: {}, attributes: {}, textContent: '', className: '',
    classList: {
      set: new Set(),
      add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); },
      toggle(c, on) { if (on ?? !this.set.has(c)) this.set.add(c); else this.set.delete(c); },
      contains(c) { return this.set.has(c); },
    },
    setAttribute(k, v) { this.attributes[k] = String(v); }, getAttribute(k) { return this.attributes[k]; },
    addEventListener(type, fn) { listeners.set(type, [...(listeners.get(type) || []), fn]); },
    dispatch(type, event = {}) { for (const fn of listeners.get(type) || []) fn({ preventDefault() {}, ...event }); },
    append(...nodes) { for (const n of nodes) { n.parentNode?.children.splice(n.parentNode.children.indexOf(n), 1); n.parentNode = node; node.children.push(n); } },
    prepend(n) { n.parentNode?.children.splice(n.parentNode.children.indexOf(n), 1); n.parentNode = node; node.children.unshift(n); },
    style: {},
    insertBefore(n, next) { node.append(n); },
    querySelector(sel) { return node.children.find(c => c.tagName === sel) || null; },
  };
  return node;
}
function setup() {
  const ids = new Map();
  const body = element('body');
  const stage = element('section'); stage.hidden = true; ids.set('commentary-stage', stage);
  const banner = element('div');
  for (const id of ['feed-video-source', 'feed-video-preview', 'feed-video-status']) { const n = element('x'); n.id = id; banner.append(n); ids.set(id, n); }
  const doc = { body, getElementById: id => ids.get(id) || null, createElement: element };
  const calls = [];
  const feedVideo = {
    pin: (key, container) => calls.push(['pin', key, Boolean(container)]),
    unpin: key => calls.push(['unpin', key]),
    setPublishFeed: (id, allowed) => calls.push(['publish', id, allowed]),
  };
  const intents = [];
  const view = createView({ doc, feedVideo, onIntent: i => intents.push(i) });
  return { view, doc, stage, banner, calls, intents, ids };
}
const state = (extra = {}) => ({ selected: null, live: null, mutedBy: null, cough: false, camAudioLive: false,
  outputs: { a: { label: 'SRF 1', available: true }, b: { label: 'Interpreter', available: false } }, ...extra });
const config = (extra = {}) => ({ enabled: true, pictureFeedId: 4, camFeedId: 5, camVideoAllowed: true, allowLatch: false, state: state(), ...extra });

test('tally text follows the server state', () => {
  assert.equal(tallyText(state()), 'OFF AIR');
  assert.equal(tallyText(state({ selected: 'a', live: 'a' })), 'ON AIR · SRF 1');
  assert.equal(tallyText(state({ selected: 'a', mutedBy: 'cough' })), 'SRF 1 muted · cough');
  assert.equal(tallyText(state({ selected: 'a', mutedBy: 'intercom' })), 'SRF 1 muted · intercom');
  assert.equal(tallyText(state({ selected: 'a', mutedBy: 'connection' })), 'SRF 1 muted · no connection');
});

test('activating pins the picture, borrows the camera controls and publishes the comm cam', () => {
  const { view, doc, stage, banner, calls, ids } = setup();
  view.apply(config());
  assert.equal(stage.hidden, false);
  assert(doc.body.classList.contains('commentary-mode'));
  assert.deepEqual(calls, [['pin', 'feed-4', true], ['publish', 5, true]]);
  assert.notEqual(ids.get('feed-video-preview').parentNode, banner, 'camera preview moved into the stage');
  assert.equal(ids.get('feed-video-source').parentNode, banner, 'camera choice stays out of the picture (it is in the settings)');
  assert.equal(view.allowLatch(), false);

  calls.length = 0;
  view.apply({ enabled: false });
  assert.equal(stage.hidden, true);
  assert(!doc.body.classList.contains('commentary-mode'));
  assert.deepEqual(calls, [['unpin', 'feed-4'], ['publish', null, false]]);
  assert.equal(ids.get('feed-video-preview').parentNode, banner, 'camera preview returned');
  assert.equal(view.isActive(), false);
});

test('buttons send intents and render the server state', () => {
  const { view, stage, intents } = setup();
  view.apply(config());
  const [area, , row] = stage.children;
  const [picture] = area.children;
  const [a, b, cough] = row.children;
  assert.equal(b.hidden, true, 'On Air B is hidden when not configured');
  a.dispatch('click');
  cough.dispatch('pointerdown', { pointerId: 1 });
  cough.dispatch('pointerup');
  cough.dispatch('lostpointercapture');
  assert.deepEqual(intents, [{ type: 'toggle', output: 'a' }, { type: 'cough', active: true }, { type: 'cough', active: false }]);

  view.setState(state({ selected: 'a', live: 'a' }));
  assert(a.classList.contains('live'));
  assert.equal(a.getAttribute('aria-pressed'), 'true');
  view.setState(state({ selected: 'a', mutedBy: 'intercom' }));
  assert(!a.classList.contains('live'));
  assert.equal(picture.children[0].textContent, 'SRF 1 muted · intercom', 'state announced for screen readers');
  assert.equal(a.children[0].textContent, 'SRF 1', 'custom name is the button text');
  assert.equal(a.children.length, 1, 'no small text');
  assert.equal(cough.children.length, 1);
});

test('no comm cam feed: camera controls stay in the feed banner and nothing is published', () => {
  const { view, calls, ids, banner } = setup();
  view.apply(config({ camFeedId: null, pictureFeedId: null }));
  assert.deepEqual(calls, [['publish', null, false]]);
  assert.equal(ids.get('feed-video-source').parentNode, banner);
});

test('top bar opens at the top edge, stays while hovered or pinned and closes after leaving', () => {
  const body = element('body');
  const docListeners = [];
  const doc = { body, createElement: element, addEventListener: (type, fn) => docListeners.push([type, fn]) };
  const bar = element('div'); bar.contains = node => node === bar;
  const timers = [];
  let pinned = false;
  const topbar = createTopbarAutoHide({ doc, bar, isPinnedOpen: () => pinned,
    setTimer: (fn) => { timers.push(fn); return timers.length; }, clearTimer: () => {} });
  const runTimers = () => { const pending = timers.splice(0); pending.forEach(fn => fn()); };
  const open = () => body.classList.contains('commentary-topbar-open');

  topbar.zone.dispatch('pointerenter');
  assert(open(), 'edge opens the bar');
  bar.dispatch('pointerenter');
  bar.dispatch('pointerleave');
  pinned = true;
  runTimers();
  assert(open(), 'settings menu keeps it open');
  pinned = false;
  runTimers();
  assert(!open(), 'closes once nothing holds it');

  topbar.zone.dispatch('pointerdown');
  assert(open(), 'touch: tap on the edge opens');
  docListeners.find(([type]) => type === 'pointerdown')[1]({ target: {} });
  runTimers();
  assert(!open(), 'touch: tap elsewhere closes');
});

test('extra feed is pinned into its own tile above the comm cam', () => {
  const { view, stage, calls } = setup();
  view.apply(config({ extraFeedId: 6 }));
  assert.deepEqual(calls.filter(c => c[0] === 'pin').map(c => c[1]), ['feed-4', 'feed-6']);
  const [area] = stage.children;
  const [, side] = area.children;
  assert.deepEqual(side.children.map(c => c.id), ['commentary-extra', 'commentary-cam']);
  assert(area.classList.contains('has-extra'));
  assert.equal(side.children[0].hidden, false);
  calls.length = 0;
  view.apply(config({ extraFeedId: null }));
  assert.deepEqual(calls.filter(c => c[0] !== 'publish'), [['unpin', 'feed-6']]);
  assert(!area.classList.contains('has-extra'));
});

test('separate window: the picture moves out and comes back when the window closes', () => {
  const { stage, calls } = setup();
  const listeners = {};
  const popupDoc = { head: element('head'), body: element('body'), createElement: element, addEventListener() {} };
  const popup = {
    closed: false, document: popupDoc,
    addEventListener: (type, fn) => { listeners[type] = fn; },
    close() { this.closed = true; listeners.pagehide?.(); },
  };
  let blocked = false;
  const win = { open: () => (blocked ? null : popup), addEventListener() {}, innerWidth: 1280, innerHeight: 800 };
  const body = element('body');
  const doc = { body, defaultView: win, createElement: element,
    getElementById: id => (id === 'commentary-stage' ? stage : null) };
  const modes = [];
  const view = createView({ doc, feedVideo: { pin() {}, unpin() {}, setPublishFeed() {} }, onModeChange: m => modes.push(m) });
  view.apply(config());
  const [area] = stage.children;
  const picture = area.children[0];

  assert.equal(view.setPictureMode('window'), 'window');
  assert.equal(picture.parentNode, popupDoc.body, 'picture is in the separate window');
  assert(area.classList.contains('floating'), 'extra feed and comm cam share the area');
  popup.close();
  assert.equal(view.pictureMode(), 'docked', 'closing the window docks the picture');
  assert.equal(area.children[0], picture);
  assert.deepEqual(modes, ['window', 'docked']);

  blocked = true;
  popup.closed = false;
  assert.equal(view.setPictureMode('window'), 'docked', 'a blocked pop-up keeps the picture docked');
  assert.equal(area.children[0], picture);
  void calls;
});

test('without a microphone no button looks live', () => {
  const { view, stage } = setup();
  view.apply(config({ state: state({ selected: 'a', live: 'a' }) }));
  const [, alert, row] = stage.children, [a] = row.children;
  assert(a.classList.contains('live')); assert.equal(alert.hidden, true);
  view.setMicAvailable(false);
  assert(!a.classList.contains('live')); assert(a.classList.contains('selected')); assert.equal(alert.hidden, false);
  view.setMicAvailable(true);
  assert(a.classList.contains('live')); assert.equal(alert.hidden, true);
});
