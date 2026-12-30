'use strict';

// Commentary position: per-user On Air state machine.
//
// A commentary user has up to two On Air outputs (A, B) that are exclusive
// toggles, a Cough button that mutes while held, and normal intercom talk that
// mutes On Air while active. The server owns this state so the browser, the
// remote panel and Companion all follow the same rules. Everything here is pure.

const OUTPUTS = Object.freeze(['a', 'b']);
// Comm cam audio: follows On Air A, On Air B, either of them ('both'), or the
// mic permanently ('mic', muted only by Cough).
const CAM_AUDIO_MODES = Object.freeze(['a', 'b', 'both', 'mic']);
const TARGET_TYPES = Object.freeze(['user', 'conference']);
const LABEL_MAX = 24;

function normalizeTarget(value) {
  if (!value || typeof value !== 'object') return null;
  const type = String(value.type || '').trim();
  const id = Number(value.id);
  if (!TARGET_TYPES.includes(type) || !Number.isInteger(id) || id <= 0) return null;
  return { type, id };
}

function normalizeLabel(value, fallback) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, LABEL_MAX);
  return text || fallback;
}

function normalizeFeedId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// Accepts either API input ({ enabled, pictureFeedId, ... }) or a DB row
// (commentary_enabled, commentary_picture_feed_id, ...).
function normalizeCommentaryConfig(raw = {}) {
  const row = raw || {};
  const pick = (camel, snake) => (row[camel] !== undefined ? row[camel] : row[snake]);
  const parseTarget = (value) => {
    if (typeof value === 'string') {
      try { return normalizeTarget(JSON.parse(value)); } catch { return null; }
    }
    return normalizeTarget(value);
  };
  const camAudio = String(pick('camAudio', 'commentary_cam_audio') || 'a').toLowerCase();
  const targetA = parseTarget(pick('onAirATarget', 'commentary_onair_a_target'));
  const targetB = parseTarget(pick('onAirBTarget', 'commentary_onair_b_target'));
  return {
    enabled: Boolean(Number(pick('enabled', 'commentary_enabled')) || pick('enabled', 'commentary_enabled') === true),
    pictureFeedId: normalizeFeedId(pick('pictureFeedId', 'commentary_picture_feed_id')),
    extraFeedId: normalizeFeedId(pick('extraFeedId', 'commentary_extra_feed_id')),
    camFeedId: normalizeFeedId(pick('camFeedId', 'commentary_cam_feed_id')),
    camAudio: CAM_AUDIO_MODES.includes(camAudio) ? camAudio : 'a',
    allowLatch: Boolean(Number(pick('allowLatch', 'commentary_allow_latch')) || pick('allowLatch', 'commentary_allow_latch') === true),
    outputs: {
      a: { target: targetA, label: normalizeLabel(pick('onAirALabel', 'commentary_onair_a_label'), 'On Air A') },
      b: { target: targetB, label: normalizeLabel(pick('onAirBLabel', 'commentary_onair_b_label'), 'On Air B') },
    },
  };
}

// Returns a list of human-readable problems; empty when the config can be saved.
// camFeedsInUse: Map of feed id -> name of the other commentary position that sends it.
function validateCommentaryConfig(config, { feeds = [], allowedTargets = null, camFeedsInUse = new Map() } = {}) {
  const errors = [];
  if (!config.enabled) return errors;
  const feedById = new Map(feeds.map(feed => [Number(feed.id), feed]));
  const checkFeed = (id, name) => {
    if (id == null) return;
    const feed = feedById.get(Number(id));
    if (!feed) errors.push(`${name} feed does not exist`);
    else if (!feed.videoAllowed) errors.push(`${name} feed "${feed.name}" does not allow feed video`);
  };
  checkFeed(config.pictureFeedId, 'Picture');
  checkFeed(config.extraFeedId, 'Extra');
  if (config.extraFeedId != null && config.extraFeedId === config.pictureFeedId) {
    errors.push('The extra feed must differ from the picture feed');
  }
  checkFeed(config.camFeedId, 'Comm cam');
  if (config.camFeedId != null) {
    if (config.camFeedId === config.pictureFeedId || config.camFeedId === config.extraFeedId) {
      errors.push('The comm cam feed must differ from the picture feed and the extra feed');
    }
    if (feedById.get(config.camFeedId)?.isBridge) errors.push('The comm cam feed is a Bridge endpoint');
    if (camFeedsInUse.has(config.camFeedId)) {
      errors.push(`The comm cam feed is already used by ${camFeedsInUse.get(config.camFeedId)}`);
    }
  }
  if (!config.outputs.a.target) errors.push('On Air A needs a target');
  if ((config.camAudio === 'b' || config.camAudio === 'both') && config.camFeedId != null && !config.outputs.b.target) {
    errors.push('Comm cam audio uses On Air B, but On Air B has no target');
  }
  if (Array.isArray(allowedTargets)) {
    const allowed = new Set(allowedTargets.map(t => `${t.type}:${t.id}`));
    for (const key of OUTPUTS) {
      const target = config.outputs[key].target;
      if (target && !allowed.has(`${target.type}:${target.id}`)) {
        errors.push(`On Air ${key.toUpperCase()} target is not available in this production`);
      }
    }
  }
  return errors;
}

function createCommentaryState() {
  return { selected: null, cough: false, intercomTargets: [] };
}

const sameTarget = (a, b) => Boolean(a && b && a.type === b.type && String(a.id) === String(b.id));

// Intents: { type: 'select', output: 'a'|'b'|null } (explicit),
//          { type: 'toggle', output: 'a'|'b' } (button press),
//          { type: 'cough', active: boolean },
//          { type: 'intercom', targets: [{type,id}] },
//          { type: 'reset' }.
function applyCommentaryIntent(config, state, intent = {}) {
  const next = { ...state, intercomTargets: [...(state.intercomTargets || [])] };
  const usable = output => OUTPUTS.includes(output) && Boolean(config.outputs[output]?.target);
  switch (intent.type) {
    case 'toggle':
      if (!usable(intent.output)) return { state, changed: false, error: 'output-unavailable' };
      next.selected = state.selected === intent.output ? null : intent.output;
      break;
    case 'select': {
      const output = intent.output == null || intent.output === 'off' ? null : intent.output;
      if (output !== null && !usable(output)) return { state, changed: false, error: 'output-unavailable' };
      next.selected = output;
      break;
    }
    case 'cough':
      next.cough = intent.active === true;
      break;
    case 'intercom':
      // Intercom targets arrive already normalised by the server (users,
      // conferences and guests). An On Air target pressed as an intercom
      // button is still intercom talk.
      next.intercomTargets = (Array.isArray(intent.targets) ? intent.targets : [])
        .filter(target => target && typeof target === 'object' && target.type && target.id != null)
        .map(target => ({ type: String(target.type), id: target.id }))
        .filter((target, index, list) => list.findIndex(other => sameTarget(other, target)) === index);
      break;
    case 'reset':
      return { state: createCommentaryState(), changed: true };
    default:
      return { state, changed: false, error: 'unknown-intent' };
  }
  const changed = next.selected !== state.selected || next.cough !== state.cough
    || JSON.stringify(next.intercomTargets) !== JSON.stringify(state.intercomTargets || []);
  return { state: next, changed };
}

// Effective routing: intercom wins, then cough, then the selected On Air output.
function computeCommentaryRouting(config, state) {
  const intercomActive = state.intercomTargets.length > 0;
  const selected = state.selected && config.outputs[state.selected]?.target ? state.selected : null;
  const live = selected && !intercomActive && !state.cough ? selected : null;
  const talkTargets = intercomActive
    ? state.intercomTargets.map(t => ({ ...t }))
    : live ? [{ ...config.outputs[live].target }] : [];
  const camAudioLive = Boolean(config.camFeedId != null && (config.camAudio === 'mic'
    ? !state.cough
    : live && (config.camAudio === 'both' || config.camAudio === live)));
  return {
    selected,
    live,
    mutedBy: selected && !live ? (intercomActive ? 'intercom' : 'cough') : null,
    cough: state.cough,
    intercomActive,
    talkTargets,
    camAudioLive,
  };
}

// Payload pushed to every surface of this user (browser, panel, Companion).
function commentaryStatePayload(config, state) {
  const routing = computeCommentaryRouting(config, state);
  return {
    selected: routing.selected,
    live: routing.live,
    mutedBy: routing.mutedBy,
    cough: routing.cough,
    intercomActive: routing.intercomActive,
    camAudioLive: routing.camAudioLive,
    outputs: {
      a: { label: config.outputs.a.label, available: Boolean(config.outputs.a.target) },
      b: { label: config.outputs.b.label, available: Boolean(config.outputs.b.target) },
    },
  };
}

module.exports = {
  OUTPUTS,
  CAM_AUDIO_MODES,
  normalizeCommentaryConfig,
  validateCommentaryConfig,
  createCommentaryState,
  applyCommentaryIntent,
  computeCommentaryRouting,
  commentaryStatePayload,
};
