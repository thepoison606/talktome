import { describe, expect, it, vi } from 'vitest';
import type { ActiveProducer } from '../protocol';
import type { SessionController } from './sessionController';
import { MediaCoordinator } from './mediaCoordinator';
import { initialState, useSessionStore } from './state';

const warmTalkProducer = vi.hoisted(() => vi.fn<() => Promise<void>>());

vi.mock('react-native', () => ({ AppState: { currentState: 'active' }, Platform: { OS: 'ios' } }));
vi.mock('../audio/session', () => ({
  activateForIntercom: async () => true,
  audioSessionAvailable: () => true,
  setWebRTCAudioEnabled: async () => true,
}));
vi.mock('../audio/routes', () => ({
  emptyAudioRouteSnapshot: () => ({ routes: [] }),
  restoreSavedAudioRoute: async () => ({ routes: [] }),
}));
vi.mock('../media/engine', () => ({ MediaEngine: class {
  setFeedVideoTargets() {}
  setTalkOpusProfile() {}
  setAudioPreferences() {}
  setConferenceListen() {}
  setOperatorAudio() {}
  setDuckingActive() {}
  async start() {}
  async setStoppedFeedKeys() {}
  async syncProducers() {}
  warmTalkProducer = warmTalkProducer;
} }));

describe('operator startup', () => {
  it('becomes ready even while the microphone and initial receive list are pending', async () => {
    useSessionStore.setState({
      ...initialState,
      identity: { id: 1, name: 'Operator', kind: 'user' },
    });
    let failMicrophone!: (error: Error) => void;
    warmTalkProducer.mockReturnValue(new Promise((_, reject) => { failMicrophone = reject; }));
    let receive!: (producers: ActiveProducer[]) => void;
    const requestActiveProducers = vi.fn(() => new Promise<ActiveProducer[]>(resolve => { receive = resolve; }));
    const fetchTargets = async () => [];
    const controller = {
      media: null,
      api: { fetchTargets },
      requireApi: () => ({ fetchTargets }),
      signaling: { requestActiveProducers },
      talk: { unlockTalk: async () => {}, refreshReplyTarget() {} },
      background: {
        capabilityReason: () => '', syncAudioSession: async () => {},
        syncForegroundService: async () => {}, syncPresence() {},
      },
      remotePanel: { operatorReady: vi.fn() },
      serverClientDefaults: {},
      announceActiveProduction: async () => {},
      persistCurrentProfile: async () => {},
    } as unknown as SessionController;
    const coordinator = new MediaCoordinator(controller);
    const sync = vi.spyOn(coordinator, 'syncHeardAudio').mockResolvedValue();

    await coordinator.enterOperator(null);

    expect(useSessionStore.getState()).toMatchObject({ status: 'ready', operatorReady: true });
    expect(requestActiveProducers).toHaveBeenCalledOnce();
    expect(sync).not.toHaveBeenCalled();
    expect(controller.remotePanel.operatorReady).toHaveBeenCalledOnce();

    receive([]);
    failMicrophone(new Error('unavailable'));
    await vi.waitFor(() => {
      expect(sync).toHaveBeenCalledWith([]);
      expect(useSessionStore.getState()).toMatchObject({
        status: 'ready', operatorReady: true, audioNotice: 'Microphone not ready: unavailable',
      });
    });
  });
});
