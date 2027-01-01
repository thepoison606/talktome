// Session-local metadata only. Never queue raw error messages or device identifiers.
const SOCKET_REASONS = new Set([
  'io client disconnect', 'io server disconnect', 'ping timeout', 'transport close',
  'transport error', 'parse error', 'forced close', 'timeout', 'duplicate-login',
]);
const MEDIA_STATES = new Set(['idle', 'new', 'connecting', 'connected', 'disconnected', 'failed', 'closed']);
const NETWORK_TYPES = new Set(['wifi', 'cellular', 'ethernet', 'vpn', 'bluetooth', 'other', 'none']);
const MAX_EVENTS = 24;
const MAX_AGE_MS = 60 * 60 * 1000;

type DiagnosticState =
  | 'diagnostics-enabled' | 'session-registered' | 'session-replaced'
  | 'socket-connecting' | 'socket-connected' | 'socket-disconnected'
  | 'recovery-started' | 'recovery-completed' | 'recovery-registration-failed' | 'recovery-failed'
  | 'heartbeat-interrupted' | 'heartbeat-restored' | 'heartbeat-timer-gap'
  | 'app-state-changed' | 'network-changed' | 'media-state-changed';

type Context = { appState: string; send: string; receive: string };
export type MobileDiagnostic = Context & {
  at: number;
  state: DiagnosticState;
  networkType: string | null;
  reason: string | null;
  gapMs: number | null;
};

export function createConnectionDiagnostics(options: {
  context: () => Context;
  send: (entry: MobileDiagnostic) => boolean;
}) {
  const pending: MobileDiagnostic[] = [];
  let networkType: string | null = null;
  let closed = false;

  function flush() {
    const cutoff = Date.now() - MAX_AGE_MS;
    while (pending.length) {
      const entry = pending[0]!;
      if (entry.at >= cutoff) {
        try {
          if (!options.send(entry)) break;
        } catch {
          // Diagnostics must never interrupt signaling or media recovery.
          break;
        }
      }
      pending.shift();
    }
  }

  function record(state: DiagnosticState, reason?: string, gapMs?: number) {
    if (closed) return;
    const { appState, send, receive } = options.context();
    pending.push({
      at: Date.now(),
      state,
      networkType,
      appState: ['active', 'inactive', 'background'].includes(appState) ? appState : 'unknown',
      send: MEDIA_STATES.has(send) ? send : 'unknown',
      receive: MEDIA_STATES.has(receive) ? receive : 'unknown',
      reason: reason && SOCKET_REASONS.has(reason) ? reason : null,
      gapMs: gapMs == null ? null : Math.min(MAX_AGE_MS, Math.max(0, Math.round(gapMs))),
    });
    if (pending.length > MAX_EVENTS) pending.shift();
    // The OS may detect a lost network before Socket.IO notices the broken link.
    if (networkType !== 'none' || state === 'heartbeat-restored' || state === 'session-registered') flush();
  }

  function networkChanged(type: string | null) {
    if (closed || !type || !NETWORK_TYPES.has(type) || type === networkType) return;
    networkType = type;
    record('network-changed');
  }

  function close() {
    closed = true;
    pending.length = 0;
  }

  return { record, networkChanged, flush, close };
}
