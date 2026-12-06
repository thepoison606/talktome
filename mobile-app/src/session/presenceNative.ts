import { requireNativeModule } from 'expo-modules-core';

import { clearNowPlaying } from '../audio/session';
import type { LiveActivityAction } from './liveActivityTargets';
import {
  PRESENCE_DISCONNECT_LABEL,
  presenceTalkButtonLabel,
  presenceWidgetLines,
  type PresenceSnapshot,
} from './presence';

export type PresenceNativeSnapshot = {
  connected: boolean;
  title: string;
  detail: string;
  audioActive: boolean;
  talking: boolean;
  listening: boolean;
  speaker: string;
  actionKind: string;
  actionTarget: string;
  talkLabel: string;
  disconnectLabel: string;
  targetActions: LiveActivityAction[];
  replyReceiving: boolean;
  leftHanded: boolean;
  confirmLiveActivity?: boolean;
};

type NativePresence = {
  isAvailable?: () => boolean;
  update?: (snapshot: PresenceNativeSnapshot) => Promise<boolean>;
  finishLiveActivityTalkAction?: (requestId: string) => Promise<void>;
  addListener?: <K extends keyof PresenceEvents>(eventName: K, listener: PresenceEvents[K]) => { remove: () => void };
};

type PresenceEvents = {
  onTalkShortcut: () => void;
  onDisconnectShortcut: () => void;
  onAppTerminating: () => void;
  onTargetShortcut: (event: { id: string }) => void;
  onLiveActivityTalkAction: (event: { requestId: string; targetActionId?: string }) => void;
};

let cached: NativePresence | null | undefined;

function loadNative(): NativePresence | null {
  if (cached !== undefined) {
    return cached;
  }
  try {
    const native = requireNativeModule('TalkToMePresence') as NativePresence;
    cached = native?.isAvailable?.() === false ? null : native;
  } catch {
    cached = null;
  }
  return cached;
}

export async function publishSessionPresence(
  snapshot: PresenceSnapshot,
  targetActions: LiveActivityAction[],
  leftHanded: boolean,
  replyReceiving: boolean,
  confirmLiveActivity = false,
): Promise<void> {
  const lines = presenceWidgetLines(snapshot);
  const payload: PresenceNativeSnapshot = {
    connected: snapshot.connected,
    title: lines.title,
    detail: lines.detail,
    audioActive: lines.audioActive,
    talking: lines.talking || snapshot.talking || snapshot.talkLocked,
    listening: lines.listening,
    speaker: snapshot.speaker ?? '',
    actionKind: snapshot.actionKind,
    actionTarget: snapshot.actionTarget ?? '',
    talkLabel: presenceTalkButtonLabel(snapshot),
    disconnectLabel: PRESENCE_DISCONNECT_LABEL,
    targetActions,
    replyReceiving,
    leftHanded,
    confirmLiveActivity,
  };
  const update = loadNative()?.update?.(payload);
  // Live Activity / widget stay on Lock Screen. Do not register Now Playing.
  void clearNowPlaying();
  await update?.catch(() => undefined);
}

export function subscribeTalkShortcut(onTalk: () => void): () => void {
  return subscribePresenceEvent('onTalkShortcut', onTalk);
}

export function subscribeDisconnectShortcut(onDisconnect: () => void): () => void {
  return subscribePresenceEvent('onDisconnectShortcut', onDisconnect);
}

export function subscribeAppTerminating(onTerminating: () => void): () => void {
  return subscribePresenceEvent('onAppTerminating', onTerminating);
}

export function subscribeTargetShortcut(onTarget: PresenceEvents['onTargetShortcut']): () => void {
  return subscribePresenceEvent('onTargetShortcut', onTarget);
}

export function subscribeLiveActivityTalkAction(onTalk: PresenceEvents['onLiveActivityTalkAction']): () => void {
  return subscribePresenceEvent('onLiveActivityTalkAction', onTalk);
}

export async function finishLiveActivityTalkAction(requestId: string): Promise<void> {
  await loadNative()?.finishLiveActivityTalkAction?.(requestId);
}

function subscribePresenceEvent<K extends keyof PresenceEvents>(
  eventName: K,
  listener: PresenceEvents[K],
): () => void {
  const native = loadNative();
  if (!native?.addListener) {
    return () => undefined;
  }
  const subscription = native.addListener(eventName, listener);
  return () => subscription.remove();
}
