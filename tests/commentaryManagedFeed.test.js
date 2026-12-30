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

test('deleted On Air targets are cleared, and feeds missing in a production are reported', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'talktome-commentary-delete-'));
  try {
    execFileSync(process.execPath, ['-e', `
      const assert = require('node:assert/strict');
      const db = require('./src/server/dbHandler');
      const comm = Number(db.createUser('Comm', 'test-password'));
      const other = Number(db.createUser('OB van', 'test-password'));
      const pl = Number(db.createConference('PL'));
      const clean = Number(db.createFeed('Clean', 'test-password'));
      const one = db.createProduction('One'), two = db.createProduction('Two');
      for (const p of [one, two]) db.setProductionUser(p, comm);
      db.setProductionFeed(one, clean);
      db.updateUserCommentary(comm, { enabled: true, pictureFeedId: clean,
        onAirATarget: { type: 'user', id: other }, onAirBTarget: { type: 'conference', id: pl } });
      assert.deepEqual(db.getCommentaryFeedGaps(comm), [{ feed: 'Clean', production: 'Two' }]);
      db.setProductionFeed(two, clean);
      assert.deepEqual(db.getCommentaryFeedGaps(comm), []);

      db.deleteConference(pl);
      assert.equal(db.getUserById(comm).commentary_onair_b_target, null);
      assert.equal(JSON.parse(db.getUserById(comm).commentary_onair_a_target).id, other);
      db.deleteUser(other);
      assert.equal(db.getUserById(comm).commentary_onair_a_target, null);
      db.deleteFeed(clean);
      assert.equal(db.getUserById(comm).commentary_picture_feed_id, null);
    `], { cwd: root, env: { ...process.env, TALKTOME_DATA_DIR: dir }, stdio: 'pipe' });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('managed feeds keep the position that was arranged for them', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'talktome-commentary-order-'));
  try {
    execFileSync(process.execPath, ['-e', `
      const assert = require('node:assert/strict');
      const db = require('./src/server/dbHandler');
      const comm = Number(db.createUser('Comm', 'test-password'));
      const dir = Number(db.createUser('Director', 'test-password'));
      const tech = Number(db.createUser('Tech', 'test-password'));
      const picture = Number(db.createFeed('Picture', 'test-password')), extra = Number(db.createFeed('Extra', 'test-password'));
      const p = db.createProduction('One');
      for (const id of [comm, dir, tech]) db.setProductionUser(p, id);
      for (const id of [picture, extra]) db.setProductionFeed(p, id);
      db.addProductionTarget(p, comm, 'user', dir); db.addProductionTarget(p, comm, 'user', tech);
      db.updateUserCommentary(comm, { enabled: true, pictureFeedId: picture, extraFeedId: extra, onAirATarget: { type: 'user', id: dir } });
      const names = () => db.getProductionTargets(comm, p).map(t => t.name).join(' ');
      assert.equal(names(), 'Director Tech Picture Extra', 'behind the others until arranged');
      const item = (targetType, targetId) => ({ targetType, targetId });
      db.updateProductionTargetOrder(p, comm, [item('feed', picture), item('user', tech), item('feed', extra), item('user', dir)]);
      assert.equal(names(), 'Picture Tech Extra Director');
      const other = Number(db.createUser('New', 'test-password')); db.setProductionUser(p, other); db.addProductionTarget(p, comm, 'user', other);
      assert.equal(names(), 'Picture Tech Extra Director New', 'new targets follow at the end');
    `], { cwd: root, env: { ...process.env, TALKTOME_DATA_DIR: dir }, stdio: 'pipe' });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
