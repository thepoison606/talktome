import { describe, expect, it } from 'vitest';

import type { TalkTarget } from '../protocol';
import {
  liveActivityTargetCandidates,
  normalizeLiveActivityTargetKeys,
  readLiveActivityTargetSelections,
  resolveLiveActivityTargets,
} from './liveActivityTargets';

describe('Live Activity target selection', () => {
  it('defaults to no extra actions and caps restored selections at two unique targets', () => {
    expect(readLiveActivityTargetSelections(undefined)).toEqual({});
    expect(normalizeLiveActivityTargetKeys(['reply', 'feed-5', 'user-2', 'user-2', 'conference-3', 'user-4']))
      .toEqual(['user-2', 'conference-3']);
  });

  it('resolves existing talkable targets in selection order and omits unavailable assignments', () => {
    const targets: TalkTarget[] = [
      { type: 'user', id: 1, label: 'Me', canTalk: true },
      { type: 'user', id: 2, label: 'Camera', canTalk: true },
      { type: 'conference', id: 3, label: 'Crew', canTalk: true },
      { type: 'conference', id: 4, label: 'Listen only', canTalk: false },
      { type: 'feed', id: 5, label: 'Feed', canTalk: false },
    ];
    const candidates = liveActivityTargetCandidates(targets, 1);
    expect(resolveLiveActivityTargets(['conference-3', 'user-2'], candidates).map(target => target.label))
      .toEqual(['Crew', 'Camera']);
    expect(resolveLiveActivityTargets(['user-1', 'user-9', 'conference-4', 'feed-5'], candidates)).toEqual([]);
  });
});
