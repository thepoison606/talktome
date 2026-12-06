import { talkTargetIdentity, type TalkTarget } from '../protocol';
import { mainButtonCandidates } from './mainButton';

export const MAX_LIVE_ACTIVITY_TARGETS = 2;
export type LiveActivityTargetSelections = Record<string, string[]>;
export type LiveActivityAction = {
  id: string;
  label: string;
  talking: boolean;
  receiving: boolean;
  locked: boolean;
  enabled: boolean;
};

export function normalizeLiveActivityTargetKeys(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((key): key is string => typeof key === 'string'
    && /^(user|conference)-.+$/.test(key)))].slice(0, MAX_LIVE_ACTIVITY_TARGETS);
}

export function readLiveActivityTargetSelections(value: unknown): LiveActivityTargetSelections {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).map(([scope, keys]) =>
    [scope, normalizeLiveActivityTargetKeys(keys)]));
}

export function liveActivityTargetCandidates(targets: TalkTarget[], selfId?: number | string | null): TalkTarget[] {
  return mainButtonCandidates(targets, selfId).filter(target => target.canTalk);
}

export function resolveLiveActivityTargets(keys: string[], candidates: TalkTarget[]): TalkTarget[] {
  const byKey = new Map(candidates.map(target => [talkTargetIdentity(target), target]));
  return keys.flatMap(key => {
    const target = byKey.get(key);
    return target ? [target] : [];
  });
}
