const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require.resolve('../src/server/serverCore.js'), 'utf8');
const api = {};
vm.runInNewContext(source.slice(source.indexOf('function parseBearerToken('), source.indexOf('function isValidCompanionApiKey(')), api);
const request = (headers = {}, query = {}) => ({ get: name => headers[name], query });

test('HTTP API authentication uses headers and never URL query credentials', () => {
  assert.equal(api.extractCompanionApiKeyFromRequest(request({}, { apiKey: 'url-secret' })), null);
  assert.equal(api.extractCompanionApiKeyFromRequest(request({ authorization: 'Bearer header-secret' }, { apiKey: 'url-secret' })), 'header-secret');
  assert.equal(api.extractCompanionApiKeyFromRequest(request({ 'x-api-key': ' header-key ' })), 'header-key');
});

test('Socket.IO API authentication uses auth/headers instead of the URL query', () => {
  assert.equal(api.extractCompanionApiKeyFromSocket({ handshake: { query: { apiKey: 'url-secret' } } }), null);
  assert.equal(api.extractCompanionApiKeyFromSocket({ handshake: { auth: { apiKey: 'auth-secret' } } }), 'auth-secret');
  assert.equal(api.extractCompanionApiKeyFromSocket({ handshake: { headers: { authorization: 'Bearer header-secret' } } }), 'header-secret');
});

test('Companion command waits have a bounded lifetime even for hostile input', () => {
  const context = { COMPANION_DEFAULT_WAIT_MS: 1500, COMPANION_MAX_WAIT_MS: 10000 };
  const start = source.indexOf('function parseCompanionWaitMs(');
  vm.runInNewContext(source.slice(start, source.indexOf('\nfunction ', start + 1)), context);
  for (const value of [Infinity, NaN, undefined, 'invalid', -100, 0]) assert.equal(context.parseCompanionWaitMs(value), 1500);
  assert.equal(context.parseCompanionWaitMs(1e20), 10000);
  assert.equal(context.parseCompanionWaitMs('250'), 250);
  assert.equal(context.parseCompanionWaitMs(0.1), 100);
});

function storage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return { getItem: key => values.get(key) ?? null, removeItem: key => values.delete(key), values };
}
const legacyKeys = { apiKey: 'old-key', bridgeToken: 'old-token' };
const url = 'https://intercom.local:8443';

test('Bridge migrates old secrets to native storage and removes plaintext only after success', async () => {
  const { createCredentialStore } = await import('../bridge-client/src/credentialStore.js');
  const local = storage({ 'old-key': 'api-secret', 'old-token': 'token-secret' });
  const calls = [];
  const store = createCredentialStore(async (command, args) => {
    calls.push(command);
    if (command === 'load_bridge_credentials') return {};
    assert.equal(local.getItem('old-key'), 'api-secret');
    assert.deepEqual(args, { serverUrl: url, credentials: { apiKey: 'api-secret', bridgeToken: 'token-secret' } });
  }, local, legacyKeys);
  assert.deepEqual(await store.load(url, true), { apiKey: 'api-secret', bridgeToken: 'token-secret' });
  assert.equal(local.getItem('old-key'), null);
  assert.equal(local.getItem('old-token'), null);
  assert.deepEqual(calls, ['load_bridge_credentials', 'save_bridge_credentials']);
  assert.deepEqual(store.get('https://another.local'), { apiKey: '', bridgeToken: '' });
  await store.save(url, store.get(url));
  assert.equal(calls.length, 2, 'unchanged secrets do not repeatedly touch the keychain');
});

test('a failed keychain migration retains the original key for retry without a plaintext fallback write', async () => {
  const { createCredentialStore } = await import('../bridge-client/src/credentialStore.js');
  const local = storage({ 'old-key': 'api-secret' });
  let locked = true;
  const store = createCredentialStore(async command => {
    if (command === 'load_bridge_credentials') return {};
    if (locked) throw new Error('keychain locked');
  }, local, legacyKeys);
  await assert.rejects(store.load(url, true), /keychain locked/);
  assert.equal(local.getItem('old-key'), 'api-secret');
  locked = false;
  assert.equal((await store.load(url, true)).apiKey, 'api-secret');
  assert.equal(local.getItem('old-key'), null);
});

test('native credentials take precedence over old WebView credentials', async () => {
  const { createCredentialStore } = await import('../bridge-client/src/credentialStore.js');
  const local = storage({ 'old-key': 'old-secret', 'old-token': 'old-token' });
  const store = createCredentialStore(async command => command === 'load_bridge_credentials'
    ? { apiKey: 'native-secret', bridgeToken: 'native-token' } : undefined, local, legacyKeys);
  assert.deepEqual(await store.load(url, true), { apiKey: 'native-secret', bridgeToken: 'native-token' });
  assert.equal(local.values.size, 0);
});

test('browser preview keeps credentials in memory without persisting plaintext', async () => {
  const { createCredentialStore } = await import('../bridge-client/src/credentialStore.js');
  const local = storage(); const store = createCredentialStore(null, local, legacyKeys);
  await store.save(url, { apiKey: 'session-secret' });
  assert.equal(store.get(url).apiKey, 'session-secret');
  assert.equal(local.values.size, 0);
});

test('queued keychain writes preserve the last edit even when reverting to the saved value', async () => {
  const { createCredentialStore } = await import('../bridge-client/src/credentialStore.js');
  const written = [];
  const store = createCredentialStore(async (command, args) => {
    if (command === 'load_bridge_credentials') return { apiKey: 'original' };
    await new Promise(resolve => setTimeout(resolve, 5));
    written.push(args.credentials.apiKey);
  }, storage(), legacyKeys);
  await store.load(url);
  const first = store.save(url, { apiKey: 'edited' });
  const last = store.save(url, { apiKey: 'original' });
  await Promise.all([first, last]);
  assert.deepEqual(written, ['edited', 'original']);
  assert.equal(store.get(url).apiKey, 'original');
});

test('changing the TLS choice stops existing native streams before applying new settings', async () => {
  const source = fs.readFileSync(require.resolve('../bridge-client/src/app.js'), 'utf8');
  const start = source.indexOf('allowInsecureTlsInput.addEventListener("change"');
  const apply = source.indexOf('async function applyBridgeTlsChoice(');
  let listener, finishStop; const events = [];
  let notifyStopStarted;
  const stopStarted = new Promise(resolve => { notifyStopStarted = resolve; });
  const ctx = {
    invoke: null,
    allowInsecureTlsInput: { checked: false, addEventListener: (_, fn) => { listener = fn; } },
    credentialServer: () => url,
    localStorage: { setItem() {} },
    managedSessions: new Map([['one', { ready: true }]]),
    managedEventStreamsNeedRestart: false,
    stopManagedEventStream: () => new Promise(resolve => {
      finishStop = () => { events.push('stopped'); resolve(); };
      notifyStopStarted();
    }),
    scheduleBridgeSettingsApply: () => events.push('apply'),
  };
  vm.createContext(ctx);
  vm.runInContext(source.slice(apply, source.indexOf('function getBridgeCredential(', apply)), ctx);
  vm.runInContext(source.slice(start, source.indexOf('window.addEventListener("beforeunload"', start)), ctx);
  const pending = listener();
  await stopStarted;
  assert.deepEqual(events, []);
  finishStop(); await pending;
  assert.deepEqual(events, ['stopped', 'apply']);
  assert.equal(ctx.managedEventStreamsNeedRestart, true);
});

test('Bridge prompts once until settings are submitted again and trusts only a confirmed certificate', async () => {
  const source = fs.readFileSync(require.resolve('../bridge-client/src/app.js'), 'utf8');
  const primary = 'https://203.0.113.12:8443';
  const other = 'https://203.0.113.12:443';
  const certificate = 'aabb';
  const tlsError = 'TLS certificate verification failed: UnknownIssuer';
  let server = primary;
  let probes = 0;
  let reconnects = 0;
  const localStorage = storage();
  localStorage.setItem = (key, value) => localStorage.values.set(key, value);
  const dialog = { open: false, showModal() { this.open = true; }, addEventListener(_, listener) { this.close = listener; } };
  const field = () => ({
    events: {},
    addEventListener(event, callback) { this.events[event] = callback; },
  });
  const ctx = vm.createContext({
    localStorage,
    credentialServer: () => server,
    certificatePromptRevision: 0,
    certificatePromptServer: '',
    pendingCertificate: null,
    certificateDialog: dialog,
    certificateAddress: {},
    certificateFingerprint: {
      replaceChildren(...nodes) { this.textContent = nodes.filter(node => typeof node === 'string').join(''); },
    },
    document: { createElement: tag => ({ tag }) },
    forgetCertificateButton: { addEventListener(_, listener) { this.click = listener; } },
    localTlsChoice: {},
    allowInsecureTlsInput: {},
    serverUrlInput: field(),
    apiKeyInput: field(),
    bridgeNameInput: field(),
    credentialInputServer: primary,
    bridgeSettingsApplyTimer: null,
    saveBridgeSettings() {},
    invoke: async (command, args) => {
      if (command === 'clear_bridge_presence_for_tls_change') return;
      assert.equal(command, 'probe_bridge_certificate');
      assert.deepEqual({ ...args }, { serverUrl: primary });
      probes += 1;
      return { certificate, sha256: '10'.repeat(32) };
    },
    managedSessions: new Map(),
    managedEventStreamsNeedRestart: false,
    stopManagedEventStream: () => {},
    scheduleBridgeSettingsApply: () => { reconnects += 1; },
  });
  vm.runInContext(source.slice(source.indexOf('function trustedCertificateKey('), source.indexOf('function getBridgeCredential(')), ctx);
  const inputs = source.indexOf('[serverUrlInput, apiKeyInput, bridgeNameInput].forEach');
  vm.runInContext(source.slice(inputs, source.indexOf('certificateDialog.addEventListener', inputs)), ctx);
  vm.runInContext(source.slice(source.indexOf('certificateDialog.addEventListener("close"'), source.indexOf('allowInsecureTlsInput.addEventListener("change"')), ctx);

  await ctx.offerBridgeCertificate('Unauthorized', primary, 0);
  assert.equal(probes, 0);
  await ctx.offerBridgeCertificate(tlsError, primary, 0);
  assert.equal(ctx.certificateFingerprint.textContent, Array(32).fill('10').join(':'));
  assert.equal(ctx.bridgeTlsOptions().trustedCertificate, null);

  dialog.open = false;
  dialog.returnValue = 'cancel';
  await dialog.close();
  await ctx.offerBridgeCertificate(tlsError, primary, 0);
  assert.equal(dialog.open, false);
  assert.equal(probes, 1);

  ctx.apiKeyInput.events.input();
  ctx.apiKeyInput.events.blur();
  await ctx.offerBridgeCertificate(tlsError, primary, 0);
  assert.equal(dialog.open, false);
  await ctx.offerBridgeCertificate(tlsError, primary, 2);
  assert.equal(dialog.open, true);

  dialog.open = false;
  dialog.returnValue = 'trust';
  server = other;
  await dialog.close();
  assert.equal(ctx.bridgeTlsOptions(primary).trustedCertificate, null);

  server = primary;
  ctx.serverUrlInput.events.keydown({ key: 'Enter', preventDefault() {} });
  await ctx.offerBridgeCertificate(tlsError, primary, 3);
  dialog.open = false;
  dialog.returnValue = 'trust';
  await dialog.close();
  assert.equal(ctx.bridgeTlsOptions(primary).trustedCertificate, certificate);
  assert.equal(ctx.bridgeTlsOptions(primary).allowInsecureTls, false);
  assert.equal(ctx.bridgeTlsOptions(other).trustedCertificate, null);
  assert.equal(ctx.localTlsChoice.hidden, true);
  assert.equal(ctx.forgetCertificateButton.hidden, false);
  assert.equal(reconnects, 3);

  await ctx.forgetCertificateButton.click();
  assert.equal(ctx.bridgeTlsOptions(primary).trustedCertificate, null);
  assert.equal(ctx.localTlsChoice.hidden, false);
  assert.equal(ctx.forgetCertificateButton.hidden, true);
  await ctx.offerBridgeCertificate(tlsError, primary, 4);
  assert.equal(dialog.open, false);
  assert.equal(probes, 3);
  assert.equal(reconnects, 4);
});

test('restarted native streams use fresh IDs so late events cannot affect the new connection', async () => {
  const source = fs.readFileSync(require.resolve('../bridge-client/src/app.js'), 'utf8');
  const start = source.indexOf('async function startNativeManagedEventStream(');
  const ids = [];
  const context = {
    invoke: async (_, args) => ids.push(args.request.streamId), listen: true,
    ensureNativeBridgeEventListener: async () => true,
    getBridgeCredential: () => 'test-token',
    bridgeTlsOptions: () => ({ allowInsecureTls: false, trustedCertificate: 'aabb' }),
    normalizeServerUrl: value => value,
    serverUrlInput: { value: url },
    managedSessionPath: () => '/api/v1/bridge/sessions/session/events/stream',
    nativeEventStreamSessions: new Map(), nextManagedEventStreamVersion: 0,
  };
  vm.runInNewContext(source.slice(start, source.indexOf('function stopManagedEventStream(', start)), context);
  const session = { sessionId: 'session', port: { id: 'port' }, inputStreamId: 'input' };
  await context.startNativeManagedEventStream(session);
  await context.startNativeManagedEventStream(session);
  assert.equal(ids.length, 2); assert.notEqual(ids[0], ids[1]);
});

test('a changed TLS policy restarts only ready streams without an active native connection', async () => {
  const source = fs.readFileSync(require.resolve('../bridge-client/src/app.js'), 'utf8');
  const start = source.indexOf('async function restartManagedEventStreamsIfNeeded(');
  const restarted = [];
  const ctx = {
    managedEventStreamsNeedRestart: true,
    managedSessions: new Map([
      ['ready', { ready: true, id: 'ready' }],
      ['opening', { ready: false, id: 'opening' }],
      ['active', { ready: true, eventStreamId: 'active-stream', id: 'active' }],
    ]),
    startManagedEventStream: async session => restarted.push(session.id),
  };
  vm.runInNewContext(source.slice(start, source.indexOf('async function startManagedEventStream(', start)), ctx);
  await ctx.restartManagedEventStreamsIfNeeded();
  await ctx.restartManagedEventStreamsIfNeeded();
  assert.deepEqual(restarted, ['ready']);
  assert.equal(ctx.managedEventStreamsNeedRestart, false);
});
