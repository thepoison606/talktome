const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeCommentaryConfig, validateCommentaryConfig, createCommentaryState,
  applyCommentaryIntent, computeCommentaryRouting, commentaryStatePayload,
} = require('../src/server/commentaryState');

const A = { type: 'user', id: 7 };
const B = { type: 'conference', id: 3 };
const REGIE = { type: 'conference', id: 1 };
const config = (extra = {}) => normalizeCommentaryConfig({
  enabled: true, pictureFeedId: 1, camFeedId: 2, camAudio: 'a',
  onAirATarget: A, onAirALabel: 'SRF 1', onAirBTarget: B, onAirBLabel: 'Interpreter', ...extra,
});
const run = (cfg, intents) => intents.reduce((s, i) => applyCommentaryIntent(cfg, s, i).state, createCommentaryState());

test('normalizes DB rows and API input to the same config', () => {
  const fromRow = normalizeCommentaryConfig({
    commentary_enabled: 1, commentary_picture_feed_id: 1, commentary_cam_feed_id: 2,
    commentary_cam_audio: 'both', commentary_onair_a_target: JSON.stringify(A), commentary_onair_a_label: '  SRF   1 ',
    commentary_onair_b_target: '', commentary_allow_latch: 0,
  });
  assert.equal(fromRow.enabled, true);
  assert.equal(fromRow.camAudio, 'both');
  assert.deepEqual(fromRow.outputs.a, { target: A, label: 'SRF 1' });
  assert.deepEqual(fromRow.outputs.b, { target: null, label: 'On Air B' });
  assert.equal(fromRow.allowLatch, false);
  assert.equal(normalizeCommentaryConfig({ camAudio: 'nonsense' }).camAudio, 'a');
  assert.equal(normalizeCommentaryConfig({ onAirATarget: { type: 'feed', id: 1 } }).outputs.a.target, null);
});

test('validation requires an On Air A target and video-enabled feeds', () => {
  const feeds = [{ id: 1, name: 'Stadium', videoAllowed: true }, { id: 2, name: 'Cam', videoAllowed: false }];
  const errors = validateCommentaryConfig(config({ onAirATarget: null }), { feeds });
  assert.ok(errors.some(e => /On Air A needs a target/.test(e)));
  assert.ok(errors.some(e => /Cam.*does not allow feed video/.test(e)));
  assert.deepEqual(validateCommentaryConfig(config({ camAudio: 'b', onAirBTarget: null }), { feeds: [{ id: 1, videoAllowed: true }, { id: 2, videoAllowed: true }] }),
    ['Comm cam audio uses On Air B, but On Air B has no target']);
  assert.deepEqual(validateCommentaryConfig(normalizeCommentaryConfig({ enabled: false })), []);
  assert.ok(validateCommentaryConfig(config({ extraFeedId: 1 }), { feeds: [{ id: 1, videoAllowed: true }, { id: 2, videoAllowed: true }] })
    .some(e => /extra feed must differ/.test(e)));
  assert.ok(validateCommentaryConfig(config(), { feeds: [{ id: 1, videoAllowed: true }, { id: 2, videoAllowed: true }], allowedTargets: [A] })
    .some(e => /On Air B target is not available/.test(e)));
});

test('A and B are exclusive toggles', () => {
  const cfg = config();
  let s = run(cfg, [{ type: 'toggle', output: 'a' }]);
  assert.equal(s.selected, 'a');
  s = run(cfg, [{ type: 'toggle', output: 'a' }, { type: 'toggle', output: 'b' }]);
  assert.equal(s.selected, 'b');
  s = run(cfg, [{ type: 'toggle', output: 'b' }, { type: 'toggle', output: 'b' }]);
  assert.equal(s.selected, null);
  s = run(cfg, [{ type: 'select', output: 'a' }, { type: 'select', output: 'a' }]);
  assert.equal(s.selected, 'a', 'explicit select is idempotent');
});

test('an unconfigured output cannot be selected', () => {
  const cfg = config({ onAirBTarget: null });
  const result = applyCommentaryIntent(cfg, createCommentaryState(), { type: 'toggle', output: 'b' });
  assert.equal(result.error, 'output-unavailable');
  assert.equal(result.changed, false);
});

test('routing: on air, cough and intercom', () => {
  const cfg = config();
  const live = run(cfg, [{ type: 'toggle', output: 'a' }]);
  assert.deepEqual(computeCommentaryRouting(cfg, live).talkTargets, [A]);
  assert.equal(computeCommentaryRouting(cfg, live).live, 'a');

  const cough = run(cfg, [{ type: 'toggle', output: 'a' }, { type: 'cough', active: true }]);
  const coughRouting = computeCommentaryRouting(cfg, cough);
  assert.deepEqual(coughRouting.talkTargets, []);
  assert.equal(coughRouting.mutedBy, 'cough');
  assert.equal(coughRouting.selected, 'a', 'cough keeps the selection');

  const talk = run(cfg, [{ type: 'toggle', output: 'a' }, { type: 'intercom', targets: [REGIE] }]);
  const talkRouting = computeCommentaryRouting(cfg, talk);
  assert.deepEqual(talkRouting.talkTargets, [REGIE]);
  assert.equal(talkRouting.mutedBy, 'intercom');

  const released = run(cfg, [{ type: 'toggle', output: 'a' }, { type: 'intercom', targets: [REGIE] }, { type: 'intercom', targets: [] }]);
  assert.deepEqual(computeCommentaryRouting(cfg, released).talkTargets, [A], 'On Air resumes on release');

  const coughAndTalk = run(cfg, [{ type: 'cough', active: true }, { type: 'intercom', targets: [REGIE] }]);
  assert.deepEqual(computeCommentaryRouting(cfg, coughAndTalk).talkTargets, [REGIE], 'cough does not mute intercom');

  assert.deepEqual(computeCommentaryRouting(cfg, createCommentaryState()).talkTargets, []);
});

test('comm cam audio follows the configured output', () => {
  const onA = cfg => computeCommentaryRouting(cfg, run(cfg, [{ type: 'toggle', output: 'a' }])).camAudioLive;
  const onB = cfg => computeCommentaryRouting(cfg, run(cfg, [{ type: 'toggle', output: 'b' }])).camAudioLive;
  assert.deepEqual([onA(config({ camAudio: 'a' })), onB(config({ camAudio: 'a' }))], [true, false]);
  assert.deepEqual([onA(config({ camAudio: 'b' })), onB(config({ camAudio: 'b' }))], [false, true]);
  assert.deepEqual([onA(config({ camAudio: 'both' })), onB(config({ camAudio: 'both' }))], [true, true]);
  assert.equal(onA(config({ camFeedId: null })), false, 'no comm cam feed, no comm cam audio');
  const mic = config({ camAudio: 'mic' });
  const micLive = intents => computeCommentaryRouting(mic, run(mic, intents)).camAudioLive;
  assert.equal(micLive([]), true, 'permanent mic is live while off air');
  assert.equal(micLive([{ type: 'intercom', targets: [REGIE] }]), true, 'and during intercom talk');
  assert.equal(micLive([{ type: 'toggle', output: 'b' }]), true, 'and with any On Air output');
  assert.equal(micLive([{ type: 'cough', active: true }]), false, 'cough mutes it');
  assert.deepEqual(validateCommentaryConfig(config({ camAudio: 'mic', onAirBTarget: null }),
    { feeds: [{ id: 1, videoAllowed: true }, { id: 2, videoAllowed: true }] }), [], 'permanent mic needs no On Air B');
  const cfg = config({ camAudio: 'both' });
  const muted = run(cfg, [{ type: 'toggle', output: 'a' }, { type: 'cough', active: true }]);
  assert.equal(computeCommentaryRouting(cfg, muted).camAudioLive, false, 'cough mutes comm cam audio');
});

test('state payload carries labels and availability, not targets', () => {
  const cfg = config({ onAirBTarget: null });
  const payload = commentaryStatePayload(cfg, run(cfg, [{ type: 'toggle', output: 'a' }]));
  assert.deepEqual(payload.outputs, { a: { label: 'SRF 1', available: true }, b: { label: 'Interpreter', available: false } });
  assert.equal(payload.live, 'a');
  assert.equal(payload.camAudioLive, true);
});

test('intercom accepts guest targets and removes duplicates', () => {
  const cfg = config();
  const guest = { type: 'guest', id: 'abc-123' };
  const s = run(cfg, [{ type: 'toggle', output: 'a' }, { type: 'intercom', targets: [guest, guest, REGIE, null] }]);
  assert.deepEqual(computeCommentaryRouting(cfg, s).talkTargets, [guest, REGIE]);
});

test('the comm cam feed must be free: no own picture, no Bridge endpoint, no other commentator', () => {
  const feeds = [{ id: 1, videoAllowed: true }, { id: 2, videoAllowed: true, isBridge: true }, { id: 3, videoAllowed: true }];
  const errors = (extra, options) => validateCommentaryConfig(config(extra), { feeds, ...options });
  assert.deepEqual(errors({ camFeedId: 3 }), []);
  assert.match(errors({ camFeedId: 1 }).join(), /must differ from the picture feed/);
  assert.match(errors({ camFeedId: 3, extraFeedId: 3 }).join(), /must differ from the picture feed and the extra feed/);
  assert.match(errors({ camFeedId: 2 }).join(), /Bridge endpoint/);
  assert.match(errors({ camFeedId: 3 }, { camFeedsInUse: new Map([[3, 'Comm 2']]) }).join(), /already used by Comm 2/);
});
