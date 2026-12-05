import { describe, expect, it } from 'vitest';

import { createIncomingAudioSampler } from './incomingAudioLevels';

const bindings = [
  { id: 'alice', targetKey: 'user-1', trackId: 'alice-track' },
  { id: 'speaker-one', targetKey: 'conference-2', trackId: 'speaker-one-track' },
  { id: 'speaker-two', targetKey: 'conference-2', trackId: 'speaker-two-track' },
  { id: 'feed', targetKey: 'feed-3', trackId: 'feed-track', ssrc: 44 },
];

function report(packetsReceived: number, totalSamplesDuration: number, feedEnergy: number) {
  const rows = [
    { trackIdentifier: 'alice-track', audioLevel: 0.1 },
    { trackIdentifier: 'speaker-one-track', audioLevel: 0.01 },
    { trackIdentifier: 'speaker-two-track', audioLevel: 1 },
    { ssrc: 44, totalSamplesDuration, totalAudioEnergy: feedEnergy },
  ];
  return new Map(rows.map((row, index) => {
    const id = String(index);
    return [id, { ...row, id, type: 'inbound-rtp', kind: 'audio', packetsReceived }];
  }));
}

describe('incoming audio levels', () => {
  it('maps tracks and SSRCs to cards and shows the strongest conference member', () => {
    const sampler = createIncomingAudioSampler();
    sampler.sample(report(1, 0.1, 0), bindings);
    const levels = sampler.sample(report(6, 0.2, 0.001), bindings);
    expect(Object.fromEntries(levels)).toEqual({ 'user-1': 78, 'conference-2': 100, 'feed-3': 78 });
  });

  it('clears stale levels when packets stop, a binding disappears or sampling resets', () => {
    const sampler = createIncomingAudioSampler();
    const first = report(1, 0.1, 0);
    const next = report(6, 0.2, 0.001);
    sampler.sample(first, bindings);
    sampler.sample(next, bindings);
    expect(sampler.sample(next, bindings).get('conference-2')).toBe(0);
    expect(sampler.sample(next, bindings.slice(0, -1)).has('feed-3')).toBe(false);
    expect(sampler.sample(report(11, 0.3, 0.002), bindings).get('feed-3')).toBe(0);
    sampler.reset();
    expect(sampler.sample(report(16, 0.4, 0.003), bindings).get('user-1')).toBe(0);
  });
});
