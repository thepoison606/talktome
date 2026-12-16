const test = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = require('./helpers/projectRoot');

test('the picture feed of a commentary position is a managed target, only inside productions that have the feed', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'talktome-commentary-feed-'));
  try {
    execFileSync(process.execPath, ['-e', `
      const assert = require('node:assert/strict');
      const db = require('./src/server/dbHandler');
      const comm = Number(db.createUser('Comm', 'test-password'));
      const srf = Number(db.createUser('SRF', 'test-password'));
      const stadium = Number(db.createFeed('Stadium', 'test-password'));
      const withFeed = db.createProduction('With feed'), withoutFeed = db.createProduction('Without feed');
      for (const p of [withFeed, withoutFeed]) db.setProductionUser(p, comm);
      db.setProductionFeed(withFeed, stadium);
      // Not a commentary position yet: nothing is managed.
      assert.equal(db.getProductionFeedIdsForUser(comm, withFeed).length, 0);

      db.updateUserCommentary(comm, { enabled: true, pictureFeedId: stadium, onAirATarget: { type: 'user', id: srf } });
      const managed = db.getProductionTargets(comm, withFeed).find(t => t.targetType === 'feed' && t.targetId === stadium);
      assert(managed, 'picture feed is shown without manual assignment');
      assert.equal(managed.bridgeManaged, true);
      assert.equal(managed.commentaryManaged, true);
      assert.deepEqual(db.getProductionFeedIdsForUser(comm, withFeed), [stadium], 'and it is received');
      // The feed must still be added to the production.
      assert(!db.getProductionTargets(comm, withoutFeed).some(t => t.targetType === 'feed'));
      assert.deepEqual(db.getProductionFeedIdsForUser(comm, withoutFeed), []);
      // Like Bridge targets, it cannot be edited by hand.
      assert.throws(() => db.removeProductionTarget(withFeed, comm, 'feed', stadium), /commentary position/);

      // The extra feed is managed too and must differ from the picture feed.
      const extra = Number(db.createFeed('Extra', 'test-password'));
      db.setProductionFeed(withFeed, extra);
      db.updateUserCommentary(comm, { enabled: true, pictureFeedId: stadium, extraFeedId: extra, onAirATarget: { type: 'user', id: srf }, onAirALabel: 'SRF 1' });
      assert.deepEqual(db.getProductionFeedIdsForUser(comm, withFeed), [stadium, extra].sort((a, b) => a - b));

      // Backup and restore keep the whole commentary config.
      const snapshot = db.exportDatabaseSnapshot();
      db.updateUserCommentary(comm, { enabled: false });
      db.importDatabaseSnapshot(snapshot);
      const restored = db.getUserById(comm);
      assert.equal(restored.commentary_enabled, 1);
      assert.equal(restored.commentary_picture_feed_id, stadium);
      assert.equal(restored.commentary_extra_feed_id, extra);
      assert.equal(JSON.parse(restored.commentary_onair_a_target).id, srf);
      assert.equal(restored.commentary_onair_a_label, 'SRF 1');

      db.updateUserCommentary(comm, { enabled: false, pictureFeedId: stadium });
      assert(!db.getProductionTargets(comm, withFeed).some(t => t.targetType === 'feed'), 'gone when commentary is off');
    `], { cwd: root, env: { ...process.env, TALKTOME_DATA_DIR: dir }, stdio: 'pipe' });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
