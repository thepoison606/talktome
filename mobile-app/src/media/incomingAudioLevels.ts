type InboundAudioStat = {
  id: string;
  type: string;
  kind?: string;
  mediaType?: string;
  trackIdentifier?: string;
  ssrc?: number;
  packetsReceived?: number;
  audioLevel?: number;
  totalAudioEnergy?: number;
  totalSamplesDuration?: number;
};

export type IncomingAudioBinding = {
  id: string;
  targetKey: string;
  trackId: string;
  ssrc?: number;
};

const MIN_DB = -90;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function levelPercent(level: number): number {
  return level > 0
    ? Math.round(Math.max(0, Math.min(100, (20 * Math.log10(level) - MIN_DB) * 100 / -MIN_DB)))
    : 0;
}

function measure(stat: InboundAudioStat, previous?: InboundAudioStat): number | null {
  const { audioLevel, totalAudioEnergy, totalSamplesDuration } = stat;
  const hasEnergy = isFiniteNumber(totalAudioEnergy) && isFiniteNumber(totalSamplesDuration);
  if (!hasEnergy && !isFiniteNumber(audioLevel)) return null;
  // A stopped sender can leave its last reported audioLevel in the report.
  if (previous?.id !== stat.id || !isFiniteNumber(stat.packetsReceived)
    || !isFiniteNumber(previous.packetsReceived) || stat.packetsReceived <= previous.packetsReceived) return 0;
  if (hasEnergy && isFiniteNumber(previous.totalAudioEnergy) && isFiniteNumber(previous.totalSamplesDuration)) {
    const energy = totalAudioEnergy - previous.totalAudioEnergy;
    const duration = totalSamplesDuration - previous.totalSamplesDuration;
    if (energy >= 0 && duration > 0) return levelPercent(Math.sqrt(energy / duration));
  }
  return isFiniteNumber(audioLevel) ? levelPercent(audioLevel) : 0;
}

export function createIncomingAudioSampler() {
  let previous = new Map<string, InboundAudioStat>();
  return {
    reset() { previous.clear(); },
    sample(report: RTCStatsReport, bindings: IncomingAudioBinding[]): Map<string, number | null> {
      const byTrack = new Map<string, InboundAudioStat>();
      const bySsrc = new Map<number, InboundAudioStat>();
      report.forEach((stat: InboundAudioStat) => {
        if (stat.type !== 'inbound-rtp' || (stat.kind ?? stat.mediaType) !== 'audio') return;
        if (stat.trackIdentifier) byTrack.set(stat.trackIdentifier, stat);
        if (stat.ssrc != null) bySsrc.set(stat.ssrc, stat);
      });

      const levels = new Map<string, number | null>();
      const next = new Map<string, InboundAudioStat>();
      for (const { id, targetKey, trackId, ssrc } of bindings) {
        const stat = byTrack.get(trackId) ?? (ssrc == null ? undefined : bySsrc.get(ssrc));
        if (!stat) continue;
        const level = measure(stat, previous.get(id));
        next.set(id, stat);
        // A conference card shows the loudest of its incoming contributors.
        const current = levels.get(targetKey);
        levels.set(targetKey, level == null ? current ?? null : Math.max(current ?? 0, level));
      }
      previous = next;
      return levels;
    },
  };
}
