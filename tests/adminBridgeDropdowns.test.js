const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(require('./helpers/projectRoot'), 'public/admin.js'), 'utf8');

function fixture() {
  const formKeys = ['7', 'feed-8'];
  const settings = new Map();
  function addSelect(key, field, dataset = {}, value = '') {
    settings.set(`bridge-${field}-${key}`, {
      dataset, value, disabled: false, options: [],
      replaceChildren(...options) {
        this.options = options;
        this.value = options[0]?.value || '';
      },
    });
  }
  for (const key of formKeys) {
    addSelect(key, 'device', {}, 'bridge-a');
    addSelect(key, 'input-device', { savedValue: 'mic' });
    addSelect(key, 'input-pair', { savedLeft: '1', savedRight: '2' });
  }
  addSelect('7', 'output-device');
  addSelect('7', 'output-pair');
  addSelect('feed-8', 'video-source', { savedValue: 'camera' });
  const context = vm.createContext({
    currentBridgeRegistry: [],
    document: {
      getElementById: id => settings.get(id),
      querySelectorAll: () => [{ dataset: { bridgeConfigUserId: '7' } }, { dataset: { bridgeConfigKey: 'feed-8' } }],
      createElement: () => ({}),
    },
  });
  vm.runInContext(source.slice(source.indexOf('function getBridgeById('), source.indexOf('const adminFormAutoSavers')), context);
  const status = {
    bridges: [{
      id: 'bridge-a', name: 'Studio',
      inventory: {
        devices: [
          { id: 'mic', name: 'Mic', direction: 'input', max_channels: 2 },
          { id: 'speaker', name: 'Speaker', direction: 'output', max_channels: 2 },
        ],
        videoSources: [{ id: 'camera', name: 'Camera' }],
      },
    }],
  };
  const sync = () => context.updateBridgeRegistryFromStatus(structuredClone(status));
  sync();
  return { context, settings, status, sync, select: (key, field) => settings.get(`bridge-${field}-${key}`) };
}

test('admin Bridge status leaves all six types of dropdown options intact when the inventory is unchanged', () => {
  const { settings, status, sync, select } = fixture();
  const options = Array.from(settings.values(), dropdown => dropdown.options);
  select('7', 'input-pair').value = '2:2';
  status.bridges[0].lastSeenAt = 123;
  sync();
  Array.from(settings.values()).forEach((dropdown, index) => assert.equal(dropdown.options, options[index]));
  assert.equal(select('7', 'input-pair').value, '2:2');
  assert.equal(select('7', 'output-pair').disabled, true);
});

test('admin Bridge status updates only dropdowns with changed options and keeps unavailable selections', () => {
  const { settings, status, sync, select } = fixture();
  const inventory = status.bridges[0].inventory;
  const before = new Map(Array.from(settings, ([id, dropdown]) => [id, dropdown.options]));
  inventory.devices[0].max_channels = 1;
  inventory.videoSources = [];
  sync();
  const changed = Array.from(settings).filter(([id, dropdown]) => dropdown.options !== before.get(id)).map(([id]) => id);
  assert.deepEqual(changed, ['bridge-input-pair-7', 'bridge-input-pair-feed-8', 'bridge-video-source-feed-8']);
  const channel = select('7', 'input-pair');
  const video = select('feed-8', 'video-source');
  assert.equal(channel.value, '1:2');
  assert.equal(channel.options.at(-1).textContent, '1:2 (saved, unavailable)');
  assert.equal(video.value, 'camera');
  assert.equal(video.options.at(-1).textContent, 'camera (saved, unavailable)');
  status.bridges = [];
  sync();
  const bridge = select('7', 'device');
  assert.equal(bridge.value, 'bridge-a');
  assert.equal(bridge.options.at(-1).textContent, 'bridge-a (saved, offline)');
  assert.equal(select('7', 'input-device').disabled, true);
});

function refreshFixture() {
  const { context, select } = fixture();
  const renders = [];
  const users = [{ id: 7, name: 'Studio', bridge_input_device: 'old-mic', bridge_input_left_channel: 1, bridge_input_right_channel: 2 }];
  const feeds = [{ id: 8, name: 'Return', bridge_input_left_channel: 1, bridge_input_right_channel: 2 }];
  Object.assign(context, {
    valueOrEmpty: value => String(value ?? ''),
    selectedProductionId: 1,
    fetchAdminCollections: async () => ({ users: structuredClone(users), feeds: structuredClone(feeds), conferences: [] }),
    renderUserList: () => renders.push('users'),
    renderFeedList: () => renders.push('feeds'),
    renderConferenceList: () => renders.push('conferences'),
    renderTargetMatrix: () => renders.push('matrix'),
    loadProductions: () => renders.push('productions'),
    initialCollections: structuredClone({ users, feeds }),
  });
  vm.runInContext(source.slice(source.indexOf('const renderedBridgeCollections'), source.indexOf('async function saveUserTargetRearrange(')), context);
  vm.runInContext('Object.assign(renderedBridgeCollections, initialCollections)', context);
  return { context, select, users, feeds, renders };
}

test('a Bridge channel save keeps the detail lists mounted and applies other clients’ channel changes', async () => {
  const { context, select, users, feeds, renders } = refreshFixture();
  const userChannel = select('7', 'input-pair');
  const feedChannel = select('feed-8', 'input-pair');
  const userOptions = userChannel.options;
  const feedOptions = feedChannel.options;
  userChannel.value = '2:2';
  users[0].bridge_input_device = 'mic';
  users[0].bridge_input_left_channel = 2;
  users[0].bridge_updated_at = 'new timestamp';
  feeds[0].bridge_input_right_channel = 1;
  await context.refreshAdminLists({ users: true, feeds: true, bridgeRoutingInPlace: true });

  assert.deepEqual(renders, []);
  assert.equal(userChannel.value, '2:2');
  assert.equal(userChannel.dataset.savedLeft, '2');
  assert.equal(userChannel.options, userOptions);
  assert.equal(feedChannel.value, '1:1');
  assert.equal(feedChannel.options, feedOptions);
});

test('non-channel changes and conference updates still refresh the admin lists and matrix', async () => {
  const { context, feeds, users, renders } = refreshFixture();
  feeds[0].bridge_video_source = 'new-camera';
  await context.refreshAdminLists({ feeds: true, bridgeRoutingInPlace: true });
  assert.deepEqual(renders.splice(0), ['feeds', 'matrix', 'productions']);

  users[0].bridge_enabled = 1;
  await context.refreshAdminLists({ users: true, bridgeRoutingInPlace: true });
  assert.deepEqual(renders.splice(0), ['users', 'matrix', 'productions']);

  await context.refreshAdminLists({ users: true, conferences: true });
  assert.deepEqual(renders, ['users', 'conferences', 'matrix', 'productions']);
});
