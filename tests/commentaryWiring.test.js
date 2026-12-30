const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = require('./helpers/projectRoot');

const server = fs.readFileSync(path.join(root, 'src/server/serverCore.js'), 'utf8');
const client = fs.readFileSync(path.join(root, 'public/client.js'), 'utf8');
const between = (source, start, end) => {
  const from = source.indexOf(start);
  assert.notEqual(from, -1, `missing ${start}`);
  return source.slice(from, source.indexOf(end, from + start.length));
};

test('server: browser talk updates of a commentary position count as intercom talk', () => {
  for (const event of ['ptt-state', 'talk-targets-updated']) {
    const handler = between(server, `socket.on("${event}"`, 'socket.on(');
    const commentary = handler.indexOf('if (isCommentaryPeer(peer))');
    assert.notEqual(commentary, -1, event);
    assert.match(handler, /handleCommentaryIntent\(peer, \{ type: "intercom"|type: "intercom",/);
    assert(commentary < handler.indexOf('peer.activeTalkTargets'), `${event} must not set talk targets for commentary positions`);
  }
});

test('server: client pause/resume cannot override On Air routing', () => {
  for (const event of ['pause-producer', 'resume-producer']) {
    const handler = between(server, `socket.on("${event}"`, 'try {');
    assert.match(handler, /isCommentaryPeer\(peer\)[\s\S]*queueCommentaryRouting\(peer, "commentary-enforce"\)[\s\S]*return;/, event);
  }
});

test('server: comm cam audio starts paused unless its On Air output is live', () => {
  const produce = between(server, 'socket.on(\n      "produce"', 'producer.appData = appData;');
  assert.match(produce, /paused: isCommentaryCam && kind === "audio"\s*&& !computeCommentaryRouting\(/);
  assert.match(produce, /ownedFeedIdForPeer\(peer\)/);
  assert.match(produce, /The comm cam feed is already connected as a feed login/);
});

test('server: registration hands the commentary config to the client', () => {
  assert.match(between(server, 'socket.on("register-user"', 'socket.on("set-active-production"'), /commentary: buildCommentaryClientConfig\(peer\)/);
});

test('client: a commentary position keeps its talk stream running and cannot latch or voice trigger', () => {
  assert.match(between(client, 'async function pauseTalkProducer(', 'async function resumeTalkProducer('), /if \(commentaryActive\(\)\) return;/);
  for (const fn of ['function activateTalkLock(', 'function toggleTalkLock(', 'function showSlideToLockHint(']) {
    assert.match(between(client, fn, '\n  }\n'), /if \(commentaryLatchBlocked\(\)\) return;/, fn);
  }
  assert.match(between(client, 'async function startVoiceTriggerMonitoring(', 'stopVoiceTriggerMonitoring();'), /commentaryActive\(\)/);
  assert.match(client, /applyCommentaryConfig\(reg\.commentary\)/);
  assert.match(client, /applyCommentaryConfig\(registration\.commentary\)/);
});

test('client: a held cough key is released when the window loses the focus', () => {
  assert.match(client, /window\.addEventListener\('blur', \(\) => setCommentaryCoughKey\(null\)\)/);
  const keyup = between(client, "window.addEventListener('keyup', e => {", 'setHotkeyAssignmentActiveState(assignment, false)');
  assert(keyup.indexOf("assignment.kind === 'commentary'") < keyup.indexOf('!pressedHotkeyBindings.has(bindingId)'),
    'a key forgotten by a list rebuild still releases cough');
});

test('client: On Air comes back after a short connection loss', () => {
  assert.match(client, /console\.log\("Disconnected from server:", reason\);\s*noteCommentaryDisconnect\(\);/);
  assert.match(client, /applyCommentaryConfig\(registration\.commentary\);\s*resumeCommentaryOnAir\(\);/);
});

test('server: deleting users, conferences and feeds refreshes running commentary positions', () => {
  for (const call of ['deleteUser', 'deleteFeed', 'deleteConference']) {
    assert.match(server, new RegExp(`${call}\\(req\\.params\\.id\\);\\s*refreshAllCommentary\\(`), call);
  }
});

test('client: nothing switches off the microphone of a commentary position', () => {
  assert.match(between(client, 'function stopInputMonitor()', 'cleanupMicTrack();'), /if \(!commentaryMic\.keepsOpen\(\)\) \{\s*if \(micTrack\) micTrack\.enabled = false;/);
  assert.equal(client.split('commentaryMic.check();').length - 1, 2, 'another device or audio profile restarts it at once');
  assert.match(client, /setInterval\(checkCommentaryMic, 1000\)/);
});
