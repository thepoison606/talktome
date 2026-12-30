/* Admin: commentary position block in the user card. Pure render/read helpers. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TalktomeAdminCommentary = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CAM_AUDIO_OPTIONS = [['a', 'On Air A'], ['b', 'On Air B'], ['both', 'Both On Air (A or B)'], ['mic', 'Permanent mic']];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  function parseTarget(value) {
    if (!value) return null;
    try {
      const target = typeof value === 'string' ? JSON.parse(value) : value;
      return target && target.type && target.id != null ? `${target.type}:${target.id}` : null;
    } catch {
      return null;
    }
  }

  // The saved config as stored on a user row from GET /users.
  function savedConfig(user = {}) {
    return {
      enabled: Boolean(Number(user.commentary_enabled)),
      pictureFeedId: user.commentary_picture_feed_id ?? null,
      extraFeedId: user.commentary_extra_feed_id ?? null,
      camFeedId: user.commentary_cam_feed_id ?? null,
      camAudio: ['a', 'b', 'both', 'mic'].includes(user.commentary_cam_audio) ? user.commentary_cam_audio : 'a',
      onAirATarget: parseTarget(user.commentary_onair_a_target),
      onAirALabel: user.commentary_onair_a_label || '',
      onAirBTarget: parseTarget(user.commentary_onair_b_target),
      onAirBLabel: user.commentary_onair_b_label || '',
      allowLatch: Boolean(Number(user.commentary_allow_latch)),
    };
  }

  // Any user (except the commentary user itself, superadmins and the guest
  // profile) and any conference can be an On Air output.
  function targetOptions(userId, { users = [], conferences = [] } = {}) {
    const userOptions = users
      .filter(user => Number(user.id) !== Number(userId) && !user.is_superadmin && !user.is_guest_profile)
      .map(user => ({ value: `user:${user.id}`, label: user.name, group: 'Users' }));
    const conferenceOptions = conferences
      .map(conference => ({ value: `conference:${conference.id}`, label: conference.name, group: 'Conferences' }));
    return [...conferenceOptions, ...userOptions];
  }

  function renderTargetSelect(id, options, selected, { allowNone = false } = {}) {
    const known = new Set(options.map(option => option.value));
    const groups = ['Conferences', 'Users'].map(group => {
      const items = options.filter(option => option.group === group);
      if (!items.length) return '';
      return `<optgroup label="${group}">${items.map(option => (
        `<option value="${esc(option.value)}" ${option.value === selected ? 'selected' : ''}>${esc(option.label)}</option>`
      )).join('')}</optgroup>`;
    }).join('');
    const missing = selected && !known.has(selected)
      ? `<option value="${esc(selected)}" selected>Unavailable target</option>` : '';
    const empty = `<option value="" ${selected ? '' : 'selected'}>${allowNone ? 'None' : 'Choose a target'}</option>`;
    return `<select id="${id}">${empty}${missing}${groups}</select>`;
  }

  function renderFeedSelect(id, feeds, selected) {
    const videoFeeds = feeds.filter(feed => feed.allowFeedVideo === true || Number(feed.id) === Number(selected));
    const options = videoFeeds.map(feed => {
      const notes = [];
      if (feed.allowFeedVideo !== true) notes.push('video off');
      const label = notes.length ? `${feed.name} (${notes.join(', ')})` : feed.name;
      return `<option value="${esc(feed.id)}" ${Number(feed.id) === Number(selected) ? 'selected' : ''}>${esc(label)}</option>`;
    }).join('');
    return `<select id="${id}"><option value="" ${selected == null ? 'selected' : ''}>None</option>${options}</select>`;
  }

  // Feeds have to be in the production, otherwise the commentator sees no picture.
  function feedGapText(gaps = []) {
    return gaps.map(({ feed, production }) => `No picture in production "${production}": add the feed "${feed}" to it.`).join(' ');
  }

  function render(user, { users = [], conferences = [], feeds = [] } = {}) {
    const id = Number(user.id);
    const config = savedConfig(user);
    const isBridge = Boolean(Number(user.bridge_enabled));
    const options = targetOptions(id, { users, conferences });
    const gaps = feedGapText(user.commentaryFeedGaps);
    const camAudio = CAM_AUDIO_OPTIONS.map(([value, label]) => (
      `<option value="${value}" ${config.camAudio === value ? 'selected' : ''}>${label}</option>`)).join('');
    return `
      <div class="nested-block user-bridge-controls user-commentary-controls">
        <form class="bridge-config-form commentary-config-form" id="commentary-config-${id}" data-commentary-user-id="${id}">
          <label class="admin-switch bridge-input-switch" for="commentary-enabled-${id}">
            <input type="checkbox" id="commentary-enabled-${id}" role="switch" ${config.enabled ? 'checked' : ''} ${isBridge && !config.enabled ? 'disabled' : ''}>
            <span class="admin-switch__track" aria-hidden="true"></span>
            <span>Use this user as commentary position</span>
          </label>
          <p class="commentary-hint" id="commentary-bridge-hint-${id}" ${isBridge && !config.enabled ? '' : 'hidden'}>Turn off the bridge endpoint to use this user as commentary position.</p>
          <div class="bridge-config-options commentary-options" id="commentary-options-${id}" ${config.enabled ? '' : 'hidden'}>
            <div class="bridge-channel-row commentary-row commentary-row--even">
              <div class="field-group">
                <label for="commentary-picture-feed-${id}">Picture feed · large picture, received</label>
                ${renderFeedSelect(`commentary-picture-feed-${id}`, feeds, config.pictureFeedId)}
              </div>
              <div class="field-group">
                <label for="commentary-extra-feed-${id}">Extra feed · second picture, received (optional)</label>
                ${renderFeedSelect(`commentary-extra-feed-${id}`, feeds, config.extraFeedId)}
              </div>
            </div>
            <div class="bridge-channel-row commentary-row">
              <div class="field-group commentary-latch-field">
                <label class="admin-switch" for="commentary-allow-latch-${id}">
                  <input type="checkbox" id="commentary-allow-latch-${id}" role="switch" ${config.allowLatch ? 'checked' : ''}>
                  <span class="admin-switch__track" aria-hidden="true"></span>
                  <span>Allow latching intercom targets</span>
                </label>
              </div>
            </div>
            <div class="bridge-channel-row commentary-row">
              <div class="field-group">
                <label for="commentary-onair-a-target-${id}">On Air A · target</label>
                ${renderTargetSelect(`commentary-onair-a-target-${id}`, options, config.onAirATarget)}
              </div>
              <div class="field-group">
                <label for="commentary-onair-a-label-${id}">Button label</label>
                <input id="commentary-onair-a-label-${id}" type="text" maxlength="24" placeholder="On Air A" value="${esc(config.onAirALabel)}">
              </div>
            </div>
            <div class="bridge-channel-row commentary-row">
              <div class="field-group">
                <label for="commentary-onair-b-target-${id}">On Air B · target (optional)</label>
                ${renderTargetSelect(`commentary-onair-b-target-${id}`, options, config.onAirBTarget, { allowNone: true })}
              </div>
              <div class="field-group">
                <label for="commentary-onair-b-label-${id}">Button label</label>
                <input id="commentary-onair-b-label-${id}" type="text" maxlength="24" placeholder="On Air B" value="${esc(config.onAirBLabel)}">
              </div>
            </div>
            <label class="admin-switch" for="commentary-cam-enabled-${id}">
              <input type="checkbox" id="commentary-cam-enabled-${id}" role="switch" ${config.camFeedId != null ? 'checked' : ''}>
              <span class="admin-switch__track" aria-hidden="true"></span>
              <span>Comm cam (send the commentator's camera as a feed)</span>
            </label>
            <div class="bridge-channel-row commentary-row" id="commentary-cam-fields-${id}" ${config.camFeedId != null ? '' : 'hidden'}>
              <div class="field-group">
                <label for="commentary-cam-feed-${id}">Comm cam feed · sent by this commentator</label>
                ${renderFeedSelect(`commentary-cam-feed-${id}`, feeds, config.camFeedId)}
              </div>
              <div class="field-group">
                <label for="commentary-cam-audio-${id}">Comm cam audio</label>
                <select id="commentary-cam-audio-${id}">${camAudio}</select>
              </div>
            </div>
            <p class="commentary-hint commentary-warning" id="commentary-feed-conflict-${id}" role="alert" hidden></p>
            <p class="commentary-hint">Feeds need "Allow feed video". The picture feed and the extra feed are assigned to this user automatically. Intercom talk always mutes On Air. Voice trigger is not available for commentary positions.</p>
            <p class="commentary-hint commentary-warning" id="commentary-feed-gaps-${id}" role="status" ${gaps ? '' : 'hidden'}>${esc(gaps)}</p>
          </div>
        </form>
        <div class="bridge-config-actions"><span id="commentary-auto-save-${id}" class="auto-save-feedback" role="status" aria-live="polite"></span></div>
      </div>
    `;
  }

  // A feed has one use: large picture, second picture or comm cam. Feeds that
  // are taken cannot be chosen, and an old double choice is explained.
  const FEED_USES = [['picture-feed', 'picture feed'], ['extra-feed', 'extra feed'], ['cam-feed', 'comm cam feed']];
  function syncFeedChoices(form, userId) {
    const el = name => form.querySelector(`#commentary-${name}-${userId}`);
    const camEnabled = Boolean(el('cam-enabled')?.checked);
    const chosen = FEED_USES.map(([name, use]) => ({ use, select: el(name), value: name === 'cam-feed' && !camEnabled ? '' : el(name)?.value || '' }));
    let conflict = '';
    for (const { select, value, use } of chosen) {
      if (!select) continue;
      for (const option of select.options) {
        const other = option.value && chosen.find(entry => entry.select !== select && entry.value === option.value);
        option.disabled = Boolean(other) && option.value !== select.value;
        option.dataset.name ??= option.textContent;
        option.textContent = other && option.disabled ? `${option.dataset.name} (${other.use})` : option.dataset.name;
        if (other && value === option.value) conflict ||= `Not saved: "${option.dataset.name}" is chosen as ${use} and as ${other.use}. Create one feed for each and choose another one here.`;
      }
    }
    const warning = el('feed-conflict');
    if (warning) { warning.textContent = conflict; warning.hidden = !conflict; }
    return conflict;
  }

  function toTarget(value) {
    if (!value) return null;
    const [type, rawId] = String(value).split(':');
    const id = Number(rawId);
    return (type === 'user' || type === 'conference') && Number.isInteger(id) && id > 0 ? { type, id } : null;
  }

  // Reads the form into the PUT /users/:id/commentary payload.
  function read(form, userId) {
    const el = name => form.querySelector(`#commentary-${name}-${userId}`);
    const feed = name => (el(name)?.value ? Number(el(name).value) : null);
    const camEnabled = Boolean(el('cam-enabled')?.checked);
    const payload = {
      enabled: Boolean(el('enabled')?.checked),
      pictureFeedId: feed('picture-feed'),
      extraFeedId: feed('extra-feed'),
      camFeedId: camEnabled ? feed('cam-feed') : null,
      camAudio: el('cam-audio')?.value || 'a',
      onAirATarget: toTarget(el('onair-a-target')?.value),
      onAirALabel: String(el('onair-a-label')?.value || '').trim(),
      onAirBTarget: toTarget(el('onair-b-target')?.value),
      onAirBLabel: String(el('onair-b-label')?.value || '').trim(),
      allowLatch: Boolean(el('allow-latch')?.checked),
    };
    if (payload.enabled) {
      if (!payload.onAirATarget) throw new Error('Choose an On Air A target');
      if (payload.extraFeedId != null && payload.extraFeedId === payload.pictureFeedId) {
        throw new Error('The extra feed must differ from the picture feed');
      }
      if (payload.camFeedId != null && [payload.pictureFeedId, payload.extraFeedId].includes(payload.camFeedId)) {
        throw new Error('The comm cam feed must differ from the picture feed and the extra feed');
      }
      if (camEnabled && payload.camFeedId == null) throw new Error('Choose a comm cam feed, or turn the comm cam off');
      if (payload.camFeedId != null && (payload.camAudio === 'b' || payload.camAudio === 'both') && !payload.onAirBTarget) {
        throw new Error('Comm cam audio uses On Air B: choose an On Air B target');
      }
    }
    return payload;
  }

  // Fields to patch into the cached user row after a successful save.
  function catalogPatch(payload) {
    const json = target => (target ? JSON.stringify(target) : null);
    return {
      commentary_enabled: payload.enabled ? 1 : 0,
      commentary_picture_feed_id: payload.pictureFeedId,
      commentary_extra_feed_id: payload.extraFeedId,
      commentary_cam_feed_id: payload.camFeedId,
      commentary_cam_audio: payload.camAudio,
      commentary_onair_a_target: json(payload.onAirATarget),
      commentary_onair_a_label: payload.onAirALabel,
      commentary_onair_b_target: json(payload.onAirBTarget),
      commentary_onair_b_label: payload.onAirBLabel,
      commentary_allow_latch: payload.allowLatch ? 1 : 0,
    };
  }

  return { savedConfig, targetOptions, feedGapText, syncFeedChoices, render, read, catalogPatch };
});
