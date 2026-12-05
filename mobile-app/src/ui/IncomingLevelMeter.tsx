import { useEffect } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { create } from 'zustand';

import { createIncomingAudioSampler } from '../media/incomingAudioLevels';
import { session } from '../session/store';

const EMPTY_LEVELS: ReadonlyMap<string, number | null> = new Map();
const useIncomingLevels = create<{ levels: ReadonlyMap<string, number | null> }>(() => ({ levels: EMPTY_LEVELS }));

export function useIncomingLevelMeters(visibleKeys: string, enabled: boolean, sessionKey: string): void {
  useEffect(() => {
    if (!enabled || !visibleKeys) return;
    const targetKeys = new Set(visibleKeys.split(','));
    const sampler = createIncomingAudioSampler();
    let active = false;
    let pending = false;
    let generation = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function poll() {
      pending = true;
      const token = generation;
      try {
        const stats = await session.incomingAudioStats(targetKeys);
        if (token !== generation) return;
        if (stats) {
          useIncomingLevels.setState({ levels: sampler.sample(stats.report, stats.bindings) });
        } else {
          reset();
        }
      } catch {
        if (token === generation) reset();
      } finally {
        pending = false;
        if (active) timer = setTimeout(poll, 100);
      }
    }

    function reset() {
      sampler.reset();
      if (useIncomingLevels.getState().levels !== EMPTY_LEVELS) {
        useIncomingLevels.setState({ levels: EMPTY_LEVELS });
      }
    }

    function stop() {
      active = false;
      generation++;
      clearTimeout(timer);
      reset();
    }

    function update(state: typeof AppState.currentState) {
      if (state !== 'active') stop();
      else if (!active) {
        active = true;
        if (!pending) void poll();
      }
    }

    const subscription = AppState.addEventListener('change', update);
    update(AppState.currentState);
    return () => {
      subscription.remove();
      stop();
    };
  }, [enabled, sessionKey, visibleKeys]);
}

export function IncomingLevelMeter({ targetKey, label }: { targetKey: string; label: string }) {
  // Only the meter subscribes to samples, so a change does not redraw the talk controls.
  const level = useIncomingLevels(state => {
    const value = state.levels.get(targetKey);
    return value === undefined ? 0 : value;
  });
  return (
    <View
      accessible
      role="meter"
      accessibilityLabel={`Incoming audio level, ${label}`}
      accessibilityValue={level == null
        ? { text: 'Level unavailable' }
        : { min: 0, max: 100, now: level }}
      pointerEvents="none"
      style={[styles.track, level == null && styles.unavailable]}
    >
      <View style={[styles.fill, { height: `${level ?? 0}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: 6,
    height: 36,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.22)',
    backgroundColor: '#0f172a',
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  unavailable: { opacity: 0.35 },
  fill: { backgroundColor: '#22c55e', borderRadius: 2 },
});
