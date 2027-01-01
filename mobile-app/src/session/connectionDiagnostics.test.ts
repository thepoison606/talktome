import { afterEach, expect, it, vi } from 'vitest';
import { createConnectionDiagnostics, type MobileDiagnostic } from './connectionDiagnostics';

function fixture() {
  const sent: MobileDiagnostic[] = [];
  const context = { appState: 'active', send: 'connected', receive: 'connected' };
  let connected = false;
  const queue = createConnectionDiagnostics({
    context: () => context,
    send: entry => {
      if (!connected) return false;
      sent.push(entry);
      return true;
    },
  });
  return { queue, sent, context, connect: () => { connected = true; queue.flush(); } };
}

afterEach(() => { vi.useRealTimers(); });

it('replays sanitized snapshots in order and filters duplicate network changes', () => {
  const { queue, context, sent, connect } = fixture();
  queue.networkChanged('wifi');
  queue.networkChanged('wifi');
  queue.record('socket-disconnected', 'transport close');
  context.appState = 'hidden secret';
  context.receive = 'private URL';
  queue.networkChanged('private SSID');
  queue.networkChanged('cellular');
  queue.record('recovery-failed', 'sensitive exception text');
  expect(sent).toEqual([]);
  connect();
  queue.flush();
  expect(sent.map(e => e.state)).toEqual([
    'network-changed', 'socket-disconnected', 'network-changed', 'recovery-failed',
  ]);
  expect(sent[1]).toMatchObject({ appState: 'active', networkType: 'wifi', reason: 'transport close' });
  expect(sent[3]).toMatchObject({ appState: 'unknown', receive: 'unknown', networkType: 'cellular', reason: null });
  expect(JSON.stringify(sent)).not.toMatch(/secret|sensitive|private/);
});

it('retains network loss when the socket still appears connected', () => {
  const f = fixture();
  f.connect();
  f.queue.networkChanged('none');
  f.queue.record('media-state-changed');
  expect(f.sent).toHaveLength(0);
  f.queue.networkChanged('cellular');
  expect(f.sent.map(event => event.networkType)).toEqual(['none', 'none', 'cellular']);
});

it('bounds offline history by size and age and discards it when disabled', () => {
  vi.useFakeTimers();
  const f = fixture();
  for (let i = 1; i <= 30; i++) f.queue.record('heartbeat-timer-gap', undefined, i * 1000);
  f.connect();
  expect(f.sent).toHaveLength(24);
  expect(f.sent[0]?.gapMs).toBe(7000);
  const old = fixture();
  old.queue.record('socket-disconnected');
  vi.advanceTimersByTime(3600001);
  old.queue.record('socket-connected');
  old.connect();
  expect(old.sent.map(e => e.state)).toEqual(['socket-connected']);
  const stopped = fixture();
  stopped.queue.record('heartbeat-interrupted');
  stopped.queue.close();
  stopped.queue.networkChanged('wifi');
  stopped.queue.record('socket-connected');
  stopped.connect();
  expect(stopped.sent).toEqual([]);
});

it('contains a reporting exception and retries on the next flush', () => {
  const send = vi.fn().mockImplementationOnce(() => { throw new Error('offline'); }).mockReturnValue(true);
  const queue = createConnectionDiagnostics({
    context: () => ({ appState: 'active', send: 'idle', receive: 'idle' }), send,
  });
  queue.record('heartbeat-interrupted');
  queue.flush();
  expect(send).toHaveBeenCalledTimes(2);
  expect(send.mock.calls[1]?.[0]).toBe(send.mock.calls[0]?.[0]);
});
