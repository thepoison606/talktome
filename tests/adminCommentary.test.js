const test = require('node:test');
const assert = require('node:assert/strict');
const { savedConfig, targetOptions, render, read, catalogPatch } = require('../public/adminCommentary');

const users = [
  { id: 1, name: 'admin', is_superadmin: 1 }, { id: 2, name: 'Comm Pos 1' },
  { id: 3, name: 'SRF 1 Uplink' }, { id: 4, name: 'Guest', is_guest_profile: 1 },
];
const conferences = [{ id: 7, name: 'Interpreter Booth' }];
const feeds = [{ id: 10, name: 'Stadium <Clean>', allowFeedVideo: true }, { id: 11, name: 'Comm Cam 1', allowFeedVideo: true }, { id: 12, name: 'Audio only', allowFeedVideo: false }];

// Minimal form stub: maps "#id" selectors to values.
const form = values => ({ querySelector: selector => {
  const key = selector.replace(/^#/, '');
  return key in values ? values[key] : null;
} });

test('On Air targets are all users and conferences except the user itself, superadmins and the guest profile', () => {
  assert.deepEqual(targetOptions(2, { users, conferences }).map(o => o.value), ['conference:7', 'user:3']);
});

test('saved config is read from the user row', () => {
  const config = savedConfig({ commentary_enabled: 1, commentary_cam_audio: 'both', commentary_onair_a_target: '{"type":"user","id":3}', commentary_allow_latch: 0 });
  assert.equal(config.enabled, true);
  assert.equal(config.camAudio, 'both');
  assert.equal(config.onAirATarget, 'user:3');
  assert.equal(config.onAirBTarget, null);
  assert.equal(savedConfig({ commentary_cam_audio: 'x' }).camAudio, 'a');
  assert.equal(savedConfig({ commentary_cam_audio: 'mic' }).camAudio, 'mic');
});

test('render escapes names, lists only video feeds and locks the switch for bridge users', () => {
  const html = render({ id: 2, commentary_enabled: 0 }, { users, conferences, feeds });
  assert.match(html, /Stadium &lt;Clean&gt;/);
  assert.doesNotMatch(html, /Audio only/);
  assert.match(html, /id="commentary-feed-gaps-2" role="status" hidden/);
  const gaps = render({ id: 2, commentary_enabled: 1, commentaryFeedGaps: [{ feed: 'Clean', production: 'Cup <1>' }] }, { users, feeds });
  assert.match(gaps, /No picture in production &quot;Cup &lt;1&gt;&quot;: add the feed &quot;Clean&quot; to it\./);
  assert.match(html, /id="commentary-options-2" hidden/);
  assert.match(render({ id: 2, bridge_enabled: 1 }, { users }), /id="commentary-enabled-2" role="switch"  disabled/);
  assert.match(render({ id: 2, commentary_enabled: 1, commentary_onair_a_target: '{"type":"user","id":99}' }, { users }),
    /value="user:99" selected>Unavailable target/);
});

test('read builds the API payload and validates On Air targets', () => {
  const values = {
    'commentary-enabled-2': { checked: true }, 'commentary-picture-feed-2': { value: '10' }, 'commentary-cam-enabled-2': { checked: true }, 'commentary-cam-feed-2': { value: '11' },
    'commentary-cam-audio-2': { value: 'a' }, 'commentary-onair-a-target-2': { value: 'user:3' }, 'commentary-onair-a-label-2': { value: ' SRF 1 ' },
    'commentary-onair-b-target-2': { value: '' }, 'commentary-onair-b-label-2': { value: '' }, 'commentary-allow-latch-2': { checked: false },
  };
  const payload = read(form(values), 2);
  assert.deepEqual(payload, { enabled: true, pictureFeedId: 10, extraFeedId: null, camFeedId: 11, camAudio: 'a', onAirATarget: { type: 'user', id: 3 },
    onAirALabel: 'SRF 1', onAirBTarget: null, onAirBLabel: '', allowLatch: false });
  assert.equal(catalogPatch(payload).commentary_onair_a_target, '{"type":"user","id":3}');
  assert.throws(() => read(form({ ...values, 'commentary-onair-a-target-2': { value: '' } }), 2), /On Air A/);
  assert.throws(() => read(form({ ...values, 'commentary-cam-audio-2': { value: 'both' } }), 2), /On Air B/);
  assert.equal(read(form({ ...values, 'commentary-cam-enabled-2': { checked: false } }), 2).camFeedId, null, 'comm cam off sends no feed');
  assert.throws(() => read(form({ ...values, 'commentary-cam-feed-2': { value: '' } }), 2), /comm cam feed/);
  assert.equal(read(form({ ...values, 'commentary-enabled-2': { checked: false }, 'commentary-onair-a-target-2': { value: '' } }), 2).enabled, false,
    'turning it off needs no targets');
});

test('a feed can only be chosen once, and an old double choice is explained', () => {
  const { syncFeedChoices } = require('../public/adminCommentary');
  const select = value => ({ value, options: ['', '1', '2', '3'].map(id => ({ value: id, textContent: id ? `Feed ${id}` : 'None', dataset: {}, disabled: false })) });
  const fields = { 'picture-feed': select('1'), 'extra-feed': select('2'), 'cam-feed': select('2'), 'cam-enabled': { checked: true }, 'feed-conflict': { hidden: true, textContent: '' } };
  const form = { querySelector: query => fields[query.replace('#commentary-', '').replace('-7', '')] };
  assert.match(syncFeedChoices(form, 7), /"Feed 2" is chosen as extra feed and as comm cam feed/);
  assert.equal(fields['feed-conflict'].hidden, false);
  fields['cam-feed'].value = '3';
  assert.equal(syncFeedChoices(form, 7), '');
  assert.equal(fields['feed-conflict'].hidden, true);
  const taken = fields['extra-feed'].options[3];
  assert.deepEqual([taken.disabled, taken.textContent], [true, 'Feed 3 (comm cam feed)']);
  fields['cam-enabled'].checked = false; syncFeedChoices(form, 7);
  assert.deepEqual([taken.disabled, taken.textContent], [false, 'Feed 3'], 'free again when the comm cam is off');
});
