const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = require('./helpers/projectRoot');

const source = fs.readFileSync(path.join(root, 'bridge-client/src/app.js'), 'utf8');
const part = (from, to) => {
  const [start, end] = [source.indexOf(from), source.indexOf(to)];
  assert(start >= 0 && end > start, `${from} … ${to}`);
  return source.slice(start, end);
};

const VIDEO = { producerId: 'cam', kind: 'video', speakerName: 'Comm Cam 1', appData: { type: 'feed', id: 9, mediaKind: 'video' } };
const SOUND = { producerId: 'mic', kind: 'audio', speakerName: 'Comm Cam 1', appData: { type: 'feed', id: 9 } };
const TALK = { producerId: 'talk', kind: 'audio', speakerUserId: 4, appData: { type: 'user', id: 2 } };
const H264 = {
  codecs: [
    { mimeType: 'video/H264', payloadType: 107, clockRate: 90000 },
    { mimeType: 'video/rtx', payloadType: 108, parameters: { apt: 107 } },
  ],
  headerExtensions: [{ uri: 'urn:3gpp:video-orientation', id: 11 }],
  encodings: [{ ssrc: 4242, rtx: { ssrc: 4243 } }],
};

function runtime({ setting, registered = { feedVideo: true }, output = 'ndi:send:2', active = [] } = {}) {
  const calls = [];
  const stored = new Map();
  let now = 1000;
  const port = {
    id: 'user-5', kind: 'user', userId: 5, label: 'Comm cam out',
    input: { deviceId: 'bridge:none', leftChannel: 1, rightChannel: 2 },
    output: { deviceId: output, leftChannel: 1, rightChannel: 2 },
  };
  const key = 'talktome:bridge-feed-video-outputs:https://ttm.local';
  if (setting) stored.set(key, JSON.stringify({ 'user:5': setting }));
  const context = vm.createContext({
    Map, Date: { now: () => now }, console: { warn() {} },
    localStorage: { getItem: name => stored.get(name) ?? null, setItem: (name, value) => stored.set(name, value) },
    credentialServer: () => 'https://ttm.local', FEED_VIDEO_RETRY_MS: 5000,
    feedVideoAuditRunning: false, bridgeQuitting: false, managedBridgeConfig: { bridgeId: 'bridge', ports: [port] },
    managedSessions: new Map(), escapeHtml: value => String(value),
    bridgePortKey: value => `${value.kind}:${value.userId}`,
    bridgePortHasOutput: value => value.kind === 'user', bridgePortSignature: () => 'same',
    renderManagedBridgePorts() {}, recordManagedLifecycle() {},
    getManagedAudioLevel: () => ({}), applyManagedOutputAudioState: async () => {}, applyManagedPortAudioLevel: async () => {},
    codecParametersToFmtp: () => '', startManagedInputPath: async () => true, startManagedVideoPath: async () => {},
    stopManagedVideoPath: async () => {}, startManagedEventStream: async () => true, stopManagedEventStream() {},
    getManagedOutputUnavailableReason: () => '', ensureManagedAlwaysOn: async () => {},
    managedSessionPath: (session, suffix = '') => `/sessions/${session.sessionId}${suffix}`,
    setManagedSessionError: (session, error) => { session.error = String(error.message || error); },
    invoke: async (command, payload) => {
      calls.push({ command, payload });
      const fault = context.faults[command];
      if (fault) throw fault;
      if (command === 'reserve_feed_video') return 50000;
      if (command === 'reserve_bridge_output') return { port: 50002 };
      if (command === 'get_feed_video_status') return context.statuses;
      return null;
    },
    bridgeApi: async (method, url, body) => {
      calls.push({ method, url, body });
      const fault = context.faults[`${method} ${url}`];
      if (fault) throw fault;
      if (url === '/api/v1/bridge/sessions') return { sessionId: 's1', ...registered };
      if (url.endsWith('/active-producers')) return { producers: context.active };
      if (method === 'POST' && url.endsWith('/consumers')) {
        return body.producerId.startsWith('cam')
          ? { id: `consumer-${body.producerId}`, kind: 'video', transport: { ip: '10.0.0.1', port: 41000 }, rtpParameters: H264 }
          : { id: `consumer-${body.producerId}`, kind: 'audio', transport: { ip: '10.0.0.1', port: 41001 },
            rtpParameters: { codecs: [{ mimeType: 'audio/opus', payloadType: 100 }], encodings: [{ ssrc: 77 }] } };
      }
      return {};
    },
    faults: {}, statuses: [], active,
  });
  context.HTMLSelectElement = class {};
  vm.runInContext(part('function bridgePortHasPersistentNetworkOutput(', 'function bridgePortTargetId('), context);
  vm.runInContext(part('function feedVideoStorageKey(', 'async function applyManagedOutputAudioState('), context);
  vm.runInContext(part('function createManagedSession(', 'async function startManagedInputPath('), context);
  vm.runInContext(part('async function startManagedSession(', 'function reconcileManagedAudioEdits('), context);
  vm.runInContext(part('async function handleManagedEvent(', 'function enqueueManagedEvent('), context);
  const settle = async () => { for (let i = 0; i < 60; i += 1) await new Promise(setImmediate); };
  return {
    context, calls, port, stored, key, settle, advance: ms => { now += ms; },
    session: () => context.managedSessions.get('user:5'),
    start: async () => { await context.startManagedSession(port); await settle(); return context.managedSessions.get('user:5'); },
    commands: () => calls.filter(call => call.command).map(call => call.command),
    event: async (session, event, payload) => { await context.handleManagedEvent(session, { event, payload }); await settle(); },
    status: session => context.formatFeedVideoStatus(port, session),
  };
}

test('off is the default: the Bridge asks for no video and works as before', async () => {
  const f = runtime({ active: [SOUND, TALK] });
  const session = await f.start();
  const register = f.calls.find(call => call.url === '/api/v1/bridge/sessions');
  assert.equal('feedVideo' in register.body, false);
  assert(!f.commands().some(command => /feed_video/.test(command)));
  const reserved = f.calls.filter(call => call.command === 'reserve_bridge_output');
  assert.deepEqual(reserved.map(call => call.payload.request.syncGroup), [null, null], 'no sound goes the delayed way');
  assert.equal(session.outputs.size, 2);
  assert.equal(f.status(session), '');
  assert.match(f.context.renderFeedVideoControl(f.port), /<option value="" selected>Off/);
  assert.equal(f.context.renderFeedVideoControl({ ...f.port, kind: 'feed' }), '');
});

test('picture and sound of a feed go to the same source, talk stays apart', async () => {
  const f = runtime({ setting: 'same', active: [VIDEO, SOUND, TALK] });
  const session = await f.start();
  const register = f.calls.find(call => call.url === '/api/v1/bridge/sessions');
  assert.equal(register.body.feedVideo, true);
  const start = f.calls.find(call => call.command === 'start_feed_video_output').payload.request;
  assert.deepEqual({ ...start }, { portId: 'user-5', deviceId: 'ndi:send:2', label: 'Comm cam out' });
  const activate = f.calls.find(call => call.command === 'activate_feed_video').payload.request;
  assert.deepEqual({ ...activate }, {
    portId: 'user-5', streamId: 'user-5:picture:cam', codec: 'video/H264', payloadType: 107, ssrc: 4242,
    rtxPayloadType: 108, rtxSsrc: 4243, orientationId: 11, syncGroup: 'user-5:feed:9',
    handshakeIp: '10.0.0.1', handshakePort: 41000,
  });
  const body = f.calls.find(call => call.url?.endsWith('/consumers') && call.body.producerId === 'cam').body;
  assert.deepEqual({ ...body }, { producerId: 'cam', port: 50000, rtpHandshake: true });
  const order = f.calls.map(call => call.command || call.url);
  assert(order.indexOf('activate_feed_video') < order.indexOf('/sessions/s1/consumers/consumer-cam/resume'));
  // The video never becomes a sound consumer.
  assert.deepEqual([...session.outputs.keys()], ['mic', 'talk']);
  const groups = f.calls.filter(call => call.command === 'reserve_bridge_output').map(call => call.payload.request.syncGroup);
  assert.deepEqual(groups, ['user-5:feed:9', null], 'only the sound of the feed waits for the picture');
  assert.equal(f.status(session), 'Picture: connecting…');
  f.context.statuses = [{ portId: 'user-5', state: 'running', codec: 'VP8', width: 1280, height: 720, fps: 14.9, audioDelayMs: 81.2, error: null }];
  await f.context.auditFeedVideo();
  assert.equal(f.status(session), 'Picture: running · Comm Cam 1 · VP8 1280×720 · 15 fps · NDI · Talktome Bridge 2 · sound waits 81 ms for it');
  f.context.statuses[0].state = 'noPicture';
  await f.context.auditFeedVideo();
  assert.match(f.status(session), /sends no picture/);
});

test('an older server: sound as before and a clear reason', async () => {
  const f = runtime({ setting: 'same', registered: {}, active: [SOUND] });
  const session = await f.start();
  assert(!f.commands().some(command => /feed_video/.test(command)));
  assert.equal(session.outputs.size, 1);
  assert.equal(f.calls.find(call => call.command === 'reserve_bridge_output').payload.request.syncGroup, null);
  assert.match(f.status(session), /server does not send feed video .* Update the server/);
  await f.context.auditFeedVideo();
  assert.equal(f.calls.filter(call => call.url === '/api/v1/bridge/sessions').length, 1, 'no restart in a loop');
  // Even if it sent one, video is never taken as sound.
  await f.event(session, 'new-producer', VIDEO);
  assert.equal(session.outputs.size, 1);
});

test('double announcements, two feeds, and the end of each', async () => {
  const f = runtime({ setting: 'ndi:send:7', output: 'dante:1' });
  const session = await f.start();
  assert.match(f.status(session), /waiting for a feed with video · NDI · Talktome Bridge 7/);
  await f.event(session, 'new-producer', VIDEO);
  await f.event(session, 'new-producer', { ...VIDEO });
  const other = { ...VIDEO, producerId: 'cam2', appData: { ...VIDEO.appData, id: 10 } };
  await f.event(session, 'new-producer', other);
  assert.equal(f.commands().filter(command => command === 'activate_feed_video').length, 1, 'the first one stays');
  await f.event(session, 'producer-closed', { producerId: 'cam' });
  await f.event(session, 'consumer-closed', { producerId: 'cam', consumerId: 'consumer-cam' });
  assert.equal(session.feedVideo.consumer.producerId, 'cam2');
  assert.equal(f.commands().filter(command => command === 'stop_feed_video').length, 1);
  await f.event(session, 'consumer-closed', { consumerId: 'consumer-cam2' });
  assert.equal(session.feedVideo.consumer, null);
  assert.equal(session.outputs.size, 0);
  assert(!f.commands().includes('stop_feed_video_output'), 'the output goes on in black');
  assert(!f.commands().includes('stop_bridge_output'));
});

test('a fault of the picture leaves the session and its sound alone and is tried again', async () => {
  const f = runtime({ setting: 'same', active: [VIDEO, SOUND] });
  f.context.faults.start_feed_video_output = new Error('This output already shows the picture of Camera 2');
  const session = await f.start();
  assert.equal(session.error, null); assert.equal(session.ready, true); assert.equal(session.outputs.size, 1);
  assert.match(f.status(session), /not possible\. This output already shows the picture of Camera 2/);
  delete f.context.faults.start_feed_video_output;
  await f.context.auditFeedVideo(); await f.settle();
  assert(!f.commands().includes('activate_feed_video'), 'not before the pause is over');
  f.advance(6000);
  f.context.faults['POST /sessions/s1/consumers/consumer-cam/resume'] = new Error('handshake timed out');
  await f.context.auditFeedVideo(); await f.settle();
  assert.match(f.status(session), /handshake timed out/);
  assert(f.calls.some(call => call.method === 'DELETE' && call.url === '/sessions/s1/consumers/consumer-cam'));
  assert.equal(session.feedVideo.consumer, null);
  f.context.faults = {}; f.context.statuses = [{ portId: 'user-5', state: 'connecting' }];
  f.advance(6000);
  await f.context.auditFeedVideo(); await f.settle();
  assert.equal(session.feedVideo.consumer.consumerId, 'consumer-cam');
  assert.equal(f.status(session), 'Picture: connecting…');
});

test('the setting: another slot keeps the session, switching on renews it once, off ends the picture', async () => {
  const f = runtime({ active: [VIDEO, SOUND] });
  const session = await f.start();
  const sessions = () => f.calls.filter(call => call.url === '/api/v1/bridge/sessions').length;
  const choose = async value => {
    const control = Object.assign(new f.context.HTMLSelectElement(), {
      value, matches: selector => selector === '[data-feed-video-output]', closest: () => ({ dataset: { managedPortKey: 'user:5' } }),
    });
    // WebView2 sends both events for one choice.
    f.context.handleFeedVideoOutputChange({ target: control, type: 'input' });
    f.context.handleFeedVideoOutputChange({ target: control, type: 'change' });
    await f.settle();
  };
  await choose('same');
  assert.equal(sessions(), 2, 'the server learns it with a new session');
  assert.deepEqual(JSON.parse(f.stored.get(f.key)), { 'user:5': 'same' });
  await choose('ndi:send:4');
  assert.equal(sessions(), 2);
  const devices = f.calls.filter(call => call.command === 'start_feed_video_output').map(call => call.payload.request.deviceId);
  assert.deepEqual(devices, ['ndi:send:2', 'ndi:send:4']);
  assert.equal(f.commands().filter(command => command === 'stop_feed_video_output').length, 1);
  await choose('');
  assert.equal(sessions(), 2); assert.equal(session.outputs.size, 1);
  assert.equal(f.commands().filter(command => command === 'stop_feed_video_output').length, 2);
  assert.equal(f.status(session), ''); assert.deepEqual(JSON.parse(f.stored.get(f.key)), {});
  await choose('omt:send:1');
  assert.equal(sessions(), 2, 'the server sends video already');
});

test('"same source" needs NDI or OMT for the sound, and bad stored values mean off', async () => {
  const f = runtime({ setting: 'same', output: 'dante:1', active: [VIDEO] });
  const session = await f.start();
  assert(!f.commands().includes('start_feed_video_output'));
  assert.match(f.status(session), /does not go to NDI or OMT\. Choose an output/);
  f.stored.set(f.key, '{"user:5":"ndi:send:99"}'); assert.equal(f.context.getFeedVideoSetting(f.port), '');
  f.stored.set(f.key, 'not json'); assert.equal(f.context.getFeedVideoSetting(f.port), '');
});

test('the end of a session frees the slot before the next one begins', async () => {
  const f = runtime({ setting: 'same', active: [VIDEO, SOUND] });
  const session = await f.start();
  f.calls.length = 0;
  await f.context.startManagedSession(f.port, { reuse: true, reason: 'test' });
  await f.settle();
  const order = f.calls.map(call => call.command || `${call.method} ${call.url}`);
  const freed = order.indexOf('stop_feed_video_output');
  assert(order.indexOf('stop_feed_video') < freed && freed >= 0);
  assert(freed < order.indexOf('release_bridge_output_endpoint'));
  assert(freed < order.indexOf('DELETE /sessions/s1'));
  assert(order.indexOf('DELETE /sessions/s1') < order.indexOf('start_feed_video_output'));
  assert.equal(session.feedVideo.consumer.producerId, 'cam');
  await f.context.stopManagedSession(session); await f.settle();
  assert.equal(f.calls.at(-1).command === 'start_feed_video_output', false);
  assert.equal(f.context.managedSessions.size, 0);
});

test('an output that the native side lost comes back', async () => {
  const f = runtime({ setting: 'same', active: [VIDEO] });
  const session = await f.start();
  f.context.statuses = [];
  await f.context.auditFeedVideo(); await f.settle();
  assert.equal(f.commands().filter(command => command === 'start_feed_video_output').length, 2);
  assert.equal(f.commands().filter(command => command === 'activate_feed_video').length, 2);
  assert.equal(session.feedVideo.consumer.producerId, 'cam');
});
