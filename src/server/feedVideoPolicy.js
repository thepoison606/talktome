'use strict';

// Both codecs are negotiated by mediasoup; no server-side transcoding.
const FEED_VIDEO_CODECS = [
  { kind: 'video', mimeType: 'video/VP8', clockRate: 90000 },
  { kind: 'video', mimeType: 'video/H264', clockRate: 90000,
    parameters: { 'packetization-mode': 1, 'profile-level-id': '42e01f', 'level-asymmetry-allowed': 1 } },
];

function isFeedVideoAllowed(feed, defaults = {}) {
  if (!feed) return false;
  return feed.allow_feed_video == null ? defaults.allowFeedVideo === true : Boolean(feed.allow_feed_video);
}

// The feed a peer may publish media for: a feed login publishes its own feed;
// a commentary position user publishes its configured comm cam feed.
function ownedFeedIdForPeer(peer) {
  if (peer?.kind === 'feed') return peer.feedId ?? null;
  if (peer?.kind === 'user' && peer.commentary?.config?.enabled) return peer.commentary.config.camFeedId ?? null;
  return null;
}

function canPublishFeedMedia({ peer, kind, appData, allowed = false }) {
  if (kind === 'audio') return true; // Existing audio authorization still applies.
  const ownedFeedId = ownedFeedIdForPeer(peer);
  return allowed === true && kind === 'video' && peer?.feedVideo === true
    && appData?.type === 'feed' && ownedFeedId != null
    && String(ownedFeedId) === String(appData.id);
}

function canReceiveFeedVideo({ producer, recipient, sameProduction, assignedFeedIds = [], allowed = false }) {
  return allowed === true && producer?.kind === 'video' && producer.appData?.type === 'feed'
    && !producer.closed && !producer.paused
    && recipient?.feedVideo === true && ['user', 'guest'].includes(recipient.kind)
    && sameProduction === true
    && assignedFeedIds.some(id => String(id) === String(producer.appData.id));
}

module.exports = { isFeedVideoAllowed, FEED_VIDEO_CODECS, ownedFeedIdForPeer, canPublishFeedMedia, canReceiveFeedVideo };
