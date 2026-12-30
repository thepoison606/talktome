const db = require('./db');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { normalize: normalizeUserAudioSettings } = require('../../public/userAudioSettings');
const bridgeAudioLevels = require('../../public/bridgeAudioLevels');
const bridgeTalkTrigger = require('../../public/bridgeTalkTrigger');
const { normalizeCommentaryConfig } = require('./commentaryState');
const targetColors = new Set(require('../../public/targetColors.json').map(({ value }) => value));
const { loginNameKey, assertUniqueLoginNames } = require('./loginNames');

const BRIDGE_ENDPOINT_TEXT_LIMIT = 200;
const BRIDGE_TRIGGER_DEFAULT_THRESHOLD_DB = -45;
const BRIDGE_TRIGGER_MIN_THRESHOLD_DB = -120;
const BRIDGE_TRIGGER_MAX_THRESHOLD_DB = -10;

function hashBrowserSessionToken(token) {
  const normalized = typeof token === 'string' ? token.trim() : '';
  if (!normalized) return null;
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

function saveBrowserSession(token, session = {}) {
  const tokenHash = hashBrowserSessionToken(token);
  const kind = ['feed', 'user', 'admin'].includes(session.kind) ? session.kind : null;
  const identityId = Number(kind === 'feed' ? session.feedId : session.userId);
  const createdAt = Number(session.createdAt);
  const expiresAt = Number(session.expiresAt);
  if (!tokenHash || !kind || !Number.isInteger(identityId) || identityId < 1) {
    throw new Error('Invalid browser session identity');
  }
  if (!Number.isFinite(createdAt) || !Number.isFinite(expiresAt) || expiresAt <= createdAt) {
    throw new Error('Invalid browser session lifetime');
  }

  db.prepare(`
    INSERT INTO browser_sessions
      (token_hash, kind, identity_id, name, source, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(token_hash) DO UPDATE SET
      kind = excluded.kind,
      identity_id = excluded.identity_id,
      name = excluded.name,
      source = excluded.source,
      created_at = excluded.created_at,
      expires_at = excluded.expires_at
  `).run(
    tokenHash,
    kind,
    identityId,
    String(session.name || ''),
    String(session.source || 'password'),
    createdAt,
    expiresAt
  );
}

function getBrowserSessionByToken(token) {
  const tokenHash = hashBrowserSessionToken(token);
  if (!tokenHash) return null;
  const row = db.prepare(`
    SELECT kind, identity_id, name, source, created_at, expires_at
    FROM browser_sessions
    WHERE token_hash = ?
  `).get(tokenHash);
  if (!row) return null;
  return {
    kind: row.kind,
    userId: ['user', 'admin'].includes(row.kind) ? Number(row.identity_id) : undefined,
    feedId: row.kind === 'feed' ? Number(row.identity_id) : undefined,
    name: row.name,
    source: row.source,
    createdAt: Number(row.created_at),
    expiresAt: Number(row.expires_at),
  };
}

function deleteBrowserSession(token) {
  const tokenHash = hashBrowserSessionToken(token);
  if (!tokenHash) return false;
  return db.prepare('DELETE FROM browser_sessions WHERE token_hash = ?')
    .run(tokenHash).changes > 0;
}

function purgeExpiredBrowserSessions(now = Date.now()) {
  return db.prepare('DELETE FROM browser_sessions WHERE expires_at <= ?')
    .run(Number(now)).changes;
}

function normalizeBridgeText(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim().slice(0, BRIDGE_ENDPOINT_TEXT_LIMIT);
}

function normalizeBridgeAudioDeviceId(value) {
  // The Bridge uses the full native identifier to reopen the device.
  return String(value ?? '').trim();
}

function normalizeBridgeChannel(value, label) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1) {
    throw new Error(`${label} must be a positive integer`);
  }
  return number;
}

function validateBridgePair(left, right, label) {
  if ((left === null) !== (right === null)) {
    throw new Error(`${label} channel selection must include left and right channels`);
  }
  if (left !== null && right !== left && right !== left + 1) {
    throw new Error(`${label} channel selection must use one mono channel or an adjacent stereo pair`);
  }
}

function validateOptionalBridgeDeviceChannel(device, leftChannel, label) {
  if (device && leftChannel === null) {
    throw new Error(`${label} channel is required when ${label.toLowerCase()} device is set`);
  }
  if (!device && leftChannel !== null) {
    throw new Error(`${label} device is required when ${label.toLowerCase()} channel is set`);
  }
}

function normalizeBridgeTriggerMode(value) {
  const mode = String(value || '').trim().toLowerCase();
  return bridgeTalkTrigger.mode(mode);
}

function normalizeBridgeTriggerTargetType(value) {
  const type = String(value || '').trim().toLowerCase();
  return type === 'user' || type === 'conference' ? type : '';
}

function normalizeBridgeTriggerTargetId(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1) {
    throw new Error('Bridge level trigger target id must be a positive integer');
  }
  return number;
}

function normalizeBridgeTriggerThresholdDb(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return BRIDGE_TRIGGER_DEFAULT_THRESHOLD_DB;
  return Math.min(
    BRIDGE_TRIGGER_MAX_THRESHOLD_DB,
    Math.max(BRIDGE_TRIGGER_MIN_THRESHOLD_DB, number)
  );
}

function normalizeBridgeEndpointConfig(config = {}) {
  const enabled = Boolean(config.enabled);
  const bridgeDevice = normalizeBridgeText(config.bridgeDevice);
  const inputDevice = normalizeBridgeAudioDeviceId(config.inputDevice);
  const inputLeftChannel = normalizeBridgeChannel(config.inputLeftChannel, 'Input left channel');
  const inputRightChannel = normalizeBridgeChannel(config.inputRightChannel, 'Input right channel');
  const outputDevice = normalizeBridgeAudioDeviceId(config.outputDevice);
  const outputLeftChannel = normalizeBridgeChannel(config.outputLeftChannel, 'Output left channel');
  const outputRightChannel = normalizeBridgeChannel(config.outputRightChannel, 'Output right channel');
  const triggerMode = normalizeBridgeTriggerMode(config.triggerMode);
  const triggerTargetType = normalizeBridgeTriggerTargetType(config.triggerTargetType);
  const triggerTargetId = normalizeBridgeTriggerTargetId(config.triggerTargetId);
  const triggerTargets = bridgeTalkTrigger.targets(config.triggerTargets,
    triggerTargetType && triggerTargetId ? { type: triggerTargetType, id: triggerTargetId } : null,
    { strict: true });
  const triggerThresholdDb = normalizeBridgeTriggerThresholdDb(config.triggerThresholdDb);
  validateBridgePair(inputLeftChannel, inputRightChannel, 'Input');
  validateBridgePair(outputLeftChannel, outputRightChannel, 'Output');

  if (enabled) {
    if (!bridgeDevice) {
      throw new Error('Bridge device is required when bridge endpoint is enabled');
    }
    validateOptionalBridgeDeviceChannel(inputDevice, inputLeftChannel, 'Input');
    validateOptionalBridgeDeviceChannel(outputDevice, outputLeftChannel, 'Output');
    if (triggerMode !== 'external' && !triggerTargets.length) {
      throw new Error('Automatic talk trigger requires at least one user or conference target');
    }
  }

  return {
    enabled,
    bridgeDevice,
    inputDevice,
    inputLeftChannel,
    inputRightChannel,
    outputDevice,
    outputLeftChannel,
    outputRightChannel,
    triggerMode,
    triggerTargets,
    triggerTargetType: triggerTargets[0]?.type || '',
    triggerTargetId: triggerTargets[0]?.id ?? null,
    triggerThresholdDb,
  };
}

function normalizeFeedBridgeEndpointConfig(config = {}) {
  const enabled = Boolean(config.enabled);
  const bridgeDevice = normalizeBridgeText(config.bridgeDevice);
  const videoSource = normalizeBridgeText(config.videoSource);
  if (videoSource && !/^(ndi|omt|webcam):recv:[a-f0-9]{16}$/.test(videoSource)) {
    throw new Error('Video source must be a webcam, NDI or OMT input');
  }
  const inputDevice = normalizeBridgeAudioDeviceId(config.inputDevice);
  const inputLeftChannel = normalizeBridgeChannel(config.inputLeftChannel, 'Input left channel');
  const inputRightChannel = normalizeBridgeChannel(config.inputRightChannel, 'Input right channel');
  validateBridgePair(inputLeftChannel, inputRightChannel, 'Input');

  if (enabled) {
    if (!bridgeDevice) {
      throw new Error('Bridge device is required when bridge endpoint is enabled');
    }
    validateOptionalBridgeDeviceChannel(inputDevice, inputLeftChannel, 'Input');
  }

  return {
    enabled,
    bridgeDevice,
    inputDevice,
    videoSource,
    inputLeftChannel,
    inputRightChannel,
  };
}

function getAllUsers() {
  return db.prepare(`
    SELECT
      users.id,
      users.name,
      users.is_admin,
      users.is_superadmin,
      users.is_guest_profile,
      users.last_online_at,
      users.allow_target_rearrange,
      users.allow_target_add_remove,
      COALESCE(user_bridge_endpoints.enabled, 0) AS bridge_enabled,
      COALESCE(user_bridge_endpoints.bridge_device, '') AS bridge_device,
      COALESCE(user_bridge_endpoints.input_device, '') AS bridge_input_device,
      user_bridge_endpoints.input_left_channel AS bridge_input_left_channel,
      user_bridge_endpoints.input_right_channel AS bridge_input_right_channel,
      COALESCE(user_bridge_endpoints.output_device, '') AS bridge_output_device,
      user_bridge_endpoints.output_left_channel AS bridge_output_left_channel,
      user_bridge_endpoints.output_right_channel AS bridge_output_right_channel,
      COALESCE(user_bridge_endpoints.trigger_mode, 'external') AS bridge_trigger_mode,
      COALESCE(user_bridge_endpoints.trigger_target_type, '') AS bridge_trigger_target_type,
      user_bridge_endpoints.trigger_target_id AS bridge_trigger_target_id,
      user_bridge_endpoints.trigger_targets AS bridge_trigger_targets,
      COALESCE(user_bridge_endpoints.trigger_threshold_db, -45) AS bridge_trigger_threshold_db,
      user_bridge_endpoints.updated_at AS bridge_updated_at,
      COALESCE(user_commentary.enabled, 0) AS commentary_enabled,
      user_commentary.picture_feed_id AS commentary_picture_feed_id,
      user_commentary.extra_feed_id AS commentary_extra_feed_id,
      user_commentary.cam_feed_id AS commentary_cam_feed_id,
      COALESCE(user_commentary.cam_audio, 'a') AS commentary_cam_audio,
      user_commentary.onair_a_target AS commentary_onair_a_target,
      COALESCE(user_commentary.onair_a_label, '') AS commentary_onair_a_label,
      user_commentary.onair_b_target AS commentary_onair_b_target,
      COALESCE(user_commentary.onair_b_label, '') AS commentary_onair_b_label,
      COALESCE(user_commentary.allow_latch, 0) AS commentary_allow_latch
    FROM users
    LEFT JOIN user_bridge_endpoints ON user_bridge_endpoints.user_id = users.id
    LEFT JOIN user_commentary ON user_commentary.user_id = users.id
    ORDER BY users.is_guest_profile, users.name COLLATE NOCASE
  `).all();
}

function getUserById(id) {
  return db.prepare(`
    SELECT
      users.id,
      users.name,
      users.is_admin,
      users.is_superadmin,
      users.admin_must_change,
      users.is_guest_profile,
      users.last_online_at,
      users.allow_target_rearrange,
      users.allow_target_add_remove,
      COALESCE(user_bridge_endpoints.enabled, 0) AS bridge_enabled,
      COALESCE(user_bridge_endpoints.bridge_device, '') AS bridge_device,
      COALESCE(user_bridge_endpoints.input_device, '') AS bridge_input_device,
      user_bridge_endpoints.input_left_channel AS bridge_input_left_channel,
      user_bridge_endpoints.input_right_channel AS bridge_input_right_channel,
      COALESCE(user_bridge_endpoints.output_device, '') AS bridge_output_device,
      user_bridge_endpoints.output_left_channel AS bridge_output_left_channel,
      user_bridge_endpoints.output_right_channel AS bridge_output_right_channel,
      COALESCE(user_bridge_endpoints.trigger_mode, 'external') AS bridge_trigger_mode,
      COALESCE(user_bridge_endpoints.trigger_target_type, '') AS bridge_trigger_target_type,
      user_bridge_endpoints.trigger_target_id AS bridge_trigger_target_id,
      user_bridge_endpoints.trigger_targets AS bridge_trigger_targets,
      COALESCE(user_bridge_endpoints.trigger_threshold_db, -45) AS bridge_trigger_threshold_db,
      user_bridge_endpoints.updated_at AS bridge_updated_at,
      COALESCE(user_commentary.enabled, 0) AS commentary_enabled,
      user_commentary.picture_feed_id AS commentary_picture_feed_id,
      user_commentary.extra_feed_id AS commentary_extra_feed_id,
      user_commentary.cam_feed_id AS commentary_cam_feed_id,
      COALESCE(user_commentary.cam_audio, 'a') AS commentary_cam_audio,
      user_commentary.onair_a_target AS commentary_onair_a_target,
      COALESCE(user_commentary.onair_a_label, '') AS commentary_onair_a_label,
      user_commentary.onair_b_target AS commentary_onair_b_target,
      COALESCE(user_commentary.onair_b_label, '') AS commentary_onair_b_label,
      COALESCE(user_commentary.allow_latch, 0) AS commentary_allow_latch
    FROM users
    LEFT JOIN user_bridge_endpoints ON user_bridge_endpoints.user_id = users.id
    LEFT JOIN user_commentary ON user_commentary.user_id = users.id
    WHERE users.id = ?
  `).get(id);
}

function updateUserTargetRearrangePermission(userId, allowed) {
  if (allowed !== null && typeof allowed !== 'boolean') {
    throw new Error('allowTargetRearrange must be boolean or null');
  }
  return db.prepare('UPDATE users SET allow_target_rearrange = ? WHERE id = ?')
    .run(allowed === null ? null : allowed ? 1 : 0, userId).changes > 0;
}

function updateUserTargetAddRemovePermission(userId, allowed) {
  if (allowed !== null && typeof allowed !== 'boolean') throw new Error('allowTargetAddRemove must be boolean or null');
  return db.prepare('UPDATE users SET allow_target_add_remove = ? WHERE id = ?')
    .run(allowed === null ? null : allowed ? 1 : 0, userId).changes > 0;
}

function getUserAudioSettings(userId) {
  const row = db.prepare('SELECT audio_settings FROM users WHERE id = ?').get(userId);
  if (!row) return null;
  try {
    return normalizeUserAudioSettings(JSON.parse(row.audio_settings || '{}'), { partial: true });
  } catch {
    return {};
  }
}

function updateUserAudioSettings(userId, settings) {
  const normalized = normalizeUserAudioSettings(settings, { strict: true, partial: true });
  // Older clients and the audio-only editor do not send layout preferences.
  const layoutKeys = ['bigMainButton', 'tapToLock'].filter(key => !Object.hasOwn(normalized, key));
  if (layoutKeys.length) {
    const previous = getUserAudioSettings(userId);
    for (const key of layoutKeys) {
      if (typeof previous?.[key] === 'boolean') normalized[key] = previous[key];
    }
  }
  const result = db.prepare('UPDATE users SET audio_settings = ? WHERE id = ?')
    .run(JSON.stringify(normalized), userId);
  return result.changes > 0 ? normalized : null;
}

function getUserPanelSettings(userId) {
  const row = db.prepare('SELECT panel_settings FROM users WHERE id = ?').get(userId);
  try { return JSON.parse(row?.panel_settings || '{}'); } catch { return {}; }
}

function updateUserPanelSettings(userId, settings) {
  db.prepare('UPDATE users SET panel_settings = ? WHERE id = ?').run(JSON.stringify(settings), userId);
}

function mergeUserTargetAudioStates(userId, states = []) {
  const insert = db.prepare(`
    INSERT INTO user_target_audio_state (user_id, target_type, target_id, muted, volume, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, target_type, target_id) DO UPDATE SET
      muted = excluded.muted, volume = excluded.volume, updated_at = excluded.updated_at
  `);
  db.transaction(() => {
    for (const state of normalizeUserTargetAudioStates(states)) {
      insert.run(Number(userId), state.targetType, state.targetId, state.muted ? 1 : 0, state.volume, new Date().toISOString());
    }
  })();
}

function bridgeEndpointTable(kind) {
  if (!['user', 'feed'].includes(kind)) throw new Error('Invalid bridge port kind');
  return `${kind}_bridge_endpoints`;
}

function getBridgePortAudioLevels(kind, id) {
  const row = db.prepare(`SELECT audio_levels FROM ${bridgeEndpointTable(kind)} WHERE ${kind}_id = ?`).get(id);
  try { return bridgeAudioLevels.normalize(JSON.parse(row?.audio_levels || '{}')); }
  catch { return bridgeAudioLevels.normalize(); }
}

function updateBridgePortAudioLevel(kind, id, direction, value) {
  if (kind === 'feed' && direction === 'output') throw new Error('Feeds have no output');
  const previous = getBridgePortAudioLevels(kind, id);
  const merged = direction === 'input' && value && typeof value === 'object' && !Array.isArray(value) && !Object.prototype.hasOwnProperty.call(value, 'noiseSuppression')
    ? { ...value, noiseSuppression: previous.input.noiseSuppression || false } : value;
  const level = bridgeAudioLevels.normalizeLevel(merged, direction, { strict: true });
  const levels = { ...previous, [direction]: level };
  const result = db.prepare(`UPDATE ${bridgeEndpointTable(kind)} SET audio_levels = ? WHERE ${kind}_id = ?`)
    .run(JSON.stringify(levels), id);
  if (!result.changes) throw new Error('Bridge endpoint not found');
  return levels;
}

function getBridgeEndpointsForDevice(bridgeDevice) {
  const normalizedBridgeDevice = normalizeBridgeText(bridgeDevice);
  if (!normalizedBridgeDevice) return [];

  return db.prepare(`
    SELECT
      users.id AS user_id,
      users.name AS user_name,
      user_bridge_endpoints.bridge_device,
      user_bridge_endpoints.input_device,
      user_bridge_endpoints.input_left_channel,
      user_bridge_endpoints.input_right_channel,
      user_bridge_endpoints.output_device,
      user_bridge_endpoints.output_left_channel,
      user_bridge_endpoints.output_right_channel,
      COALESCE(user_bridge_endpoints.trigger_mode, 'external') AS trigger_mode,
      COALESCE(user_bridge_endpoints.trigger_target_type, '') AS trigger_target_type,
      user_bridge_endpoints.trigger_target_id,
      user_bridge_endpoints.trigger_targets,
      COALESCE(user_bridge_endpoints.trigger_threshold_db, -45) AS trigger_threshold_db,
      user_bridge_endpoints.updated_at
    FROM user_bridge_endpoints
    JOIN users ON users.id = user_bridge_endpoints.user_id
    WHERE user_bridge_endpoints.enabled = 1
      AND user_bridge_endpoints.bridge_device = ?
      AND users.is_superadmin = 0
      AND users.is_guest_profile = 0
    ORDER BY users.name COLLATE NOCASE, users.id
  `).all(normalizedBridgeDevice);
}

function getFeedBridgeEndpointsForDevice(bridgeDevice) {
  const normalizedBridgeDevice = normalizeBridgeText(bridgeDevice);
  if (!normalizedBridgeDevice) return [];

  return db.prepare(`
    SELECT
      feeds.id AS feed_id,
      feeds.name AS feed_name,
      feed_bridge_endpoints.bridge_device,
      feed_bridge_endpoints.input_device,
      feed_bridge_endpoints.input_left_channel,
      feed_bridge_endpoints.input_right_channel,
      feed_bridge_endpoints.video_source,
      feed_bridge_endpoints.updated_at
    FROM feed_bridge_endpoints
    JOIN feeds ON feeds.id = feed_bridge_endpoints.feed_id
    WHERE feed_bridge_endpoints.enabled = 1
      AND feed_bridge_endpoints.bridge_device = ?
    ORDER BY feeds.name COLLATE NOCASE, feeds.id
  `).all(normalizedBridgeDevice);
}

function getAllConferences() {
  return db.prepare('SELECT id, name FROM conferences').all();
}

function getAllFeeds() {
  return db.prepare(`
    SELECT
      feeds.id,
      feeds.name,
      feeds.allow_feed_video,
      COALESCE(feed_bridge_endpoints.enabled, 0) AS bridge_enabled,
      COALESCE(feed_bridge_endpoints.bridge_device, '') AS bridge_device,
      COALESCE(feed_bridge_endpoints.input_device, '') AS bridge_input_device,
      feed_bridge_endpoints.input_left_channel AS bridge_input_left_channel,
      feed_bridge_endpoints.input_right_channel AS bridge_input_right_channel,
      COALESCE(feed_bridge_endpoints.video_source, '') AS bridge_video_source,
      feed_bridge_endpoints.updated_at AS bridge_updated_at
    FROM feeds
    LEFT JOIN feed_bridge_endpoints ON feed_bridge_endpoints.feed_id = feeds.id
    ORDER BY feeds.name COLLATE NOCASE
  `).all();
}

function getFeedById(id) {
  return db.prepare('SELECT id, name, allow_feed_video FROM feeds WHERE id = ?').get(id) || null;
}

function updateFeedVideoPermission(id, allowed) {
  if (allowed !== null && typeof allowed !== 'boolean') throw new Error('allowFeedVideo must be boolean or null');
  return db.prepare('UPDATE feeds SET allow_feed_video = ? WHERE id = ?')
    .run(allowed === null ? null : allowed ? 1 : 0, id).changes > 0;
}

function normalizeProductionName(value) {
  const name = String(value || '').trim();
  if (!name) throw new Error('Production name is required');
  if (name.length > 100) throw new Error('Production name must be 100 characters or fewer');
  return name;
}

function getAllProductions() {
  return db.prepare(`
    SELECT
      p.id,
      p.name,
      p.is_primary,
      p.created_at,
      p.updated_at,
      COUNT(DISTINCT pu.user_id) AS member_count,
      COUNT(DISTINCT pc.conference_id) AS conference_count,
      COUNT(DISTINCT pf.feed_id) AS feed_count
    FROM productions p
    LEFT JOIN production_users pu ON pu.production_id = p.id
    LEFT JOIN production_conferences pc ON pc.production_id = p.id
    LEFT JOIN production_feeds pf ON pf.production_id = p.id
    GROUP BY p.id
    ORDER BY p.is_primary DESC, p.name COLLATE NOCASE, p.id
  `).all().map((row) => ({ ...row, isPrimary: Boolean(row.is_primary) }));
}

function getProductionById(productionId) {
  const production = db.prepare(`
    SELECT id, name, is_primary, created_at, updated_at
    FROM productions
    WHERE id = ?
  `).get(Number(productionId));
  return production ? { ...production, isPrimary: Boolean(production.is_primary) } : null;
}

function getPrimaryProduction() {
  const production = db.prepare(`
    SELECT id, name, is_primary, created_at, updated_at
    FROM productions
    ORDER BY is_primary DESC, name COLLATE NOCASE, id
    LIMIT 1
  `).get();
  return production ? { ...production, isPrimary: Boolean(production.is_primary) } : null;
}

function materializePrimaryProductionFromGlobal() {
  const existing = getPrimaryProduction();
  if (existing) {
    if (!existing.isPrimary) {
      db.prepare('UPDATE productions SET is_primary = 1 WHERE id = ?').run(Number(existing.id));
    }
    return Number(existing.id);
  }

  let name = 'Default';
  let suffix = 2;
  while (db.prepare('SELECT 1 FROM productions WHERE name = ?').get(name)) name = `Default ${suffix++}`;
  const now = new Date().toISOString();
  const result = db.prepare(`
    INSERT INTO productions (name, is_primary, created_at, updated_at) VALUES (?, 1, ?, ?)
  `).run(name, now, now);
  const productionId = Number(result.lastInsertRowid);
  db.prepare(`INSERT OR IGNORE INTO production_users (production_id, user_id, is_admin)
    SELECT ?, id, 0 FROM users WHERE is_superadmin = 0`).run(productionId);
  db.prepare(`INSERT OR IGNORE INTO production_conferences (production_id, conference_id)
    SELECT ?, id FROM conferences`).run(productionId);
  db.prepare(`INSERT OR IGNORE INTO production_feeds (production_id, feed_id)
    SELECT ?, id FROM feeds`).run(productionId);
  db.prepare(`INSERT OR IGNORE INTO production_user_conference (production_id, user_id, conference_id)
    SELECT ?, membership.user_id, membership.conference_id
    FROM user_conference membership
    JOIN users user ON user.id = membership.user_id AND user.is_superadmin = 0`).run(productionId);
  db.prepare(`INSERT OR IGNORE INTO production_user_targets (production_id, user_id, target_type, target_id)
    SELECT ?, user_id, 'user', target_user FROM user_user_targets`).run(productionId);
  db.prepare(`INSERT OR IGNORE INTO production_user_targets (production_id, user_id, target_type, target_id)
    SELECT ?, user_id, 'feed', feed_id FROM user_feed_targets`).run(productionId);
  db.prepare(`INSERT OR IGNORE INTO production_target_order
      (production_id, user_id, target_type, target_id, position)
    SELECT ?, user_id, target_type, target_id, position FROM user_target_order
    WHERE target_type IN ('user', 'conference', 'feed')`).run(productionId);
  return productionId;
}

const ensureSingleProductionCatalog = db.transaction(() => {
  const productionId = materializePrimaryProductionFromGlobal();
  db.prepare(`INSERT OR IGNORE INTO production_users (production_id, user_id, is_admin)
    SELECT ?, id, 0 FROM users WHERE is_superadmin = 0`).run(productionId);
  db.prepare(`INSERT OR IGNORE INTO production_conferences (production_id, conference_id)
    SELECT ?, id FROM conferences`).run(productionId);
  db.prepare(`INSERT OR IGNORE INTO production_feeds (production_id, feed_id)
    SELECT ?, id FROM feeds`).run(productionId);
});

function getAllProductionMemberships() {
  return db.prepare('SELECT production_id, user_id FROM production_users').all();
}

function getProductionsForUser(userId) {
  return db.prepare(`
    SELECT p.id, p.name, pu.is_admin AS isAdmin
    FROM production_users pu
    JOIN productions p ON p.id = pu.production_id
    WHERE pu.user_id = ?
    ORDER BY p.is_primary DESC, p.name COLLATE NOCASE, p.id
  `).all(Number(userId)).map((row) => ({
    ...row,
    isAdmin: Boolean(row.isAdmin),
  }));
}

function getProductionsForFeed(feedId) {
  return db.prepare(`
    SELECT p.id, p.name
    FROM production_feeds pf
    JOIN productions p ON p.id = pf.production_id
    WHERE pf.feed_id = ?
    ORDER BY p.is_primary DESC, p.name COLLATE NOCASE, p.id
  `).all(Number(feedId));
}

function isUserInProduction(userId, productionId) {
  return Boolean(db.prepare(`
    SELECT 1
    FROM production_users
    WHERE production_id = ? AND user_id = ?
  `).get(Number(productionId), Number(userId)));
}

function isUserProductionAdmin(userId, productionId) {
  return Boolean(db.prepare(`
    SELECT 1
    FROM production_users
    WHERE production_id = ? AND user_id = ? AND is_admin = 1
  `).get(Number(productionId), Number(userId)));
}

function createProduction(name) {
  const now = new Date().toISOString();
  try {
    const result = db.prepare(`
      INSERT INTO productions (name, created_at, updated_at)
      VALUES (?, ?, ?)
    `).run(normalizeProductionName(name), now, now);
    return Number(result.lastInsertRowid);
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      throw new Error('Production name already exists');
    }
    throw err;
  }
}

function updateProductionName(productionId, name) {
  const result = db.prepare(`
    UPDATE productions
    SET name = ?, updated_at = ?
    WHERE id = ?
  `).run(normalizeProductionName(name), new Date().toISOString(), Number(productionId));
  return result.changes > 0;
}

function deleteProduction(productionId) {
  const id = Number(productionId);
  const remove = db.transaction(() => {
    const production = getProductionById(id);
    if (!production) return false;
    const remaining = db.prepare(`
      SELECT id FROM productions WHERE id != ? ORDER BY name COLLATE NOCASE, id LIMIT 1
    `).get(id);
    if (!remaining) throw new Error('The last production cannot be deleted');
    db.prepare('DELETE FROM production_user_conference WHERE production_id = ?').run(id);
    db.prepare('DELETE FROM production_target_order WHERE production_id = ?').run(id);
    db.prepare('DELETE FROM production_user_targets WHERE production_id = ?').run(id);
    db.prepare('DELETE FROM production_feeds WHERE production_id = ?').run(id);
    db.prepare('DELETE FROM production_conferences WHERE production_id = ?').run(id);
    db.prepare('DELETE FROM production_users WHERE production_id = ?').run(id);
    const deleted = db.prepare('DELETE FROM productions WHERE id = ?').run(id).changes > 0;
    if (deleted && production.is_primary) {
      db.prepare('UPDATE productions SET is_primary = 0').run();
      db.prepare('UPDATE productions SET is_primary = 1, updated_at = ? WHERE id = ?')
        .run(new Date().toISOString(), Number(remaining.id));
    }
    return deleted;
  });
  return remove();
}

function getProductionMembers(productionId) {
  return db.prepare(`
    SELECT u.id, u.name, u.is_guest_profile, pu.is_admin AS isProductionAdmin
    FROM production_users pu
    JOIN users u ON u.id = pu.user_id
    WHERE pu.production_id = ? AND u.is_superadmin = 0
    ORDER BY u.is_guest_profile, u.name COLLATE NOCASE
  `).all(Number(productionId)).map((row) => ({
    ...row,
    isProductionAdmin: Boolean(row.isProductionAdmin),
  }));
}

function setProductionUser(productionId, userId, { isAdmin = false } = {}) {
  const production = getProductionById(productionId);
  const user = getUserById(userId);
  if (!production) throw new Error('Production not found');
  if (!user || user.is_superadmin) throw new Error('User not found');
  db.prepare(`
    INSERT INTO production_users (production_id, user_id, is_admin)
    VALUES (?, ?, ?)
    ON CONFLICT(production_id, user_id) DO UPDATE SET is_admin = excluded.is_admin
  `).run(Number(productionId), Number(userId), isAdmin ? 1 : 0);
}

function removeProductionUser(productionId, userId) {
  const pid = Number(productionId);
  const uid = Number(userId);
  const remove = db.transaction(() => {
    db.prepare('DELETE FROM production_user_conference WHERE production_id = ? AND user_id = ?').run(pid, uid);
    db.prepare('DELETE FROM production_target_order WHERE production_id = ? AND user_id = ?').run(pid, uid);
    db.prepare('DELETE FROM production_user_targets WHERE production_id = ? AND user_id = ?').run(pid, uid);
    db.prepare("DELETE FROM production_target_order WHERE production_id = ? AND target_type = 'user' AND target_id = ?").run(pid, uid);
    db.prepare("DELETE FROM production_user_targets WHERE production_id = ? AND target_type = 'user' AND target_id = ?").run(pid, uid);
    return db.prepare('DELETE FROM production_users WHERE production_id = ? AND user_id = ?').run(pid, uid).changes > 0;
  });
  return remove();
}

function getProductionConferences(productionId) {
  return db.prepare(`
    SELECT c.id, c.name
    FROM production_conferences pc
    JOIN conferences c ON c.id = pc.conference_id
    WHERE pc.production_id = ?
    ORDER BY c.name COLLATE NOCASE
  `).all(Number(productionId));
}

function getProductionFeeds(productionId) {
  return db.prepare(`
    SELECT f.id, f.name
    FROM production_feeds pf
    JOIN feeds f ON f.id = pf.feed_id
    WHERE pf.production_id = ?
    ORDER BY f.name COLLATE NOCASE
  `).all(Number(productionId));
}

function setProductionConference(productionId, conferenceId) {
  const pid = Number(productionId);
  const cid = Number(conferenceId);
  if (!getProductionById(pid)) throw new Error('Production not found');
  if (!db.prepare('SELECT 1 FROM conferences WHERE id = ?').get(cid)) {
    throw new Error('Conference not found');
  }
  db.prepare(`
    INSERT OR IGNORE INTO production_conferences (production_id, conference_id)
    VALUES (?, ?)
  `).run(pid, cid);
}

function removeProductionConference(productionId, conferenceId) {
  const pid = Number(productionId);
  const cid = Number(conferenceId);
  const remove = db.transaction(() => {
    db.prepare(`DELETE FROM production_user_conference
      WHERE production_id = ? AND conference_id = ?`).run(pid, cid);
    db.prepare(`DELETE FROM production_user_targets
      WHERE production_id = ? AND target_type = 'conference' AND target_id = ?`).run(pid, cid);
    db.prepare(`DELETE FROM production_target_order
      WHERE production_id = ? AND target_type = 'conference' AND target_id = ?`).run(pid, cid);
    return db.prepare(`DELETE FROM production_conferences
      WHERE production_id = ? AND conference_id = ?`).run(pid, cid).changes > 0;
  });
  return remove();
}

function setProductionFeed(productionId, feedId) {
  const pid = Number(productionId);
  const fid = Number(feedId);
  if (!getProductionById(pid)) throw new Error('Production not found');
  if (!db.prepare('SELECT 1 FROM feeds WHERE id = ?').get(fid)) {
    throw new Error('Feed not found');
  }
  db.prepare(`
    INSERT OR IGNORE INTO production_feeds (production_id, feed_id)
    VALUES (?, ?)
  `).run(pid, fid);
}

function removeProductionFeed(productionId, feedId) {
  const pid = Number(productionId);
  const fid = Number(feedId);
  const remove = db.transaction(() => {
    db.prepare(`DELETE FROM production_user_targets
      WHERE production_id = ? AND target_type = 'feed' AND target_id = ?`).run(pid, fid);
    db.prepare(`DELETE FROM production_target_order
      WHERE production_id = ? AND target_type = 'feed' AND target_id = ?`).run(pid, fid);
    return db.prepare(`DELETE FROM production_feeds
      WHERE production_id = ? AND feed_id = ?`).run(pid, fid).changes > 0;
  });
  return remove();
}

function getProductionConferencesForUser(userId, productionId) {
  return getProductionTargets(userId, productionId)
    .filter(target => target.targetType === 'conference')
    .map(target => ({ id: target.targetId, name: target.name, canTalk: target.canTalk,
      ...(target.bridgeManaged ? { bridgeManaged: true } : {}) }));
}

function getProductionUsersForConference(conferenceId, productionId) {
  return getProductionMembers(productionId).filter(user => getProductionConferencesForUser(user.id, productionId)
    .some(conference => conference.id === Number(conferenceId)))
    .map(user => ({ id: user.id, name: user.name }));
}

function getAllConfiguredUsersForConference(conferenceId) {
  const manual = db.prepare(`SELECT DISTINCT u.id, u.name FROM users u
    JOIN production_user_conference membership ON membership.user_id = u.id AND membership.conference_id = ?
    WHERE u.is_superadmin = 0 AND u.is_guest_profile = 0`).all(Number(conferenceId));
  const members = new Map(manual.map(user => [Number(user.id), user]));
  for (const row of db.prepare('SELECT user_id FROM user_bridge_endpoints WHERE enabled = 1').all()) {
    if (getConfiguredBridgeTargetsForUser(row.user_id).some(target => target.targetType === 'conference' && target.targetId === Number(conferenceId))) {
      const user = getUserById(row.user_id);
      members.set(Number(user.id), { id: Number(user.id), name: user.name });
    }
  }
  return [...members.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function setProductionConferenceMembership(productionId, userId, conferenceId) {
  const pid = Number(productionId);
  const uid = Number(userId);
  const cid = Number(conferenceId);
  if (!isUserInProduction(uid, pid)) throw new Error('User is not a member of this production');
  if (!db.prepare(`SELECT 1 FROM production_conferences
    WHERE production_id = ? AND conference_id = ?`).get(pid, cid)) {
    throw new Error('Conference is not available in this production');
  }
  const add = db.transaction(() => {
    db.prepare(`INSERT OR IGNORE INTO production_user_conference
      (production_id, user_id, conference_id, can_talk) VALUES (?, ?, ?, 1)`).run(pid, uid, cid);
    db.prepare(`UPDATE production_user_conference SET can_talk = 1
      WHERE production_id = ? AND user_id = ? AND conference_id = ?`).run(pid, uid, cid);
    db.prepare(`DELETE FROM production_user_targets
      WHERE production_id = ? AND user_id = ? AND target_type = 'conference' AND target_id = ?`)
      .run(pid, uid, cid);
    const max = db.prepare(`SELECT COALESCE(MAX(position), -1) AS maxPos
      FROM production_target_order WHERE production_id = ? AND user_id = ?`).get(pid, uid).maxPos;
    db.prepare(`INSERT OR IGNORE INTO production_target_order
      (production_id, user_id, target_type, target_id, position)
      VALUES (?, ?, 'conference', ?, ?)`).run(pid, uid, cid, max + 1);
  });
  add();
}

function setProductionConferenceListenOnly(productionId, userId, conferenceId) {
  assertBridgeTargetEditable(userId, 'conference', conferenceId);
  const pid = Number(productionId);
  const uid = Number(userId);
  const cid = Number(conferenceId);
  if (!isUserInProduction(uid, pid)) throw new Error('User is not a member of this production');
  if (!db.prepare(`SELECT 1 FROM production_conferences
    WHERE production_id = ? AND conference_id = ?`).get(pid, cid)) {
    throw new Error('Conference is not available in this production');
  }
  const setListenOnly = db.transaction(() => {
    db.prepare(`INSERT INTO production_user_conference
      (production_id, user_id, conference_id, can_talk) VALUES (?, ?, ?, 0)
      ON CONFLICT(production_id, user_id, conference_id)
      DO UPDATE SET can_talk = 0`).run(pid, uid, cid);
    db.prepare(`DELETE FROM production_user_targets
      WHERE production_id = ? AND user_id = ? AND target_type = 'conference' AND target_id = ?`)
      .run(pid, uid, cid);
    const max = db.prepare(`SELECT COALESCE(MAX(position), -1) AS maxPos
      FROM production_target_order WHERE production_id = ? AND user_id = ?`).get(pid, uid).maxPos;
    db.prepare(`INSERT OR IGNORE INTO production_target_order
      (production_id, user_id, target_type, target_id, position)
      VALUES (?, ?, 'conference', ?, ?)`).run(pid, uid, cid, max + 1);
  });
  setListenOnly();
  return true;
}

function removeProductionConferenceMembership(productionId, userId, conferenceId) {
  assertBridgeTargetEditable(userId, 'conference', conferenceId);
  const pid = Number(productionId);
  const uid = Number(userId);
  const cid = Number(conferenceId);
  const remove = db.transaction(() => {
    db.prepare(`DELETE FROM production_user_conference
      WHERE production_id = ? AND user_id = ? AND conference_id = ?`).run(pid, uid, cid);
    db.prepare(`DELETE FROM production_user_targets
      WHERE production_id = ? AND user_id = ? AND target_type = 'conference' AND target_id = ?`)
      .run(pid, uid, cid);
    db.prepare(`DELETE FROM production_target_order
      WHERE production_id = ? AND user_id = ? AND target_type = 'conference' AND target_id = ?`)
      .run(pid, uid, cid);
  });
  remove();
}

function getProductionTargets(userId, productionId) {
  const manual = db.prepare(`
    SELECT targetType, targetId, name, canTalk
    FROM (
      SELECT 'user' AS targetType, t.target_id AS targetId, u.name AS name,
             1 AS canTalk, o.position AS position, t.rowid AS fallback
      FROM production_user_targets t
      JOIN users u ON t.target_type = 'user' AND u.id = t.target_id
        AND u.is_superadmin = 0 AND u.is_guest_profile = 0
      JOIN production_users target_member
        ON target_member.production_id = t.production_id AND target_member.user_id = t.target_id
      LEFT JOIN production_target_order o
        ON o.production_id = t.production_id AND o.user_id = t.user_id
       AND o.target_type = t.target_type AND o.target_id = t.target_id
      WHERE t.production_id = ? AND t.user_id = ? AND t.target_type = 'user'

      UNION ALL

      SELECT 'conference', membership.conference_id, c.name, membership.can_talk,
             o.position, membership.rowid
      FROM production_user_conference membership
      JOIN conferences c ON c.id = membership.conference_id
      LEFT JOIN production_target_order o
        ON o.production_id = membership.production_id AND o.user_id = membership.user_id
       AND o.target_type = 'conference' AND o.target_id = membership.conference_id
      WHERE membership.production_id = ? AND membership.user_id = ?

      UNION ALL

      SELECT 'feed', t.target_id, f.name, 0, o.position, t.rowid
      FROM production_user_targets t
      JOIN feeds f ON t.target_type = 'feed' AND f.id = t.target_id
      JOIN production_feeds available_feed
        ON available_feed.production_id = t.production_id AND available_feed.feed_id = t.target_id
      LEFT JOIN production_target_order o
        ON o.production_id = t.production_id AND o.user_id = t.user_id
       AND o.target_type = t.target_type AND o.target_id = t.target_id
      WHERE t.production_id = ? AND t.user_id = ? AND t.target_type = 'feed'
    )
    ORDER BY COALESCE(position, fallback)
  `).all(
    Number(productionId), Number(userId),
    Number(productionId), Number(userId),
    Number(productionId), Number(userId)
  ).map((target) => ({
    ...target,
    canTalk: Boolean(target.canTalk),
  }));
  const managed = isUserInProduction(userId, productionId)
    ? getConfiguredBridgeTargetsForUser(userId).filter(target => target.targetType === 'user'
      ? isUserInProduction(target.targetId, productionId)
      : Boolean(db.prepare('SELECT 1 FROM production_conferences WHERE production_id = ? AND conference_id = ?')
        .get(Number(productionId), target.targetId))) : [];
  if (isUserInProduction(userId, productionId)) {
    managed.push(...getConfiguredCommentaryTargetsForUser(userId)
      .filter(target => Boolean(productionHasFeedStmt.get(Number(productionId), target.targetId))));
  }
  const colors = new Map(db.prepare(`
    SELECT target_type, target_id, color FROM production_target_colors
    WHERE production_id = ? AND user_id = ?
  `).all(Number(productionId), Number(userId))
    .map(row => [`${row.target_type}:${row.target_id}`, row.color]));
  const targets = mergeBridgeTargets(manual, managed);
  if (managed.length) {
    // Managed targets are not in the query above, but have a saved position too.
    const positions = new Map(db.prepare(`
      SELECT target_type, target_id, position FROM production_target_order
      WHERE production_id = ? AND user_id = ?
    `).all(Number(productionId), Number(userId)).map(row => [`${row.target_type}:${row.target_id}`, row.position]));
    const position = target => positions.get(`${target.targetType}:${target.targetId}`) ?? Number.MAX_SAFE_INTEGER;
    targets.sort((a, b) => position(a) - position(b));
  }
  return targets.map(target => {
    const color = colors.get(`${target.targetType}:${target.targetId}`);
    return targetColors.has(color) ? { ...target, color } : target;
  });
}

const setProductionTargetColor = db.transaction((productionId, userId, targetType, targetId, color) => {
  const pid = Number(productionId);
  const uid = Number(userId);
  if (!Number.isSafeInteger(targetId) || targetId < 1 || (color !== null && !targetColors.has(color))) {
    throw new Error('Invalid target color change');
  }
  if (!isUserInProduction(uid, pid)
    || !getProductionTargets(uid, pid).some(target => target.targetType === targetType && target.targetId === targetId)) {
    const error = new Error('Target is not assigned in this production');
    error.statusCode = 404;
    throw error;
  }
  if (color === null) {
    db.prepare(`DELETE FROM production_target_colors
      WHERE production_id = ? AND user_id = ? AND target_type = ? AND target_id = ?`)
      .run(pid, uid, targetType, targetId);
  } else {
    db.prepare(`INSERT INTO production_target_colors (production_id, user_id, target_type, target_id, color)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (production_id, user_id, target_type, target_id) DO UPDATE SET color = excluded.color`)
      .run(pid, uid, targetType, targetId, color);
  }
});

function resetProductionTargetColors(productionId, userId) {
  return db.prepare(`
    DELETE FROM production_target_colors WHERE production_id = ? AND user_id = ?
    RETURNING target_type AS targetType, target_id AS targetId
  `).all(Number(productionId), Number(userId));
}

function getAvailableProductionTargets(userId, productionId) {
  if (!isUserInProduction(userId, productionId)) throw new Error('User is not a member of this production');
  const memberships = new Map(getProductionConferencesForUser(userId, productionId).map(c => [Number(c.id), c]));
  return [
    ...getProductionMembers(productionId).filter(u => !u.is_guest_profile && Number(u.id) !== Number(userId))
      .map(u => ({ targetType: 'user', targetId: Number(u.id), name: u.name, canTalk: true })),
    ...getProductionConferences(productionId).map(c => ({ targetType: 'conference', targetId: Number(c.id), name: c.name,
      canTalk: memberships.get(Number(c.id))?.canTalk ?? true })),
    ...getProductionFeeds(productionId).map(f => ({ targetType: 'feed', targetId: Number(f.id), name: f.name, canTalk: false })),
  ];
}

function editProductionTarget(productionId, userId, targetType, targetId, action) {
  return db.transaction(() => {
    const available = getAvailableProductionTargets(userId, productionId);
    if (!available.some(t => t.targetType === targetType && t.targetId === Number(targetId))) throw new Error('Target is not available in this production');
    const exists = getProductionTargets(userId, productionId).some(t => t.targetType === targetType && t.targetId === Number(targetId));
    if (action === 'add') {
      if (!exists) addProductionTarget(productionId, userId, targetType, targetId);
    } else if (action === 'remove') {
      if (exists) removeProductionTarget(productionId, userId, targetType, targetId);
    } else throw new Error('Invalid target action');
  })();
}

// Configuration catalog: Bridge endpoints are global, independent of panel layouts.
function getBridgeTargetsForUser(userId) {
  return [
    ...getAllUsers().filter(user => !user.is_superadmin && !user.is_guest_profile && Number(user.id) !== Number(userId))
      .map(user => ({ targetType: 'user', targetId: Number(user.id), name: user.name, canTalk: true })),
    ...getAllConferences().map(conference => ({ targetType: 'conference', targetId: Number(conference.id), name: conference.name, canTalk: true })),
  ].sort((a, b) => String(a.name).localeCompare(String(b.name), undefined, { sensitivity: 'base' }));
}

function getConfiguredBridgeTargetsForUser(userId) {
  const endpoint = db.prepare(`SELECT e.* FROM user_bridge_endpoints e JOIN users u ON u.id = e.user_id
    WHERE e.user_id = ? AND e.enabled = 1 AND u.is_superadmin = 0 AND u.is_guest_profile = 0`).get(Number(userId));
  if (!endpoint) return [];
  if (!['audio-level', 'always-on'].includes(endpoint.trigger_mode)) return [];
  const configured = bridgeTalkTrigger.targets(endpoint.trigger_targets,
    endpoint.trigger_target_type && endpoint.trigger_target_id
      ? { type: endpoint.trigger_target_type, id: endpoint.trigger_target_id } : null);
  return configured.flatMap(target => {
    if (target.type === 'user' && target.id === Number(userId)) return [];
    const entity = target.type === 'user'
      ? db.prepare('SELECT id, name FROM users WHERE id = ? AND is_superadmin = 0 AND is_guest_profile = 0').get(target.id)
      : db.prepare('SELECT id, name FROM conferences WHERE id = ?').get(target.id);
    return entity ? [{ targetType: target.type, targetId: Number(entity.id), name: entity.name, canTalk: true, bridgeManaged: true }] : [];
  });
}

// The picture feed of a commentary position is a managed target, like the
// targets of a Bridge trigger: it is shown for the user without a manual
// assignment (grey in the matrix). The feed must still be in the production.
function getConfiguredCommentaryTargetsForUser(userId) {
  const rows = db.prepare(`
    SELECT f.id AS feedId, f.name AS name
    FROM user_commentary c
    JOIN users u ON u.id = c.user_id
    JOIN feeds f ON f.id IN (c.picture_feed_id, c.extra_feed_id)
    WHERE c.user_id = ? AND c.enabled = 1 AND u.is_superadmin = 0 AND u.is_guest_profile = 0
    ORDER BY f.id = c.picture_feed_id DESC
  `).all(Number(userId));
  return rows.map(row => ({ targetType: 'feed', targetId: Number(row.feedId), name: row.name, canTalk: false,
    bridgeManaged: true, commentaryManaged: true }));
}

const productionHasFeedStmt = db.prepare('SELECT 1 FROM production_feeds WHERE production_id = ? AND feed_id = ?');

// Picture and extra feeds that are missing in a production of the user. The
// commentator gets no picture there, so Admin shows a hint.
function getCommentaryFeedGaps(userId) {
  return db.prepare(`
    SELECT f.name AS feed, p.name AS production
    FROM user_commentary c
    JOIN production_users member ON member.user_id = c.user_id
    JOIN productions p ON p.id = member.production_id
    JOIN feeds f ON f.id IN (c.picture_feed_id, c.extra_feed_id)
    WHERE c.user_id = ? AND c.enabled = 1
      AND NOT EXISTS (SELECT 1 FROM production_feeds pf WHERE pf.production_id = p.id AND pf.feed_id = f.id)
    ORDER BY p.name COLLATE NOCASE, f.name COLLATE NOCASE
  `).all(Number(userId));
}

function mergeBridgeTargets(manual, managed) {
  const result = new Map(manual.map(target => [`${target.targetType}:${target.targetId}`, target]));
  for (const target of managed) {
    const key = `${target.targetType}:${target.targetId}`;
    result.set(key, { ...result.get(key), ...target, manualAssigned: result.has(key) && (!result.get(key).bridgeManaged || result.get(key).manualAssigned === true) });
  }
  return [...result.values()];
}

function getBridgePanelTargetsForUser(userId) {
  const manual = getProductionsForUser(userId).flatMap(production => getProductionTargets(userId, production.id));
  return mergeBridgeTargets(manual, [...getConfiguredBridgeTargetsForUser(userId), ...getConfiguredCommentaryTargetsForUser(userId)]);
}

function assertBridgeTargetEditable(userId, targetType, targetId) {
  if (getConfiguredBridgeTargetsForUser(userId).some(target => target.targetType === targetType && target.targetId === Number(targetId))) {
    const error = new Error('Configured by Bridge; change this target in the user’s Bridge configuration');
    error.statusCode = 409;
    throw error;
  }
  if (getConfiguredCommentaryTargetsForUser(userId).some(target => target.targetType === targetType && target.targetId === Number(targetId))) {
    const error = new Error('Configured by the commentary position; change the picture feed in the user’s commentary settings');
    error.statusCode = 409;
    throw error;
  }
}

function getPrimaryProductionTargets(userId) {
  const primaryProduction = getPrimaryProduction();
  return primaryProduction
    ? getProductionTargets(userId, primaryProduction.id)
    : getUserTargets(userId);
}

function validateProductionTarget(productionId, userId, targetType, targetId) {
  const pid = Number(productionId);
  const uid = Number(userId);
  const tid = Number(targetId);
  if (!isUserInProduction(uid, pid)) throw new Error('User is not a member of this production');
  if (targetType === 'user') {
    if (uid === tid) throw new Error('A user cannot target itself');
    const target = getUserById(tid);
    if (!target || target.is_superadmin || target.is_guest_profile || !isUserInProduction(tid, pid)) {
      throw new Error('Target user is not available in this production');
    }
  } else if (targetType === 'conference') {
    if (!db.prepare(`SELECT 1 FROM production_user_conference
      WHERE production_id = ? AND user_id = ? AND conference_id = ?`).get(pid, uid, tid)) {
      throw new Error('User is not a member of this conference in the production');
    }
  } else if (targetType === 'feed') {
    if (!db.prepare(`SELECT 1 FROM production_feeds
      WHERE production_id = ? AND feed_id = ?`).get(pid, tid)) {
      throw new Error('Feed is not available in this production');
    }
  } else {
    throw new Error('Unsupported target type');
  }
}

function addProductionTarget(productionId, userId, targetType, targetId) {
  if (targetType === 'conference') {
    setProductionConferenceMembership(productionId, userId, targetId);
    return;
  }
  validateProductionTarget(productionId, userId, targetType, targetId);
  const pid = Number(productionId);
  const uid = Number(userId);
  const tid = Number(targetId);
  const add = db.transaction(() => {
    db.prepare(`
      INSERT OR IGNORE INTO production_user_targets (production_id, user_id, target_type, target_id)
      VALUES (?, ?, ?, ?)
    `).run(pid, uid, targetType, tid);
    const max = db.prepare(`
      SELECT COALESCE(MAX(position), -1) AS maxPos
      FROM production_target_order
      WHERE production_id = ? AND user_id = ?
    `).get(pid, uid).maxPos;
    db.prepare(`
      INSERT OR IGNORE INTO production_target_order (production_id, user_id, target_type, target_id, position)
      VALUES (?, ?, ?, ?, ?)
    `).run(pid, uid, targetType, tid, max + 1);
  });
  add();
}

function connectProductionMatrixTargets(productionId, userId = null, target = null) {
  return updateProductionMatrixTargets(productionId, userId, target, false);
}

function disconnectProductionMatrixTargets(productionId, userId = null, target = null) {
  return updateProductionMatrixTargets(productionId, userId, target, true);
}

function updateProductionMatrixTargets(productionId, userId, selectedTarget, disconnect) {
  const pid = Number(productionId);
  if (!Number.isSafeInteger(pid) || !getProductionById(pid)) throw new Error('Production not found');
  const update = db.transaction(() => {
    const members = getProductionMembers(pid);
    const uid = userId === null ? null : Number(userId);
    if (uid !== null && (!Number.isSafeInteger(uid) || !members.some(user => user.id === uid))) {
      throw new Error('User is not a member of this production');
    }
    const rows = uid === null ? members : members.filter(user => user.id === uid);
    const columns = [
      ...members.filter(user => !user.is_guest_profile).map(user => ({ targetType: 'user', targetId: user.id })),
      ...getProductionConferences(pid).map(conference => ({ targetType: 'conference', targetId: conference.id })),
      ...getProductionFeeds(pid).map(feed => ({ targetType: 'feed', targetId: feed.id })),
    ];
    const targets = selectedTarget === null ? columns : columns.filter((column) => (
      column.targetType === selectedTarget.targetType && column.targetId === Number(selectedTarget.targetId)
    ));
    if (selectedTarget !== null && targets.length === 0) {
      throw new Error('Target is not available in this production');
    }
    const userIds = new Set();
    const conferenceIds = new Set();
    let connections = 0;
    for (const user of rows) {
      const existing = new Map(getProductionTargets(user.id, pid).map(target => [
        `${target.targetType}:${target.targetId}`, target,
      ]));
      for (const target of targets) {
        if (target.targetType === 'user' && target.targetId === user.id) continue;
        const current = existing.get(`${target.targetType}:${target.targetId}`);
        if (current?.bridgeManaged) continue;
        if (disconnect) {
          if (!current) continue;
          removeProductionTarget(pid, user.id, target.targetType, target.targetId);
        } else {
          if (current && (target.targetType !== 'conference' || current.canTalk)) continue;
          addProductionTarget(pid, user.id, target.targetType, target.targetId);
        }
        connections++;
        userIds.add(user.id);
        if (target.targetType === 'conference') conferenceIds.add(target.targetId);
      }
    }
    return { connections, userIds: [...userIds], conferenceIds: [...conferenceIds] };
  });
  return update();
}

function removeProductionTarget(productionId, userId, targetType, targetId) {
  assertBridgeTargetEditable(userId, targetType, targetId);
  if (targetType === 'conference') {
    removeProductionConferenceMembership(productionId, userId, targetId);
    return;
  }
  const pid = Number(productionId);
  const uid = Number(userId);
  const tid = Number(targetId);
  const remove = db.transaction(() => {
    db.prepare(`DELETE FROM production_user_targets
      WHERE production_id = ? AND user_id = ? AND target_type = ? AND target_id = ?`)
      .run(pid, uid, targetType, tid);
    db.prepare(`DELETE FROM production_target_order
      WHERE production_id = ? AND user_id = ? AND target_type = ? AND target_id = ?`)
      .run(pid, uid, targetType, tid);
  });
  remove();
}

function updateProductionTargetOrder(productionId, userId, items) {
  const pid = Number(productionId);
  const uid = Number(userId);
  const reorder = db.transaction(() => {
    db.prepare('DELETE FROM production_target_order WHERE production_id = ? AND user_id = ?').run(pid, uid);
    items.forEach((item, index) => {
      validateProductionTarget(pid, uid, item.targetType, item.targetId);
      db.prepare(`
        INSERT INTO production_target_order (production_id, user_id, target_type, target_id, position)
        VALUES (?, ?, ?, ?, ?)
      `).run(pid, uid, item.targetType, Number(item.targetId), index);
    });
  });
  reorder();
}

function exportDatabaseSnapshot() {
  return {
    productions: db.prepare(`
      SELECT id, name, is_primary, created_at, updated_at
      FROM productions
      ORDER BY is_primary DESC, name COLLATE NOCASE, id
    `).all(),
    productionUsers: db.prepare(`
      SELECT production_id, user_id, is_admin
      FROM production_users
      ORDER BY production_id, user_id
    `).all(),
    productionConferences: db.prepare(`
      SELECT production_id, conference_id
      FROM production_conferences
      ORDER BY production_id, conference_id
    `).all(),
    productionFeeds: db.prepare(`
      SELECT production_id, feed_id
      FROM production_feeds
      ORDER BY production_id, feed_id
    `).all(),
    productionConferenceMemberships: db.prepare(`
      SELECT production_id, user_id, conference_id, can_talk
      FROM production_user_conference
      ORDER BY production_id, conference_id, user_id
    `).all(),
    productionUserTargets: db.prepare(`
      SELECT production_id, user_id, target_type, target_id
      FROM production_user_targets
      ORDER BY production_id, user_id, target_type, target_id
    `).all(),
    productionTargetColors: db.prepare(`
      SELECT production_id, user_id, target_type, target_id, color
      FROM production_target_colors
      ORDER BY production_id, user_id, target_type, target_id
    `).all(),
    productionTargetOrder: db.prepare(`
      SELECT production_id, user_id, target_type, target_id, position
      FROM production_target_order
      ORDER BY production_id, user_id, position
    `).all(),
    users: db.prepare(`
      SELECT id, name, password, is_admin, is_superadmin, admin_must_change, is_guest_profile, login_token_hash, last_online_at, audio_settings, panel_settings, allow_target_rearrange, allow_target_add_remove
      FROM users
      ORDER BY id
    `).all(),
    conferences: db.prepare(`
      SELECT id, name
      FROM conferences
      ORDER BY id
    `).all(),
    feeds: db.prepare(`
      SELECT id, name, password, login_token_hash, allow_feed_video
      FROM feeds
      ORDER BY id
    `).all(),
    userConference: db.prepare(`
      SELECT user_id, conference_id
      FROM user_conference
      ORDER BY user_id, conference_id
    `).all(),
    userUserTargets: db.prepare(`
      SELECT user_id, target_user
      FROM user_user_targets
      ORDER BY user_id, target_user
    `).all(),
    userConfTargets: db.prepare(`
      SELECT user_id, target_conf
      FROM user_conf_targets
      ORDER BY user_id, target_conf
    `).all(),
    userFeedTargets: db.prepare(`
      SELECT user_id, feed_id
      FROM user_feed_targets
      ORDER BY user_id, feed_id
    `).all(),
    userTargetOrder: db.prepare(`
      SELECT user_id, target_type, target_id, position
      FROM user_target_order
      ORDER BY user_id, position, target_type, target_id
    `).all(),
    userTargetAudioState: db.prepare(`
      SELECT user_id, target_type, target_id, muted, volume, updated_at
      FROM user_target_audio_state
      ORDER BY user_id, target_type, target_id
    `).all(),
    userBridgeEndpoints: db.prepare(`
      SELECT
        user_id,
        enabled,
        bridge_device,
        production_id,
        input_device,
        input_left_channel,
        input_right_channel,
        output_device,
        output_left_channel,
        output_right_channel,
        trigger_mode,
        trigger_target_type,
        trigger_target_id,
        trigger_targets,
        trigger_threshold_db,
        audio_levels,
        updated_at
      FROM user_bridge_endpoints
      ORDER BY user_id
    `).all(),
    userCommentary: db.prepare(`
      SELECT user_id, enabled, picture_feed_id, extra_feed_id, cam_feed_id, cam_audio,
        onair_a_target, onair_a_label, onair_b_target, onair_b_label, allow_latch, updated_at
      FROM user_commentary
      ORDER BY user_id
    `).all(),
    feedBridgeEndpoints: db.prepare(`
      SELECT
        feed_id,
        enabled,
        bridge_device,
        production_id,
        input_device,
        input_left_channel,
        input_right_channel,
        video_source,
        audio_levels,
        updated_at
      FROM feed_bridge_endpoints
      ORDER BY feed_id
    `).all(),
  };
}

function importDatabaseSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') {
    throw new Error('Invalid database snapshot');
  }

  const users = Array.isArray(snapshot.users) ? snapshot.users : null;
  const conferences = Array.isArray(snapshot.conferences) ? snapshot.conferences : null;
  const feeds = Array.isArray(snapshot.feeds) ? snapshot.feeds : null;
  const userConference = Array.isArray(snapshot.userConference) ? snapshot.userConference : [];
  const userUserTargets = Array.isArray(snapshot.userUserTargets) ? snapshot.userUserTargets : [];
  const userConfTargets = Array.isArray(snapshot.userConfTargets) ? snapshot.userConfTargets : [];
  const userFeedTargets = Array.isArray(snapshot.userFeedTargets) ? snapshot.userFeedTargets : [];
  const userTargetOrder = Array.isArray(snapshot.userTargetOrder) ? snapshot.userTargetOrder : [];
  const userTargetAudioState = Array.isArray(snapshot.userTargetAudioState) ? snapshot.userTargetAudioState : [];
  const userBridgeEndpoints = Array.isArray(snapshot.userBridgeEndpoints) ? snapshot.userBridgeEndpoints : [];
  const userCommentary = Array.isArray(snapshot.userCommentary) ? snapshot.userCommentary : [];
  const feedBridgeEndpoints = Array.isArray(snapshot.feedBridgeEndpoints) ? snapshot.feedBridgeEndpoints : [];
  const productions = Array.isArray(snapshot.productions) ? snapshot.productions : [];
  const productionUsers = Array.isArray(snapshot.productionUsers) ? snapshot.productionUsers : [];
  const hasProductionScopeCollections = Array.isArray(snapshot.productionConferences)
    && Array.isArray(snapshot.productionFeeds)
    && Array.isArray(snapshot.productionConferenceMemberships);
  const productionConferences = Array.isArray(snapshot.productionConferences) ? snapshot.productionConferences : [];
  const productionFeeds = Array.isArray(snapshot.productionFeeds) ? snapshot.productionFeeds : [];
  const productionConferenceMemberships = Array.isArray(snapshot.productionConferenceMemberships)
    ? snapshot.productionConferenceMemberships
    : [];
  const productionUserTargets = Array.isArray(snapshot.productionUserTargets) ? snapshot.productionUserTargets : [];
  const productionTargetOrder = Array.isArray(snapshot.productionTargetOrder) ? snapshot.productionTargetOrder : [];

  if (!users || !conferences || !feeds) {
    throw new Error('Snapshot is missing required collections');
  }

  for (const feed of feeds) {
    if (feed.allow_feed_video != null && ![0, 1, false, true].includes(feed.allow_feed_video)) {
      throw new Error('Invalid feed video permission in snapshot');
    }
  }

  // Validate before deleting any data, including names shared by users and feeds.
  assertUniqueLoginNames([...users, ...feeds]);

  const restore = db.transaction(() => {
    db.prepare('DELETE FROM browser_sessions').run();
    db.prepare('DELETE FROM user_bridge_endpoints').run();
    db.prepare('DELETE FROM user_commentary').run();
    db.prepare('DELETE FROM feed_bridge_endpoints').run();
    db.prepare('DELETE FROM production_user_conference').run();
    db.prepare('DELETE FROM production_target_colors').run();
    db.prepare('DELETE FROM production_target_order').run();
    db.prepare('DELETE FROM production_user_targets').run();
    db.prepare('DELETE FROM production_feeds').run();
    db.prepare('DELETE FROM production_conferences').run();
    db.prepare('DELETE FROM production_users').run();
    db.prepare('DELETE FROM productions').run();
    db.prepare('DELETE FROM user_target_order').run();
    db.prepare('DELETE FROM user_user_targets').run();
    db.prepare('DELETE FROM user_conf_targets').run();
    db.prepare('DELETE FROM user_feed_targets').run();
    db.prepare('DELETE FROM user_conference').run();
    db.prepare('DELETE FROM user_target_audio_state').run();
    db.prepare('DELETE FROM feeds').run();
    db.prepare('DELETE FROM conferences').run();
    db.prepare('DELETE FROM users').run();

    try {
      db.prepare("DELETE FROM sqlite_sequence WHERE name IN ('users', 'conferences', 'feeds')").run();
    } catch (err) {
      // sqlite_sequence may not exist yet; safe to ignore
    }

    const insertUser = db.prepare(`
      INSERT INTO users (id, name, password, is_admin, is_superadmin, admin_must_change, is_guest_profile, login_token_hash, last_online_at, audio_settings, panel_settings, allow_target_rearrange, allow_target_add_remove)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertConference = db.prepare(`
      INSERT INTO conferences (id, name)
      VALUES (?, ?)
    `);
    const insertFeed = db.prepare(`
      INSERT INTO feeds (id, name, password, login_token_hash, allow_feed_video)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertMembership = db.prepare(`
      INSERT INTO user_conference (user_id, conference_id)
      VALUES (?, ?)
    `);
    const insertUserTarget = db.prepare(`
      INSERT INTO user_user_targets (user_id, target_user)
      VALUES (?, ?)
    `);
    const insertConfTarget = db.prepare(`
      INSERT INTO user_conf_targets (user_id, target_conf)
      VALUES (?, ?)
    `);
    const insertFeedTarget = db.prepare(`
      INSERT INTO user_feed_targets (user_id, feed_id)
      VALUES (?, ?)
    `);
    const insertTargetOrder = db.prepare(`
      INSERT INTO user_target_order (user_id, target_type, target_id, position)
      VALUES (?, ?, ?, ?)
    `);
    const insertTargetAudioState = db.prepare(`
      INSERT INTO user_target_audio_state (user_id, target_type, target_id, muted, volume, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const insertBridgeEndpoint = db.prepare(`
      INSERT INTO user_bridge_endpoints (
        user_id,
        enabled,
        bridge_device,
        production_id,
        input_device,
        input_left_channel,
        input_right_channel,
        output_device,
        output_left_channel,
        output_right_channel,
        trigger_mode,
        trigger_target_type,
        trigger_target_id,
        trigger_targets,
        trigger_threshold_db,
        updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertFeedBridgeEndpoint = db.prepare(`
      INSERT INTO feed_bridge_endpoints (
        feed_id,
        enabled,
        bridge_device,
        production_id,
        input_device,
        input_left_channel,
        input_right_channel,
        video_source,
        updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertProduction = db.prepare(`
      INSERT INTO productions (id, name, is_primary, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertProductionUser = db.prepare(`
      INSERT INTO production_users (production_id, user_id, is_admin)
      VALUES (?, ?, ?)
    `);
    const insertProductionConference = db.prepare(`
      INSERT INTO production_conferences (production_id, conference_id)
      VALUES (?, ?)
    `);
    const insertProductionFeed = db.prepare(`
      INSERT INTO production_feeds (production_id, feed_id)
      VALUES (?, ?)
    `);
    const insertProductionConferenceMembership = db.prepare(`
      INSERT INTO production_user_conference (production_id, user_id, conference_id, can_talk)
      VALUES (?, ?, ?, ?)
    `);
    const insertProductionUserTarget = db.prepare(`
      INSERT INTO production_user_targets (production_id, user_id, target_type, target_id)
      VALUES (?, ?, ?, ?)
    `);
    const insertProductionTargetOrder = db.prepare(`
      INSERT INTO production_target_order (production_id, user_id, target_type, target_id, position)
      VALUES (?, ?, ?, ?, ?)
    `);

    users.forEach((row) => {
      insertUser.run(
        Number(row.id),
        String(row.name),
        String(row.password),
        row.is_admin ? 1 : 0,
        row.is_superadmin ? 1 : 0,
        row.admin_must_change ? 1 : 0,
        row.is_guest_profile ? 1 : 0,
        row.login_token_hash ? String(row.login_token_hash) : null,
        row.last_online_at ? String(row.last_online_at) : null,
        JSON.stringify(normalizeUserAudioSettings(
          typeof row.audio_settings === 'string' ? JSON.parse(row.audio_settings || '{}') : row.audio_settings,
          { partial: true }
        )),
        JSON.stringify(typeof row.panel_settings === 'string' ? JSON.parse(row.panel_settings || '{}') : row.panel_settings || {}),
        row.allow_target_rearrange == null ? null : row.allow_target_rearrange ? 1 : 0,
        row.allow_target_add_remove == null ? null : row.allow_target_add_remove ? 1 : 0
      );
    });

    conferences.forEach((row) => {
      insertConference.run(Number(row.id), String(row.name));
    });

    feeds.forEach((row) => {
      insertFeed.run(
        Number(row.id),
        String(row.name),
        String(row.password),
        row.login_token_hash ? String(row.login_token_hash) : null,
        row.allow_feed_video == null ? null : row.allow_feed_video ? 1 : 0
      );
    });

    userConference.forEach((row) => {
      insertMembership.run(Number(row.user_id), Number(row.conference_id));
    });

    userUserTargets.forEach((row) => {
      insertUserTarget.run(Number(row.user_id), Number(row.target_user));
    });

    userConfTargets.forEach((row) => {
      insertConfTarget.run(Number(row.user_id), Number(row.target_conf));
    });

    userFeedTargets.forEach((row) => {
      insertFeedTarget.run(Number(row.user_id), Number(row.feed_id));
    });

    userTargetOrder.forEach((row) => {
      insertTargetOrder.run(
        Number(row.user_id),
        String(row.target_type),
        Number(row.target_id),
        Number(row.position)
      );
    });

    userTargetAudioState.forEach((row) => {
      insertTargetAudioState.run(
        Number(row.user_id),
        String(row.target_type),
        Number(row.target_id),
        row.muted ? 1 : 0,
        Number(row.volume),
        String(row.updated_at)
      );
    });

    productions.forEach((row) => {
      insertProduction.run(
        Number(row.id),
        normalizeProductionName(row.name),
        row.is_primary || row.isPrimary ? 1 : 0,
        String(row.created_at || new Date().toISOString()),
        String(row.updated_at || row.created_at || new Date().toISOString())
      );
    });
    productionUsers.forEach((row) => {
      insertProductionUser.run(Number(row.production_id), Number(row.user_id), row.is_admin ? 1 : 0);
    });
    productionConferences.forEach((row) => {
      insertProductionConference.run(Number(row.production_id), Number(row.conference_id));
    });
    productionFeeds.forEach((row) => {
      insertProductionFeed.run(Number(row.production_id), Number(row.feed_id));
    });
    productionConferenceMemberships.forEach((row) => {
      insertProductionConferenceMembership.run(
        Number(row.production_id), Number(row.user_id), Number(row.conference_id),
        row.can_talk === 0 || row.canTalk === false ? 0 : 1
      );
    });
    productionUserTargets.forEach((row) => {
      insertProductionUserTarget.run(
        Number(row.production_id), Number(row.user_id), String(row.target_type), Number(row.target_id)
      );
    });
    const insertProductionTargetColor = db.prepare(`
      INSERT INTO production_target_colors (production_id, user_id, target_type, target_id, color)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const row of Array.isArray(snapshot.productionTargetColors) ? snapshot.productionTargetColors : []) {
      if (!targetColors.has(row.color) || !['user', 'conference', 'feed'].includes(row.target_type)) {
        throw new Error('Invalid target color in snapshot');
      }
      insertProductionTargetColor.run(
        Number(row.production_id), Number(row.user_id), row.target_type, Number(row.target_id), row.color
      );
    }
    productionTargetOrder.forEach((row) => {
      insertProductionTargetOrder.run(
        Number(row.production_id), Number(row.user_id), String(row.target_type),
        Number(row.target_id), Number(row.position)
      );
    });

    db.exec(`
      INSERT OR IGNORE INTO user_conference (user_id, conference_id)
      SELECT user_id, target_conf FROM user_conf_targets;
    `);

    // Backups created before production-scoped entities inferred their
    // available conferences, feeds and memberships from the old layout.
    if (!hasProductionScopeCollections) db.exec(`
      INSERT OR IGNORE INTO production_conferences (production_id, conference_id)
      SELECT production_id, target_id
      FROM production_user_targets
      WHERE target_type = 'conference';

      INSERT OR IGNORE INTO production_feeds (production_id, feed_id)
      SELECT production_id, target_id
      FROM production_user_targets
      WHERE target_type = 'feed';

      INSERT OR IGNORE INTO production_conferences (production_id, conference_id)
      SELECT production_member.production_id, membership.conference_id
      FROM production_users production_member
      JOIN user_conference membership ON membership.user_id = production_member.user_id;

      INSERT OR IGNORE INTO production_user_conference (production_id, user_id, conference_id)
      SELECT production_member.production_id, production_member.user_id, membership.conference_id
      FROM production_users production_member
      JOIN user_conference membership ON membership.user_id = production_member.user_id
      JOIN production_conferences production_conference
        ON production_conference.production_id = production_member.production_id
       AND production_conference.conference_id = membership.conference_id;
    `);

    db.exec(`
      DELETE FROM user_conf_targets;
      DELETE FROM user_conference;
      DELETE FROM user_target_order WHERE target_type = 'conference';
      DELETE FROM production_user_targets WHERE target_type = 'conference';
    `);

    materializePrimaryProductionFromGlobal();

    userBridgeEndpoints.forEach((row) => {
      const normalized = normalizeBridgeEndpointConfig({
        enabled: row.enabled,
        bridgeDevice: row.bridge_device,
        productionId: row.production_id,
        inputDevice: row.input_device,
        inputLeftChannel: row.input_left_channel,
        inputRightChannel: row.input_right_channel,
        outputDevice: row.output_device,
        outputLeftChannel: row.output_left_channel,
        outputRightChannel: row.output_right_channel,
        triggerMode: row.trigger_mode,
        triggerTargetType: row.trigger_target_type,
        triggerTargetId: row.trigger_target_id,
        triggerTargets: bridgeTalkTrigger.targets(row.trigger_targets,
          row.trigger_target_type && row.trigger_target_id
            ? { type: row.trigger_target_type, id: row.trigger_target_id } : null),
        triggerThresholdDb: row.trigger_threshold_db,
      });
      insertBridgeEndpoint.run(
        Number(row.user_id),
        normalized.enabled ? 1 : 0,
        normalized.bridgeDevice,
        null,
        normalized.inputDevice,
        normalized.inputLeftChannel,
        normalized.inputRightChannel,
        normalized.outputDevice,
        normalized.outputLeftChannel,
        normalized.outputRightChannel,
        normalized.triggerMode,
        normalized.triggerTargetType,
        normalized.triggerTargetId,
        JSON.stringify(normalized.triggerTargets),
        normalized.triggerThresholdDb,
        String(row.updated_at || new Date().toISOString())
      );
      const levels = bridgeAudioLevels.normalize(typeof row.audio_levels === 'string' ? JSON.parse(row.audio_levels) : row.audio_levels);
      updateBridgePortAudioLevel('user', Number(row.user_id), 'input', levels.input);
      updateBridgePortAudioLevel('user', Number(row.user_id), 'output', levels.output);
    });

    userCommentary.forEach((row) => {
      // Backup rows carry plain column names; the config reader expects the
      // commentary_ prefix used by the user queries.
      const prefixed = Object.fromEntries(Object.entries(row).map(([key, value]) => [`commentary_${key}`, value]));
      writeUserCommentary(Number(row.user_id), { ...row, ...prefixed }, String(row.updated_at || new Date().toISOString()));
    });

    feedBridgeEndpoints.forEach((row) => {
      const normalized = normalizeFeedBridgeEndpointConfig({
        enabled: row.enabled,
        bridgeDevice: row.bridge_device,
        productionId: row.production_id,
        inputDevice: row.input_device,
        videoSource: row.video_source,
        inputLeftChannel: row.input_left_channel,
        inputRightChannel: row.input_right_channel,
      });
      insertFeedBridgeEndpoint.run(
        Number(row.feed_id),
        normalized.enabled ? 1 : 0,
        normalized.bridgeDevice,
        null,
        normalized.inputDevice,
        normalized.inputLeftChannel,
        normalized.inputRightChannel,
        normalized.videoSource,
        String(row.updated_at || new Date().toISOString())
      );
      const levels = bridgeAudioLevels.normalize(typeof row.audio_levels === 'string' ? JSON.parse(row.audio_levels) : row.audio_levels);
      updateBridgePortAudioLevel('feed', Number(row.feed_id), 'input', levels.input);
    });

    ensureDefaultAdmin();
  });

  restore();
}

// Users and feeds share /login. Compare only names here; fetch password hashes
// by ID after resolving exactly one identity, never by whichever row comes first.
function matchingLoginNames(name) {
  const key = loginNameKey(name);
  if (!key) return [];
  return db.prepare(`
    SELECT id, name, 'user' AS kind FROM users
    UNION ALL
    SELECT id, name, 'feed' AS kind FROM feeds
  `).all().filter((row) => loginNameKey(row.name) === key);
}

function loginNameConflict(kind) {
  return Object.assign(new Error(kind === 'user' ? 'Username already exists' : 'Feed name already exists'), {
    code: 'SQLITE_CONSTRAINT_UNIQUE',
  });
}

function assertLoginNameAvailable(name, kind, ownId = null) {
  if (!loginNameKey(name)) throw new Error('Login name must be a non-empty string');
  if (matchingLoginNames(name).some((row) => row.kind !== kind || row.id !== Number(ownId))) {
    throw loginNameConflict(kind);
  }
}

function createLoginIdentity(kind, name, password) {
  const table = kind === 'user' ? 'users' : 'feeds';
  const hash = bcrypt.hashSync(password, 10);
  try {
    return db.transaction(() => {
      assertLoginNameAvailable(name, kind);
      return db.prepare(`INSERT INTO ${table} (name, password) VALUES (?, ?)`).run(name, hash).lastInsertRowid;
    }).immediate();
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') throw loginNameConflict(kind);
    throw err;
  }
}

function renameLoginIdentity(kind, id, name) {
  const table = kind === 'user' ? 'users' : 'feeds';
  return db.transaction(() => {
    if (!db.prepare(`SELECT id FROM ${table} WHERE id = ?`).get(id)) return false;
    assertLoginNameAvailable(name, kind, id);
    return db.prepare(`UPDATE ${table} SET name = ? WHERE id = ?`).run(name, id).changes > 0;
  }).immediate();
}

function createUser(name, password) {
  return createLoginIdentity('user', name, password);
}

function getGuestProfileUser() {
  return db.prepare(`
    SELECT id, name, is_admin, is_superadmin, admin_must_change, is_guest_profile
    FROM users
    WHERE is_guest_profile = 1
    ORDER BY id
    LIMIT 1
  `).get();
}

function getOrCreateGuestProfile() {
  return db.transaction(() => {
    const existing = getGuestProfileUser();
    if (existing) return existing;

    const baseNames = ['Guest', 'Guest Profile'];
    let selectedName = null;
    for (const baseName of baseNames) {
      const exists = matchingLoginNames(baseName).length > 0;
      if (!exists) {
        selectedName = baseName;
        break;
      }
    }
    if (!selectedName) {
      let index = 2;
      while (!selectedName) {
        const candidate = `Guest Profile ${index}`;
        const exists = matchingLoginNames(candidate).length > 0;
        if (!exists) selectedName = candidate;
        index += 1;
      }
    }

    const hash = bcrypt.hashSync(crypto.randomUUID(), 10);
    const result = db.prepare(`
      INSERT INTO users (name, password, is_admin, is_superadmin, admin_must_change, is_guest_profile)
      VALUES (?, ?, 0, 0, 0, 1)
    `).run(selectedName, hash);
    return getUserById(result.lastInsertRowid);
  }).immediate();
}

function createConference(name) {
  try {
    const stmt = db.prepare('INSERT INTO conferences (name) VALUES (?)');
    return stmt.run(name).lastInsertRowid;
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      throw new Error('Conference name already exists');
    }
    throw err;
  }
}

function createFeed(name, password) {
  return createLoginIdentity('feed', name, password);
}

function addUserToConference(userId, conferenceId) {
  const uid = Number(userId);
  const cid = Number(conferenceId);
  const add = db.transaction(() => {
    db.prepare('INSERT OR IGNORE INTO user_conference (user_id, conference_id) VALUES (?, ?)')
      .run(uid, cid);
    db.prepare('DELETE FROM user_conf_targets WHERE user_id = ? AND target_conf = ?').run(uid, cid);
    appendTargetOrder(uid, 'conference', cid);
  });
  add();
}

function getUsersForConference(conferenceId) {
  const stmt = db.prepare(`
    SELECT users.id, users.name FROM users
    JOIN user_conference ON users.id = user_conference.user_id
    WHERE user_conference.conference_id = ?
      AND users.is_superadmin = 0
      AND users.is_guest_profile = 0
  `);
  return stmt.all(conferenceId);
}

function loginIdentityByName(kind, name, passwordLogin = false) {
  const matches = matchingLoginNames(name).filter((row) => passwordLogin || row.kind === kind);
  // Legacy databases may contain case-only duplicates. Reject ambiguous names
  // even for an exact spelling; an admin can resolve them by renaming by ID.
  if (matches.length !== 1 || matches[0].kind !== kind) return null;
  const table = kind === 'user' ? 'users' : 'feeds';
  return db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(matches[0].id);
}

function getUserByName(name) {
  return loginIdentityByName('user', name);
}

function verifyUser(name, plainPassword) {
  const user = loginIdentityByName('user', name, true);
  if (!user || typeof plainPassword !== 'string') return null;
  return bcrypt.compareSync(plainPassword, user.password) ? user : null;
}

function verifyFeed(name, plainPassword) {
  const feed = loginIdentityByName('feed', name, true);
  if (!feed || typeof plainPassword !== 'string') return null;
  if (!bcrypt.compareSync(plainPassword, feed.password)) return null;
  return { id: feed.id, name: feed.name };
}

function getConferencesForUser(userId) {
  const stmt = db.prepare(`
    SELECT conferences.id, conferences.name FROM conferences
    JOIN user_conference ON conferences.id = user_conference.conference_id
    WHERE user_conference.user_id = ?
  `);
  return stmt.all(userId);
}

function removeUserFromConference(userId, conferenceId) {
  const uid = Number(userId);
  const cid = Number(conferenceId);
  const remove = db.transaction(() => {
    db.prepare(`DELETE FROM user_conference
      WHERE user_id = ? AND conference_id = ?`).run(uid, cid);
    db.prepare(`DELETE FROM user_conf_targets
      WHERE user_id = ? AND target_conf = ?`).run(uid, cid);
    removeTargetOrder(uid, 'conference', cid);
  });
  remove();
}

function updateUserName(id, name) {
  return renameLoginIdentity('user', id, name);
}

function updateConferenceName(id, name) {
  const stmt = db.prepare('UPDATE conferences SET name = ? WHERE id = ?');
  const result = stmt.run(name, id);
  return result.changes > 0;
}

function updateUserPassword(id, password) {
  const hash = bcrypt.hashSync(password, 10);
  const stmt = db.prepare('UPDATE users SET password = ?, login_token_hash = NULL WHERE id = ?');
  const result = stmt.run(hash, id);
  return result.changes > 0;
}

function createUserLoginToken(id) {
  const userId = Number(id);
  if (!Number.isInteger(userId) || userId < 1) {
    throw new Error('Invalid user id');
  }

  const user = db.prepare(`
    SELECT id, is_superadmin, is_guest_profile
    FROM users
    WHERE id = ?
  `).get(userId);
  if (!user) throw new Error('User not found');
  if (user.is_superadmin) throw new Error('Superadmin does not use a login URL');
  if (user.is_guest_profile) throw new Error('Guest profile does not use a login URL');

  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  db.prepare('UPDATE users SET login_token_hash = ? WHERE id = ?').run(tokenHash, userId);
  return token;
}

function getUserByLoginToken(token) {
  if (typeof token !== 'string') return null;
  const normalizedToken = token.trim();
  if (normalizedToken.length < 32 || normalizedToken.length > 256) return null;

  const tokenHash = crypto.createHash('sha256').update(normalizedToken).digest('hex');
  return db.prepare(`
    SELECT id, name
    FROM users
    WHERE login_token_hash = ?
      AND is_superadmin = 0
      AND is_guest_profile = 0
  `).get(tokenHash) || null;
}

function createFeedLoginToken(id) {
  const feedId = Number(id);
  if (!Number.isInteger(feedId) || feedId < 1) {
    throw new Error('Invalid feed id');
  }

  const feed = db.prepare('SELECT id FROM feeds WHERE id = ?').get(feedId);
  if (!feed) throw new Error('Feed not found');

  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  db.prepare('UPDATE feeds SET login_token_hash = ? WHERE id = ?').run(tokenHash, feedId);
  return token;
}

function getFeedByLoginToken(token) {
  if (typeof token !== 'string') return null;
  const normalizedToken = token.trim();
  if (normalizedToken.length < 32 || normalizedToken.length > 256) return null;

  const tokenHash = crypto.createHash('sha256').update(normalizedToken).digest('hex');
  return db.prepare(`
    SELECT id, name
    FROM feeds
    WHERE login_token_hash = ?
  `).get(tokenHash) || null;
}

function updateAdminPassword(id, password) {
  const hash = bcrypt.hashSync(password, 10);
  const stmt = db.prepare('UPDATE users SET password = ?, admin_must_change = 0 WHERE id = ?');
  const result = stmt.run(hash, id);
  return result.changes > 0;
}

function setUserAdminRole(id, isAdmin) {
  const stmt = db.prepare('UPDATE users SET is_admin = ? WHERE id = ?');
  const result = stmt.run(isAdmin ? 1 : 0, id);
  return result.changes > 0;
}

function setUserSuperAdmin(id, isSuperAdmin) {
  const stmt = db.prepare('UPDATE users SET is_superadmin = ? WHERE id = ?');
  const result = stmt.run(isSuperAdmin ? 1 : 0, id);
  return result.changes > 0;
}

function setAdminMustChange(id, mustChange) {
  const stmt = db.prepare('UPDATE users SET admin_must_change = ? WHERE id = ?');
  const result = stmt.run(mustChange ? 1 : 0, id);
  return result.changes > 0;
}

function updateUserBridgeEndpoint(userId, config = {}) {
  const numericUserId = Number(userId);
  if (!Number.isInteger(numericUserId) || numericUserId < 1) {
    throw new Error('Invalid user id');
  }

  const normalized = normalizeBridgeEndpointConfig(config);
  if (normalized.enabled) {
    const allowed = new Set(getBridgeTargetsForUser(numericUserId)
      .map(target => `${target.targetType}:${target.targetId}`));
    if (normalized.triggerTargets.some(target => !allowed.has(`${target.type}:${target.id}`))) {
      throw new Error('Talk trigger target is unavailable to this bridge user');
    }
  }
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO user_bridge_endpoints (
      user_id,
      enabled,
      bridge_device,
      production_id,
      input_device,
      input_left_channel,
      input_right_channel,
      output_device,
      output_left_channel,
      output_right_channel,
      trigger_mode,
      trigger_target_type,
      trigger_target_id,
      trigger_targets,
      trigger_threshold_db,
      updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      enabled = excluded.enabled,
      bridge_device = excluded.bridge_device,
      production_id = excluded.production_id,
      input_device = excluded.input_device,
      input_left_channel = excluded.input_left_channel,
      input_right_channel = excluded.input_right_channel,
      output_device = excluded.output_device,
      output_left_channel = excluded.output_left_channel,
      output_right_channel = excluded.output_right_channel,
      trigger_mode = excluded.trigger_mode,
      trigger_target_type = excluded.trigger_target_type,
      trigger_target_id = excluded.trigger_target_id,
      trigger_targets = excluded.trigger_targets,
      trigger_threshold_db = excluded.trigger_threshold_db,
      updated_at = excluded.updated_at
  `);

  const result = stmt.run(
    numericUserId,
    normalized.enabled ? 1 : 0,
    normalized.bridgeDevice,
    null,
    normalized.inputDevice,
    normalized.inputLeftChannel,
    normalized.inputRightChannel,
    normalized.outputDevice,
    normalized.outputLeftChannel,
    normalized.outputRightChannel,
    normalized.triggerMode,
    normalized.triggerTargetType,
    normalized.triggerTargetId,
    JSON.stringify(normalized.triggerTargets),
    normalized.triggerThresholdDb,
    now
  );
  return result.changes > 0;
}

const upsertUserCommentaryStmt = db.prepare(`
  INSERT INTO user_commentary (
    user_id, enabled, picture_feed_id, extra_feed_id, cam_feed_id, cam_audio,
    onair_a_target, onair_a_label, onair_b_target, onair_b_label, allow_latch, updated_at
  )
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(user_id) DO UPDATE SET
    enabled = excluded.enabled,
    picture_feed_id = excluded.picture_feed_id,
    extra_feed_id = excluded.extra_feed_id,
    cam_feed_id = excluded.cam_feed_id,
    cam_audio = excluded.cam_audio,
    onair_a_target = excluded.onair_a_target,
    onair_a_label = excluded.onair_a_label,
    onair_b_target = excluded.onair_b_target,
    onair_b_label = excluded.onair_b_label,
    allow_latch = excluded.allow_latch,
    updated_at = excluded.updated_at
`);

const feedExistsStmt = db.prepare('SELECT 1 FROM feeds WHERE id = ?');

// Stores a commentary position config (already validated by the caller).
// Feed ids that no longer exist are stored as NULL so foreign keys hold.
function writeUserCommentary(userId, config, updatedAt = new Date().toISOString()) {
  const normalized = normalizeCommentaryConfig(config);
  const feedOrNull = id => (id != null && feedExistsStmt.get(id) ? id : null);
  const targetJson = target => (target ? JSON.stringify(target) : null);
  upsertUserCommentaryStmt.run(
    Number(userId),
    normalized.enabled ? 1 : 0,
    feedOrNull(normalized.pictureFeedId),
    feedOrNull(normalized.extraFeedId),
    feedOrNull(normalized.camFeedId),
    normalized.camAudio,
    targetJson(normalized.outputs.a.target),
    String(config.onAirALabel ?? config.onair_a_label ?? '').trim().slice(0, 24),
    targetJson(normalized.outputs.b.target),
    String(config.onAirBLabel ?? config.onair_b_label ?? '').trim().slice(0, 24),
    normalized.allowLatch ? 1 : 0,
    updatedAt
  );
  return normalized;
}

function updateUserCommentary(userId, config = {}) {
  const numericUserId = Number(userId);
  if (!Number.isInteger(numericUserId) || numericUserId < 1) {
    throw new Error('Invalid user id');
  }
  return writeUserCommentary(numericUserId, config);
}

function updateFeedBridgeEndpoint(feedId, config = {}) {
  const numericFeedId = Number(feedId);
  if (!Number.isInteger(numericFeedId) || numericFeedId < 1) {
    throw new Error('Invalid feed id');
  }

  // Older Bridges do not send videoSource when editing audio settings.
  const previous = config.videoSource === undefined
    ? db.prepare('SELECT video_source FROM feed_bridge_endpoints WHERE feed_id = ?').get(numericFeedId)
    : null;
  const normalized = normalizeFeedBridgeEndpointConfig({ ...config, videoSource: config.videoSource ?? previous?.video_source });
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO feed_bridge_endpoints (
      feed_id,
      enabled,
      bridge_device,
      production_id,
      input_device,
      input_left_channel,
      input_right_channel,
      video_source,
      updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(feed_id) DO UPDATE SET
      enabled = excluded.enabled,
      bridge_device = excluded.bridge_device,
      production_id = excluded.production_id,
      input_device = excluded.input_device,
      input_left_channel = excluded.input_left_channel,
      input_right_channel = excluded.input_right_channel,
      video_source = excluded.video_source,
      updated_at = excluded.updated_at
  `);

  const result = stmt.run(
    numericFeedId,
    normalized.enabled ? 1 : 0,
    normalized.bridgeDevice,
    null,
    normalized.inputDevice,
    normalized.inputLeftChannel,
    normalized.inputRightChannel,
    normalized.videoSource,
    now
  );
  return result.changes > 0;
}

function updateFeedName(id, name) {
  return renameLoginIdentity('feed', id, name);
}

function updateFeedPassword(id, password) {
  const hash = bcrypt.hashSync(password, 10);
  const stmt = db.prepare('UPDATE feeds SET password = ?, login_token_hash = NULL WHERE id = ?');
  const result = stmt.run(hash, id);
  return result.changes > 0;
}

function updateUserLastOnline(userId, at = new Date().toISOString()) {
  const numericUserId = Number(userId);
  if (!Number.isFinite(numericUserId)) return false;
  const timestamp = typeof at === 'string' && at.trim()
    ? at.trim()
    : new Date().toISOString();
  const result = db.prepare('UPDATE users SET last_online_at = ? WHERE id = ?')
    .run(timestamp, numericUserId);
  return result.changes > 0;
}

// On Air targets are stored as JSON, so no foreign key clears them.
function clearCommentaryTarget(type, id) {
  for (const column of ['onair_a_target', 'onair_b_target']) {
    db.prepare(`UPDATE user_commentary SET ${column} = NULL WHERE ${column} = ?`).run(JSON.stringify({ type, id: Number(id) }));
  }
}

function deleteUser(userId) {
  clearCommentaryTarget('user', userId);
  db.prepare('DELETE FROM production_user_conference WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM production_target_order WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM production_user_targets WHERE user_id = ?').run(userId);
  db.prepare("DELETE FROM production_target_order WHERE target_type = 'user' AND target_id = ?").run(userId);
  db.prepare("DELETE FROM production_target_colors WHERE target_type = 'user' AND target_id = ?").run(userId);
  db.prepare("DELETE FROM production_user_targets WHERE target_type = 'user' AND target_id = ?").run(userId);
  db.prepare('DELETE FROM production_users WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM user_feed_targets WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM user_target_order WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM user_conference WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM user_bridge_endpoints WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM user_commentary WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM users WHERE id = ?').run(userId);
}

function deleteConference(confId) {
  const tx = db.transaction((id) => {
    clearCommentaryTarget('conference', id);
    db.prepare('DELETE FROM production_user_conference WHERE conference_id = ?').run(id);
    db.prepare('DELETE FROM production_conferences WHERE conference_id = ?').run(id);
    db.prepare("DELETE FROM production_target_order WHERE target_type = 'conference' AND target_id = ?").run(id);
    db.prepare("DELETE FROM production_target_colors WHERE target_type = 'conference' AND target_id = ?").run(id);
    db.prepare("DELETE FROM production_user_targets WHERE target_type = 'conference' AND target_id = ?").run(id);
    db.prepare("DELETE FROM user_target_order WHERE target_type = 'conference' AND target_id = ?").run(id);
    db.prepare("DELETE FROM user_target_audio_state WHERE target_type = 'conference' AND target_id = ?").run(id);
    db.prepare('DELETE FROM user_conf_targets WHERE target_conf = ?').run(id);
    db.prepare('DELETE FROM user_conference WHERE conference_id = ?').run(id);
    db.prepare('DELETE FROM conferences WHERE id = ?').run(id);
  });
  tx(confId);
}

function deleteFeed(feedId) {
  const tx = db.transaction(id => {
    db.prepare('DELETE FROM production_feeds WHERE feed_id = ?').run(id);
    db.prepare("DELETE FROM production_target_order WHERE target_type = 'feed' AND target_id = ?").run(id);
    db.prepare("DELETE FROM production_target_colors WHERE target_type = 'feed' AND target_id = ?").run(id);
    db.prepare("DELETE FROM production_user_targets WHERE target_type = 'feed' AND target_id = ?").run(id);
    db.prepare('DELETE FROM user_feed_targets WHERE feed_id = ?').run(id);
    db.prepare("DELETE FROM user_target_order WHERE target_type = 'feed' AND target_id = ?").run(id);
    db.prepare("DELETE FROM user_target_audio_state WHERE target_type = 'feed' AND target_id = ?").run(id);
    db.prepare('DELETE FROM feed_bridge_endpoints WHERE feed_id = ?').run(id);
    db.prepare('DELETE FROM feeds WHERE id = ?').run(id);
  });
  tx(feedId);
}

// Returns every target a user is allowed to see, including resolved names
function getUserTargets(userId) {
  return db.prepare(`
    SELECT targetType, targetId, name
    FROM (
      SELECT
        'user' AS targetType,
        ut.target_user AS targetId,
        u.name AS name,
        o.position AS position,
        ut.rowid AS fallback
      FROM user_user_targets ut
      JOIN users u ON u.id = ut.target_user AND u.is_superadmin = 0 AND u.is_guest_profile = 0
      LEFT JOIN user_target_order o
        ON o.user_id = ut.user_id
       AND o.target_type = 'user'
       AND o.target_id = ut.target_user
      WHERE ut.user_id = ?

      UNION ALL

      SELECT
        'conference' AS targetType,
        membership.conference_id AS targetId,
        c.name AS name,
        o.position AS position,
        membership.rowid AS fallback
      FROM user_conference membership
      JOIN conferences c ON c.id = membership.conference_id
      LEFT JOIN user_target_order o
        ON o.user_id = membership.user_id
       AND o.target_type = 'conference'
       AND o.target_id = membership.conference_id
      WHERE membership.user_id = ?

      UNION ALL

      SELECT
        'feed' AS targetType,
        ft.feed_id AS targetId,
        f.name AS name,
        o.position AS position,
        ft.rowid AS fallback
      FROM user_feed_targets ft
      JOIN feeds f ON f.id = ft.feed_id
      LEFT JOIN user_target_order o
        ON o.user_id = ft.user_id
       AND o.target_type = 'feed'
       AND o.target_id = ft.feed_id
      WHERE ft.user_id = ?

    )
    ORDER BY COALESCE(position, fallback)
  `).all(userId, userId, userId);
}


function addUserTargetToUser(userId, targetUserId) {
  const targetUser = getUserById(targetUserId);
  if (!targetUser) {
    throw new Error('Target user not found');
  }
  if (targetUser.is_superadmin) {
    throw new Error('Superadmin users cannot be targets');
  }
  if (targetUser.is_guest_profile) {
    throw new Error('Guest profile cannot be a direct target');
  }

  db.prepare(`
    INSERT OR IGNORE INTO user_user_targets (user_id, target_user)
    VALUES (?, ?)
  `).run(userId, targetUserId);
  appendTargetOrder(userId, 'user', targetUserId);
}

function addUserTargetToConference(userId, targetConfId) {
  addUserToConference(userId, targetConfId);
}

function addUserTargetToFeed(userId, feedId) {
  db.prepare(`
    INSERT OR IGNORE INTO user_feed_targets (user_id, feed_id)
    VALUES (?, ?)
  `).run(userId, feedId);
  appendTargetOrder(userId, 'feed', feedId);
}


function removeUserTarget(userId, type, targetId) {
  if (type === "user") {
    removeUserUserTarget(userId, targetId);
  } else if (type === "conference") {
    removeUserConfTarget(userId, targetId);
  } else if (type === 'feed') {
    removeUserFeedTarget(userId, targetId);
  } else {
    throw new Error(`Unsupported target type: ${type}`);
  }
  removeTargetOrder(userId, type, targetId);
}

// Remove a user target (user → user)
function removeUserUserTarget(userId, targetUserId) {
  db.prepare(`
    DELETE FROM user_user_targets
    WHERE user_id    = ?
      AND target_user = ?
  `).run(userId, targetUserId);
}

// Remove a conference target (user → conference)
function removeUserConfTarget(userId, targetConfId) {
  removeUserFromConference(userId, targetConfId);
}

function removeUserFeedTarget(userId, feedId) {
  db.prepare(`
    DELETE FROM user_feed_targets
    WHERE user_id = ?
      AND feed_id  = ?
  `).run(userId, feedId);
}


function appendTargetOrder(userId, targetType, targetId) {
  const uid = Number(userId);
  const max = db.prepare(`
    SELECT COALESCE(MAX(position), -1) AS maxPos
    FROM user_target_order
    WHERE user_id = ?
  `).get(uid).maxPos;

  db.prepare(`
    INSERT OR IGNORE INTO user_target_order (user_id, target_type, target_id, position)
    VALUES (?, ?, ?, ?)
  `).run(uid, targetType, Number(targetId), max + 1);
}

function removeTargetOrder(userId, targetType, targetId) {
  db.prepare(`
    DELETE FROM user_target_order
    WHERE user_id = ? AND target_type = ? AND target_id = ?
  `).run(Number(userId), targetType, Number(targetId));
}

const updateTargetOrderStmt = db.prepare(`
  INSERT OR REPLACE INTO user_target_order (user_id, target_type, target_id, position)
  VALUES (?, ?, ?, ?)
`);

const clearTargetOrderStmt = db.prepare(`
  DELETE FROM user_target_order WHERE user_id = ?
`);

const updateUserTargetOrder = db.transaction((userId, items) => {
  const uid = Number(userId);
  clearTargetOrderStmt.run(uid);
  items.forEach((item, index) => {
    updateTargetOrderStmt.run(uid, item.targetType, Number(item.targetId), index);
  });
});

function getFeedIdsForUser(userId) {
  const ids = db.prepare('SELECT feed_id FROM user_feed_targets WHERE user_id = ?').all(userId).map(row => row.feed_id);
  const managed = getConfiguredCommentaryTargetsForUser(userId).map(target => target.targetId);
  return [...new Set([...ids, ...managed])];
}

function getProductionFeedIdsForUser(userId, productionId) {
  const ids = db.prepare(`
    SELECT target.target_id AS feed_id
    FROM production_user_targets target
    JOIN production_feeds available
      ON available.production_id = target.production_id
     AND available.feed_id = target.target_id
    WHERE target.production_id = ?
      AND target.user_id = ?
      AND target.target_type = 'feed'
    ORDER BY target.target_id
  `).all(Number(productionId), Number(userId)).map((row) => row.feed_id);
  const managed = isUserInProduction(userId, productionId)
    ? getConfiguredCommentaryTargetsForUser(userId)
      .filter(target => Boolean(productionHasFeedStmt.get(Number(productionId), target.targetId)))
      .map(target => target.targetId)
    : [];
  return [...new Set([...ids, ...managed])].sort((a, b) => a - b);
}

function getUsersForFeed(feedId) {
  return db.prepare('SELECT user_id FROM user_feed_targets WHERE feed_id = ?').all(feedId);
}

function ensureDefaultAdmin() {
  return db.transaction(() => {
    const existingAdmin = db.prepare('SELECT id FROM users WHERE is_admin = 1 LIMIT 1').get();
    if (existingAdmin) return existingAdmin.id;

    const existingUser = getUserByName('admin');
    if (existingUser) {
      db.prepare('UPDATE users SET is_admin = 1, is_superadmin = 1, admin_must_change = 1 WHERE id = ?')
        .run(existingUser.id);
      return existingUser.id;
    }

    assertLoginNameAvailable('admin', 'user');
    const hash = bcrypt.hashSync('talktom3', 10);
    const stmt = db.prepare(`
      INSERT INTO users (name, password, is_admin, is_superadmin, admin_must_change)
      VALUES (?, ?, 1, 1, 1)
    `);
    const result = stmt.run('admin', hash);
    return result.lastInsertRowid;
  }).immediate();
}

function normalizeUserTargetAudioStates(states = []) {
  if (!Array.isArray(states)) return [];
  const seen = new Set();
  const normalized = [];

  for (const rawState of states) {
    const targetType = typeof rawState?.targetType === 'string'
      ? rawState.targetType.trim().toLowerCase()
      : '';
    if (!['user', 'conference', 'feed'].includes(targetType)) continue;

    const targetId = Number(rawState?.targetId);
    if (!Number.isFinite(targetId)) continue;

    const rawVolume = Number(rawState?.volume);
    const volume = Number.isFinite(rawVolume)
      ? Math.max(0, Math.min(1, rawVolume))
      : 0.9;

    const dedupeKey = `${targetType}:${targetId}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    normalized.push({
      targetType,
      targetId,
      muted: Boolean(rawState?.muted),
      volume,
    });
  }

  return normalized;
}

function getUserTargetAudioStates(userId) {
  const numericUserId = Number(userId);
  if (!Number.isFinite(numericUserId)) return [];
  return db.prepare(`
    SELECT target_type AS targetType, target_id AS targetId, muted, volume
    FROM user_target_audio_state
    WHERE user_id = ?
    ORDER BY target_type, target_id
  `).all(numericUserId).map((row) => ({
    targetType: row.targetType,
    targetId: Number(row.targetId),
    muted: Boolean(row.muted),
    volume: Number(row.volume),
  }));
}

function replaceUserTargetAudioStates(userId, states = []) {
  const numericUserId = Number(userId);
  if (!Number.isFinite(numericUserId)) return;
  const normalizedStates = normalizeUserTargetAudioStates(states);
  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM user_target_audio_state WHERE user_id = ?').run(numericUserId);
    const insert = db.prepare(`
      INSERT INTO user_target_audio_state (user_id, target_type, target_id, muted, volume, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    normalizedStates.forEach((state) => {
      insert.run(
        numericUserId,
        state.targetType,
        state.targetId,
        state.muted ? 1 : 0,
        state.volume,
        now
      );
    });
  });

  tx();
}

function ensureAppMetaTable() {
  db.prepare(`
    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `).run();
}

function getAppMeta(key) {
  ensureAppMetaTable();
  const row = db.prepare('SELECT value FROM app_meta WHERE key = ?').get(String(key));
  return row ? row.value : null;
}

function setAppMeta(key, value) {
  ensureAppMetaTable();
  db.prepare(`
    INSERT INTO app_meta (key, value)
    VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(String(key), String(value));
}

function cleanupLegacyDefaultConference() {
  ensureAppMetaTable();
  if (getAppMeta('legacy_default_all_conference_removed') === '1') return;

  const legacyAllConferences = db.prepare(`
    SELECT id
    FROM conferences
    WHERE LOWER(name) = 'all'
    ORDER BY id
  `).all();

  const tx = db.transaction(() => {
    db.prepare("DELETE FROM user_target_order WHERE target_type = 'global'").run();
    legacyAllConferences
      .map((row) => Number(row.id))
      .filter(Number.isFinite)
      .forEach((id) => deleteConference(id));
    setAppMeta('legacy_default_all_conference_removed', '1');
  });
  tx();
}

cleanupLegacyDefaultConference();
ensureDefaultAdmin();



module.exports = {
  saveBrowserSession,
  getBrowserSessionByToken,
  deleteBrowserSession,
  purgeExpiredBrowserSessions,
  getAllUsers,
  getUserById,
  getUserAudioSettings,
  getUserPanelSettings,
  updateUserPanelSettings,
  mergeUserTargetAudioStates,
  updateUserAudioSettings,
  updateUserTargetRearrangePermission,
  updateUserTargetAddRemovePermission,
  getBridgeEndpointsForDevice,
  updateUserCommentary,
  getCommentaryFeedGaps,
  getBridgePortAudioLevels,
  updateBridgePortAudioLevel,
  getFeedBridgeEndpointsForDevice,
  getGuestProfileUser,
  getOrCreateGuestProfile,
  getAllConferences,
  getAllFeeds,
  getFeedById,
  updateFeedVideoPermission,
  getAllProductions,
  getAllProductionMemberships,
  getProductionById,
  getPrimaryProduction,
  getProductionsForUser,
  getProductionsForFeed,
  isUserInProduction,
  isUserProductionAdmin,
  createProduction,
  updateProductionName,
  deleteProduction,
  getProductionMembers,
  setProductionUser,
  removeProductionUser,
  getProductionConferences,
  getProductionFeeds,
  setProductionConference,
  removeProductionConference,
  setProductionFeed,
  removeProductionFeed,
  getProductionConferencesForUser,
  getProductionUsersForConference,
  getAllConfiguredUsersForConference,
  setProductionConferenceMembership,
  setProductionConferenceListenOnly,
  removeProductionConferenceMembership,
  getProductionTargets,
  setProductionTargetColor,
  resetProductionTargetColors,
  ensureSingleProductionCatalog,
  getAvailableProductionTargets,
  editProductionTarget,
  getBridgeTargetsForUser,
  getConfiguredBridgeTargetsForUser,
  getBridgePanelTargetsForUser,
  getPrimaryProductionTargets,
  addProductionTarget,
  connectProductionMatrixTargets,
  disconnectProductionMatrixTargets,
  removeProductionTarget,
  updateProductionTargetOrder,
  createUser,
  createConference,
  createFeed,
  addUserToConference,
  getUsersForConference,
  getConferencesForUser,
  removeUserFromConference,
  updateUserName,
  updateConferenceName,
  updateUserPassword,
  createUserLoginToken,
  getUserByLoginToken,
  createFeedLoginToken,
  getFeedByLoginToken,
  updateAdminPassword,
  updateFeedName,
  updateFeedPassword,
  updateUserLastOnline,
  setUserAdminRole,
  setUserSuperAdmin,
  setAdminMustChange,
  updateUserBridgeEndpoint,
  updateFeedBridgeEndpoint,
  deleteUser,
  deleteConference,
  deleteFeed,
  verifyUser,
  getUserByName,
  verifyFeed,
  getUserTargets,
  addUserTargetToUser,
  addUserTargetToConference,
  addUserTargetToFeed,
  removeUserTarget,
  updateUserTargetOrder,
  getUserTargetAudioStates,
  replaceUserTargetAudioStates,
  getFeedIdsForUser,
  getProductionFeedIdsForUser,
  getUsersForFeed,
  ensureDefaultAdmin,
  exportDatabaseSnapshot,
  importDatabaseSnapshot
};
