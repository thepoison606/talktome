import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionConflictError, TlsUntrustedError } from '../auth/errors';
import { HTTP_REQUEST_TIMEOUT_MS } from '../auth/http';
import type { MediaEngine } from '../media/engine';
import type { OperatorIdentity, Production } from '../protocol';
import { PANEL_AUDIO_DEFAULTS } from '../protocol/remotePanel';
import { hydrateTlsPins, rememberTlsPin } from '../servers/tlsTrust';
import { SignalingConnectCancelledError } from '../signaling/client';
import { SessionController } from './sessionController';
import { initialState, useSessionStore } from './state';
import { loginSessionForProfile, saveLoginSessionForProfile, savePasswordForProfile } from './remembered';

const mocks = vi.hoisted(() => ({ registration: {} as Record<string, unknown>, entered: vi.fn(), connect: vi.fn<() => Promise<string>>(), order: [] as string[], probe: vi.fn(), isSystemTrusted: vi.fn(), setPins: vi.fn(), secrets: new Map<string, string>() }));
vi.mock('react-native', () => ({ AppState: { currentState: 'active' }, Platform: { OS: 'android' } }));
vi.mock('expo-modules-core', () => ({ requireNativeModule: (name: string) => {
  if (name === 'TalkToMeCertTrust') return { probe: mocks.probe, isSystemTrusted: mocks.isSystemTrusted, setPins: mocks.setPins };
  throw new Error('No device');
} }));
vi.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mocks.secrets.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => { mocks.secrets.set(key, value); },
  deleteItemAsync: async (key: string) => { mocks.secrets.delete(key); },
}));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: vi.fn(async () => null), setItem: vi.fn(async () => {}) } }));
vi.mock('../audio/session', () => ({ audioSessionAvailable: () => false, playConnectionCue: vi.fn() }));
vi.mock('../ble/native', () => ({ startBleNative: vi.fn() }));
vi.mock('./backgroundCoordinator', () => ({ BackgroundCoordinator: class {
  syncPresence() {}
  resetBleAccessorySession() {}
  async teardownAudioSession() {}
} }));
vi.mock('./mediaCoordinator', () => ({ MediaCoordinator: class {
  constructor(private c: SessionController) {}
  async enterOperator(production: Production | null) {
    mocks.entered(production); useSessionStore.setState({ operatorReady: true, productionId: production?.id ?? null });
    await this.c.remotePanel.operatorReady();
  }
  async rebuildMediaAfterReconnect() { mocks.order.push('rebuild'); await this.c.remotePanel.operatorReady(); }
  async applyTargetAudioStates() {}
  async applyStoppedFeedKeys() {}
  async setOperatorAudio() { mocks.order.push('restore-audio'); }
  syncFeedDucking() {}
} }));
vi.mock('../signaling/client', async importOriginal => ({ ...await importOriginal<object>(), SignalingClient: class {
  handlers = {}; socketId = 'new-socket'; connected = true;
  disconnect() {}
  async connect() { return mocks.connect(); }
  async register() { return mocks.registration; }
  reportConnectionDiagnostic = vi.fn(() => true);
  reportDeviceStatus() {}
  async setActiveProduction(id: number | null) { mocks.order.push(`announce:${id}`); return id ?? 1; }
  emitPanelReport() {}
  emitTargetAudioSnapshot() {}
  async saveUserAudioSettings() { return { ok: true }; }
} }));

const controllers: SessionController[] = [];
beforeEach(async () => {
  mocks.secrets.clear();
  await hydrateTlsPins();
  mocks.entered.mockClear(); mocks.order = [];
  mocks.connect.mockReset().mockResolvedValue('new-socket');
  mocks.probe.mockReset(); mocks.isSystemTrusted.mockReset().mockResolvedValue(false); mocks.setPins.mockClear();
  useSessionStore.setState({ ...initialState, serverAddress: 'https://example.test', activeProfileId: 'profile', productionId: 7, productionName: 'Studio', productions: [{ id: 7, name: 'Studio' }, { id: 8, name: 'Field' }] });
  mocks.registration = { ok: true, productionId: 8, productions: [{ id: 7, name: 'Studio' }, { id: 8, name: 'Field' }], panelSettings: { revision: 2, storage: { 'activeProduction:1': '8' } }, userAudioSettings: PANEL_AUDIO_DEFAULTS };
});
afterEach(() => { controllers.splice(0).forEach(c => {
  c.remotePanel.reset();
  (c as unknown as { clientStatusReporter: { stop(): void } | null }).clientStatusReporter?.stop();
}); });
const identity: OperatorIdentity = { kind: 'user', id: 1, name: 'Me', productions: [{ id: 7, name: 'Studio' }, { id: 8, name: 'Field' }] };
function fixture({ serverDefaults = false } = {}) {
  const c = new SessionController(); controllers.push(c);
  vi.spyOn(c, 'persistCurrentProfile').mockResolvedValue();
  const internal = c as unknown as { finishIdentity(identity: OperatorIdentity, force: boolean): Promise<boolean>; refreshServerClientDefaults(): Promise<void>; handleReconnect(): Promise<void> };
  if (!serverDefaults) vi.spyOn(internal, 'refreshServerClientDefaults').mockResolvedValue();
  return { c, internal };
}

describe('panel registration in the native session', () => {
  it('removes only the saved exception for a system-trusted host before using an existing profile', async () => {
    const { c } = fixture();
    const profile = {
      id: 'renewed', serverAddress: 'https://renewed.test:8443', username: 'Guest', rememberPassword: false,
      guest: { guestId: 'g-1', guestProfileUserId: 1, name: 'Guest' },
    };
    const otherPin = { hostname: 'other.test', sha256: '22'.repeat(32) };
    await rememberTlsPin(otherPin);
    await rememberTlsPin({ hostname: 'renewed.test', sha256: '11'.repeat(32) });
    useSessionStore.setState({ profiles: [profile] });
    mocks.isSystemTrusted.mockResolvedValue(true);
    const fetchImpl = vi.fn<typeof fetch>(async url => {
      if (String(url).endsWith('/api/v1/health')) return new Response(JSON.stringify({ ok: true }));
      return new Response(null, { status: 401 });
    });
    vi.stubGlobal('fetch', fetchImpl);
    try {
      await c.connectProfile(profile.id);
      expect(mocks.isSystemTrusted).toHaveBeenCalledWith(profile.serverAddress);
      expect(fetchImpl).toHaveBeenCalledTimes(2);
      expect(mocks.setPins).toHaveBeenLastCalledWith([otherPin]);
      expect(mocks.setPins.mock.invocationCallOrder.at(-1)).toBeLessThan(fetchImpl.mock.invocationCallOrder[0]!);
      expect(await hydrateTlsPins()).toEqual([otherPin]);
      expect(useSessionStore.getState().pendingCertificate).toBeNull();
    } finally { vi.unstubAllGlobals(); }
  });

  it('keeps the previous exception when a changed certificate fails system trust', async () => {
    const { c } = fixture();
    const login = { serverAddress: 'https://local.test', displayName: 'Guest' };
    const pin = { hostname: 'local.test', sha256: '11'.repeat(32) };
    await rememberTlsPin(pin);
    mocks.setPins.mockClear();
    mocks.probe.mockResolvedValue({ hostname: pin.hostname, sha256: '22'.repeat(32) });
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(new Error('TLS certificate is not trusted'));
    vi.stubGlobal('fetch', fetchImpl);
    try {
      await expect(c.loginGuest(login)).rejects.toBeInstanceOf(TlsUntrustedError);
      expect(useSessionStore.getState().pendingCertificate?.sha256).toBe('22'.repeat(32));
      expect(mocks.setPins).not.toHaveBeenCalled();
      expect(fetchImpl).toHaveBeenCalledTimes(1);
      expect(await hydrateTlsPins()).toEqual([pin]);
    } finally { vi.unstubAllGlobals(); }
  });

  it('offers the fingerprint after a TLS failure and pins it only after consent', async () => {
    const { c } = fixture();
    const login = { serverAddress: 'https://192.168.1.5:8443', username: 'Me', password: 'test', rememberPassword: false };
    const probe = { hostname: '192.168.1.5', sha256: '12'.repeat(32) };
    mocks.probe.mockResolvedValue(probe);
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(new Error('TLS certificate is not trusted'));
    vi.stubGlobal('fetch', fetchImpl);
    try {
      await expect(c.login(login)).rejects.toBeInstanceOf(TlsUntrustedError);
      expect(mocks.probe).toHaveBeenCalledWith(login.serverAddress);
      expect(useSessionStore.getState().pendingCertificate).toEqual({ ...probe, serverAddress: login.serverAddress });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
      expect(mocks.setPins).not.toHaveBeenCalled();
      const retry = vi.spyOn(c, 'login').mockResolvedValue();
      await c.acceptCertificateAndRetry();
      expect(mocks.setPins).toHaveBeenCalledWith(expect.arrayContaining([probe]));
      expect(retry).toHaveBeenCalledWith(login);
    } finally { vi.unstubAllGlobals(); }
  });

  it('offers the fingerprint for a login link even if login options refresh during the TLS check', async () => {
    const { c } = fixture();
    const login = { serverAddress: 'https://203.0.113.12:8443', token: 'test-login-link' };
    const probe = { hostname: '203.0.113.12', sha256: '12'.repeat(32) };
    mocks.probe.mockResolvedValue(probe);
    let rejectHealth!: (error: Error) => void;
    const health = new Promise<Response>((_, reject) => { rejectHealth = reject; });
    const fetchImpl = vi.fn<typeof fetch>(async url => {
      if (String(url).endsWith('/api/v1/health')) return health;
      return Response.json({ guestLogin: { enabled: false, label: 'Guest' }, sso: { enabled: false } });
    });
    vi.stubGlobal('fetch', fetchImpl);
    try {
      const signingIn = c.loginWithToken(login);
      await c.refreshLoginOptions(login.serverAddress);
      rejectHealth(new Error('fetch failed: UnexpectedException: A TLS error caused the secure connection to fail. (at ExpoModulesCore/Promise.swift:56)'));

      await expect(signingIn).rejects.toBeInstanceOf(TlsUntrustedError);
      expect(useSessionStore.getState().pendingCertificate).toEqual({ ...probe, serverAddress: login.serverAddress });
      expect(mocks.setPins).not.toHaveBeenCalled();
      expect(fetchImpl.mock.calls.map(([url]) => url)).toEqual([
        `${login.serverAddress}/api/v1/health`,
        `${login.serverAddress}/login/options`,
      ]);
      expect(fetchImpl.mock.calls[1]?.[1]?.credentials).toBe('omit');
    } finally { vi.unstubAllGlobals(); }
  });

  it.each([
    'fetch failed: UnexpectedException: A TLS error caused the secure connection to fail. (at ExpoModulesCore/Promise.swift:56)',
    'Network request failed',
    'fetch failed: UnexpectedException: java.security.cert.CertificateExpiredException',
  ])('shows a renewal message on the profile screen for %s', async (message) => {
    const { c } = fixture();
    const profile = {
      id: 'expired', serverAddress: 'https://expired.test', username: 'Guest', rememberPassword: false,
      guest: { guestId: 'g-1', guestProfileUserId: 1, name: 'Guest' },
    };
    useSessionStore.setState({ profiles: [profile] });
    mocks.probe.mockResolvedValue({ hostname: 'expired.test', sha256: 'ab'.repeat(32), expired: 'true' });
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(new Error(message));
    vi.stubGlobal('fetch', fetchImpl);
    try {
      await c.connectProfile(profile.id);
      expect(useSessionStore.getState()).toMatchObject({
        addingProfile: false,
        status: 'idle',
        error: 'The server’s HTTPS certificate has expired. Ask the server administrator to renew it.',
        pendingCertificate: null,
      });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
      expect(mocks.setPins).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });

  it('refuses a fingerprint from a different host or a previous server address', async () => {
    const { c } = fixture();
    const serverAddress = 'https://192.168.1.6:8443';
    const login = { serverAddress, username: 'Me', password: 'test', rememberPassword: false };
    mocks.probe.mockResolvedValue({ hostname: 'other.test', sha256: '34'.repeat(32) });
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(new Error('TLS certificate is not trusted')));
    try {
      await expect(c.login(login)).rejects.toBeInstanceOf(TlsUntrustedError);
      expect(useSessionStore.getState().pendingCertificate).toBeNull();
      mocks.probe.mockResolvedValue({ hostname: '192.168.1.6', sha256: '34'.repeat(32) });
      await expect(c.login(login)).rejects.toBeInstanceOf(TlsUntrustedError);
      useSessionStore.setState({ serverAddress: 'https://192.168.1.6:4443' });
      await expect(c.acceptCertificateAndRetry()).rejects.toThrow('The server address changed');
      expect(mocks.setPins).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });

  it('retries the original guest login after trusting a certificate', async () => {
    const { c } = fixture();
    const login = { serverAddress: 'https://192.168.1.7', displayName: 'Guest', force: true };
    mocks.probe.mockResolvedValue({ hostname: '192.168.1.7', sha256: '56'.repeat(32) });
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(new Error('TLS certificate is not trusted')));
    try {
      await expect(c.loginGuest(login)).rejects.toBeInstanceOf(TlsUntrustedError);
      const retry = vi.spyOn(c, 'loginGuest').mockResolvedValue();
      await c.acceptCertificateAndRetry();
      expect(retry).toHaveBeenCalledWith(login);
    } finally { vi.unstubAllGlobals(); }
  });

  it('cancels an unreachable profile immediately and ignores its late reply after a new attempt', async () => {
    vi.useFakeTimers();
    let reply!: (response: Response) => void;
    const fetchImpl = vi.fn<typeof fetch>(() => new Promise(resolve => { reply = resolve; }));
    vi.stubGlobal('fetch', fetchImpl);
    const { c } = fixture();
    const profile = {
      id: 'offline', serverAddress: 'https://192.168.1.250', username: 'Guest', rememberPassword: false,
      guest: { guestId: 'g-1', guestProfileUserId: 1, name: 'Guest' },
    };
    useSessionStore.setState({ profiles: [profile] });
    try {
      const first = c.connectProfile(profile.id);
      await vi.advanceTimersByTimeAsync(1);
      c.cancelProfileConnection();
      expect(useSessionStore.getState()).toMatchObject({ status: 'idle', error: null, identity: null });
      expect(fetchImpl.mock.calls[0]![1]!.signal!.aborted).toBe(true);
      const lateReply = reply;
      const second = c.connectProfile(profile.id);
      await vi.advanceTimersByTimeAsync(1);
      await first;
      lateReply(new Response(JSON.stringify({ ok: true })));
      await vi.advanceTimersByTimeAsync(1);
      expect(useSessionStore.getState()).toMatchObject({ status: 'connecting', error: null, identity: null });
      expect(fetchImpl).toHaveBeenCalledTimes(2);
      expect(mocks.connect).not.toHaveBeenCalled();
      c.cancelProfileConnection();
      await second;
      expect(useSessionStore.getState().status).toBe('idle');
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it('returns an unreachable IP to Profiles after the HTTP deadline without attempting login', async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn<typeof fetch>(() => new Promise(() => {}));
    vi.stubGlobal('fetch', fetchImpl);
    const { c } = fixture();
    const profile = {
      id: 'offline', serverAddress: 'https://192.168.1.250', username: 'Guest', rememberPassword: false,
      guest: { guestId: 'g-1', guestProfileUserId: 1, name: 'Guest' },
    };
    useSessionStore.setState({ profiles: [profile] });
    try {
      const connecting = c.connectProfile(profile.id);
      await vi.advanceTimersByTimeAsync(1);
      expect(useSessionStore.getState().status).toBe('connecting');
      await vi.advanceTimersByTimeAsync(HTTP_REQUEST_TIMEOUT_MS);
      await connecting;
      expect(useSessionStore.getState()).toMatchObject({
        status: 'idle', identity: null, operatorReady: false, addingProfile: false, profiles: [profile],
        error: expect.stringContaining('did not respond in time'),
      });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
      expect(String(fetchImpl.mock.calls[0]![0])).toContain('/api/v1/health');
      expect(mocks.connect).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it('clears a partial identity after profile startup fails so navigation can leave the spinner', async () => {
    const { c } = fixture();
    const profile = {
      id: 'partial', serverAddress: 'https://example.test', username: 'Guest', rememberPassword: false,
      guest: { guestId: 'g-1', guestProfileUserId: 1, name: 'Guest' },
    };
    useSessionStore.setState({ profiles: [profile] });
    vi.spyOn(c, 'loginGuest').mockImplementation(async () => {
      useSessionStore.setState({ status: 'connecting', identity, operatorReady: false });
      throw new Error('Startup failed');
    });
    const teardown = vi.spyOn(c as unknown as { teardownSession(): Promise<void> }, 'teardownSession').mockResolvedValue();
    await c.connectProfile(profile.id);
    expect(teardown).toHaveBeenCalledOnce();
    expect(useSessionStore.getState()).toMatchObject({ status: 'idle', identity: null, operatorReady: false, error: 'Startup failed' });
  });

  it('keeps the QR token when retrying after a session conflict', async () => {
    const { c } = fixture();
    const token = 'qr-token-for-regression';
    const tokenLogin = vi.fn(async (_token: string) => identity);
    const passwordLogin = vi.fn();
    const internal = c as unknown as {
      prepareHttp(server: string): void;
      probeAndHealth(): Promise<void>;
      attachSessionCookie(server: string): Promise<void>;
    };
    vi.spyOn(internal, 'prepareHttp').mockImplementation(() => {
      c.api = { loginToken: tokenLogin, login: passwordLogin } as unknown as NonNullable<typeof c.api>;
    });
    vi.spyOn(internal, 'probeAndHealth').mockResolvedValue();
    vi.spyOn(internal, 'attachSessionCookie').mockResolvedValue();
    mocks.registration = { conflict: true, existing: { name: identity.name } };
    await expect(c.loginWithToken({ serverAddress: 'https://example.test', token })).rejects.toBeInstanceOf(SessionConflictError);
    expect(c.rememberedPassword()).toBe('');
    mocks.registration = { ok: true };
    await c.takeOver();
    expect(tokenLogin.mock.calls).toEqual([[token]]);
    expect(passwordLogin).not.toHaveBeenCalled();
    expect(vi.mocked(c.persistCurrentProfile)).toHaveBeenCalledWith(token);
    expect(useSessionStore.getState().operatorReady).toBe(true);
  });

  it('reopens the saved QR profile after a browser takes over, without revoking its HTTP session', async () => {
    const { c } = fixture();
    const profile = { id: 'profile', serverAddress: 'https://example.test', username: identity.name,
      loginToken: true, rememberPassword: true, productionId: 7 };
    const token = 'old-qr-token';
    const cookie = 'still-valid-session';
    await savePasswordForProfile(profile.id, token);
    useSessionStore.setState({ identity, profiles: [profile], operatorReady: true });
    const logout = vi.fn();
    c.api = { logout } as unknown as NonNullable<typeof c.api>;
    const internals = c as unknown as {
      handleSessionTakenOver(): Promise<void>;
      pendingLoginToken: boolean;
      cookies: Record<string, string>;
    };
    internals.pendingLoginToken = true;
    internals.cookies = { talktome_session: cookie };
    await internals.handleSessionTakenOver();
    expect(logout).not.toHaveBeenCalled();
    expect(useSessionStore.getState()).toMatchObject({ identity: null, operatorReady: false });
    expect(await loginSessionForProfile(profile.id)).toEqual({ cookie, userId: identity.id });

    // A new controller models returning after iOS has discarded the old process.
    const { c: reopened } = fixture();
    useSessionStore.setState({ profiles: [profile] });
    const fetchImpl = vi.fn<typeof fetch>(async (url, init) => {
      if (String(url).endsWith('/api/v1/health')) return new Response(JSON.stringify({ ok: true }));
      if (String(url).endsWith('/login/session')) {
        expect(new Headers(init?.headers).get('Cookie')).toBe(`talktome_session=${cookie}`);
        return new Response(JSON.stringify(identity));
      }
      throw new Error(`Unexpected HTTP request to ${url}`);
    });
    vi.stubGlobal('fetch', fetchImpl);
    try {
      mocks.registration = { conflict: true, existing: { name: identity.name } };
      await reopened.connectProfile(profile.id);
      expect(useSessionStore.getState().conflictName).toBe(identity.name);
      mocks.registration = { ok: true };
      await reopened.takeOver();
      expect(useSessionStore.getState()).toMatchObject({ identity, operatorReady: true });
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    } finally { vi.unstubAllGlobals(); }
  });

  it('falls back to the saved link if the remembered session has expired', async () => {
    const { c } = fixture();
    const profile = { id: 'profile', serverAddress: 'https://example.test', username: identity.name,
      loginToken: true, rememberPassword: true };
    useSessionStore.setState({ profiles: [profile] });
    await savePasswordForProfile(profile.id, 'valid-qr-token');
    await saveLoginSessionForProfile(profile.id, { cookie: 'expired', userId: 1 });
    const fetchImpl = vi.fn<typeof fetch>(async (url, init) => {
      if (String(url).endsWith('/api/v1/health')) return new Response(JSON.stringify({ ok: true }));
      if (String(url).endsWith('/login/session')) return new Response(null, { status: 204 });
      if (String(url).endsWith('/login/token')) {
        expect(new Headers(init?.headers).has('Cookie')).toBe(false);
        expect(JSON.parse(String(init?.body))).toEqual({ token: 'valid-qr-token' });
        return new Response(JSON.stringify(identity), { headers: { 'Set-Cookie': 'talktome_session=fresh' } });
      }
      throw new Error(`Unexpected HTTP request to ${url}`);
    });
    vi.stubGlobal('fetch', fetchImpl);
    try {
      await c.connectProfile(profile.id);
      expect(fetchImpl).toHaveBeenCalledTimes(3);
      expect(useSessionStore.getState()).toMatchObject({ identity, operatorReady: true });
      expect(await loginSessionForProfile(profile.id)).toEqual({ cookie: 'fresh', userId: 1 });
    } finally { vi.unstubAllGlobals(); }
  });

  it('inherits the big main button default until the user explicitly changes it', async () => {
    const { c, internal } = fixture({ serverDefaults: true });
    c.api = { defaultClientSettings: async () => ({ bigMainButton: true }) } as unknown as NonNullable<typeof c.api>;
    vi.spyOn(c as unknown as { persistLayout(): void }, 'persistLayout').mockImplementation(() => {});
    await internal.refreshServerClientDefaults();
    expect(useSessionStore.getState().bigMainButton).toBe(true);
    c.setBigMainButton(false);
    await internal.refreshServerClientDefaults();
    expect(useSessionStore.getState().bigMainButton).toBe(false);
  });

  it('refreshes the server palette and talk border setting when the app reconnects', async () => {
    const { c, internal } = fixture({ serverDefaults: true });
    const updated = { colors: { '#3e4b60': '#aabbcc' }, keepBackgroundWhileTalking: true };
    const defaultClientSettings = vi.fn()
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ targetAppearance: updated })
      .mockResolvedValueOnce({ targetAppearance: { colors: {}, keepBackgroundWhileTalking: false } });
    c.api = { defaultClientSettings } as unknown as NonNullable<typeof c.api>;

    await internal.finishIdentity(identity, false);
    expect(useSessionStore.getState().targetAppearance).toEqual(initialState.targetAppearance);

    await internal.handleReconnect();
    expect(useSessionStore.getState().targetAppearance).toEqual(updated);

    await internal.handleReconnect();
    expect(useSessionStore.getState().targetAppearance).toEqual(initialState.targetAppearance);
  });

  it('honors the production selected remotely while the phone was offline', async () => {
    const { internal } = fixture(); await internal.finishIdentity(identity, false);
    expect(mocks.entered).toHaveBeenCalledWith({ id: 8, name: 'Field' });
    expect(mocks.order[0]).toBe('restore-audio');
  });

  it('keeps remembered production selection on older servers', async () => {
    mocks.registration = { ok: true }; const { c, internal } = fixture(); await internal.finishIdentity(identity, false);
    expect(mocks.entered).toHaveBeenCalledWith({ id: 7, name: 'Studio' }); expect(c.remotePanel.audioProfile).toBeUndefined();
  });

  it('uses the assigned production list from registration, including a primary Default', async () => {
    mocks.registration = { ...mocks.registration, productionId: 1, productions: [{ id: 1, name: 'Default' }], panelSettings: { revision: 3, storage: { 'activeProduction:1': '1' } } };
    const { internal } = fixture(); await internal.finishIdentity(identity, false);
    expect(mocks.entered).toHaveBeenCalledWith({ id: 1, name: 'Default' });
  });

  it('enters the only assigned production without offering an unassigned Default', async () => {
    mocks.registration = { ok: true, productions: [{ id: 9, name: 'AppReview' }], panelSettings: { revision: 3, storage: {} } };
    const { internal } = fixture(); await internal.finishIdentity(identity, false);
    expect(mocks.entered).toHaveBeenCalledWith({ id: 9, name: 'AppReview' });
  });

  it('does not restore an unassigned production from stale panel settings', async () => {
    useSessionStore.setState({ productionId: 99, productionName: 'Removed' });
    mocks.registration = { ...mocks.registration, productionId: 99, panelSettings: { revision: 3, storage: { 'activeProduction:1': '99' } } };
    const { internal } = fixture(); await internal.finishIdentity(identity, false);
    expect(mocks.entered).not.toHaveBeenCalled();
    expect(useSessionStore.getState().status).toBe('choose-production');
  });

  it('maps a remembered legacy Default to an assigned production', async () => {
    useSessionStore.setState({ productionId: null, productionName: 'Default' });
    mocks.registration = { ok: true };
    const { internal } = fixture(); await internal.finishIdentity(identity, false);
    expect(mocks.entered).toHaveBeenCalledWith({ id: 7, name: 'Studio' });
  });

  it('stops old media before restoring settings and re-announces the server-selected production on reconnect', async () => {
    const { c, internal } = fixture(); await internal.finishIdentity(identity, false);
    useSessionStore.setState({ productionId: 7 });
    c.media = { stop: vi.fn(async () => { mocks.order.push('stop-old-media'); }), applyTalkOpusProfile: vi.fn(async () => { throw new Error('Old producer must never be touched'); }) } as unknown as MediaEngine;
    mocks.order = []; await internal.handleReconnect();
    expect(mocks.order).toEqual(['stop-old-media', 'restore-audio', 'announce:8', 'rebuild']);
    expect(useSessionStore.getState().productionId).toBe(8); expect(c.media).toBeNull();
  });

  it('only reports after opt-in, deduplicates socket and media changes and clears on opt-out', async () => {
    const { c, internal } = fixture();
    await internal.finishIdentity(identity, false);
    const signaling = c.signaling!;
    const report = vi.mocked(signaling.reportConnectionDiagnostic);
    expect(useSessionStore.getState().connectionDiagnosticsEnabled).toBe(false);
    c.noteConnectionCueBackground(true, 'background');
    expect(report).not.toHaveBeenCalled();

    c.setConnectionDiagnostics(true);
    c.setConnectionDiagnostics(true);
    c.noteConnectionCueBackground(true, 'background');
    useSessionStore.setState({ recvTransportState: 'failed' });
    c.noteTransportConnection();
    c.noteTransportConnection();
    signaling.handlers.onStateChange?.({ status: 'disconnected', reason: 'ping timeout' });
    signaling.handlers.onStateChange?.({ status: 'failed', message: 'ping timeout' });
    expect(report.mock.calls.map(([entry]) => entry.state)).toEqual([
      'diagnostics-enabled', 'app-state-changed', 'media-state-changed', 'socket-disconnected',
    ]);
    expect(report.mock.calls[2]?.[0]).toMatchObject({ appState: 'background', receive: 'failed' });

    report.mockReturnValue(false);
    c.noteConnectionCueBackground(false, 'active');
    c.setConnectionDiagnostics(false);
    report.mockClear().mockReturnValue(true);
    await internal.handleReconnect();
    expect(report).not.toHaveBeenCalled();
    c.setConnectionDiagnostics(true);
    expect(report).toHaveBeenCalledOnce();
    c.setConnectionDiagnostics(false);
  });

  it('keeps diagnostics across same-account reauthentication but isolates servers and users', async () => {
    const { c, internal } = fixture();
    await internal.finishIdentity(identity, false);
    c.setConnectionDiagnostics(true);
    vi.mocked(c.signaling!.reportConnectionDiagnostic).mockReturnValue(false);
    c.noteConnectionCueBackground(true, 'background');
    await internal.finishIdentity(identity, false);
    expect(c.signaling!.reportConnectionDiagnostic).toHaveBeenCalledWith(expect.objectContaining({
      state: 'app-state-changed', appState: 'background',
    }));
    await internal.finishIdentity({ ...identity, id: 2 }, false);
    expect(useSessionStore.getState().connectionDiagnosticsEnabled).toBe(false);
    expect(c.signaling!.reportConnectionDiagnostic).not.toHaveBeenCalled();
    c.setConnectionDiagnostics(true);
    useSessionStore.setState({ serverAddress: 'https://another.test' });
    await internal.finishIdentity({ ...identity, id: 2 }, false);
    expect(useSessionStore.getState().connectionDiagnosticsEnabled).toBe(false);
    expect(c.signaling!.reportConnectionDiagnostic).not.toHaveBeenCalled();
  });

  it('ignores stale connection and reconnect reports from a replaced signaling client', async () => {
    const { c, internal } = fixture();
    await internal.finishIdentity(identity, false);
    const previous = c.signaling!;
    await internal.finishIdentity(identity, false);
    const reconnect = vi.spyOn(internal, 'handleReconnect').mockResolvedValue();
    const healthy = useSessionStore.getState();

    previous.handlers.onStateChange?.({ status: 'failed', message: 'timeout' });
    previous.handlers.onReconnect?.('old-socket');

    expect(useSessionStore.getState()).toBe(healthy);
    expect(reconnect).not.toHaveBeenCalled();
  });

  it('silently ends a cancelled login without changing its successful replacement', async () => {
    const { internal } = fixture();
    let cancel!: (error: Error) => void;
    mocks.connect.mockImplementationOnce(() => new Promise<string>((_resolve, reject) => { cancel = reject; }));
    const oldAttempt = internal.finishIdentity(identity, false);
    expect(await internal.finishIdentity(identity, false)).toBe(true);
    const healthy = useSessionStore.getState();

    cancel(new SignalingConnectCancelledError());

    expect(await oldAttempt).toBe(false);
    expect(useSessionStore.getState()).toBe(healthy);
    expect(mocks.entered).toHaveBeenCalledOnce();
  });
});
