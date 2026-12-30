const bridgeTalkTrigger = globalThis.TalktomeBridgeTalkTrigger;
const PANEL_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4M7 8h4M7 12h2M15 8v4"/></svg>';
const adminState = {
  isAuthenticated: false,
  isGlobalAdmin: false,
  isSuperAdmin: false,
  mustChangePassword: false,
  userId: null,
  name: ''
};

function setupPasswordVisibilityToggles(root = document) {
  root.querySelectorAll('[data-password-toggle]').forEach((button) => {
    if (button.dataset.passwordToggleReady === 'true') return;
    const inputId = button.dataset.passwordToggle;
    const input = inputId ? document.getElementById(inputId) : null;
    if (!input) return;

    const updateButtonState = () => {
      const isVisible = input.type === 'text';
      const label = isVisible ? 'Hide password' : 'Show password';
      button.setAttribute('aria-label', label);
      button.setAttribute('aria-pressed', String(isVisible));
      button.title = label;
    };

    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
    });

    button.addEventListener('click', () => {
      const shouldShow = input.type === 'password';
      const selectionStart = input.selectionStart;
      const selectionEnd = input.selectionEnd;
      input.type = shouldShow ? 'text' : 'password';
      updateButtonState();
      if (selectionStart !== null && selectionEnd !== null) {
        try {
          input.setSelectionRange(selectionStart, selectionEnd);
        } catch {}
      }
    });

    button.dataset.passwordToggleReady = 'true';
    updateButtonState();
  });
}

setupPasswordVisibilityToggles();

const adminLogin = document.getElementById('admin-login');
const adminLoginForm = document.getElementById('admin-login-form');
const adminLoginMessage = document.getElementById('admin-login-message');
const adminNameInput = document.getElementById('admin-name');
const adminApp = document.getElementById('admin-app');
const adminBar = document.getElementById('admin-bar');
const adminBarMessage = document.getElementById('admin-bar-message');
const adminNameLabel = document.getElementById('admin-name-label');
const adminReleaseNotice = document.getElementById('admin-release-notice');
const adminLogoutBtn = document.getElementById('admin-logout');
const adminNavLinks = [...document.querySelectorAll('[data-admin-nav]')];
const configTabs = [...document.querySelectorAll('[data-config-tab]')];
let activeConfigCategory = 'network';
const statusUsersBody = document.getElementById('status-users-body');
const statusUserControls = document.getElementById('status-users-controls');
const statusUserFilterToggle = document.getElementById('status-user-filter-toggle');
const statusUserFilterPanel = document.getElementById('status-user-filter-panel');
const statusFeedsBody = document.getElementById('status-feeds-body');
const statusBridgesBody = document.getElementById('status-bridges-body');
const statusCompanionsBody = document.getElementById('status-companions-body');
const targetMatrixContainer = document.getElementById('target-matrix-container');
const userPicker = document.getElementById('user-picker');
const userSearch = document.getElementById('user-search');
const userSearchClear = document.getElementById('user-search-clear');
const userEmpty = document.getElementById('user-empty');
const conferencePicker = document.getElementById('conference-picker');
const conferenceSearch = document.getElementById('conference-search');
const conferenceSearchClear = document.getElementById('conference-search-clear');
const conferenceEmpty = document.getElementById('conference-empty');
const feedPicker = document.getElementById('feed-picker');
const feedSearch = document.getElementById('feed-search');
const feedSearchClear = document.getElementById('feed-search-clear');
const feedEmpty = document.getElementById('feed-empty');
const productionList = document.getElementById('production-list');
const productionCreateForm = document.getElementById('production-create-form');
const productionCreateName = document.getElementById('production-create-name');
const productionSearch = document.getElementById('production-search');
const productionSearchClear = document.getElementById('production-search-clear');
const productionEmpty = document.getElementById('production-empty');
const productionDetail = document.getElementById('production-detail');
const productionDetailName = document.getElementById('production-detail-name');
const productionGlobalActions = document.getElementById('production-global-actions');
const productionRenameButton = document.getElementById('production-rename');
const productionDeleteButton = document.getElementById('production-delete');
const productionMembersList = document.getElementById('production-members');
const productionTargetMatrixContainer = document.getElementById('production-target-matrix-container');
const productionOrderUser = document.getElementById('production-order-user');
const productionOrderList = document.getElementById('production-order-list');
const productionLayout = document.getElementById('production-layout');
const productionSidebar = document.getElementById('production-sidebar');
const productionDefaultDetail = document.getElementById('production-default-detail');
const multipleProductionsInput = document.getElementById('multiple-productions-enabled');
const configExportBtn = document.getElementById('config-export-btn');
const configImportBtn = document.getElementById('config-import-btn');
const configImportFile = document.getElementById('config-import-file');
const automaticBackupForm = document.getElementById('config-auto-backup-form');
const automaticBackupEnabled = document.getElementById('config-auto-backup-enabled');
const automaticBackupInterval = document.getElementById('config-auto-backup-interval');
let savedAutomaticBackupSettings = null;
const apiKeyRegenerateBtn = document.getElementById('api-key-regenerate-btn');
const apiKeyCopyBtn = document.getElementById('api-key-copy-btn');
const apiKeyValueInput = document.getElementById('api-key-value');
const containerRestartPanel = document.getElementById('container-restart-panel');
const containerRestartBtn = document.getElementById('container-restart-btn');
const mediaNetworkMeta = document.getElementById('media-network-meta');
const mediaNetworkQrContainer = document.getElementById('media-network-qr');
const guestLoginEnabledInput = document.getElementById('guest-login-enabled');
const guestLoginStatus = document.getElementById('guest-login-status');
const guestLoginProfile = document.getElementById('guest-login-profile');
const defaultClientSettingsForm = document.getElementById('default-client-settings-form');
const defaultClientAudioProfile = document.getElementById('default-client-audio-profile');
const defaultClientDimAmount = document.getElementById('default-client-dim-amount');
const defaultClientDimSelf = document.getElementById('default-client-dim-self');
const defaultClientDimIncoming = document.getElementById('default-client-dim-incoming');
const defaultClientAudioProcessing = document.getElementById('default-client-audio-processing');
const defaultClientConnectionSounds = document.getElementById('default-client-connection-sounds');
const defaultClientIncomingLevels = document.getElementById('default-client-incoming-levels');
const defaultClientLeftHand = document.getElementById('default-client-left-hand');
const defaultClientBigMainButton = document.getElementById('default-client-big-main-button');
const defaultClientLockMultiple = document.getElementById('default-client-lock-multiple');
const defaultClientAllowFeedVideo = document.getElementById('default-client-allow-feed-video');
const defaultClientAllowTargetAddRemove = document.getElementById('default-client-allow-target-add-remove');
const defaultClientAllowTargetRearrange = document.getElementById('default-client-allow-target-rearrange');
const adminImageLightbox = document.getElementById('admin-image-lightbox');
const adminImageLightboxClose = document.getElementById('admin-image-lightbox-close');
const adminImageLightboxTitle = document.getElementById('admin-image-lightbox-title');
const adminImageLightboxImage = document.getElementById('admin-image-lightbox-image');
const adminImageLightboxDownloadButton = document.getElementById('admin-image-lightbox-download');
const adminActionDialog = document.getElementById('admin-action-dialog');
const adminActionDialogForm = document.getElementById('admin-action-dialog-form');
const adminActionDialogTitle = document.getElementById('admin-action-dialog-title');
const adminActionDialogMessage = document.getElementById('admin-action-dialog-message');
const adminActionDialogField = document.getElementById('admin-action-dialog-field');
const adminActionDialogLabel = document.getElementById('admin-action-dialog-label');
const adminActionDialogInput = document.getElementById('admin-action-dialog-input');
const adminActionDialogPasswordToggle = document.getElementById('admin-action-dialog-password-toggle');
const adminActionDialogError = document.getElementById('admin-action-dialog-error');
const adminActionDialogClose = document.getElementById('admin-action-dialog-close');
const adminActionDialogCancel = document.getElementById('admin-action-dialog-cancel');
const adminActionDialogAlternative = document.getElementById('admin-action-dialog-alternative');
const adminActionDialogConfirm = document.getElementById('admin-action-dialog-confirm');

let activeAdminActionDialog = null;

function closeAdminActionDialog(result) {
  const state = activeAdminActionDialog;
  if (!state) return;

  activeAdminActionDialog = null;
  adminActionDialog?.classList.add('is-hidden');
  document.body.classList.remove('admin-dialog-open');
  adminActionDialogForm?.reset();
  adminActionDialogError?.classList.add('is-hidden');
  if (adminActionDialogError) adminActionDialogError.textContent = '';

  const returnFocus = state.returnFocus;
  state.resolve(result);
  window.setTimeout(() => {
    if (returnFocus?.isConnected && typeof returnFocus.focus === 'function') {
      returnFocus.focus();
    }
  }, 0);
}

function showAdminActionDialogError(message) {
  if (!adminActionDialogError) return;
  adminActionDialogError.textContent = message;
  adminActionDialogError.classList.toggle('is-hidden', !message);
}

function openAdminActionDialog({
  mode = 'confirm',
  title = 'Confirm action',
  message = '',
  label = 'Value',
  value = '',
  inputType = 'text',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  alternativeLabel = '',
  closeInHeader = false,
  danger = false,
  required = false,
  minLength = 0,
  validationMessage = '',
} = {}) {
  if (!adminActionDialog || !adminActionDialogForm) {
    return Promise.resolve(mode === 'input' ? null : false);
  }

  if (activeAdminActionDialog) closeAdminActionDialog(null);

  return new Promise((resolve) => {
    const hasInput = mode === 'input';
    const canCancel = mode !== 'notice';
    activeAdminActionDialog = {
      resolve,
      mode,
      canCancel,
      required,
      minLength: Number(minLength) || 0,
      validationMessage,
      returnFocus: document.activeElement,
    };

    adminActionDialogTitle.textContent = title;
    adminActionDialogMessage.textContent = message;
    adminActionDialogField.classList.toggle('is-hidden', !hasInput);
    adminActionDialogLabel.textContent = label;
    const isPassword = inputType === 'password';
    adminActionDialogInput.type = isPassword ? 'password' : 'text';
    adminActionDialogInput.autocomplete = isPassword ? 'new-password' : 'off';
    adminActionDialogInput.value = String(value ?? '');
    adminActionDialogInput.parentElement?.classList.toggle('has-password-toggle', isPassword);
    adminActionDialogPasswordToggle.classList.toggle('is-hidden', !isPassword);
    adminActionDialogPasswordToggle.setAttribute('aria-pressed', 'false');
    adminActionDialogPasswordToggle.setAttribute('aria-label', 'Show password');
    adminActionDialogPasswordToggle.title = 'Show password';
    adminActionDialogCancel.textContent = cancelLabel;
    adminActionDialogCancel.classList.toggle('is-hidden', !canCancel || closeInHeader);
    adminActionDialogClose.classList.toggle('is-hidden', !canCancel || !closeInHeader);
    adminActionDialogAlternative.textContent = alternativeLabel;
    adminActionDialogAlternative.classList.toggle('is-hidden', !alternativeLabel);
    adminActionDialogConfirm.textContent = confirmLabel;
    adminActionDialogConfirm.classList.toggle('danger', Boolean(danger));
    showAdminActionDialogError('');

    document.body.classList.add('admin-dialog-open');
    adminActionDialog.classList.remove('is-hidden');
    window.requestAnimationFrame(() => {
      if (hasInput) {
        adminActionDialogInput.focus();
        adminActionDialogInput.select();
      } else {
        adminActionDialogConfirm.focus();
      }
    });
  });
}

function adminConfirm(message, options = {}) {
  return openAdminActionDialog({ mode: 'confirm', message, ...options });
}

function adminPrompt(message, value = '', options = {}) {
  return openAdminActionDialog({
    mode: 'input',
    title: 'Change value',
    message,
    value,
    required: true,
    ...options,
  });
}

function adminNotice(message, options = {}) {
  return openAdminActionDialog({
    mode: 'notice',
    title: 'Notice',
    message,
    confirmLabel: 'OK',
    ...options,
  });
}

adminActionDialogForm?.addEventListener('submit', (event) => {
  event.preventDefault();
  const state = activeAdminActionDialog;
  if (!state) return;

  if (state.mode === 'input') {
    const value = adminActionDialogInput.value;
    if (state.required && !value.trim()) {
      showAdminActionDialogError(state.validationMessage || 'Please enter a value.');
      adminActionDialogInput.focus();
      return;
    }
    if (state.minLength > 0 && value.trim().length < state.minLength) {
      showAdminActionDialogError(
        state.validationMessage || `Please enter at least ${state.minLength} characters.`
      );
      adminActionDialogInput.focus();
      return;
    }
    closeAdminActionDialog(value);
    return;
  }

  closeAdminActionDialog(true);
});

adminActionDialogAlternative?.addEventListener('click', () => closeAdminActionDialog('alternative'));
adminActionDialogClose?.addEventListener('click', () => closeAdminActionDialog(null));
adminActionDialogCancel?.addEventListener('click', () => closeAdminActionDialog(null));
adminActionDialog?.addEventListener('pointerdown', (event) => {
  if (event.target === adminActionDialog && activeAdminActionDialog?.canCancel) {
    closeAdminActionDialog(null);
  }
});
document.addEventListener('keydown', (event) => {
  if (!activeAdminActionDialog || adminActionDialog.classList.contains('is-hidden')) return;
  if (event.key === 'Escape' && activeAdminActionDialog.canCancel) {
    event.preventDefault();
    closeAdminActionDialog(null);
    return;
  }
  if (event.key !== 'Tab') return;

  const focusable = [...adminActionDialog.querySelectorAll('button:not([disabled]):not(.is-hidden), input:not([disabled]):not(.is-hidden)')]
    .filter((element) => element.offsetParent !== null);
  if (focusable.length === 0) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});

function syncExpandedAdminBarOffset() {
  if (!adminBar?.classList.contains('has-expanded-message')) {
    document.documentElement.style.removeProperty('--admin-expanded-bar-height');
    return;
  }
  document.documentElement.style.setProperty(
    '--admin-expanded-bar-height',
    `${Math.ceil(adminBar.getBoundingClientRect().height)}px`
  );
}

window.addEventListener('resize', syncExpandedAdminBarOffset);

const collapsibleAdminSections = {
  status: {
    label: 'Status',
    bodyEl: document.getElementById('status-section-body'),
    buttonEl: document.getElementById('status-section-toggle'),
    cardEl: document.getElementById('status-section-toggle')?.closest('.card'),
    headerEl: document.getElementById('status-section-toggle')?.closest('.card-header'),
  },
  users: {
    label: 'Users',
    bodyEl: document.getElementById('users-section-body'),
    buttonEl: document.getElementById('users-section-toggle'),
    cardEl: document.getElementById('users-section-toggle')?.closest('.card'),
    headerEl: document.getElementById('users-section-toggle')?.closest('.card-header'),
  },
  feeds: {
    label: 'Feeds',
    bodyEl: document.getElementById('feeds-section-body'),
    buttonEl: document.getElementById('feeds-section-toggle'),
    cardEl: document.getElementById('feeds-section-toggle')?.closest('.card'),
    headerEl: document.getElementById('feeds-section-toggle')?.closest('.card-header'),
  },
  matrix: {
    label: 'Matrix',
    bodyEl: document.getElementById('matrix-section-body'),
    buttonEl: document.getElementById('matrix-section-toggle'),
    cardEl: document.getElementById('matrix-section-toggle')?.closest('.card'),
    headerEl: document.getElementById('matrix-section-toggle')?.closest('.card-header'),
  },
  conferences: {
    label: 'Conferences',
    bodyEl: document.getElementById('conferences-section-body'),
    buttonEl: document.getElementById('conferences-section-toggle'),
    cardEl: document.getElementById('conferences-section-toggle')?.closest('.card'),
    headerEl: document.getElementById('conferences-section-toggle')?.closest('.card-header'),
  },
  config: {
    label: 'Config',
    bodyEl: document.getElementById('config-section-body'),
    buttonEl: document.getElementById('config-section-toggle'),
    cardEl: document.getElementById('config-section-toggle')?.closest('.card'),
    headerEl: document.getElementById('config-section-toggle')?.closest('.card-header'),
  },
};

const ADMIN_SECTION_COLLAPSED_STORAGE_PREFIX = 'talktome:admin-section-collapsed:';
const ADMIN_SELECTED_USER_STORAGE_PREFIX = 'talktome:admin-selected-user:';
const ADMIN_TARGET_PRODUCTION_STORAGE_PREFIX = 'talktome:admin-target-production:';
const ADMIN_RELEASE_CHECK_INTERVAL = 30 * 60 * 1000;

let currentAdminImageLightboxState = null;
let currentBridgeRegistry = [];
let currentAdminCatalog = { users: [], conferences: [], feeds: [] };
const targetAssignmentsByUser = new Map();
const targetEditorRefreshTimers = new Map();
const userTargetProductionSelections = new Map();
const conferenceMembershipEditorRefreshes = new Map();
let statusLoadPromise = null;
let statusEventSource = null;
let statusClockTimer = null;
let statusFallbackTimer = null;
let statusHealthTimer = null;
let adminReleaseTimer;
let adminReleaseRequest = null;
let adminReleaseDue = 0;
let latestAdminStatus = null;
const statusUserFilters = { productionId: '' };
let statusUserProductionOptionsKey = '';
let serverReachable = null;
let activeAdminView = null;
let productionSummaries = [];
let selectedProductionId = null;
let selectedProductionPayload = null;
let guestLoginEnabled = false;
let currentApiKey = '';
const entityMasterDetailState = {
  users: { selectedId: null, query: '' },
  conferences: { selectedId: null, query: '' },
  feeds: { selectedId: null, query: '' },
};
let productionSearchQuery = '';
let multipleProductionsEnabled = false;
let multipleProductionsSupported = true;

function focusAdminLoginNameField() {
  if (!adminNameInput) return;
  window.requestAnimationFrame(() => {
    try {
      adminNameInput.focus();
      adminNameInput.select?.();
    } catch {}
  });
}

function showAdminReleaseNotice(version) {
  if (!adminReleaseNotice || adminReleaseNotice.dataset.version === version) return;
  adminReleaseNotice.dataset.version = version;
  if (!version) {
    adminReleaseNotice.replaceChildren();
    return;
  }
  const link = document.createElement('a');
  link.className = 'admin-bar__release';
  link.href = 'https://github.com/thepoison606/talktome/releases/latest';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.title = `Talktome ${version} on GitHub`;
  link.textContent = 'New Version available';
  adminReleaseNotice.replaceChildren(link);
}

async function checkAdminRelease() {
  window.clearTimeout(adminReleaseTimer);
  if (!adminReleaseNotice || !adminState.isAuthenticated || document.hidden || adminReleaseRequest) return;

  const delay = adminReleaseDue - Date.now();
  if (delay > 0) {
    adminReleaseTimer = window.setTimeout(checkAdminRelease, delay);
    return;
  }

  const request = new AbortController();
  adminReleaseRequest = request;
  try {
    const response = await authedFetch('/admin/release-update', { priority: 'low', signal: request.signal });
    if (response.ok) {
      const { version } = await response.json();
      if (adminReleaseRequest === request) showAdminReleaseNotice(version || '');
    }
  } catch {
    // The version notice is optional when the service or network is unavailable.
  } finally {
    if (adminReleaseRequest === request) {
      adminReleaseRequest = null;
      adminReleaseDue = Date.now() + ADMIN_RELEASE_CHECK_INTERVAL;
      void checkAdminRelease();
    }
  }
}

function showLogin(message) {
  stopStatusStream();
  window.clearTimeout(adminReleaseTimer);
  adminReleaseRequest?.abort();
  adminReleaseRequest = null;
  adminReleaseDue = 0;
  showAdminReleaseNotice('');
  closeAdminImageLightbox();
  clearApiKeyField();
  if (adminLogin) adminLogin.classList.remove('is-hidden');
  if (adminApp) adminApp.classList.add('is-hidden');
  if (adminBar) adminBar.classList.add('is-hidden');
  if (adminLoginMessage) {
    adminLoginMessage.textContent = message || '';
    adminLoginMessage.classList.toggle('is-visible', Boolean(message));
    adminLoginMessage.classList.remove('flash-success', 'flash-warning');
    adminLoginMessage.classList.add('flash-error');
  }
  focusAdminLoginNameField();
}

function showAdminApp() {
  if (adminLogin) adminLogin.classList.add('is-hidden');
  if (adminApp) adminApp.classList.remove('is-hidden');
  if (adminBar) adminBar.classList.remove('is-hidden');
  void checkAdminRelease();
  activateAdminView(getAdminViewFromHash() || activeAdminView || adminNavLinks[0]?.dataset.adminNav || 'status', {
    updateHash: false,
  });
}

function showLoginMessage(message, tone = 'error') {
  if (!adminLoginMessage) return;
  const toneClass = tone === 'success' || tone === 'green'
    ? 'flash-success'
    : tone === 'warning'
      ? 'flash-warning'
      : 'flash-error';

  adminLoginMessage.textContent = message;
  adminLoginMessage.classList.remove('flash-success', 'flash-error', 'flash-warning');
  adminLoginMessage.classList.add('is-visible', toneClass);
}

function showMessage(text, tone = 'error', scope = 'global') {
  const el = adminBarMessage;
  if (!el) return;

  const toneClass = tone === 'success' || tone === 'green'
    ? 'flash-success'
    : tone === 'warning'
      ? 'flash-warning'
      : 'flash-error';

  el.textContent = text;
  el.title = text;
  el.classList.remove('flash-success', 'flash-error', 'flash-warning');
  el.classList.add('is-visible', toneClass);
  adminBar?.classList.add('has-message');
  adminBar?.classList.remove('has-expanded-message');

  window.requestAnimationFrame(() => {
    if (!el.classList.contains('is-visible')) return;
    const isTruncated = el.scrollWidth > el.clientWidth + 1;
    adminBar?.classList.toggle('has-expanded-message', isTruncated);
    syncExpandedAdminBarOffset();
  });

  showMessage._timers = showMessage._timers || {};
  clearTimeout(showMessage._timers.adminBar);
  showMessage._timers.adminBar = setTimeout(() => {
    el.classList.remove('is-visible', toneClass);
    el.textContent = '';
    el.removeAttribute('title');
    adminBar?.classList.remove('has-message', 'has-expanded-message');
    syncExpandedAdminBarOffset();
  }, 5000);
}

function getStoredAdminSectionCollapsed(sectionKey) {
  try {
    const storedValue = localStorage.getItem(`${ADMIN_SECTION_COLLAPSED_STORAGE_PREFIX}${sectionKey}`);
    if (storedValue === null) return sectionKey !== 'status';
    return storedValue === '1';
  } catch {
    return true;
  }
}

function setAdminSectionCollapsed(sectionKey, collapsed, { persist = true } = {}) {
  const section = collapsibleAdminSections[sectionKey];
  if (!section) return;
  const cardEl = section.bodyEl?.closest('.card') || section.buttonEl?.closest('.card') || null;

  if (section.bodyEl) {
    section.bodyEl.hidden = Boolean(collapsed);
  }

  if (cardEl) {
    cardEl.classList.toggle('card--collapsed', Boolean(collapsed));
    cardEl.classList.add('card--toggleable');
  }

  if (section.buttonEl) {
    section.buttonEl.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    section.buttonEl.setAttribute('aria-label', `${collapsed ? 'Expand' : 'Collapse'} ${section.label.toLowerCase()} section`);
  }

  if (!persist) return;

  try {
    localStorage.setItem(`${ADMIN_SECTION_COLLAPSED_STORAGE_PREFIX}${sectionKey}`, collapsed ? '1' : '0');
  } catch {}
}

for (const sectionKey of Object.keys(collapsibleAdminSections)) {
  setAdminSectionCollapsed(sectionKey, getStoredAdminSectionCollapsed(sectionKey), { persist: false });
}

function setActiveAdminNav(sectionKey) {
  adminNavLinks.forEach((link) => {
    if (link.dataset.adminNav === sectionKey) {
      link.setAttribute('aria-current', 'location');
    } else {
      link.removeAttribute('aria-current');
    }
  });
}

function getKnownAdminViews() {
  return adminNavLinks
    .filter((link) => !link.hidden)
    .map((link) => link.dataset.adminNav)
    .filter(Boolean);
}

function getAdminViewFromHash() {
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash) return null;
  const section = hash.split('/')[0];
  const normalized = section.endsWith('-section') ? section.slice(0, -8) : section;
  return getKnownAdminViews().includes(normalized) ? normalized : null;
}

function activateAdminView(sectionKey, { updateHash = true, replaceHash = false } = {}) {
  const knownViews = getKnownAdminViews();
  const nextSectionKey = knownViews.includes(sectionKey) ? sectionKey : knownViews[0];
  if (!nextSectionKey) return;

  activeAdminView = nextSectionKey;
  if (nextSectionKey === 'config') {
    const category = window.location.hash.startsWith('#config/') ? window.location.hash.split('/')[1] : activeConfigCategory;
    activateConfigCategory(category);
  }
  setActiveAdminNav(nextSectionKey);

  knownViews.forEach((viewKey) => {
    const section = document.getElementById(`${viewKey}-section`);
    if (!section) return;
    const isActive = viewKey === nextSectionKey;
    section.classList.toggle('admin-view-active', isActive);
    section.hidden = !isActive;
  });

  setAdminSectionCollapsed(nextSectionKey, false, { persist: false });

  if (updateHash) {
    const nextHash = nextSectionKey === 'config' ? `#config/${activeConfigCategory}` : `#${nextSectionKey}`;
    if (window.location.hash !== nextHash) {
      if (replaceHash) {
        history.replaceState(null, '', nextHash);
      } else {
        history.pushState(null, '', nextHash);
      }
    }
  }

  window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
}

async function openEntityFromStatus(kind, entityId) {
  const numericId = Number(entityId);
  if (!Number.isFinite(numericId)) return;

  activateAdminView(kind);

  let listItem = document.querySelector(`#${kind === 'users' ? 'user' : 'feed'}-list [data-entity-id="${numericId}"]`);
  if (!listItem) {
    await refreshAdminLists({ [kind]: true });
    listItem = document.querySelector(`#${kind === 'users' ? 'user' : 'feed'}-list [data-entity-id="${numericId}"]`);
  }
  if (!listItem) return;

  try {
    await selectAdminEntity(kind, numericId);
  } catch (err) {
    showMessage('❌ Failed to load details', 'error', kind === 'users' ? 'user' : 'feed');
    console.error(err);
    return;
  }
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      listItem.scrollIntoView({ behavior: 'smooth', block: 'start' });
      listItem?.classList.add('list-item--jump-highlight');
      window.setTimeout(() => {
        listItem?.classList.remove('list-item--jump-highlight');
      }, 1400);
    });
  });
}
window.openUserFromStatus = id => openEntityFromStatus('users', id);
window.openFeedFromStatus = id => openEntityFromStatus('feeds', id);

async function openBridgeFromStatus(bridgeId) {
  try { await refreshAdminLists({ users: true, feeds: true }); }
  catch (error) { showMessage('Failed to load Bridge endpoints', 'error'); return; }
  const ports = ['users', 'feeds'].flatMap(kind => getEntityMasterDetailItems(kind)
    .filter(item => item.bridge_enabled && String(item.bridge_device) === bridgeId)
    .map(item => ({ kind, id: item.id, name: item.name })));
  if (ports.length === 1) return openEntityFromStatus(ports[0].kind, ports[0].id);
  document.getElementById('bridge-status-dialog')?.remove();
  const dialog = document.createElement('dialog');
  dialog.id = 'bridge-status-dialog'; dialog.className = 'bridge-status-dialog';
  dialog.setAttribute('aria-labelledby', 'bridge-status-title');
  const bridge = latestAdminStatus?.bridges?.find(item => item.id === bridgeId);
  dialog.innerHTML = `<div class="bridge-status-header"><h2 id="bridge-status-title">${escapeHtml(bridge?.name || 'Bridge')}</h2><button type="button" data-close aria-label="Close">×</button></div>
    <p>${escapeHtml(bridge?.remoteAddress || 'Address unavailable')}</p>
    <div class="bridge-status-ports">${ports.length ? ports.map((port, index) => `<button type="button" data-port-index="${index}"><span>${escapeHtml(port.name)}</span><span class="badge">${port.kind === 'users' ? 'User' : 'Feed'}</span></button>`).join('') : '<p>No endpoints are assigned to this Bridge.</p>'}</div>`;
  dialog.addEventListener('click', event => {
    if (event.target.closest('[data-close]')) { dialog.close(); return; }
    const button = event.target.closest('[data-port-index]');
    const port = button && ports[Number(button.dataset.portIndex)];
    if (port) { dialog.close(); void openEntityFromStatus(port.kind, port.id); }
  });
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.appendChild(dialog); dialog.showModal();
}
document.addEventListener('click', event => {
  const link = event.target.closest('[data-status-bridge-id]');
  if (link) void openBridgeFromStatus(link.dataset.statusBridgeId);
});

function activateConfigCategory(category, { updateHash = false, focus = false } = {}) {
  const selected = configTabs.find(tab => tab.dataset.configTab === category) || configTabs[0];
  if (!selected) return;
  activeConfigCategory = selected.dataset.configTab;
  configTabs.forEach(tab => {
    const active = tab === selected;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    const panel = document.getElementById(tab.getAttribute('aria-controls'));
    if (panel) panel.hidden = !active;
  });
  if (updateHash) {
    const hash = `#config/${activeConfigCategory}`;
    if (window.location.hash !== hash) history.pushState(null, '', hash);
  }
  if (focus) selected.focus();
}

function setupConfigNavigation() {
  configTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activateConfigCategory(tab.dataset.configTab, { updateHash: true }));
    tab.addEventListener('keydown', event => {
      let next;
      if (event.key === 'ArrowRight') next = (index + 1) % configTabs.length;
      if (event.key === 'ArrowLeft') next = (index + configTabs.length - 1) % configTabs.length;
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = configTabs.length - 1;
      if (next === undefined) return;
      event.preventDefault();
      activateConfigCategory(configTabs[next].dataset.configTab, { updateHash: true, focus: true });
    });
  });
}

function setupAdminNavigation() {
  activateAdminView(getAdminViewFromHash() || adminNavLinks[0]?.dataset.adminNav || 'status', {
    updateHash: Boolean(getAdminViewFromHash()),
    replaceHash: true,
  });

  adminNavLinks.forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      const sectionKey = link.dataset.adminNav;
      activateAdminView(sectionKey);
      if (window.matchMedia?.('(hover: none) and (pointer: coarse)').matches) {
        link.blur();
      }
    });
  });

  window.addEventListener('hashchange', () => {
    activateAdminView(getAdminViewFromHash() || adminNavLinks[0]?.dataset.adminNav || 'status', {
      updateHash: false,
    });
  });
  window.addEventListener('popstate', () => {
    activateAdminView(getAdminViewFromHash() || adminNavLinks[0]?.dataset.adminNav || 'status', {
      updateHash: false,
    });
  });
}

setupConfigNavigation();
setupAdminNavigation();

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function valueOrEmpty(value) {
  return value === null || value === undefined ? '' : String(value);
}

function readBridgePairSelect(inputId, label) {
  const value = document.getElementById(inputId)?.value || '';
  if (!value) return { left: null, right: null };
  const [left, right] = value.split(':').map((part) => Number(part));
  if (!Number.isInteger(left) || !Number.isInteger(right) || left < 1 || right < 1) {
    throw new Error(`${label} channel selection is invalid`);
  }
  return { left, right };
}

function validateBridgeChannelPair(left, right, label) {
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

function readBridgeTriggerConfig(userId, validate = true) {
  const mode = bridgeTalkTrigger.mode(document.getElementById(`bridge-trigger-mode-${userId}`)?.value);
  const list = document.getElementById(`bridge-trigger-target-${userId}`);
  const targets = globalThis.TalktomeTargetPicker.read(list).map(value => {
    const [type, id] = value.split(':');
    return { type, id: Number(id) };
  });
  const threshold = Number(document.getElementById(`bridge-trigger-threshold-${userId}`)?.value ?? -45);
  if (validate && mode !== 'external' && !targets.length) {
    throw new Error('Select at least one talk target');
  }
  if (validate && mode === 'audio-level' && !Number.isFinite(threshold)) {
    throw new Error('Audio level trigger threshold is invalid');
  }
  return { triggerMode: mode, triggerTargets: targets, triggerThresholdDb: threshold };
}

function syncBridgeTriggerControls(userId) {
  const mode = document.getElementById(`bridge-trigger-mode-${userId}`)?.value;
  const threshold = document.getElementById(`bridge-trigger-threshold-${userId}`);
  if (threshold) {
    threshold.parentElement.hidden = mode !== 'audio-level';
    threshold.disabled = mode !== 'audio-level';
    threshold.closest('.bridge-trigger-row')?.classList.toggle('bridge-trigger-row--simple', mode !== 'audio-level');
  }
  const details = document.getElementById(`bridge-trigger-details-${userId}`);
  if (details) details.hidden = mode === 'external';
  const hint = document.getElementById(`bridge-trigger-hint-${userId}`);
  if (hint) hint.title = (mode === 'always-on'
    ? 'Sends continuously to all selected targets. Resumes after reconnects. Change mode to stop.'
    : mode === 'audio-level' ? 'Sends to all selected targets when the input exceeds the threshold.'
      : 'Targets are supplied by API / Companion commands.')
    + ' Targets are global. Selected conferences also open return audio; mute or adjust it in the Panel.';
}

function getBridgeById(bridgeId) {
  return currentBridgeRegistry.find((bridge) => bridge.id === bridgeId) || null;
}

function getBridgeDeviceById(bridge, deviceId, direction) {
  return (bridge?.inventory?.devices || [])
    .find((device) => device.id === deviceId && device.direction === direction) || null;
}

function buildBridgeChannelOptions(device) {
  const maxChannels = Number(device?.max_channels ?? device?.maxChannels ?? 0);
  const options = [];
  const seen = new Set();
  const addOption = (left, right, label = null) => {
    const normalizedLeft = Number(left);
    const normalizedRight = Number(right);
    if (!Number.isInteger(normalizedLeft) || !Number.isInteger(normalizedRight)) return;
    if (normalizedLeft < 1 || normalizedRight < 1) return;
    const key = `${normalizedLeft}:${normalizedRight}`;
    if (seen.has(key)) return;
    seen.add(key);
    options.push({
      value: key,
      label: label || (normalizedLeft === normalizedRight ? `${normalizedLeft}` : `${normalizedLeft}/${normalizedRight}`),
    });
  };

  (device?.channel_pairs || []).forEach((pair) => {
    addOption(pair.left_channel ?? pair.leftChannel, pair.right_channel ?? pair.rightChannel, pair.label);
  });

  if (Number.isInteger(maxChannels) && maxChannels > 0) {
    for (let channel = 1; channel <= maxChannels; channel += 1) {
      addOption(channel, channel);
    }
    for (let left = 1; left < maxChannels; left += 2) {
      addOption(left, left + 1);
    }
  }

  return options;
}

function buildBridgeInstanceOptions(selectedBridgeId) {
  const options = [{ value: '', label: 'Select bridge' }];
  const knownSelected = currentBridgeRegistry.some((bridge) => bridge.id === selectedBridgeId);
  if (selectedBridgeId && !knownSelected) {
    options.push({ value: selectedBridgeId, label: `${selectedBridgeId} (saved, offline)` });
  }
  currentBridgeRegistry.forEach((bridge) => {
    const staleSuffix = bridge.stale ? ' (stale)' : '';
    options.push({ value: bridge.id, label: `${bridge.name || bridge.id}${staleSuffix}` });
  });
  return options;
}

function renderBridgeInstanceOptions(selectedBridgeId) {
  return buildBridgeInstanceOptions(selectedBridgeId).map(({ value, label }) => {
    const selected = value && value === selectedBridgeId ? ' selected' : '';
    return `<option value="${escapeHtml(value)}"${selected}>${escapeHtml(label)}</option>`;
  }).join('');
}

function setBridgeSelectOptions(select, options, selectedValue, { placeholder, disabled } = {}) {
  if (placeholder !== undefined) options = [{ value: '', label: placeholder }, ...options];
  if (selectedValue && !options.some(({ value }) => value === selectedValue)) {
    options = [...options, { value: selectedValue, label: `${selectedValue} (saved, unavailable)` }];
  }

  // Replacing identical options interrupts an open native dropdown.
  const unchanged = select.options.length === options.length && options.every(({ value, label }, index) => {
    const option = select.options[index];
    return option.value === value && option.textContent === label;
  });
  if (!unchanged) {
    select.replaceChildren(...options.map(({ value, label }) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      return option;
    }));
  }
  if (select.value !== selectedValue) select.value = selectedValue;
  if (disabled !== undefined && select.disabled !== disabled) select.disabled = disabled;
}

function setBridgeAudioDeviceOptions(select, options, selectedValue, disabled) {
  setBridgeSelectOptions(select, [{ value: 'bridge:none', label: 'None' }, ...options], selectedValue || 'bridge:none', { disabled });
}

function updateBridgeEndpointDeviceOptions(formKey) {
  const bridgeSelect = document.getElementById(`bridge-device-${formKey}`);
  const inputDeviceSelect = document.getElementById(`bridge-input-device-${formKey}`);
  const outputDeviceSelect = document.getElementById(`bridge-output-device-${formKey}`);
  const videoSelect = document.getElementById(`bridge-video-source-${formKey}`);
  if (!bridgeSelect || !inputDeviceSelect) return;

  const bridge = getBridgeById(bridgeSelect.value);
  const inputSavedValue = inputDeviceSelect.dataset.savedValue || '';
  const outputSavedValue = outputDeviceSelect?.dataset.savedValue || '';
  const inputDevices = (bridge?.inventory?.devices || [])
    .filter((device) => device.direction === 'input' && device.id !== 'bridge:none')
    .map((device) => ({
      value: device.id,
      label: `${device.name}${device.is_default ? ' (default)' : ''}`,
    }));

  setBridgeAudioDeviceOptions(
    inputDeviceSelect,
    inputDevices,
    inputSavedValue && (!inputDeviceSelect.value || inputDeviceSelect.value === inputSavedValue) ? inputSavedValue : inputDeviceSelect.value,
    !bridge
  );
  updateBridgeEndpointPairOptions(formKey, 'input');
  if (videoSelect) {
    const selected = videoSelect.value || videoSelect.dataset.savedValue || '';
    setBridgeSelectOptions(videoSelect, (bridge?.inventory?.videoSources || [])
      .map(source => ({ value: source.id, label: source.name })), selected, { placeholder: 'Off', disabled: !bridge });
  }

  if (outputDeviceSelect) {
    const outputDevices = (bridge?.inventory?.devices || [])
      .filter((device) => device.direction === 'output' && device.id !== 'bridge:none')
      .map((device) => ({
        value: device.id,
        label: `${device.name}${device.is_default ? ' (default)' : ''}`,
      }));
    setBridgeAudioDeviceOptions(
      outputDeviceSelect,
      outputDevices,
      outputSavedValue && (!outputDeviceSelect.value || outputDeviceSelect.value === outputSavedValue) ? outputSavedValue : outputDeviceSelect.value,
      !bridge
    );
    updateBridgeEndpointPairOptions(formKey, 'output');
  }
}

function updateBridgeEndpointPairOptions(formKey, direction, selectedPair) {
  const bridgeSelect = document.getElementById(`bridge-device-${formKey}`);
  const deviceSelect = document.getElementById(`bridge-${direction}-device-${formKey}`);
  const pairSelect = document.getElementById(`bridge-${direction}-pair-${formKey}`);
  if (!bridgeSelect || !deviceSelect || !pairSelect) return;
  if (deviceSelect.value === 'bridge:none') {
    setBridgeSelectOptions(pairSelect, [{ value: '1:2', label: '—' }], '1:2', { disabled: true });
    return;
  }

  const bridge = getBridgeById(bridgeSelect.value);
  const device = getBridgeDeviceById(bridge, deviceSelect.value, direction);
  const savedLeft = pairSelect.dataset.savedLeft || '';
  const savedRight = pairSelect.dataset.savedRight || '';
  const savedPair = savedLeft && savedRight ? `${savedLeft}:${savedRight}` : '';
  const pairs = buildBridgeChannelOptions(device);
  const preferredValue = selectedPair ?? (pairSelect.value || savedPair);
  setBridgeSelectOptions(
    pairSelect,
    pairs,
    preferredValue,
    { placeholder: device ? 'Select channel' : 'Select device first', disabled: !device }
  );
}

function syncBridgeEndpointFormsWithRegistry() {
  document.querySelectorAll('[data-bridge-config-user-id], [data-bridge-config-key]').forEach((form) => {
    const formKey = form.dataset.bridgeConfigKey || form.dataset.bridgeConfigUserId;
    const bridgeSelect = document.getElementById(`bridge-device-${formKey}`);
    if (!formKey || !bridgeSelect) return;

    const selectedBridgeId = bridgeSelect.value || '';
    setBridgeSelectOptions(bridgeSelect, buildBridgeInstanceOptions(selectedBridgeId), selectedBridgeId);
    updateBridgeEndpointDeviceOptions(formKey);
  });
}

function updateBridgeTriggerTargetOptions(userId, targets = [], { includeUnavailable = true } = {}) {
  const list = document.getElementById(`bridge-trigger-target-${userId}`);
  if (!list) return;
  const selected = list.dataset.initialized === 'true'
    ? globalThis.TalktomeTargetPicker.read(list)
    : bridgeTalkTrigger.targets(list.dataset.savedTargets).map(target => `${target.type}:${target.id}`);
  const options = new Map(targets
    .filter(target => (target.targetType || target.type) === 'user'
      || ((target.targetType || target.type) === 'conference' && target.canTalk !== false))
    .map(target => [`${target.targetType || target.type}:${target.targetId ?? target.id}`, {
      type: target.targetType || target.type, label: target.name,
    }]));
  if (includeUnavailable) for (const key of selected) {
    if (!options.has(key)) options.set(key, { type: key.split(':')[0], label: key, unavailable: true });
  }
  globalThis.TalktomeTargetPicker.mount(list, [...options].map(([value, option]) => ({value, ...option})), selected, () => list.dispatchEvent(new Event('change', { bubbles: true })));
  list.dataset.initialized = 'true';
}

async function loadBridgeTriggerTargets(userId, { includeUnavailable = true } = {}) {
  const payload = await fetchJSON(`/admin/users/${userId}/audio-settings`);
  updateBridgeTriggerTargetOptions(userId, payload.bridgeTargets || payload.targets || [], { includeUnavailable });
}

function updateBridgeRegistryFromStatus(snapshot = {}) {
  if (!Array.isArray(snapshot.bridges)) return;
  const hasInventory = snapshot.bridges.some((bridge) => Array.isArray(bridge?.inventory?.devices));
  if (!hasInventory && snapshot.bridges.length > 0) return;

  currentBridgeRegistry = snapshot.bridges;
  syncBridgeEndpointFormsWithRegistry();
}

const adminFormAutoSavers = new Map();
function renderAutoSaveFeedback(id, text, retry) {
  const status = document.getElementById(id);
  if (!status) return;
  status.replaceChildren(document.createTextNode(text));
  status.classList.toggle('is-error', Boolean(retry));
  if (retry) {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = 'Retry'; button.onclick = retry;
    status.appendChild(button);
  }
}
async function saveAdminJson(path, body) {
  const response = await authedFetch(path, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Saving failed');
  return result;
}
function readBridgeEndpointForm(form, kind, id) {
  const key = kind === 'user' ? String(id) : `feed-${id}`;
  const value = name => form.querySelector(`#bridge-${name}-${key}`)?.value || '';
  const pair = direction => {
    const selected = value(`${direction}-pair`);
    if (!selected) return { left: null, right: null };
    const [left, right] = selected.split(':').map(Number);
    validateBridgeChannelPair(left, right, direction);
    return { left, right };
  };
  const input = pair('input');
  const enabled = Boolean(form.querySelector(`#bridge-enabled-${key}`)?.checked);
  const payload = { enabled, bridgeDevice: value('device'), inputDevice: value('input-device'), inputLeftChannel: input.left, inputRightChannel: input.right };
  if (kind === 'user') {
    const output = pair('output');
    Object.assign(payload, { outputDevice: value('output-device'), outputLeftChannel: output.left, outputRightChannel: output.right }, readBridgeTriggerConfig(id, enabled));
    if (enabled) validateOptionalBridgeDeviceChannel(payload.outputDevice, payload.outputLeftChannel, 'Output');
  } else payload.videoSource = value('video-source');
  if (enabled) {
    if (!payload.bridgeDevice) throw new Error('Choose a Bridge device');
    validateOptionalBridgeDeviceChannel(payload.inputDevice, payload.inputLeftChannel, 'Input');
  }
  return payload;
}
function bindBridgeAutoSave(form) {
  const kind = form.dataset.bridgeConfigUserId ? 'user' : 'feed';
  const id = Number(form.dataset.bridgeConfigUserId || form.dataset.bridgeConfigKey.replace(/^feed-/, ''));
  const identity = `${kind}-${id}`, formKey = kind === 'user' ? String(id) : `feed-${id}`;
  let saver = adminFormAutoSavers.get(identity);
  if (!saver) {
    saver = globalThis.TalktomeAdminAutoSave.create({
      render: (text, retry) => renderAutoSaveFeedback(`bridge-auto-save-${identity}`, text, retry),
      save: (key, value) => saveAdminJson(key === 'route'
        ? `/${kind === 'user' ? 'users' : 'feeds'}/${id}/bridge-endpoint`
        : `/admin/bridge/ports/${kind}/${id}/${key}`, value),
      onSaved(key, value) {
        if (key !== 'route') return;
        const item = currentAdminCatalog[kind === 'user' ? 'users' : 'feeds'].find(item => Number(item.id) === id);
        if (item) {
          Object.assign(item, { bridge_enabled: value.enabled, bridge_device: value.bridgeDevice,
            bridge_input_device: value.inputDevice, bridge_input_left_channel: value.inputLeftChannel, bridge_input_right_channel: value.inputRightChannel,
            bridge_output_device: value.outputDevice, bridge_output_left_channel: value.outputLeftChannel, bridge_output_right_channel: value.outputRightChannel,
            bridge_video_source: value.videoSource, bridge_trigger_mode: value.triggerMode, bridge_trigger_targets: value.triggerTargets, bridge_trigger_threshold_db: value.triggerThresholdDb });
        }
        const current = document.getElementById(`bridge-config-${formKey}`);
        for (const direction of ['input', 'output']) {
          const prefix = direction === 'input' ? 'input' : 'output';
          const device = current?.querySelector(`#bridge-${prefix}-device-${formKey}`);
          const pair = current?.querySelector(`#bridge-${prefix}-pair-${formKey}`);
          if (device) device.dataset.savedValue = value[`${direction}Device`] || '';
          if (pair) { pair.dataset.savedLeft = value[`${direction}LeftChannel`] ?? ''; pair.dataset.savedRight = value[`${direction}RightChannel`] ?? ''; }
        }
        // The endpoint may have just been enabled. Retry audio edits that had
        // previously failed because the routing was not configured yet.
        saver.retry();
      },
    });
    adminFormAutoSavers.set(identity, saver);
  }
  const change = target => {
    const row = target?.closest('[data-direction]');
    const tone = target?.matches('[data-test-tone]');
    const key = row ? `levels/${row.dataset.direction}` : tone ? 'tone' : 'route';
    saver.request(key, () => {
      if (row) {
        const gain = row.querySelector('[data-gain]');
        if (!gain.value.trim() || !gain.checkValidity()) throw new Error('Gain must be between −40 and +40 dB');
        return { gainDb: Number(gain.value), muted: row.querySelector('[data-muted]').checked,
          ...(row.dataset.direction === 'input' ? { noiseSuppression: row.querySelector('[data-noise-suppression]').checked } : {}) };
      }
      if (tone) return { frequency: Number(target.value) };
      return readBridgeEndpointForm(form, kind, id);
    });
  };
  form.addEventListener('change', event => change(event.target));
  form.addEventListener('submit', event => { event.preventDefault(); change(document.activeElement); });
}

// Commentary position: auto-saved like the bridge endpoint, and mutually
// exclusive with it (the server enforces this too).
function initializeCommentaryForms() {
  const module = globalThis.TalktomeAdminCommentary;
  if (!module) return;
  document.querySelectorAll('[data-commentary-user-id]').forEach((form) => {
    if (form.dataset.commentaryReady === 'true') return;
    form.dataset.commentaryReady = 'true';
    const id = Number(form.dataset.commentaryUserId);
    const enabledToggle = document.getElementById(`commentary-enabled-${id}`);
    const options = document.getElementById(`commentary-options-${id}`);
    const bridgeToggle = document.getElementById(`bridge-enabled-${id}`);
    const syncExclusive = () => {
      const commentaryOn = Boolean(enabledToggle?.checked);
      const bridgeOn = Boolean(bridgeToggle?.checked);
      if (options) options.hidden = !commentaryOn;
      if (enabledToggle) enabledToggle.disabled = bridgeOn && !commentaryOn;
      const hint = document.getElementById(`commentary-bridge-hint-${id}`);
      if (hint) hint.hidden = !(bridgeOn && !commentaryOn);
      if (bridgeToggle) {
        bridgeToggle.disabled = commentaryOn && !bridgeOn;
        bridgeToggle.title = bridgeToggle.disabled ? 'Turn off the commentary position first' : '';
      }
    };
    enabledToggle?.addEventListener('change', syncExclusive);
    bridgeToggle?.addEventListener('change', syncExclusive);
    const camToggle = document.getElementById(`commentary-cam-enabled-${id}`);
    camToggle?.addEventListener('change', () => {
      const fields = document.getElementById(`commentary-cam-fields-${id}`);
      if (fields) fields.hidden = !camToggle.checked;
    });
    syncExclusive();
    module.syncFeedChoices(form, id);
    form.addEventListener('change', () => module.syncFeedChoices(form, id));

    const identity = `commentary-${id}`;
    let saver = adminFormAutoSavers.get(identity);
    if (!saver) {
      saver = globalThis.TalktomeAdminAutoSave.create({
        render: (text, retry) => renderAutoSaveFeedback(`commentary-auto-save-${id}`, text, retry),
        save: async (_key, value) => {
          const { feedGaps = [] } = await saveAdminJson(`/users/${id}/commentary`, value);
          const item = currentAdminCatalog.users.find(user => Number(user.id) === id);
          if (item) item.commentaryFeedGaps = feedGaps;
          const hint = document.getElementById(`commentary-feed-gaps-${id}`);
          if (hint) {
            hint.textContent = module.feedGapText(feedGaps);
            hint.hidden = !feedGaps.length;
          }
        },
        onSaved(_key, value) {
          const item = currentAdminCatalog.users.find(user => Number(user.id) === id);
          if (item) Object.assign(item, module.catalogPatch(value));
          const badge = document.getElementById(`commentary-badge-${id}`);
          if (value.enabled && !badge) {
            const title = form.closest('.entity-detail-item')?.querySelector('.list-item-title');
            title?.insertAdjacentHTML('beforeend', `<span class="badge commentary" id="commentary-badge-${id}">Commentary</span>`);
          } else if (!value.enabled) badge?.remove();
        },
      });
      adminFormAutoSavers.set(identity, saver);
    }
    const save = () => saver.request('route', () => module.read(form, id));
    form.addEventListener('change', save);
    form.addEventListener('submit', (event) => { event.preventDefault(); save(); });
  });
}

function initializeBridgeEndpointForms() {
  document.querySelectorAll('[data-bridge-config-user-id], [data-bridge-config-key]').forEach((form) => {
    const formKey = form.dataset.bridgeConfigKey || form.dataset.bridgeConfigUserId;
    const enabledToggle = document.getElementById(`bridge-enabled-${formKey}`);
    const options = document.getElementById(`bridge-options-${formKey}`);
    const bridgeSelect = document.getElementById(`bridge-device-${formKey}`);
    const inputDeviceSelect = document.getElementById(`bridge-input-device-${formKey}`);
    const outputDeviceSelect = document.getElementById(`bridge-output-device-${formKey}`);
    if (!bridgeSelect || bridgeSelect.dataset.bridgeReady === 'true') return;

    enabledToggle?.addEventListener('change', () => {
      if (options) options.hidden = !enabledToggle.checked;
      const footer = form.closest('[data-bridge-audio-port]')?.querySelector('.bridge-audio-footer');
      if (footer) footer.hidden = !enabledToggle.checked;
    });

    bridgeSelect.addEventListener('change', () => {
      if (inputDeviceSelect) {
        inputDeviceSelect.dataset.savedValue = '';
        inputDeviceSelect.value = '';
      }
      if (outputDeviceSelect) {
        outputDeviceSelect.dataset.savedValue = '';
        outputDeviceSelect.value = '';
      }
      const inputPairSelect = document.getElementById(`bridge-input-pair-${formKey}`);
      const outputPairSelect = document.getElementById(`bridge-output-pair-${formKey}`);
      if (inputPairSelect) {
        inputPairSelect.dataset.savedLeft = '';
        inputPairSelect.dataset.savedRight = '';
        inputPairSelect.value = '';
      }
      if (outputPairSelect) {
        outputPairSelect.dataset.savedLeft = '';
        outputPairSelect.dataset.savedRight = '';
        outputPairSelect.value = '';
      }
      updateBridgeEndpointDeviceOptions(formKey);
    });
    inputDeviceSelect?.addEventListener('change', () => {
      const pairSelect = document.getElementById(`bridge-input-pair-${formKey}`);
      if (pairSelect) {
        pairSelect.dataset.savedLeft = '';
        pairSelect.dataset.savedRight = '';
        pairSelect.value = '';
      }
      updateBridgeEndpointPairOptions(formKey, 'input');
    });
    outputDeviceSelect?.addEventListener('change', () => {
      const pairSelect = document.getElementById(`bridge-output-pair-${formKey}`);
      if (pairSelect) {
        pairSelect.dataset.savedLeft = '';
        pairSelect.dataset.savedRight = '';
        pairSelect.value = '';
      }
      updateBridgeEndpointPairOptions(formKey, 'output');
    });
    const triggerModeSelect = document.getElementById(`bridge-trigger-mode-${formKey}`);
    triggerModeSelect?.addEventListener('change', () => syncBridgeTriggerControls(formKey));
    const videoSelect = document.getElementById(`bridge-video-source-${formKey}`);
    videoSelect?.addEventListener('change', () => { videoSelect.dataset.savedValue = videoSelect.value; });
    syncBridgeTriggerControls(formKey);
    bridgeSelect.dataset.bridgeReady = 'true';
    updateBridgeEndpointDeviceOptions(formKey);
    bindBridgeAutoSave(form);
  });
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard?.writeText && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  textarea.style.top = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand('copy');
  textarea.remove();
  if (!copied) throw new Error('Clipboard unavailable');
}

function selectNextByIndex(selectEl, previousIndex) {
  if (!selectEl) return;
  const options = Array.from(selectEl.options || []);
  if (!options.length) return;
  let startIndex = Number.isInteger(previousIndex) ? previousIndex : selectEl.selectedIndex;
  if (startIndex < 0) startIndex = 0;
  if (startIndex >= options.length) startIndex = 0;
  const total = options.length;
  for (let offset = 0; offset < total; offset += 1) {
    const idx = (startIndex + offset) % total;
    if (!options[idx].disabled) {
      selectEl.selectedIndex = idx;
      return;
    }
  }
}

async function authedFetch(url, options) {
  const res = await fetch(url, options);
  if (res.status === 401) {
    adminState.isAuthenticated = false;
    adminState.isGlobalAdmin = false;
    adminState.isSuperAdmin = false;
    adminState.mustChangePassword = false;
    adminState.userId = null;
    adminState.name = '';
    showLogin('Session expired. Please sign in again.');
    throw new Error('Unauthorized');
  }
  return res;
}

async function fetchJSON(url) {
  const res = await authedFetch(url);
  if (!res.ok) {
    const error = new Error(`Request failed: ${res.status}`);
    error.status = res.status;
    throw error;
  }
  return res.json();
}

function applyAdminState(payload) {
  adminState.isAuthenticated = true;
  adminState.isGlobalAdmin = Boolean(payload?.isGlobalAdmin ?? payload?.isAdmin);
  adminState.isSuperAdmin = Boolean(payload?.isSuperadmin);
  adminState.mustChangePassword = Boolean(payload?.mustChangePassword);
  adminState.userId = payload?.id ?? null;
  adminState.name = payload?.name ?? '';
  entityMasterDetailState.users.selectedId = null;
  if (adminState.isGlobalAdmin && adminState.userId != null) {
    try {
      entityMasterDetailState.users.selectedId = sessionStorage.getItem(`${ADMIN_SELECTED_USER_STORAGE_PREFIX}${adminState.userId}`);
    } catch {}
  }
  if (adminNameLabel) {
    adminNameLabel.textContent = adminState.name || 'Admin';
  }
  adminNavLinks.forEach((link) => {
    link.hidden = !adminState.isGlobalAdmin && link.dataset.adminNav !== 'matrix';
  });
  if (productionCreateForm) productionCreateForm.hidden = !adminState.isGlobalAdmin;
}

function escapeSvgText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const ADMIN_QR_RENDER_VIEWBOX_WIDTH = 420;
const ADMIN_QR_RENDER_VIEWBOX_HEIGHT = 480;
const ADMIN_QR_RENDER_SCALE = 2;

function buildRenderedQrImageDataUrl({ qrCodeDataUrl, qrUrl, mdnsHostLabel }) {
  if (!qrCodeDataUrl || !qrUrl) return '';
  const mdnsLabel = mdnsHostLabel || 'mDNS disabled';
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${ADMIN_QR_RENDER_VIEWBOX_WIDTH * ADMIN_QR_RENDER_SCALE}" height="${ADMIN_QR_RENDER_VIEWBOX_HEIGHT * ADMIN_QR_RENDER_SCALE}" viewBox="0 0 ${ADMIN_QR_RENDER_VIEWBOX_WIDTH} ${ADMIN_QR_RENDER_VIEWBOX_HEIGHT}" role="img" aria-label="Connection QR code">
      <rect width="${ADMIN_QR_RENDER_VIEWBOX_WIDTH}" height="${ADMIN_QR_RENDER_VIEWBOX_HEIGHT}" rx="20" fill="#ffffff"/>
      <image href="${escapeSvgText(qrCodeDataUrl)}" x="50" y="26" width="320" height="320"/>
      <text x="26" y="380" fill="#64748b" font-size="13" font-weight="700" font-family="Inter, Arial, sans-serif">IP URL</text>
      <text x="26" y="404" fill="#0f172a" font-size="15" font-weight="600" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace">${escapeSvgText(qrUrl)}</text>
      <text x="26" y="438" fill="#64748b" font-size="13" font-weight="700" font-family="Inter, Arial, sans-serif">mDNS URL</text>
      <text x="26" y="462" fill="#0f172a" font-size="15" font-weight="600" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace">${escapeSvgText(mdnsLabel)}</text>
    </svg>
  `.trim();
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function closeAdminImageLightbox() {
  if (!adminImageLightbox) return;
  adminImageLightbox.classList.add('is-hidden');
  currentAdminImageLightboxState = null;
  document.body.style.removeProperty('overflow');
}

function buildMediaNetworkQrFilename(rawUrl, extension = 'png') {
  try {
    const host = new URL(rawUrl).hostname || 'talktome';
    const safeHost = host.replace(/[^a-z0-9.-]+/gi, '-').replace(/-+/g, '-');
    return `talktome-connect-qr-${safeHost}.${extension}`;
  } catch {
    return `talktome-connect-qr.${extension}`;
  }
}

function loadImageFromDataUrl(dataUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to load QR image'));
    image.src = dataUrl;
  });
}

async function rasterizeQrDataUrlToPngBlob(dataUrl) {
  const image = await loadImageFromDataUrl(dataUrl);
  const width = Math.max(1, image.naturalWidth || image.width || 420);
  const height = Math.max(1, image.naturalHeight || image.height || 480);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Canvas context unavailable');
  }
  context.drawImage(image, 0, 0, width, height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) {
    throw new Error('Failed to encode PNG');
  }
  return blob;
}

async function downloadAdminImageLightboxImage() {
  const state = currentAdminImageLightboxState;
  if (!state?.dataUrl) return;
  try {
    const blob = await rasterizeQrDataUrlToPngBlob(state.dataUrl);
    triggerDownload(blob, state.filename || 'talktome-login-qr.png');
  } catch (error) {
    console.error('Failed to download QR image:', error);
    showMessage('❌ Failed to download QR image', 'error', state.messageSection || 'user');
  }
}

function openAdminImageLightbox({ dataUrl, title, alt, filename, messageSection } = {}) {
  if (!adminImageLightbox || !dataUrl) return;
  currentAdminImageLightboxState = { dataUrl, filename, messageSection };
  if (adminImageLightboxTitle) {
    adminImageLightboxTitle.textContent = title || 'QR Code';
  }
  if (adminImageLightboxImage) {
    adminImageLightboxImage.src = dataUrl;
    adminImageLightboxImage.alt = alt || title || 'QR Code';
  }
  adminImageLightbox.classList.remove('is-hidden');
  document.body.style.overflow = 'hidden';
}

function renderMediaNetworkQr(payload = null) {
  if (!mediaNetworkQrContainer) return;
  const entries = Array.isArray(payload?.qrCodes) ? payload.qrCodes : [payload];
  const activeMdnsHost = payload?.activeMdnsHost || '';
  const mdnsHostLabel = activeMdnsHost !== 'off' ? activeMdnsHost : '';
  mediaNetworkQrContainer.replaceChildren();
  for (const entry of entries) {
    const qrUrl = entry?.qrUrl || '';
    const renderedQrDataUrl = buildRenderedQrImageDataUrl({
      qrCodeDataUrl: entry?.qrCodeDataUrl, qrUrl, mdnsHostLabel,
    });
    if (!renderedQrDataUrl) continue;
    const card = document.createElement('div');
    card.className = 'media-network-qr-item';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'media-network-qr-button';
    button.setAttribute('aria-label', `Open large connection QR code for ${qrUrl}`);
    const image = document.createElement('img');
    image.className = 'media-network-qr-image';
    image.src = renderedQrDataUrl;
    image.alt = `Connection QR code for ${qrUrl}`;
    button.append(image);
    button.addEventListener('click', () => openAdminImageLightbox({
      dataUrl: renderedQrDataUrl,
      title: `Connection QR Code · ${entry.address || new URL(qrUrl).hostname}`,
      alt: `Large connection QR code for ${qrUrl}`,
      filename: buildMediaNetworkQrFilename(qrUrl),
      messageSection: 'config',
    }));
    const caption = document.createElement('span');
    caption.className = 'media-network-qr-caption';
    caption.textContent = entry.address || new URL(qrUrl).hostname;
    card.append(button, caption);
    mediaNetworkQrContainer.append(card);
  }
  const isEmpty = !mediaNetworkQrContainer.children.length;
  mediaNetworkQrContainer.classList.toggle('is-hidden', isEmpty);
  if (isEmpty) closeAdminImageLightbox();
}

async function logoutAdmin(message) {
  try {
    await authedFetch('/admin/logout', { method: 'POST' });
  } catch (err) {
    console.warn('Logout failed:', err);
  }
  adminState.isAuthenticated = false;
  adminState.isGlobalAdmin = false;
  adminState.isSuperAdmin = false;
  adminState.mustChangePassword = false;
  adminState.userId = null;
  adminState.name = '';
  closeAdminImageLightbox();
  showLogin(message || '');
}

async function enforcePasswordChange() {
  if (!adminState.mustChangePassword) return true;

  const newPassword = await adminPrompt(
    'Please set a new admin password.',
    '',
    {
      title: 'Change admin password',
      label: 'New password',
      inputType: 'password',
      confirmLabel: 'Update password',
      minLength: 4,
      validationMessage: 'Password must be at least 4 characters.',
    }
  );
  if (newPassword === null) {
    await logoutAdmin('Password change required before continuing.');
    return false;
  }

  try {
    const res = await authedFetch('/admin/password', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: newPassword.trim() })
    });
    if (!res.ok) {
      const payload = await res.json().catch(() => ({}));
      await adminNotice(payload.error || 'Failed to update password.', { title: 'Password update failed' });
      return enforcePasswordChange();
    }
    adminState.mustChangePassword = false;
    showMessage('✅ Admin password updated', 'success');
    return true;
  } catch (err) {
    await adminNotice('Failed to update password.', { title: 'Password update failed' });
    return enforcePasswordChange();
  }
}

async function ensureAdminSession() {
  try {
    const payload = await fetchJSON('/admin/me');
    applyAdminState(payload);
    showAdminApp();
    const ok = await enforcePasswordChange();
    if (ok) {
      await loadData();
    }
  } catch (err) {
    showLogin();
  }
}

function statusDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatStatusExact(value) {
  const date = statusDate(value);
  return date ? date.toLocaleString() : '';
}

function formatStatusElapsed(value, { suffix = true } = {}) {
  const date = statusDate(value);
  if (!date) return 'Never';
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  let text;
  if (seconds < 10) text = 'just now';
  else if (seconds < 60) text = `${seconds}s`;
  else if (seconds < 3600) text = `${Math.floor(seconds / 60)}m`;
  else if (seconds < 86400) text = `${Math.floor(seconds / 3600)}h`;
  else if (seconds < 604800) text = `${Math.floor(seconds / 86400)}d`;
  else text = date.toLocaleDateString();
  return suffix && text !== 'just now' && seconds < 604800 ? `${text} ago` : text;
}

function formatStatusUptime(value) {
  const date = statusDate(value);
  if (!date) return '-';
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function statusTimeHtml(value, { suffix = true, empty = 'Never' } = {}) {
  const exact = formatStatusExact(value);
  if (!exact) return escapeHtml(empty);
  return `<span title="${escapeHtml(exact)}">${escapeHtml(formatStatusElapsed(value, { suffix }))}</span>`;
}

const STATUS_TALKING_PULSE_MS = 1350;

function bridgePortProblems(status) {
  const normalize = message => message.trim().replace(/\s+/g, ' ').toLowerCase();
  const messages = [status?.error, ...(status?.issues || [])]
    .filter(message => typeof message === 'string' && message.trim());
  const unique = messages.filter((message, index) => messages.findIndex(other => normalize(other) === normalize(message)) === index);
  return unique.filter(message => !/^(input|output) device missing$/.test(normalize(message))
    || !unique.some(other => normalize(other).startsWith(`${normalize(message)}:`)));
}

function statusIndicatorHtml({ online, talking = false, talkingLabel = 'Talking', warning = false, onlineLabel = 'Online', offlineLabel = 'Offline', warningLabel = 'Warning', mediaStatus = null, bridgePortStatus = null }) {
  const mediaIssue = online && ['failed', 'interrupted', 'connecting', 'warning'].includes(mediaStatus?.state);
  const portProblem = bridgePortStatus?.bridgeOnline && (bridgePortStatus.error || bridgePortStatus.issues?.length);
  const label = portProblem ? (bridgePortStatus.issues?.length ? 'Device missing' : bridgePortStatus.error) : mediaIssue ? mediaStatus.label : talking ? talkingLabel : warning ? warningLabel : online ? onlineLabel : offlineLabel;
  const stateClass = portProblem ? 'is-warning' : mediaIssue ? mediaStatus.state === 'failed' ? 'is-failed' : 'is-warning'
    : talking ? 'is-talking' : warning ? 'is-warning' : online ? 'is-online' : '';
  const title = portProblem ? bridgePortProblems(bridgePortStatus).join('\n') : online && mediaStatus ? [
    'Signaling: online',
    mediaStatus.label,
    `Send media: ${mediaStatus.send?.state || 'unknown'}`,
    `Receive media: ${mediaStatus.receive?.state || 'unknown'}`,
    mediaStatus.send?.iceGatheringState ? `Send ICE: ${mediaStatus.send.iceGatheringState}` : null,
    mediaStatus.receive?.iceGatheringState ? `Receive ICE: ${mediaStatus.receive.iceGatheringState}` : null,
    mediaStatus.send?.iceError ? `Send ICE error: ${mediaStatus.send.iceError}` : null,
    mediaStatus.receive?.iceError ? `Receive ICE error: ${mediaStatus.receive.iceError}` : null,
    talking ? talkingLabel : null,
  ].filter(Boolean).join('\n') : label;
  const animationPhase = talking && !mediaIssue
    ? ` style="--status-talking-animation-delay: -${Date.now() % STATUS_TALKING_PULSE_MS}ms"`
    : '';
  return `
    <span class="status-indicator" title="${escapeHtml(title)}">
      <span class="status-indicator__dot ${stateClass}"${animationPhase} aria-hidden="true"></span>
      <span>${escapeHtml(label)}</span>
    </span>
  `;
}

function formatStatusTalkTargetLabel(user) {
  const targets = Array.isArray(user?.talkTargets) ? user.talkTargets : [];
  const names = targets
    .map((target) => String(target?.name || '').trim())
    .filter(Boolean);
  return `→ ${names.length > 0 ? names.join(', ') : 'Target'}`;
}

function setServerReachability(online) {
  serverReachable = online === true ? true : online === false ? false : null;
  const dot = document.getElementById('status-server-dot');
  if (!dot) return;
  dot.classList.toggle('is-online', online === true);
  dot.classList.toggle('is-offline', online === false);
  const label = online === true ? 'Server online' : online === false ? 'Server offline' : 'Server status unknown';
  dot.setAttribute('aria-label', label);
  dot.title = label;
  if (online === false) {
    setStatusText('status-summary-uptime', 'Offline');
    renderMediaWorkerCpu(null);
  }
}

async function probeServerHealth() {
  try {
    const response = await fetch('/api/v1/health', { cache: 'no-store' });
    if (!response.ok) throw new Error(`Health check failed: ${response.status}`);
    const payload = await response.json();
    if (!payload?.ok) throw new Error('Health check failed');
    setServerReachability(true);
    if (payload.serverStartedAt) {
      setStatusText('status-summary-uptime', formatStatusUptime(payload.serverStartedAt));
    }
    return true;
  } catch {
    setServerReachability(false);
    return false;
  }
}

function startServerHealthProbe() {
  if (statusHealthTimer !== null) return;
  probeServerHealth();
  statusHealthTimer = window.setInterval(probeServerHealth, 3000);
}

function stopServerHealthProbe() {
  if (statusHealthTimer !== null) window.clearInterval(statusHealthTimer);
  statusHealthTimer = null;
}

function setStatusText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

function renderMediaWorkerCpu(percent) {
  const meter = document.getElementById('status-worker-cpu-meter');
  const gauge = document.getElementById('status-worker-cpu-gauge');
  const unavailable = document.getElementById('status-worker-cpu-unavailable');
  const available = Number.isFinite(percent) && percent >= 0;
  if (meter) {
    meter.hidden = !available;
    if (available) meter.value = percent;
  }
  gauge?.style.setProperty('--gauge-fill', `${available ? Math.min(percent, 100) * 2.7 : 0}deg`);
  if (unavailable) unavailable.hidden = available;
  setStatusText('status-worker-cpu-value', available ? `${percent.toFixed(1)}%` : '—');
}

function formatStatusLatency(networkStats) {
  const roundTripMs = networkStats?.roundTripMs;
  return Number.isFinite(roundTripMs) ? `${Math.round(roundTripMs)} ms` : '-';
}

function formatStatusPacketLoss(networkStats) {
  const packetLossPercent = networkStats?.packetLossPercent;
  if (!Number.isFinite(packetLossPercent)) return '-';
  return `${packetLossPercent.toFixed(packetLossPercent >= 10 ? 0 : 1)}%`;
}

function syncStopTransmissionButtons(users = latestAdminStatus?.users || []) {
  const statusByUserId = new Map(
    (Array.isArray(users) ? users : []).map((user) => [Number(user.id), user])
  );

  document.querySelectorAll('[data-stop-transmission-user-id]').forEach((button) => {
    if (button.dataset.requestPending === 'true') return;
    const user = statusByUserId.get(Number(button.dataset.stopTransmissionUserId));
    const canStop = Boolean(user?.online && user?.talking);
    button.disabled = !canStop;
    button.title = canStop
      ? 'Immediately stop this user\'s active transmission'
      : user?.online
        ? 'User is not transmitting'
        : 'User is offline';
  });
}

const statusSortPreferences = new Map();

function statusSortValue(row, key) {
  switch (key) {
    case 'Status': return row.talking ? 2 : row.online ? 1 : 0;
    case 'Name': return row.name || '';
    case 'Production': return row.activeProduction?.name || '';
    case 'Client': return row.client || (row.configuredAsBridge ? 'Bridge configured' : '');
    case 'Address': return row.remoteAddress || '';
    case 'RTT': return Number(row.networkStats?.roundTripMs) || 0;
    case 'Loss': return Number(row.networkStats?.packetLossPercent) || 0;
    case 'Connected':
    case 'Connected since': return Date.parse(row.connectedAt) || 0;
    case 'Last seen': return row.online ? Number.MAX_SAFE_INTEGER : Date.parse(row.lastOnlineAt || row.lastSeenAt) || 0;
    default: return '';
  }
}

function sortStatusRows(rows, body, fallback) {
  const preference = statusSortPreferences.get(body?.id);
  rows.sort(preference ? (a, b) => {
    const av = statusSortValue(a, preference.key);
    const bv = statusSortValue(b, preference.key);
    const result = typeof av === 'number' && typeof bv === 'number'
      ? av - bv : String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: 'base' });
    return result * preference.direction || String(a.name || '').localeCompare(String(b.name || ''));
  } : fallback);
  body?.closest('table')?.querySelectorAll('thead th').forEach(header => {
    const key = header.dataset.sortKey || header.textContent.trim();
    header.dataset.sortKey = key;
    header.setAttribute('aria-sort', preference?.key === key
      ? preference.direction === 1 ? 'ascending' : 'descending' : 'none');
    if (header.querySelector('.status-sort-button')) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'status-sort-button';
    button.textContent = key;
    button.title = `Sort by ${key}`;
    button.addEventListener('click', () => {
      const previous = statusSortPreferences.get(body.id);
      if (previous?.key === key && previous.direction === -1) {
        statusSortPreferences.delete(body.id);
      } else {
        statusSortPreferences.set(body.id, { key, direction: previous?.key === key ? -1 : 1 });
      }
      renderAdminStatus(latestAdminStatus);
    });
    const label = header.querySelector('[data-status-sort-label]');
    if (label) label.replaceWith(button);
    else header.replaceChildren(button);
  });
}

function filterStatusUsers(users, { productionId = '' } = {}) {
  return users.filter((user) => (
    !productionId || (user.productionIds || []).some((id) => String(id) === String(productionId))
  ));
}

function setStatusUserFilterOpen(open, { restoreFocus = false } = {}) {
  if (!statusUserFilterPanel || !statusUserFilterToggle) return;
  statusUserFilterPanel.hidden = !open;
  statusUserFilterToggle.setAttribute('aria-expanded', String(open));
  if (open) {
    statusUserFilterPanel.style.maxHeight = '';
    const rect = statusUserFilterToggle.getBoundingClientRect();
    const panel = statusUserFilterPanel.getBoundingClientRect();
    const below = window.innerHeight - rect.bottom - 14;
    const above = rect.top - 14;
    const upward = panel.height > below && above > below;
    const height = Math.min(panel.height, Math.max(80, upward ? above : below));
    statusUserFilterPanel.style.maxHeight = `${Math.max(80, upward ? above : below)}px`;
    statusUserFilterPanel.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - panel.width - 8))}px`;
    statusUserFilterPanel.style.top = `${upward ? Math.max(8, rect.top - height - 6) : rect.bottom + 6}px`;
    statusUserFilterPanel.querySelector('[aria-checked="true"]')?.focus();
  }
  else if (restoreFocus) statusUserFilterToggle.focus();
}

function syncStatusUserFilters(payload) {
  const filterAnchor = document.getElementById(window.matchMedia('(max-width: 768px)').matches
    ? 'status-user-filter-mobile-anchor' : 'status-user-filter-header-anchor');
  if (filterAnchor && statusUserControls && statusUserControls.parentElement !== filterAnchor) {
    setStatusUserFilterOpen(false);
    filterAnchor.append(statusUserControls);
  }
  const enabled = payload.multipleProductionsEnabled === true;
  const productions = enabled && Array.isArray(payload.productions) ? payload.productions : [];
  const selected = productions.find((production) => String(production.id) === statusUserFilters.productionId);
  if (!selected) statusUserFilters.productionId = '';
  const optionsKey = JSON.stringify([productions, statusUserFilters.productionId]);
  if (statusUserFilterPanel && optionsKey !== statusUserProductionOptionsKey) {
    statusUserFilterPanel.innerHTML = [{ id: '', name: 'All productions' }, ...productions].map((production) => {
      const checked = String(production.id) === statusUserFilters.productionId;
      return `<button type="button" role="menuitemradio" aria-checked="${checked}" tabindex="${checked ? 0 : -1}"
        data-status-production-id="${escapeHtml(production.id)}" title="${escapeHtml(production.name)}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>
        <span>${escapeHtml(production.name)}</span></button>`;
    }).join('');
    statusUserProductionOptionsKey = optionsKey;
  }
  if (statusUserFilterToggle) {
    statusUserFilterToggle.hidden = !enabled;
    statusUserFilterToggle.dataset.active = String(Boolean(selected));
    const label = selected ? `Filter users by production: ${selected.name}` : 'Filter users by production';
    statusUserFilterToggle.setAttribute('aria-label', label);
    statusUserFilterToggle.title = label;
  }
  if (!enabled) setStatusUserFilterOpen(false);
}

function formatStatusClientVersion(client) {
  const version = client.clientVersion ? `v${client.clientVersion}` : '-';
  const build = client.clientBuild ? ` (${client.clientBuild})` : '';
  return version + build;
}

function formatStatusAudioOutput(status) {
  const output = status?.audioOutput;
  if (!output?.label) return '-';
  const kind = { speaker: 'Speaker', receiver: 'Earpiece', bluetooth: 'Bluetooth', wired: 'Headset', usb: 'USB' }[output.kind];
  return kind && !output.label.toLowerCase().includes(kind.toLowerCase()) ? `${kind} · ${output.label}` : output.label;
}

function formatStatusNetwork(status) {
  return { wifi: 'Wi-Fi', cellular: 'Cellular', ethernet: 'Ethernet', vpn: 'VPN', bluetooth: 'Bluetooth', none: 'Offline', other: 'Other', local: 'Local' }[status?.networkType] || '-';
}

function statusBatteryHtml(status) {
  const percent = status?.batteryPercent;
  const known = typeof percent === 'number' && Number.isFinite(percent) && percent >= 0 && percent <= 100;
  if (!known && status?.charging == null) return '-';
  const charging = status?.charging === true;
  const warning = known && !charging ? percent <= 10 ? ' is-critical' : percent <= 20 ? ' is-low' : '' : '';
  const label = known ? `${Math.round(percent)}%` : '-';
  const title = `${label}${charging ? ' · Charging' : status?.charging === false ? ' · Not charging' : ''}`;
  const fill = known ? `<rect x="3" y="4" width="${14 * percent / 100}" height="6" rx="1" fill="currentColor"/>` : '';
  const bolt = '<path d="M12 1 7 7h4l-1 6 6-7h-4l1-5Z" fill="currentColor"/>';
  return `<span class="status-battery${warning}" title="${title}" aria-label="Battery ${title}"><svg viewBox="0 0 24 14" aria-hidden="true"><rect x="1" y="2" width="18" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M21 5v4" stroke="currentColor" stroke-width="2"/>${charging ? bolt : fill}</svg><span>${label}</span></span>`;
}

function renderAdminStatus(payload = {}) {
  const canRestartServer = Boolean(adminState.isSuperAdmin && payload.restartSupported);
  const showProductionColumn = payload.multipleProductionsEnabled === true;
  containerRestartPanel?.classList.toggle('is-hidden', !canRestartServer);
  latestAdminStatus = payload;
  syncStatusUserFilters(payload);
  const allStatusUsers = Array.isArray(payload.users) ? payload.users : [];
  const users = filterStatusUsers(allStatusUsers, statusUserFilters);
  const feeds = Array.isArray(payload.feeds) ? [...payload.feeds] : [];
  const bridges = Array.isArray(payload.bridges) ? [...payload.bridges] : [];
  const companions = Array.isArray(payload.companions) ? [...payload.companions] : [];
  const summary = payload.summary || {};
  const sortByOnlineAndName = (a, b) => (
    Number(Boolean(b.online)) - Number(Boolean(a.online))
    || String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' })
  );

  sortStatusRows(users, statusUsersBody, sortByOnlineAndName);
  sortStatusRows(feeds, statusFeedsBody, sortByOnlineAndName);
  sortStatusRows(bridges, statusBridgesBody, sortByOnlineAndName);
  sortStatusRows(companions, statusCompanionsBody, sortByOnlineAndName);
  syncStopTransmissionButtons(allStatusUsers);

  setStatusText('status-summary-users', `${summary.usersOnline || 0} / ${summary.usersTotal || 0}`);
  setStatusText('status-summary-bridges', `${summary.bridgesOnline || 0} / ${summary.bridgesTotal || 0}`);
  setStatusText('status-summary-companions', String(summary.companionsOnline || 0));
  setStatusText('status-summary-feeds', String(summary.feedsOnline || 0));
  setStatusText('status-summary-guests', String(summary.guestsOnline || 0));
  setStatusText('status-summary-uptime', formatStatusUptime(payload.serverStartedAt));
  const userFilterActive = Boolean(statusUserFilters.productionId);
  setStatusText('status-users-count', `${summary.usersOnline || 0} online of ${summary.usersTotal || 0}`);
  setStatusText('status-feeds-count', `${summary.feedsOnline || 0} online of ${summary.feedsTotal || 0}`);
  setStatusText('status-bridges-count', `${summary.bridgesOnline || 0} online of ${summary.bridgesTotal || 0}`);
  setStatusText('status-companions-count', `${summary.companionsOnline || 0} online of ${companions.length}`);

  document.querySelectorAll('#status-section .status-table').forEach((table) => {
    table.classList.toggle('status-table--with-production', showProductionColumn);
    table.querySelectorAll('[data-status-production-column]').forEach((element) => {
      element.hidden = !showProductionColumn;
    });
  });

  if (statusUsersBody) {
    statusUsersBody.innerHTML = users.length
      ? users.map((user) => {
          const userId = Number(user.id);
          const userNameHtml = Number.isFinite(userId)
            ? `<button type="button" class="status-primary status-user-link" onclick="openUserFromStatus(${userId})" title="Open settings for ${escapeHtml(user.name)}">${escapeHtml(user.name)}</button>`
            : `<span class="status-primary">${escapeHtml(user.name)}</span>`;
          const clientLabel = user.online
            ? user.client || '-'
            : user.configuredAsBridge
              ? 'Bridge configured'
              : '-';
          const productionLabel = user.online
            ? user.activeProduction?.name || (user.connectionType === 'bridge' ? 'Global' : '-')
            : '-';
          return `
            <tr>
              <td><span class="status-with-stop">${statusIndicatorHtml({
                ...user,
                talkingLabel: formatStatusTalkTargetLabel(user),
              })}${user.talkLocked ? '<svg class="status-talk-lock-icon" viewBox="0 0 24 24" role="img" aria-label="Talk locked" title="Talk locked"><path d="M7 10V7a5 5 0 0 1 10 0v3"/><rect x="5" y="10" width="14" height="11" rx="2"/></svg>' : ''}${Number.isFinite(userId) ? `<a class="status-panel-button user-panel-link" href="/panel?userId=${encodeURIComponent(userId)}" target="_blank" rel="noopener" title="Open panel" aria-label="Open panel for ${escapeHtml(user.name)}">${PANEL_ICON}</a>` : ''}${user.online && user.talking && Number.isFinite(userId) ? `<button type="button" class="status-stop-mic" data-stop-transmission-user-id="${userId}" onclick="stopUserTransmission(${userId}, this)" title="Stop transmission" aria-label="Stop transmission for ${escapeHtml(user.name)}"><img src="/images/mute_mic.png" alt="" /></button>` : ''}</span></td>
              <td>${userNameHtml}</td>
              ${showProductionColumn ? `<td title="${escapeHtml(productionLabel)}">${escapeHtml(productionLabel)}</td>` : ''}
              <td class="status-client" title="${escapeHtml(clientLabel)}">${escapeHtml(clientLabel)}</td>
              <td class="status-client-version" title="${escapeHtml(formatStatusClientVersion(user))}">${escapeHtml(formatStatusClientVersion(user))}</td>
              <td class="status-device" title="${escapeHtml(formatStatusAudioOutput(user.deviceStatus))}">${escapeHtml(formatStatusAudioOutput(user.deviceStatus))}</td>
              <td class="status-device status-battery-cell">${statusBatteryHtml(user.deviceStatus)}</td>
              <td class="status-device">${escapeHtml(formatStatusNetwork(user.deviceStatus))}</td>
              <td title="${escapeHtml(user.remoteAddress || '-')}">${escapeHtml(user.remoteAddress || '-')}</td>
              <td title="${user.connectionType === 'bridge' ? 'Bridge API request round-trip time' : 'WebRTC round-trip time reported by this client'}">${formatStatusLatency(user.networkStats)}</td>
              <td title="${user.connectionType === 'bridge' ? (user.networkStats?.packetLossScope === 'bridge' ? 'RTP packet loss across this Bridge instance; this port has no current packet measurement' : 'RTP packet loss for this Bridge port') : 'WebRTC audio packet loss reported by this client'}">${formatStatusPacketLoss(user.networkStats)}</td>
              <td>${user.online ? statusTimeHtml(user.connectedAt, { suffix: false, empty: '-' }) : '-'}</td>
              <td>${user.online ? 'Now' : statusTimeHtml(user.lastOnlineAt)}</td>
            </tr>
          `;
        }).join('')
      : `<tr><td colspan="${showProductionColumn ? 13 : 12}" class="status-empty">${userFilterActive ? 'No users match your filters.' : 'No users configured.'}</td></tr>`;
  }

  if (statusFeedsBody) {
    statusFeedsBody.innerHTML = feeds.length
      ? feeds.map((feed) => {
          const clientLabel = feed.online
            ? feed.client || '-'
            : feed.configuredAsBridge
              ? 'Bridge configured'
              : '-';
          const missingRtp = feed.missingRtp || [];
          const missingTracks = missingRtp.map(kind => kind === 'video' ? 'Video' : 'Audio').join(', ');
          const rtpWarning = missingRtp.length > 0;
          const warningLabel = `Online · No RTP received (${missingTracks})`;
          const direction = feed.connectionType === 'bridge' ? 'Bridge → Server' : 'Client → Server';
          const portLines = (feed.mediaPorts || []).map(({ kind, protocol, port }) => {
            const track = kind === 'video' ? 'Video' : 'Audio';
            return `<div>${escapeHtml(`${track} · ${String(protocol).toUpperCase()} ${port}`)}</div>`;
          }).join('');
          return `
            <tr>
              <td class="${rtpWarning ? 'status-feed-rtp-warning' : ''}">${statusIndicatorHtml({ ...feed, warning: rtpWarning, warningLabel })}</td>
              <td><button type="button" class="status-primary status-user-link" onclick="openFeedFromStatus(${Number(feed.id)})" title="Open settings for ${escapeHtml(feed.name)}">${escapeHtml(feed.name)}</button></td>
              ${showProductionColumn ? '<td class="status-production-spacer" aria-hidden="true"></td>' : ''}
              <td class="status-client" title="${escapeHtml(clientLabel)}">${escapeHtml(clientLabel)}</td>
              <td class="status-client-version" title="${escapeHtml(formatStatusClientVersion(feed))}">${escapeHtml(formatStatusClientVersion(feed))}</td>
              <td class="status-device" title="${escapeHtml(formatStatusAudioOutput(feed.deviceStatus))}">${escapeHtml(formatStatusAudioOutput(feed.deviceStatus))}</td>
              <td class="status-device status-battery-cell">${statusBatteryHtml(feed.deviceStatus)}</td>
              <td class="status-device">${escapeHtml(formatStatusNetwork(feed.deviceStatus))}</td>
              <td title="${escapeHtml(feed.remoteAddress || '-')}">${escapeHtml(feed.remoteAddress || '-')}</td>
              <td title="${feed.connectionType === 'bridge' ? 'Bridge API request round-trip time' : 'WebRTC round-trip time reported by this client'}">${formatStatusLatency(feed.networkStats)}</td>
              <td title="${feed.connectionType === 'bridge' ? (feed.networkStats?.packetLossScope === 'bridge' ? 'RTP packet loss across this Bridge instance; this port has no current packet measurement' : 'RTP packet loss for this Bridge port') : 'WebRTC audio packet loss reported by this client'}">${formatStatusPacketLoss(feed.networkStats)}</td>
              <td>${feed.online ? statusTimeHtml(feed.connectedAt, { suffix: false, empty: '-' }) : '-'}</td>
              <td>${feed.online ? 'Now' : statusTimeHtml(feed.lastSeenAt, { empty: 'Never' })}</td>
              <td class="status-feed-media-ports">${portLines ? `<div class="status-feed-media-direction">${direction}</div>${portLines}` : '-'}</td>
            </tr>
          `;
        }).join('')
      : `<tr><td colspan="${showProductionColumn ? 14 : 13}" class="status-empty">No feeds configured.</td></tr>`;
  }

  if (statusBridgesBody) {
    statusBridgesBody.innerHTML = bridges.length
      ? bridges.map((bridge) => `
            <tr>
              <td>${statusIndicatorHtml({
                online: bridge.online,
                warning: bridge.online && bridge.deviceMissing,
                onlineLabel: 'Online',
                offlineLabel: 'Offline',
                warningLabel: 'Device missing',
              })}</td>
              <td><button type="button" class="status-primary status-user-link" data-status-bridge-id="${escapeHtml(bridge.id)}" title="Open endpoints for ${escapeHtml(bridge.name)}">${escapeHtml(bridge.name)}</button></td>
              ${showProductionColumn ? '<td class="status-production-spacer" aria-hidden="true"></td>' : ''}
              <td class="status-client" title="${escapeHtml(bridge.client || 'Bridge')}">${escapeHtml(bridge.client || 'Bridge')}</td>
              <td class="status-client-version" title="${escapeHtml(formatStatusClientVersion(bridge))}">${escapeHtml(formatStatusClientVersion(bridge))}</td>
              <td class="status-device" title="${escapeHtml(formatStatusAudioOutput(bridge.deviceStatus))}">${escapeHtml(formatStatusAudioOutput(bridge.deviceStatus))}</td>
              <td class="status-device status-battery-cell">${statusBatteryHtml(bridge.deviceStatus)}</td>
              <td class="status-device">${escapeHtml(formatStatusNetwork(bridge.deviceStatus))}</td>
              <td title="${escapeHtml(bridge.remoteAddress || '-')}">${escapeHtml(bridge.remoteAddress || '-')}</td>
              <td title="Average Bridge API request round-trip time across active ports">${formatStatusLatency(bridge.networkStats)}</td>
              <td title="RTP packet loss across active Bridge ports">${formatStatusPacketLoss(bridge.networkStats)}</td>
              <td>${bridge.online ? statusTimeHtml(bridge.connectedAt, { suffix: false, empty: '-' }) : '-'}</td>
              <td>${bridge.online ? 'Now' : statusTimeHtml(bridge.lastSeenAt)}</td>
            </tr>
          `).join('')
      : `<tr><td colspan="${showProductionColumn ? 13 : 12}" class="status-empty">No bridge announced.</td></tr>`;
  }

  if (statusCompanionsBody) {
    statusCompanionsBody.innerHTML = companions.length
      ? companions.map((companion) => {
          const connectedSince = companion.online
            ? statusTimeHtml(companion.connectedAt, { suffix: false, empty: '-' })
            : '-';
          const lastSeen = companion.online
            ? 'Now'
            : statusTimeHtml(companion.lastSeenAt, { empty: '-' });
          return `
            <tr>
              <td>${statusIndicatorHtml({ online: companion.online, onlineLabel: 'Online', offlineLabel: 'Stale' })}</td>
              <td><span class="status-primary">${escapeHtml(companion.name)}</span></td>
              ${showProductionColumn ? '<td class="status-production-spacer" aria-hidden="true"></td>' : ''}
              <td class="status-client" title="${escapeHtml(companion.client || '-')}">${escapeHtml(companion.client || '-')}</td>
              <td class="status-client-version">-</td>
              <td class="status-device">-</td>
              <td class="status-device status-battery-cell">-</td>
              <td class="status-device">-</td>
              <td title="${escapeHtml(companion.remoteAddress || '-')}">${escapeHtml(companion.remoteAddress || '-')}</td>
              <td>-</td>
              <td>-</td>
              <td>${connectedSince}</td>
              <td>${lastSeen}</td>
            </tr>
          `;
        }).join('')
      : `<tr><td colspan="${showProductionColumn ? 13 : 12}" class="status-empty">No Companion instance connected.</td></tr>`;
  }

  setStatusText('status-version', `Server version ${payload.appVersion || 'unknown'}`);
}

async function loadAdminStatus({ silent = false } = {}) {
  if (statusLoadPromise) return statusLoadPromise;
  statusLoadPromise = (async () => {
    try {
      const payload = await fetchJSON('/admin/status', { cache: 'no-store' });
      setServerReachability(true);
      renderMediaWorkerCpu(payload.mediaWorkerCpuPercent);
      updateBridgeRegistryFromStatus(payload);
      renderAdminStatus(payload);
      stopServerHealthProbe();
    } catch (error) {
      startServerHealthProbe();
      if (!silent) {
        showMessage('Failed to load status', 'error', 'status');
      }
      if (!adminState.isAuthenticated) {
        showLogin('Session expired.');
      }
      console.error('Failed to load admin status:', error);
    } finally {
      statusLoadPromise = null;
    }
  })();
  return statusLoadPromise;
}

function startStatusStream() {
  stopStatusStream();

  statusClockTimer = window.setInterval(() => {
    if (latestAdminStatus && serverReachable !== false && !document.hidden) {
      renderAdminStatus(latestAdminStatus);
    }
  }, 30_000);

  if (!window.EventSource) {
    loadAdminStatus();
    statusFallbackTimer = window.setInterval(() => {
      if (adminState.isAuthenticated && !document.hidden) {
        loadAdminStatus({ silent: true });
      }
    }, 30_000);
    return;
  }

  statusEventSource = new EventSource('/admin/status/events');
  statusEventSource.addEventListener('status', (event) => {
    try {
      const payload = JSON.parse(event.data || '{}');
      const snapshot = payload.snapshot || {};
      const reason = String(payload.reason || '');
      const refresh = payload.refresh || {};
      setServerReachability(true);
      updateBridgeRegistryFromStatus(snapshot);
      renderAdminStatus(snapshot);
      const refreshUsers = Boolean(refresh.users || reason === 'bridge-endpoint-updated');
      const refreshFeeds = Boolean(refresh.feeds || reason === 'bridge-feed-endpoint-updated');
      const refreshConferences = Boolean(refresh.conferences);
      if (refreshUsers || refreshConferences || refreshFeeds) {
        refreshAdminLists({
          users: refreshUsers,
          conferences: refreshConferences,
          feeds: refreshFeeds,
          // A conference membership change can be batched with a Bridge update.
          bridgeRoutingInPlace: !refreshConferences,
        }).catch((error) => {
          console.error('Failed to refresh admin data after a server update:', error);
        });
      }
      stopServerHealthProbe();
    } catch (error) {
      console.error('Failed to parse status event:', error);
    }
  });
  statusEventSource.addEventListener('media-worker-cpu', (event) => {
    renderMediaWorkerCpu(JSON.parse(event.data));
  });
  const handleExpiredSession = () => {
    adminState.isAuthenticated = false;
    adminState.isGlobalAdmin = false;
    stopStatusStream();
    showLogin('Session expired.');
  };
  statusEventSource.addEventListener('auth-expired', handleExpiredSession);
  statusEventSource.addEventListener('logged-out', handleExpiredSession);
  statusEventSource.addEventListener('error', () => {
    renderMediaWorkerCpu(null);
    startServerHealthProbe();
  });
}

function stopStatusStream() {
  statusEventSource?.close();
  statusEventSource = null;
  if (statusClockTimer !== null) window.clearInterval(statusClockTimer);
  if (statusFallbackTimer !== null) window.clearInterval(statusFallbackTimer);
  stopServerHealthProbe();
  statusClockTimer = null;
  statusFallbackTimer = null;
  renderMediaWorkerCpu(null);
  setServerReachability(null);
}

function normalizeAdminSearch(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase();
}

function getEntityMasterDetailConfig(kind) {
  if (kind === 'users') {
    return {
      picker: userPicker,
      search: userSearch,
      clear: userSearchClear,
      empty: userEmpty,
      detailList: document.getElementById('user-list'),
      itemLabel: 'users',
    };
  }
  if (kind === 'conferences') {
    return {
      picker: conferencePicker,
      search: conferenceSearch,
      clear: conferenceSearchClear,
      empty: conferenceEmpty,
      detailList: document.getElementById('conf-list'),
      itemLabel: 'conferences',
    };
  }
  if (kind === 'feeds') {
    return {
      picker: feedPicker,
      search: feedSearch,
      clear: feedSearchClear,
      empty: feedEmpty,
      detailList: document.getElementById('feed-list'),
      itemLabel: 'feeds',
    };
  }
  return null;
}

function getEntityMasterDetailItems(kind) {
  const items = Array.isArray(currentAdminCatalog[kind]) ? currentAdminCatalog[kind] : [];
  if (kind === 'users' && !guestLoginEnabled) {
    return items.filter((item) => !item.is_guest_profile);
  }
  return items;
}

function renderEntityPickerBadges(kind, item) {
  if (kind !== 'users') return '';
  const badges = [];
  if (item.is_superadmin) {
    badges.push('<span class="badge superadmin">Superadmin</span>');
  } else if (item.is_admin) {
    badges.push('<span class="badge admin">Admin</span>');
  }
  if (item.bridge_enabled) {
    badges.push('<span class="badge bridge">Bridge</span>');
  }
  if (item.is_guest_profile) {
    badges.push('<span class="badge guest-profile">Guest</span>');
  }
  return badges.length ? `<span class="entity-picker-badges">${badges.join('')}</span>` : '';
}

function renderEntityMasterDetailPicker(kind, items = getEntityMasterDetailItems(kind)) {
  const config = getEntityMasterDetailConfig(kind);
  const state = entityMasterDetailState[kind];
  if (!config?.picker || !state) return;

  const query = normalizeAdminSearch(state.query);
  const matches = items.filter((item) => normalizeAdminSearch(item.name).includes(query));
  if (!matches.length) {
    config.picker.innerHTML = `<li class="entity-picker-empty">${items.length ? `No matching ${config.itemLabel}.` : `No ${config.itemLabel} configured.`}</li>`;
    return;
  }

  config.picker.innerHTML = matches.map((item) => `
    <li>
      <button type="button" data-entity-kind="${kind}" data-entity-select="${item.id}"
        aria-current="${Number(item.id) === Number(state.selectedId)}">
        <span class="entity-picker-name">${escapeHtml(item.name)}</span>
        ${renderEntityPickerBadges(kind, item)}
      </button>
    </li>
  `).join('');
}

async function syncEntityMasterDetail(kind, items = getEntityMasterDetailItems(kind), preferredId = null) {
  const config = getEntityMasterDetailConfig(kind);
  const state = entityMasterDetailState[kind];
  if (!config || !state) return;

  const requestedId = preferredId == null ? state.selectedId : preferredId;
  const selected = items.find((item) => Number(item.id) === Number(requestedId)) || items[0] || null;
  state.selectedId = selected?.id ?? null;
  if (kind === 'users' && selected && adminState.userId != null) {
    try {
      sessionStorage.setItem(`${ADMIN_SELECTED_USER_STORAGE_PREFIX}${adminState.userId}`, String(selected.id));
    } catch {}
  }
  renderEntityMasterDetailPicker(kind, items);

  config.empty?.classList.toggle('is-hidden', Boolean(selected));
  config.detailList?.querySelectorAll('[data-entity-id]').forEach((item) => {
    const isSelected = Number(item.dataset.entityId) === Number(state.selectedId);
    item.hidden = !isSelected;
    item.querySelector('.nested')?.classList.toggle('is-open', isSelected);
  });

  if (!selected) return;
  try {
    if (kind === 'users') {
      await renderUserConferenceList(selected.id);
    } else if (kind === 'conferences') {
      await renderConferenceParticipantList(selected.id);
    }
  } catch (error) {
    console.error(`Failed to load ${kind} detail`, error);
    showMessage(`Failed to load ${kind} detail`, 'error', kind === 'conferences' ? 'conf' : kind);
  }
}

async function selectAdminEntity(kind, entityId) {
  const state = entityMasterDetailState[kind];
  if (!state) return;
  state.selectedId = Number(entityId);
  await syncEntityMasterDetail(kind);
}

function bindEntitySearch(input, clearButton, onChange) {
  if (!input) return;
  const update = () => {
    if (clearButton) clearButton.hidden = !input.value;
    onChange(input.value);
  };
  input.addEventListener('input', update);
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !input.value) return;
    input.value = '';
    update();
  });
  clearButton?.addEventListener('click', () => {
    input.value = '';
    update();
    input.focus();
  });
  update();
}

function clearEntitySearch(input) {
  if (!input || !input.value) return;
  input.value = '';
  input.dispatchEvent(new Event('input'));
}

statusUserFilterToggle?.addEventListener('click', () => {
  setStatusUserFilterOpen(statusUserFilterPanel?.hidden === true);
});
statusUserFilterPanel?.addEventListener('click', (event) => {
  const option = event.target.closest('[data-status-production-id]');
  if (!option || !statusUserFilterPanel.contains(option)) return;
  statusUserFilters.productionId = option.dataset.statusProductionId;
  if (latestAdminStatus) renderAdminStatus(latestAdminStatus);
  setStatusUserFilterOpen(false, { restoreFocus: true });
});
statusUserControls?.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && statusUserFilterPanel?.hidden === false) {
    event.preventDefault();
    setStatusUserFilterOpen(false, { restoreFocus: true });
    return;
  }
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  const wasClosed = statusUserFilterPanel?.hidden !== false;
  if (wasClosed && event.target !== statusUserFilterToggle) return;
  event.preventDefault();
  setStatusUserFilterOpen(true);
  const options = [...statusUserFilterPanel.querySelectorAll('[role="menuitemradio"]')];
  const current = options.indexOf(event.target);
  const index = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
    : wasClosed ? event.key === 'ArrowUp' ? options.length - 1 : 0
      : (current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
  options.forEach((option, optionIndex) => { option.tabIndex = optionIndex === index ? 0 : -1; });
  options[index]?.focus();
});
statusUserControls?.addEventListener('focusout', (event) => {
  if (event.relatedTarget && !statusUserControls.contains(event.relatedTarget)) setStatusUserFilterOpen(false);
});
document.addEventListener('pointerdown', (event) => {
  if (!statusUserControls?.contains(event.target)) setStatusUserFilterOpen(false);
});
document.addEventListener('scroll', (event) => {
  if (!statusUserFilterPanel?.contains(event.target)) setStatusUserFilterOpen(false);
}, true);
window.addEventListener('resize', () => {
  setStatusUserFilterOpen(false);
  if (latestAdminStatus) syncStatusUserFilters(latestAdminStatus);
});

for (const kind of ['users', 'conferences', 'feeds']) {
  const config = getEntityMasterDetailConfig(kind);
  config?.picker?.addEventListener('click', async (event) => {
    const button = event.target.closest(`[data-entity-kind="${kind}"][data-entity-select]`);
    if (!button) return;
    const selectedId = Number(button.dataset.entitySelect);
    await selectAdminEntity(kind, selectedId);
    if (kind === 'users') {
      window.requestAnimationFrame(() => {
        if (entityMasterDetailState[kind].selectedId !== selectedId) return;
        const details = config.detailList?.querySelector('[data-entity-id]:not([hidden])');
        details?.scrollIntoView({
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
          block: 'start',
        });
      });
    }
  });
  bindEntitySearch(config?.search, config?.clear, (query) => {
    entityMasterDetailState[kind].query = query;
    renderEntityMasterDetailPicker(kind);
  });
}

async function productionRequest(url, options = undefined) {
  const response = await authedFetch(url, options);
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    const error = new Error(payload.error || `Request failed: ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response;
}

function renderProductionSummaries() {
  if (!productionList) return;
  const query = normalizeAdminSearch(productionSearchQuery);
  const availableLayouts = productionSummaries;
  const matches = availableLayouts.filter((production) => normalizeAdminSearch(production.name).includes(query));
  if (!matches.length) {
    productionList.innerHTML = '<li class="entity-picker-empty">No matching matrix layouts.</li>';
    return;
  }
  productionList.innerHTML = matches.map((production) => `
    <li>
      <button type="button" data-production-select="${production.id}" aria-current="${String(production.id) === String(selectedProductionId)}">
        ${escapeHtml(production.name)}
      </button>
    </li>
  `).join('');
}

bindEntitySearch(productionSearch, productionSearchClear, (query) => {
  productionSearchQuery = query;
  renderProductionSummaries();
});

function setProductionDetailVisible(view = 'empty') {
  const showDefault = view === 'default';
  const showProduction = view === 'production';
  productionDefaultDetail?.classList.toggle('is-hidden', !showDefault);
  productionDetail?.classList.toggle('is-hidden', !showProduction);
  productionEmpty?.classList.toggle('is-hidden', showDefault || showProduction);
}

function productionTargetKey(targetType, targetId) {
  return `${targetType}:${targetId}`;
}

function isBridgeManagedMatrixTarget(user, targetType, targetId) {
  if (isCommentaryManagedMatrixTarget(user, targetType, targetId)) return true;
  return Boolean(user?.bridge_enabled && ['audio-level', 'always-on'].includes(user.bridge_trigger_mode)
    && bridgeTalkTrigger.targets(user.bridge_trigger_targets,
    user.bridge_trigger_target_type && user.bridge_trigger_target_id
      ? { type: user.bridge_trigger_target_type, id: user.bridge_trigger_target_id } : null)
    .some(target => target.type === targetType && Number(target.id) === Number(targetId)));
}

function bridgeManagedMatrixHint(label, kind = 'bridge') {
  return kind === 'commentary'
    ? `${label} — Feed of the commentary position. Click to open the user.`
    : `${label} — Configured by Bridge. Click to open Bridge configuration.`;
}

function isCommentaryManagedMatrixTarget(user, targetType, targetId) {
  return Boolean(targetType === 'feed' && Number(user?.commentary_enabled)
    && [user.commentary_picture_feed_id, user.commentary_extra_feed_id]
      .some(feedId => feedId != null && Number(feedId) === Number(targetId)));
}

async function openMatrixBridgeConfiguration(toggle, forcedEnabled = null) {
  if (toggle.dataset.bridgeManaged !== 'true') return false;
  // Painting across managed cells must neither edit them nor navigate away.
  if (forcedEnabled !== null) return true;
  if (!adminState.isGlobalAdmin) {
    showMessage('This connection is configured by Bridge. Ask a global administrator to change it.', 'info', 'matrix');
    return true;
  }
  await window.openUserFromStatus(Number(toggle.dataset.userId));
  window.requestAnimationFrame(() => {
    const form = document.getElementById(`bridge-config-${toggle.dataset.userId}`);
    form?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    document.getElementById(`bridge-trigger-mode-${toggle.dataset.userId}`)?.focus({ preventScroll: true });
  });
  return true;
}

function getProductionTargetState(targetType, target = null) {
  if (!target) return 'off';
  if (targetType === 'conference' && target.canTalk === false) return 'listen-only';
  return 'talk';
}

function setProductionTargetToggleState(toggle, state) {
  const normalizedState = ['talk', 'listen-only'].includes(state) ? state : 'off';
  toggle.dataset.state = normalizedState;
  toggle.setAttribute('aria-pressed', normalizedState === 'talk' ? 'true' : normalizedState === 'listen-only' ? 'mixed' : 'false');
  if (toggle.dataset.targetType === 'conference' && toggle.dataset.label) {
    const mode = normalizedState === 'talk'
      ? 'talk and listen'
      : normalizedState === 'listen-only'
        ? 'listen only'
        : 'not a member';
    const description = `${toggle.dataset.label} (${mode})`;
    toggle.setAttribute('aria-label', description);
    toggle.title = description;
  }
}

function renderProductionMembers(payload) {
  if (!productionMembersList) return;
  const memberMap = new Map(payload.members.map((member) => [String(member.id), member]));
  const renderRows = (type, label, catalog, activeItems) => {
    const activeIds = new Set(activeItems.map((item) => String(item.id)));
    const rows = catalog.map((item) => {
      const isMember = type === 'user' ? memberMap.has(String(item.id)) : activeIds.has(String(item.id));
      const member = type === 'user' ? memberMap.get(String(item.id)) : null;
      const adminControl = type === 'user' && member && payload.permissions.globalAdmin
        ? item.is_guest_profile
          ? '<button type="button" class="small production-admin-role-toggle" disabled title="Guest profile cannot be made production admin">Make admin</button>'
          : `<button type="button" class="small production-admin-role-toggle ${member.isProductionAdmin ? 'warning' : ''}"
              data-production-admin="${item.id}" data-should-make-admin="${member.isProductionAdmin ? 'false' : 'true'}">
              ${member.isProductionAdmin ? 'Remove admin' : 'Make admin'}
            </button>`
        : member?.isProductionAdmin
          ? '<span class="badge admin">Production admin</span>'
          : '';
      return `
        <li class="production-check-row${isMember ? '' : ' is-inactive'}"
          data-production-entity-row="${type}:${item.id}" tabindex="0">
          <button type="button" class="production-member-toggle${isMember ? ' is-member' : ''}"
            data-production-entity-type="${type}" data-production-entity-id="${item.id}"
            data-is-member="${isMember ? 'true' : 'false'}"
            aria-label="${isMember ? 'Remove' : 'Add'} ${escapeHtml(item.name)} ${isMember ? 'from' : 'to'} this production"
            title="${isMember ? 'Remove from production' : 'Add to production'}">${isMember ? '−' : '+'}</button>
          <span>${escapeHtml(item.name)}${item.is_guest_profile ? ' <span class="badge guest-profile">Guest</span>' : ''}</span>
          ${adminControl}
        </li>
      `;
    }).join('') || '<li class="section-note">None available.</li>';
    return `<section><h4 class="production-entity-heading">${escapeHtml(label)}</h4><ul class="production-check-list">${rows}</ul></section>`;
  };

  productionMembersList.innerHTML = `
    ${renderRows('user', 'Users', payload.catalog.users, payload.members)}
    <div class="production-contents-secondary">
      ${renderRows('conference', 'Conferences', payload.catalog.conferences, payload.conferences)}
      ${renderRows('feed', 'Feeds', payload.catalog.feeds, payload.feeds)}
    </div>
  `;
}

function matrixConnectButton(user = null, target = null) {
  let hint = 'Connect all users to all targets in this matrix';
  let scope = 'data-matrix-connect="all"';
  if (user) {
    hint = `Connect all targets for ${user.name}`;
    scope = `data-matrix-connect="${user.id}" data-user-name="${escapeHtml(user.name)}"`;
  } else if (target) {
    hint = `Connect all users to ${target.name}`;
    scope = `data-matrix-connect="target" data-target-type="${escapeHtml(target.targetType)}" data-target-id="${target.id}" data-target-name="${escapeHtml(target.name)}"`;
  }
  return `<button type="button" class="matrix-connect${user || target ? '' : ' matrix-connect--all'}"
    ${scope}
    title="${escapeHtml(hint)}" aria-label="${escapeHtml(hint)}">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M10 13a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1l-1.7 1.7M14 11a5 5 0 0 0-7.1 0l-3 3a5 5 0 0 0 7.1 7.1l1.7-1.7" />
    </svg></button>`;
}

function matrixUserHeading(user) {
  return `<th class="target-matrix__user-name" scope="row"><div class="target-matrix__user-label"><span title="${escapeHtml(user.name)}">${escapeHtml(user.name)}</span>${matrixConnectButton(user)}</div></th>`;
}

let matrixConnectBusy = false;
async function handleMatrixConnectAll(container, button) {
  if (matrixConnectBusy || button.disabled) return;
  const production = container === productionTargetMatrixContainer;
  const productionId = production ? selectedProductionId : null;
  const selection = button.dataset.matrixConnect;
  const target = selection === 'target' ? {
    targetType: button.dataset.targetType,
    targetId: Number(button.dataset.targetId),
  } : null;
  const userId = selection === 'all' || target ? null : Number(selection);
  const scope = production ? selectedProductionPayload?.production?.name || 'this production' : 'this matrix';
  const subject = userId === null ? `all users in ${scope}` : button.dataset.userName;
  const question = target
    ? `Connect all users in ${scope} to ${button.dataset.targetName}?`
    : `Connect all available targets for ${subject}?`;
  const conferenceNote = !target || target.targetType === 'conference'
    ? ' Conferences will be set to talk and listen.' : '';
  matrixConnectBusy = true;
  const disabled = [];
  try {
    const action = await adminConfirm(
      `${question}${conferenceNote} Existing connections are kept when connecting. Disconnect all removes the connections in this scope. Bridge-managed points are kept.`,
      { title: target ? 'Connect all users' : 'Connect all targets', confirmLabel: 'Connect all', alternativeLabel: 'Disconnect all', closeInHeader: true }
    );
    if (!action) return;
    const disconnect = action === 'alternative';
    const operation = `${disconnect ? 'disconnect' : 'connect'}-${target ? 'column' : 'all'}`;
    if (production && selectedProductionId !== productionId) return;
    for (const node of container.querySelectorAll('button:not(:disabled)')) {
      node.disabled = true;
      disabled.push(node);
    }
    const response = await productionRequest(production
      ? `/admin/productions/${productionId}/targets/${operation}`
      : `/admin/matrix/${operation}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(target ? { target } : { userId }),
    });
    const result = await response.json();
    if (production) {
      if (selectedProductionId === productionId) await loadProductionDetail(productionId, { preferredOrderUserId: productionOrderUser?.value });
      for (const id of result.userIds) scheduleUserTargetEditorRefresh(id);
    } else {
      for (const id of result.userIds) {
        cacheUserTargetAssignments(id, await fetchJSON(`/users/${id}/targets`));
        scheduleUserTargetEditorRefresh(id);
      }
      renderTargetMatrix(currentAdminCatalog.users, currentAdminCatalog.conferences, currentAdminCatalog.feeds);
      for (const id of result.conferenceIds) for (const uid of result.userIds) scheduleConferenceMembershipEditorRefresh(id, uid);
    }
    showMessage(`${result.connections} target connection${result.connections === 1 ? '' : 's'} ${disconnect ? 'removed' : 'added'}.`, 'success', 'matrix');
  } catch (error) {
    showMessage(error.message || 'Failed to update target connections', 'error', 'matrix');
  } finally {
    for (const node of disabled) node.disabled = false;
    matrixConnectBusy = false;
  }
}

function renderProductionTargetMatrix(payload) {
  if (!productionTargetMatrixContainer) return;
  const rowUsers = payload.members;
  const targetUsers = payload.members.filter((user) => !user.is_guest_profile);
  const groups = [
    { type: 'user', label: 'Users', className: 'users', items: targetUsers },
    { type: 'conference', label: 'Conferences', className: 'conferences', items: payload.conferences },
    { type: 'feed', label: 'Feeds', className: 'feeds', items: payload.feeds },
  ].filter((group) => group.items.length > 0);
  const columns = groups.flatMap((group) => group.items.map((item) => ({ ...item, targetType: group.type })));

  if (!rowUsers.length || !columns.length) {
    productionTargetMatrixContainer.innerHTML = '<p class="target-matrix-empty">Add members and targets to configure this layout.</p>';
    return;
  }

  const groupHeaders = groups.map((group) => `
    <th class="target-matrix__group target-matrix__group--${group.className}" colspan="${group.items.length}" scope="colgroup">${escapeHtml(group.label)}</th>
  `).join('');
  const columnHeaders = columns.map((column, columnIndex) => `
    <th class="target-matrix__target-column target-matrix__column--${escapeHtml(column.targetType)}" data-matrix-column="${columnIndex}" scope="col" title="${escapeHtml(column.name)}">
      <span class="target-matrix__column-label">${escapeHtml(column.name)}</span>
      ${matrixConnectButton(null, column)}
    </th>
  `).join('');
  const bodyRows = rowUsers.map((user) => {
    const assignments = new Map((payload.targets[String(user.id)] || []).map((target) => (
      [productionTargetKey(target.targetType, target.targetId), target]
    )));
    const cells = columns.map((column, columnIndex) => {
      const self = column.targetType === 'user' && Number(column.id) === Number(user.id);
      if (self) {
        return `<td class="target-matrix__unavailable target-matrix__target-column target-matrix__column--user" data-matrix-column="${columnIndex}">&mdash;</td>`;
      }
      const label = `${column.name} as target for ${user.name}`;
      const assignment = assignments.get(productionTargetKey(column.targetType, column.id));
      const state = getProductionTargetState(column.targetType, assignment);
      const managed = assignment?.bridgeManaged === true;
      const conferenceTitle = state === 'talk'
        ? `${label} (talk and listen)`
        : state === 'listen-only'
          ? `${label} (listen only)`
          : `${label} (not a member)`;
      return `
        <td class="target-matrix__coupling target-matrix__target-column target-matrix__column--${escapeHtml(column.targetType)}" data-matrix-column="${columnIndex}">
          <button type="button" class="target-matrix-toggle production-target-toggle"
            data-user-id="${user.id}" data-target-type="${escapeHtml(column.targetType)}" data-target-id="${column.id}"
            data-label="${escapeHtml(label)}"
            data-bridge-managed="${managed}" data-state="${state}" ${column.targetType === 'conference' ? 'data-matrix-multistate="true"' : ''}
            aria-label="${escapeHtml(managed ? bridgeManagedMatrixHint(label, assignment?.commentaryManaged ? 'commentary' : 'bridge') : column.targetType === 'conference' ? conferenceTitle : label)}"
            title="${escapeHtml(managed ? bridgeManagedMatrixHint(label, assignment?.commentaryManaged ? 'commentary' : 'bridge') : column.targetType === 'conference' ? conferenceTitle : label)}"
            aria-pressed="${state === 'talk' ? 'true' : state === 'listen-only' ? 'mixed' : 'false'}"></button>
        </td>
      `;
    }).join('');
    return `<tr>${matrixUserHeading(user)}${cells}</tr>`;
  }).join('');
  const matrixTableWidth = 7.5 + (columns.length * 1.9);
  productionTargetMatrixContainer.innerHTML = `
    <table class="target-matrix" style="--matrix-table-width: ${matrixTableWidth}rem">
      <colgroup><col class="target-matrix__profile-column" />${columns.map(() => '<col class="target-matrix__target-col" />').join('')}</colgroup>
      <thead><tr><th class="target-matrix__corner" rowspan="2" scope="col"><span class="target-matrix__corner-label target-matrix__corner-label--users">Users</span><span class="target-matrix__corner-label target-matrix__corner-label--targets">Targets</span>${matrixConnectButton()}</th>${groupHeaders}</tr><tr>${columnHeaders}</tr></thead>
      <tbody>${bodyRows}</tbody>
    </table>
  `;
}

function createAdminTargetColorButton(productionId, userId, target, { preview, onSaved } = {}) {
  return window.targetEditor.createColorButton(target, async (color) => {
    const response = await productionRequest(`/admin/productions/${productionId}/users/${userId}/targets/color`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetType: target.targetType, targetId: Number(target.targetId), color }),
    });
    if (response.status !== 204) throw new Error('Server did not confirm the target color change');
    const displayedTarget = Number(selectedProductionPayload?.production.id) === Number(productionId)
      && selectedProductionPayload.targets[String(userId)]?.find(item =>
        item.targetType === target.targetType && Number(item.targetId) === Number(target.targetId));
    if (displayedTarget) displayedTarget.color = color;
    onSaved?.(color);
  }, { admin: true, preview });
}

function renderProductionOrder(payload, preferredUserId = null) {
  if (!productionOrderUser || !productionOrderList) return;
  const current = String(preferredUserId || productionOrderUser.value || payload.members[0]?.id || '');
  productionOrderUser.innerHTML = payload.members.map((member) => (
    `<option value="${member.id}" ${String(member.id) === current ? 'selected' : ''}>${escapeHtml(member.name)}</option>`
  )).join('');
  const userId = productionOrderUser.value;
  const targets = payload.targets[String(userId)] || [];
  productionOrderList.innerHTML = targets.map((target) => `
    <li class="list-chip draggable-target" draggable="true"
        data-type="${escapeHtml(target.targetType)}" data-id="${escapeHtml(target.targetId)}">
      <span class="drag-handle" title="Drag to reorder">☰</span>
      <span class="chip-label">${escapeHtml(target.name)}</span>
      <span class="badge">${escapeHtml(target.targetType)}</span>
    </li>
  `).join('') || '<li class="section-note">No target buttons assigned to this member.</li>';
  [...productionOrderList.querySelectorAll('.draggable-target')].forEach((chip, index) => {
    chip.append(createAdminTargetColorButton(payload.production.id, userId, targets[index]));
  });
  initProductionTargetOrdering(Number(userId), productionOrderList);
}

function initProductionTargetOrdering(userId, list) {
  const items = [...list.querySelectorAll('.draggable-target')];
  items.forEach((item) => {
    item.addEventListener('dragstart', () => {
      item.classList.add('dragging');
      showTargetDropIndicator(list, item);
    });
    item.addEventListener('dragend', () => {
      item.classList.remove('dragging');
      clearTargetDropIndicator(list);
      saveProductionTargetOrder(userId, list);
    });
  });

  const onDragOver = (event) => {
    event.preventDefault();
    const dragging = list.querySelector('.dragging');
    if (!dragging) return;
    const afterElement = getDragAfterElement(list, event.clientY);
    if (!afterElement) list.appendChild(dragging);
    else if (afterElement !== dragging) list.insertBefore(dragging, afterElement);
    showTargetDropIndicator(list, dragging);
  };
  if (list._productionDragOverHandler) {
    list.removeEventListener('dragover', list._productionDragOverHandler);
  }
  list._productionDragOverHandler = onDragOver;
  list.addEventListener('dragover', onDragOver);
  if (!list._productionDropReady) {
    list.addEventListener('drop', (event) => {
      event.preventDefault();
      clearTargetDropIndicator(list);
    });
    list._productionDropReady = true;
  }
  initTouchTargetOrdering(list, () => saveProductionTargetOrder(userId, list));
}

async function saveProductionTargetOrder(userId, list) {
  if (!selectedProductionPayload || !selectedProductionId) return;
  const items = [...list.querySelectorAll('.draggable-target')].map((item) => ({
    targetType: item.dataset.type,
    targetId: Number(item.dataset.id),
  }));
  try {
    await productionRequest(`/admin/productions/${selectedProductionId}/users/${userId}/targets/order`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    });
    const targetsByKey = new Map(
      (selectedProductionPayload.targets[String(userId)] || []).map((target) => (
        [productionTargetKey(target.targetType, target.targetId), target]
      ))
    );
    selectedProductionPayload.targets[String(userId)] = items
      .map((item) => targetsByKey.get(productionTargetKey(item.targetType, item.targetId)))
      .filter(Boolean);
  } catch (error) {
    showMessage(error.message || 'Failed to reorder targets', 'error', 'productions');
    await loadProductionDetail(selectedProductionId);
  }
}

function renderProductionDetail(payload, preferredOrderUserId = null) {
  selectedProductionPayload = payload;
  setProductionDetailVisible('production');
  if (productionDetailName) productionDetailName.textContent = payload.production.name;
  if (productionGlobalActions) productionGlobalActions.hidden = !payload.permissions.globalAdmin;
  renderProductionMembers(payload);
  renderProductionTargetMatrix(payload);
  renderProductionOrder(payload, preferredOrderUserId);
}

async function loadProductionDetail(productionId, { preferredOrderUserId = null } = {}) {
  selectedProductionId = Number(productionId);
  renderProductionSummaries();
  try {
    const payload = await fetchJSON(`/admin/productions/${selectedProductionId}`);
    renderProductionDetail(payload, preferredOrderUserId);
  } catch (error) {
    selectedProductionPayload = null;
    setProductionDetailVisible('empty');
    showMessage(error.message || 'Failed to load production', 'error', 'productions');
  }
}

async function loadProductions({ selectId = selectedProductionId } = {}) {
  let mode;
  try {
    mode = await fetchJSON('/admin/settings/multiple-productions');
    multipleProductionsSupported = true;
  } catch (error) {
    if (error?.status !== 404) throw error;
    multipleProductionsSupported = false;
    mode = { enabled: false, configurable: false };
    console.warn('Multiple Productions requires a server restart to load the matching backend.');
  }
  multipleProductionsEnabled = mode?.enabled === true;
  if (multipleProductionsInput) {
    multipleProductionsInput.checked = multipleProductionsEnabled;
    multipleProductionsInput.disabled = !multipleProductionsSupported || mode?.configurable !== true;
    const switchLabel = multipleProductionsInput.closest('label');
    if (switchLabel) {
      switchLabel.title = multipleProductionsSupported
        ? 'Enable separate matrices for multiple productions. Layouts and memberships stay independent; conferences with the same name remain one global audio channel.'
        : 'Restart the Talktome server to enable Multiple Productions.';
    }
  }
  if (productionSidebar) productionSidebar.hidden = !multipleProductionsEnabled;
  productionLayout?.classList.toggle('production-layout--single', !multipleProductionsEnabled);
  productionLayout?.classList.toggle('production-layout--scoped-admin', !adminState.isGlobalAdmin);
  productionSummaries = await fetchJSON('/admin/productions');
  if (productionEmpty) productionEmpty.textContent = 'Select a matrix layout to configure it.';
  if (!multipleProductionsEnabled) selectId = mode?.primaryProductionId ?? productionSummaries[0]?.id ?? null;
  const validSelection = productionSummaries.some((item) => Number(item.id) === Number(selectId));
  if (!validSelection) {
    selectId = productionSummaries[0]?.id || null;
  }
  selectedProductionId = selectId ? Number(selectId) : null;
  renderProductionSummaries();
  if (selectedProductionId) {
    await loadProductionDetail(selectedProductionId);
  } else {
    selectedProductionPayload = null;
    setProductionDetailVisible('empty');
  }
}

async function loadData() {
  if (!adminState.isGlobalAdmin) {
    await loadProductions();
    stopStatusStream();
    activateAdminView('matrix', { updateHash: true, replaceHash: true });
    return;
  }

  const productionLoad = loadProductions().catch((error) => {
    console.error('Failed to load matrix layouts:', error);
    showMessage('Failed to load Production layouts. Default data is still available.', 'warning', 'matrix');
  });
  const guestSettingsLoad = loadGuestLoginSettings().catch((error) => {
    console.error('Failed to load Guest login settings:', error);
  });
  const { users, conferences, feeds, bridges } = await fetchAdminCollections();
  await Promise.all([productionLoad, guestSettingsLoad]);

  // Render the matrix immediately. Per-user requests update its switches as
  // they arrive, including conference memberships.
  renderTargetMatrix(users, conferences, feeds);
  await Promise.all([
    renderUserList(users, conferences, feeds, bridges),
    renderFeedList(feeds),
    renderConferenceList(conferences, users),
  ]);

  await Promise.allSettled([
    loadDefaultClientSettings(),
    loadAutomaticBackupSettings(),
    loadMdnsSettings(),
    loadWebAccessSettings(),
    loadMediaNetworkSettings(),
    loadRtcPortSettings(),
    loadApiKeyField(),
  ]);
  startStatusStream();
  activateAdminView(getAdminViewFromHash() || activeAdminView || 'status', { updateHash: false });
}

async function fetchAdminCollections() {
  const [users, conferences, feeds, bridgePayload] = await Promise.all([
    fetchJSON('/users'),
    fetchJSON('/conferences'),
    fetchJSON('/feeds'),
    fetchJSON('/admin/bridges'),
  ]);
  const bridges = Array.isArray(bridgePayload?.bridges) ? bridgePayload.bridges : [];
  currentBridgeRegistry = bridges;
  currentAdminCatalog = {
    users: Array.isArray(users) ? users : [],
    conferences: Array.isArray(conferences) ? conferences : [],
    feeds: Array.isArray(feeds) ? feeds : [],
  };

  return { users, conferences, feeds, bridges };
}

function targetAssignmentKey(targetType, targetId) {
  return `${String(targetType)}:${String(targetId)}`;
}

function cacheUserTargetAssignments(userId, targets) {
  const key = String(userId);
  const assignments = new Set(
    (Array.isArray(targets) ? targets : []).map((target) => (
      targetAssignmentKey(target.targetType, target.targetId)
    ))
  );
  targetAssignmentsByUser.set(key, assignments);

  if (!targetMatrixContainer) return;
  targetMatrixContainer
    .querySelectorAll(`.target-matrix-toggle[data-user-id="${key}"]`)
    .forEach((toggle) => {
      if (toggle.disabled) return;
      toggle.setAttribute('aria-pressed', String(toggle.dataset.bridgeManaged === 'true' || assignments.has(
        targetAssignmentKey(toggle.dataset.targetType, toggle.dataset.targetId)
      )));
    });
}

function setCachedTargetAssignment(userId, targetType, targetId, enabled) {
  const userKey = String(userId);
  const assignmentKey = targetAssignmentKey(targetType, targetId);
  const assignments = targetAssignmentsByUser.get(userKey) || new Set();
  if (enabled) {
    assignments.add(assignmentKey);
  } else {
    assignments.delete(assignmentKey);
  }
  targetAssignmentsByUser.set(userKey, assignments);
}

function scheduleUserTargetEditorRefresh(userId) {
  const key = String(userId);
  clearTimeout(targetEditorRefreshTimers.get(key));
  targetEditorRefreshTimers.set(key, setTimeout(() => {
    targetEditorRefreshTimers.delete(key);
    loadUserTargets(
      userId,
      currentAdminCatalog.users,
      currentAdminCatalog.conferences,
      currentAdminCatalog.feeds
    ).catch((error) => {
      console.error('Failed to refresh user targets after matrix update:', error);
    });
  }, 200));
}

function cacheConferenceMemberships(conferenceId, users) {
  const conferenceKey = String(conferenceId);
  const memberships = new Set(
    (Array.isArray(users) ? users : []).map((user) => String(user.id))
  );
  currentAdminCatalog.users.forEach((user) => {
    if (user.is_superadmin) return;
    const userKey = String(user.id);
    const enabled = memberships.has(userKey);
    setCachedTargetAssignment(user.id, 'conference', conferenceId, enabled);
    targetMatrixContainer
      ?.querySelector(`.target-matrix-toggle[data-user-id="${userKey}"][data-target-type="conference"][data-target-id="${conferenceKey}"]`)
      ?.setAttribute('aria-pressed', String(enabled || isBridgeManagedMatrixTarget(user, 'conference', conferenceId)));
  });
}

function scheduleConferenceMembershipEditorRefresh(conferenceId, userId) {
  const key = String(conferenceId);
  const pending = conferenceMembershipEditorRefreshes.get(key) || {
    userIds: new Set(),
    timer: null,
  };
  pending.userIds.add(String(userId));
  clearTimeout(pending.timer);
  pending.timer = setTimeout(async () => {
    conferenceMembershipEditorRefreshes.delete(key);
    try {
      await updateConferenceParticipantOptions(conferenceId, currentAdminCatalog.users);
      await Promise.all([...pending.userIds].map((pendingUserId) => (
        updateUserConferenceOptions(pendingUserId, currentAdminCatalog.conferences)
      )));
      if (document.getElementById(`conf-controls-${conferenceId}`)?.classList.contains('is-open')) {
        await renderConferenceParticipantList(conferenceId);
      }
      await Promise.all([...pending.userIds].map((pendingUserId) => (
        document.getElementById(`user-nested-${pendingUserId}`)?.classList.contains('is-open')
          ? renderUserConferenceList(pendingUserId)
          : Promise.resolve()
      )));
    } catch (error) {
      console.error('Failed to refresh conference membership editors:', error);
    }
  }, 200);
  conferenceMembershipEditorRefreshes.set(key, pending);
}

function renderTargetMatrix(users, conferences, feeds) {
  if (!targetMatrixContainer) return;

  currentAdminCatalog = {
    users: Array.isArray(users) ? users : [],
    conferences: Array.isArray(conferences) ? conferences : [],
    feeds: Array.isArray(feeds) ? feeds : [],
  };

  const rowUsers = currentAdminCatalog.users.filter((user) => !user.is_superadmin);
  const targetUsers = currentAdminCatalog.users.filter((user) => (
    !user.is_superadmin && !user.is_guest_profile
  ));
  const groups = [
    { type: 'user', label: 'Users', className: 'users', items: targetUsers },
    { type: 'conference', label: 'Conferences', className: 'conferences', items: currentAdminCatalog.conferences },
    { type: 'feed', label: 'Feeds', className: 'feeds', items: currentAdminCatalog.feeds },
  ].filter((group) => group.items.length > 0);
  const columns = groups.flatMap((group) => (
    group.items.map((item) => ({ ...item, targetType: group.type }))
  ));

  if (rowUsers.length === 0 || columns.length === 0) {
    targetMatrixContainer.innerHTML = '<p class="target-matrix-empty">Add users and targets to configure the matrix.</p>';
    return;
  }

  const groupHeaders = groups.map((group) => `
    <th class="target-matrix__group target-matrix__group--${group.className}" colspan="${group.items.length}" scope="colgroup">${escapeHtml(group.label)}</th>
  `).join('');
  const columnHeaders = columns.map((column, columnIndex) => `
    <th class="target-matrix__target-column target-matrix__column--${escapeHtml(column.targetType)}" data-matrix-column="${columnIndex}" scope="col" title="${escapeHtml(column.name)}">
      <span class="target-matrix__column-label">${escapeHtml(column.name)}</span>
      ${matrixConnectButton(null, column)}
    </th>
  `).join('');
  const bodyRows = rowUsers.map((user) => {
    const assignments = targetAssignmentsByUser.get(String(user.id)) || new Set();
    const cells = columns.map((column, columnIndex) => {
      const isSelfTarget = column.targetType === 'user' && Number(column.id) === Number(user.id);
      if (isSelfTarget) {
        return `<td class="target-matrix__unavailable target-matrix__target-column target-matrix__column--user" data-matrix-column="${columnIndex}" aria-label="A user cannot target itself">&mdash;</td>`;
      }
      const managed = isBridgeManagedMatrixTarget(user, column.targetType, column.id);
      const checked = managed || assignments.has(targetAssignmentKey(column.targetType, column.id));
      const label = `${column.name} as target for ${user.name}`;
      return `
        <td class="target-matrix__coupling target-matrix__target-column target-matrix__column--${escapeHtml(column.targetType)}" data-matrix-column="${columnIndex}">
          <button
            type="button"
            class="target-matrix-toggle"
            data-user-id="${user.id}"
            data-target-type="${escapeHtml(column.targetType)}"
            data-target-id="${column.id}"
            data-bridge-managed="${managed}"
            aria-label="${escapeHtml(managed ? bridgeManagedMatrixHint(label, isCommentaryManagedMatrixTarget(user, column.targetType, column.id) ? 'commentary' : 'bridge') : label)}"
            aria-pressed="${checked ? 'true' : 'false'}"
            title="${escapeHtml(managed ? bridgeManagedMatrixHint(label, isCommentaryManagedMatrixTarget(user, column.targetType, column.id) ? 'commentary' : 'bridge') : column.targetType === 'conference' ? `${label} (also controls conference membership)` : label)}"
          ></button>
        </td>
      `;
    }).join('');
    return `
      <tr>
        ${matrixUserHeading(user)}
        ${cells}
      </tr>
    `;
  }).join('');
  const matrixTableWidth = 7.5 + (columns.length * 1.9);
  const targetColumnDefinitions = columns.map(() => (
    '<col class="target-matrix__target-col" />'
  )).join('');

  targetMatrixContainer.innerHTML = `
    <table class="target-matrix" style="--matrix-table-width: ${matrixTableWidth}rem">
      <colgroup>
        <col class="target-matrix__profile-column" />
        ${targetColumnDefinitions}
      </colgroup>
      <thead>
        <tr>
          <th class="target-matrix__corner" rowspan="2" scope="col" aria-label="Users by targets">
            <span class="target-matrix__corner-label target-matrix__corner-label--users">Users</span>
            <span class="target-matrix__corner-label target-matrix__corner-label--targets">Targets</span>
            ${matrixConnectButton()}
          </th>
          ${groupHeaders}
        </tr>
        <tr>${columnHeaders}</tr>
      </thead>
      <tbody>${bodyRows}</tbody>
    </table>
  `;
}

function highlightMatrixColumn(container, columnIndex = null) {
  if (!container) return;
  container.querySelectorAll('.is-column-highlighted').forEach((cell) => {
    cell.classList.remove('is-column-highlighted');
  });

  if (columnIndex === null || columnIndex === undefined || columnIndex === '') return;
  const numericIndex = Number(columnIndex);
  if (!Number.isInteger(numericIndex) || numericIndex < 0) return;
  container
    .querySelectorAll(`[data-matrix-column="${numericIndex}"]`)
    .forEach((cell) => cell.classList.add('is-column-highlighted'));
}

async function handleTargetMatrixToggle(toggle, forcedEnabled = null) {
  if (await openMatrixBridgeConfiguration(toggle, forcedEnabled)) return;
  const userId = Number(toggle.dataset.userId);
  const targetType = toggle.dataset.targetType;
  const targetId = Number(toggle.dataset.targetId);
  const wasEnabled = toggle.getAttribute('aria-pressed') === 'true';
  const enabled = typeof forcedEnabled === 'boolean' ? forcedEnabled : !wasEnabled;
  if (!Number.isFinite(userId) || !Number.isFinite(targetId) || !targetType) return;
  if (enabled === wasEnabled || toggle.disabled) return;

  toggle.setAttribute('aria-pressed', String(enabled));
  toggle.disabled = true;
  try {
    const url = enabled
      ? `/users/${userId}/targets`
      : `/users/${userId}/targets/${encodeURIComponent(targetType)}/${targetId}`;
    const response = await authedFetch(url, enabled
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetType, targetId }),
        }
      : { method: 'DELETE' });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload.error || 'Target update failed');
    }

    setCachedTargetAssignment(userId, targetType, targetId, enabled);
    scheduleUserTargetEditorRefresh(userId);
    if (targetType === 'conference') {
      scheduleConferenceMembershipEditorRefresh(targetId, userId);
    }
  } catch (error) {
    toggle.setAttribute('aria-pressed', String(wasEnabled));
    showMessage(error.message || 'Target update failed', 'error', 'matrix');
  } finally {
    toggle.disabled = false;
  }
}

function getOpenListState() {
  return {
    users: [...document.querySelectorAll('[id^="user-nested-"].is-open')]
      .map(el => el.id.replace('user-nested-', '')),
    conferences: [...document.querySelectorAll('[id^="conf-controls-"].is-open')]
      .map(el => el.id.replace('conf-controls-', '')),
    feeds: [...document.querySelectorAll('[id^="feed-nested-"].is-open')]
      .map(el => el.id.replace('feed-nested-', '')),
  };
}

async function restoreOpenListState(state = {}) {
  for (const userId of state.users || []) {
    const container = document.getElementById(`user-nested-${userId}`);
    const button = document.getElementById(`user-toggle-${userId}`);
    if (!container) continue;
    await renderUserConferenceList(userId);
    container.classList.add('is-open');
    if (button) button.setAttribute('aria-expanded', 'true');
  }

  for (const confId of state.conferences || []) {
    const container = document.getElementById(`conf-controls-${confId}`);
    const button = document.getElementById(`conf-toggle-${confId}`);
    if (!container) continue;
    await renderConferenceParticipantList(confId);
    container.classList.add('is-open');
    if (button) button.setAttribute('aria-expanded', 'true');
  }

  for (const feedId of state.feeds || []) {
    const container = document.getElementById(`feed-nested-${feedId}`);
    const button = document.getElementById(`feed-toggle-${feedId}`);
    if (!container) continue;
    container.classList.add('is-open');
    if (button) button.setAttribute('aria-expanded', 'true');
  }
}

const renderedBridgeCollections = { users: null, feeds: null };
const bridgeRoutingSelects = {
  bridge_device: 'device',
  bridge_input_device: 'input-device',
  bridge_output_device: 'output-device',
  bridge_video_source: 'video-source',
};
const bridgeRoutingRefreshFields = new Set([
  ...Object.keys(bridgeRoutingSelects),
  'bridge_input_left_channel', 'bridge_input_right_channel',
  'bridge_output_left_channel', 'bridge_output_right_channel',
  'bridge_updated_at', 'last_online_at',
]);

function syncBridgeRoutingInPlace(kind, items) {
  const previous = renderedBridgeCollections[kind];
  if (!previous) return false;
  const withoutRouting = (key, value) => bridgeRoutingRefreshFields.has(key) ? undefined : value;
  if (JSON.stringify(previous, withoutRouting) !== JSON.stringify(items, withoutRouting)) return false;

  // Choosing a channel may complete a save that also assigns a new device.
  // Keep the form mounted when it already shows those device assignments.
  const formKeys = items.map(item => kind === 'users' ? String(item.id) : `feed-${item.id}`);
  const devicesAlreadyShown = items.every((item, index) => (
    Object.entries(bridgeRoutingSelects).every(([field, selectName]) => (
      item[field] === previous[index][field]
      || document.getElementById(`bridge-${selectName}-${formKeys[index]}`)?.value === item[field]
    ))
  ));
  if (!devicesAlreadyShown) return false;

  items.forEach((item, index) => {
    const formKey = formKeys[index];
    for (const direction of ['input', 'output']) {
      const leftKey = `bridge_${direction}_left_channel`;
      const rightKey = `bridge_${direction}_right_channel`;
      if (item[leftKey] === previous[index][leftKey] && item[rightKey] === previous[index][rightKey]) continue;

      const pair = document.getElementById(`bridge-${direction}-pair-${formKey}`);
      if (!pair) continue;
      const savedPair = pair.dataset.savedLeft && pair.dataset.savedRight
        ? `${pair.dataset.savedLeft}:${pair.dataset.savedRight}` : '';
      pair.dataset.savedLeft = valueOrEmpty(item[leftKey]);
      pair.dataset.savedRight = valueOrEmpty(item[rightKey]);
      // An update from another client must not overwrite an edit in progress.
      if (pair.value === savedPair) {
        const selected = pair.dataset.savedLeft && pair.dataset.savedRight
          ? `${pair.dataset.savedLeft}:${pair.dataset.savedRight}` : '';
        updateBridgeEndpointPairOptions(formKey, direction, selected);
      }
    }
  });
  renderedBridgeCollections[kind] = items.map(item => ({ ...item }));
  return true;
}

async function refreshAdminLists({
  users: refreshUsers = false, conferences: refreshConferences = false, feeds: refreshFeeds = false,
  bridgeRoutingInPlace = false,
} = {}) {
  const { users, conferences, feeds, bridges } = await fetchAdminCollections();
  const rebuildUsers = refreshUsers && !(bridgeRoutingInPlace && syncBridgeRoutingInPlace('users', users));
  const rebuildFeeds = refreshFeeds && !(bridgeRoutingInPlace && syncBridgeRoutingInPlace('feeds', feeds));

  if (rebuildUsers) {
    await renderUserList(users, conferences, feeds, bridges);
  }
  if (rebuildFeeds) {
    await renderFeedList(feeds);
  }
  if (refreshConferences) {
    await renderConferenceList(conferences, users);
  }

  if (rebuildUsers || refreshConferences || rebuildFeeds) {
    renderTargetMatrix(users, conferences, feeds);
    await loadProductions({ selectId: selectedProductionId });
  }
}

async function saveUserTargetRearrange(userId, toggle) {
  const allowed = toggle.checked;
  toggle.disabled = true;
  try {
    const response = await authedFetch(`/admin/users/${userId}/target-rearrange`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ allowTargetRearrange: allowed }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || 'Failed to save target rearrange permission');
    toggle.checked = payload.allowTargetRearrange;
    showMessage('✅ Target rearrange permission saved', 'success', 'users');
  } catch (error) {
    toggle.checked = !allowed;
    showMessage(`❌ ${error.message}`, 'error', 'users');
  } finally {
    toggle.disabled = false;
  }
}

async function saveUserTargetAddRemove(userId, toggle) {
  const allowed = toggle.checked;
  toggle.disabled = true;
  try {
    const response = await authedFetch(`/admin/users/${userId}/target-add-remove`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ allowTargetAddRemove: allowed }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || 'Failed to save target add/remove permission');
    toggle.checked = payload.allowTargetAddRemove;
    showMessage('✅ Target add/remove permission saved', 'success', 'users');
  } catch (error) {
    toggle.checked = !allowed;
    showMessage(`❌ ${error.message}`, 'error', 'users');
  } finally {
    toggle.disabled = false;
  }
}

async function renderUserList(users, conferences, feeds, bridges = currentBridgeRegistry) {
  renderedBridgeCollections.users = users.map(user => ({ ...user }));
  currentBridgeRegistry = Array.isArray(bridges) ? bridges : [];
  targetAssignmentsByUser.clear();
  const userList = document.getElementById('user-list');
  userList.innerHTML = '';
  const visibleUsers = guestLoginEnabled
    ? users
    : users.filter((user) => !user.is_guest_profile);

  for (const user of visibleUsers) {
    const safeName = escapeHtml(user.name);
    const isAdmin = Boolean(user.is_admin);
    const isSuperadmin = Boolean(user.is_superadmin);
    const isGuestProfile = Boolean(user.is_guest_profile);
    const isBridgeEndpoint = Boolean(user.bridge_enabled);
    const isCommentaryPosition = Boolean(Number(user.commentary_enabled));
    const adminBadge = isSuperadmin
      ? '<span class="badge superadmin">Superadmin</span>'
      : isAdmin
        ? '<span class="badge admin">Admin</span>'
        : '';
    const guestBadge = isGuestProfile
      ? '<span class="badge guest-profile">Guest profile</span>'
      : '';
    const bridgeBadge = isBridgeEndpoint
      ? '<span class="badge bridge">Bridge</span>'
      : '';
    const commentaryBadge = isCommentaryPosition
      ? `<span class="badge commentary" id="commentary-badge-${user.id}">Commentary</span>`
      : '';
    const adminToggle = adminState.isAuthenticated
      ? isSuperadmin
        ? ''
        : isGuestProfile
          ? '<button type="button" class="small admin-role-toggle" disabled title="Guest profile cannot be made admin">Make admin</button>'
        : `<button type="button" class="small admin-role-toggle ${isAdmin ? 'warning' : ''}" onclick="toggleAdminRole(${user.id}, ${isAdmin ? 'false' : 'true'})">${isAdmin ? 'Remove admin' : 'Make admin'}</button>`
      : '';
    const passwordAttrs = isGuestProfile ? 'disabled title="Guest profile does not use a password"' : '';
    const copyLoginButton = isSuperadmin
      ? ''
      : `<button type="button" class="small copy-login-url-button" onclick='copyEntityLoginUrl("${isGuestProfile ? 'guest' : 'user'}", ${user.id}, ${JSON.stringify(user.name)}, this)'>Copy Login URL</button>`;
    const loginQrButton = isSuperadmin
      ? ''
      : `<button type="button" class="small" onclick='openEntityLoginQr("${isGuestProfile ? 'guest' : 'user'}", ${user.id}, ${JSON.stringify(user.name)}, this)'>QR Code</button>`;
    const deleteAttrs = isGuestProfile
      ? 'disabled title="Guest profile cannot be deleted"'
      : isAdmin ? 'disabled title="Admin accounts cannot be deleted"' : '';
    const deleteButton = isSuperadmin
      ? ''
      : `<button type="button" class="small danger" onclick="deleteUser(${user.id})" ${deleteAttrs}>Delete</button>`;
    const panelButton = !isSuperadmin && !isGuestProfile
      ? `<a class="small user-settings-button user-panel-link" href="/panel?userId=${encodeURIComponent(user.id)}" target="_blank" rel="noopener" aria-label="Open panel for ${safeName}" title="Remote control panel"><span>Panel</span>${PANEL_ICON}</a>`
      : '';
    const audioSettingsButton = !isSuperadmin && !isGuestProfile
      ? `<button type="button" class="small user-settings-button" onclick='openUserAudioSettings(${user.id}, ${JSON.stringify(user.name)})' aria-label="Audio settings for ${safeName}" title="Audio settings">
          <span>Audio</span>
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><path d="M12 15.25A3.25 3.25 0 1 0 12 8.75a3.25 3.25 0 0 0 0 6.5Z" stroke="currentColor" stroke-width="1.8"/><path d="M19.4 13.5a7.8 7.8 0 0 0 .05-3l2-1.55-2-3.45-2.48 1a8.2 8.2 0 0 0-2.57-1.49L14 2.4h-4l-.4 2.61A8.2 8.2 0 0 0 7.03 6.5l-2.48-1-2 3.45 2 1.55a7.8 7.8 0 0 0 .05 3l-2.05 1.55 2 3.45 2.5-1a8.2 8.2 0 0 0 2.55 1.48L10 21.6h4l.4-2.62a8.2 8.2 0 0 0 2.55-1.48l2.5 1 2-3.45-2.05-1.55Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>`
      : '';
    const li = document.createElement('li');
    li.className = 'list-item entity-detail-item';
    li.dataset.entityId = String(user.id);
    li.hidden = true;

    const bridgeControls = !isSuperadmin && !isGuestProfile
      ? `
        <div class="nested-block user-bridge-controls" data-bridge-audio-port="user:${user.id}">
          <form class="bridge-config-form" id="bridge-config-${user.id}" data-bridge-config-user-id="${user.id}">
            <label class="admin-switch bridge-input-switch" for="bridge-enabled-${user.id}">
              <input type="checkbox" id="bridge-enabled-${user.id}" role="switch" ${isBridgeEndpoint ? 'checked' : ''} ${isCommentaryPosition && !isBridgeEndpoint ? 'disabled title="Turn off the commentary position first"' : ''}>
              <span class="admin-switch__track" aria-hidden="true"></span>
              <span>Use this user as bridge endpoint</span>
            </label>
            <div class="bridge-config-options" id="bridge-options-${user.id}" ${isBridgeEndpoint ? '' : 'hidden'}>
              <div class="bridge-scope-row">
                <div class="field-group bridge-instance-field">
                  <label for="bridge-device-${user.id}">Bridge device</label>
                  <select id="bridge-device-${user.id}">
                    ${renderBridgeInstanceOptions(user.bridge_device || '')}
                  </select>
                </div>
              </div>
              <div class="bridge-channel-row">
                <div class="field-group">
                  <label for="bridge-input-device-${user.id}">Input device</label>
                  <select id="bridge-input-device-${user.id}" data-saved-value="${escapeHtml(user.bridge_input_device)}"></select>
                </div>
                <div class="field-group">
                  <label for="bridge-input-pair-${user.id}">Input channel</label>
                  <select id="bridge-input-pair-${user.id}" data-saved-left="${escapeHtml(valueOrEmpty(user.bridge_input_left_channel))}" data-saved-right="${escapeHtml(valueOrEmpty(user.bridge_input_right_channel))}"></select>
                </div>
              </div>
              ${renderAdminBridgeAudio("user", user.id, "input")}
              <div class="bridge-channel-row">
                <div class="field-group">
                  <label for="bridge-output-device-${user.id}">Output device</label>
                  <select id="bridge-output-device-${user.id}" data-saved-value="${escapeHtml(user.bridge_output_device)}"></select>
                </div>
                <div class="field-group">
                  <label for="bridge-output-pair-${user.id}">Output channel</label>
                  <select id="bridge-output-pair-${user.id}" data-saved-left="${escapeHtml(valueOrEmpty(user.bridge_output_left_channel))}" data-saved-right="${escapeHtml(valueOrEmpty(user.bridge_output_right_channel))}"></select>
                </div>
              </div>
              ${renderAdminBridgeAudio("user", user.id, "output")}
              <div class="bridge-trigger-row ${user.bridge_trigger_mode !== 'audio-level' ? 'bridge-trigger-row--simple' : ''}">
                <div class="field-group">
                  <label for="bridge-trigger-mode-${user.id}">Talk trigger</label>
                  <select id="bridge-trigger-mode-${user.id}">
                    <option value="external" ${bridgeTalkTrigger.mode(user.bridge_trigger_mode) === 'external' ? 'selected' : ''}>External API / Companion</option>
                    <option value="audio-level" ${user.bridge_trigger_mode === 'audio-level' ? 'selected' : ''}>Audio level</option>
                    <option value="always-on" ${user.bridge_trigger_mode === 'always-on' ? 'selected' : ''}>Always on</option>
                  </select>
                </div>
                <div class="field-group" ${user.bridge_trigger_mode === 'audio-level' ? '' : 'hidden'}>
                  <label for="bridge-trigger-threshold-${user.id}">Threshold dBFS</label>
                  <input id="bridge-trigger-threshold-${user.id}" type="number" min="-120" max="-10" step="1" value="${escapeHtml(valueOrEmpty(user.bridge_trigger_threshold_db ?? -45))}">
                </div>
                <div class="bridge-trigger-details" id="bridge-trigger-details-${user.id}" ${bridgeTalkTrigger.mode(user.bridge_trigger_mode) === 'external' ? 'hidden' : ''}>
                  <div class="field-group">
                    <span class="bridge-target-label" id="bridge-trigger-hint-${user.id}"><span id="bridge-trigger-target-label-${user.id}">Talk targets</span> <span class="bridge-target-info" aria-hidden="true">ⓘ</span></span>
                    <div class="bridge-talk-targets" role="group" aria-labelledby="bridge-trigger-target-label-${user.id}" id="bridge-trigger-target-${user.id}" data-saved-targets="${escapeHtml(JSON.stringify(bridgeTalkTrigger.targets(user.bridge_trigger_targets, user.bridge_trigger_target_type && user.bridge_trigger_target_id ? { type: user.bridge_trigger_target_type, id: user.bridge_trigger_target_id } : null)))}"></div>
                  </div>
                </div>
              </div>
            </div>
          </form>
          <div class="bridge-audio-footer" ${user.bridge_enabled ? '' : 'hidden'}><span data-port-state role="status">Loading port audio…</span></div>
          <div class="bridge-config-actions"><span id="bridge-auto-save-user-${user.id}" class="auto-save-feedback" role="status" aria-live="polite"></span></div>
        </div>
      `
      : '';
    const targetControls = isSuperadmin
      ? ''
      : `
        <div class="nested-block user-target-controls">
          <strong>Target Buttons</strong>
          <div class="inline-controls">
            <label class="admin-switch" title="Allow this user to change the order of their target buttons">
              <input type="checkbox" role="switch" onchange="saveUserTargetRearrange(${user.id}, this)" ${user.allowTargetRearrange ? 'checked' : ''} ${isGuestProfile ? 'disabled' : ''}>
              <span class="admin-switch__track" aria-hidden="true"></span>
              <span>Allow target rearrange</span>
            </label>
            <label class="admin-switch" title="Allow this user to add or remove targets in their production">
              <input type="checkbox" role="switch" onchange="saveUserTargetAddRemove(${user.id}, this)" ${user.allowTargetAddRemove ? 'checked' : ''} ${isGuestProfile ? 'disabled' : ''}>
              <span class="admin-switch__track" aria-hidden="true"></span>
              <span>Allow target add/remove</span>
            </label>
          </div>
          ${multipleProductionsEnabled ? `
          <div class="field-group">
            <label for="target-production-${user.id}">Production</label>
            <select id="target-production-${user.id}">
              ${productionSummaries.filter(production => user.targetProductionIds?.includes(production.id))
                .map(production => `<option value="${production.id}">${escapeHtml(production.name)}</option>`).join('')
                || '<option value="">No productions assigned</option>'}
            </select>
          </div>
          ` : ''}
          <div class="inline-controls user-target-actions">
            <select id="add-target-type-${user.id}" aria-label="Target type" disabled>
              <option value="user">User</option>
              <option value="conference">Conference</option>
              <option value="feed">Feed</option>
            </select>
            <select id="add-target-id-${user.id}" aria-label="Target to add" disabled></select>
            <button type="button" id="add-target-btn-${user.id}" class="small" onclick="addTarget(${user.id})" disabled>Add target</button>
            <button type="button" id="reset-target-colors-${user.id}" class="small user-target-reset-colors" disabled>Reset colors</button>
          </div>
          <p id="user-targets-status-${user.id}" class="section-note" role="status" hidden></p>
          <ul id="user-targets-${user.id}"></ul>
        </div>
      `;
    const commentaryControls = !isSuperadmin && !isGuestProfile && globalThis.TalktomeAdminCommentary
      ? globalThis.TalktomeAdminCommentary.render(user, { users, conferences, feeds })
      : '';
    const detailControls = targetControls || bridgeControls
      ? `
        <div class="nested" id="user-nested-${user.id}" onclick="event.stopPropagation()">
          ${targetControls}
          ${bridgeControls}
          ${commentaryControls}
        </div>
      `
      : '';

    li.innerHTML = `
      <div class="list-item-header">
        <div class="list-item-title">
          <span>${safeName}</span>
          ${adminBadge}
          ${guestBadge}
          ${bridgeBadge}
          ${commentaryBadge}
        </div>
        <div class="inline-controls" onclick="event.stopPropagation()">
          ${copyLoginButton}
          ${loginQrButton}
          <button type="button" class="small warning" onclick='editUser(${user.id}, ${JSON.stringify(user.name)})'>Rename</button>
          <button type="button" class="small warning" onclick='resetPassword(${user.id}, ${JSON.stringify(user.name)})' ${passwordAttrs}>Reset Password</button>
          ${panelButton}
          ${audioSettingsButton}
          ${adminToggle}
          ${deleteButton}
        </div>
      </div>
      ${detailControls}
    `;

    userList.appendChild(li);
    const productionSelect = document.getElementById(`target-production-${user.id}`);
    if (productionSelect) {
      const storageKey = `${ADMIN_TARGET_PRODUCTION_STORAGE_PREFIX}${adminState.userId}:${user.id}`;
      let preferred = userTargetProductionSelections.get(storageKey);
      try { preferred ??= sessionStorage.getItem(storageKey); } catch {}
      preferred ??= String(selectedProductionId);
      if ([...productionSelect.options].some(option => option.value === preferred)) productionSelect.value = preferred;
      productionSelect.disabled = !productionSelect.value;
      productionSelect.addEventListener('change', () => {
        userTargetProductionSelections.set(storageKey, productionSelect.value);
        try { sessionStorage.setItem(storageKey, productionSelect.value); } catch {}
        loadUserTargets(user.id, users, conferences, feeds).catch(console.error);
      });
    }
  }

  const targetLoads = await Promise.allSettled(visibleUsers.map(async (user) => {
    if (user.is_superadmin) {
      cacheUserTargetAssignments(user.id, []);
      await loadBridgeTriggerTargets(user.id);
      return;
    }
    await loadUserTargets(user.id, users, conferences, feeds);
  }));
  targetLoads.forEach((result, index) => {
    if (result.status !== 'rejected') return;
    const user = visibleUsers[index];
    cacheUserTargetAssignments(user.id, []);
    console.warn(`Failed to load targets for ${user.name}:`, result.reason);
  });
  initializeBridgeEndpointForms();
  initializeCommentaryForms();
  await syncEntityMasterDetail('users', visibleUsers);
  syncStopTransmissionButtons();
}

async function saveFeedVideoPermission(feedId, allowed, control) {
  if (control) control.disabled = true;
  try {
    const response = await authedFetch(`/admin/feeds/${feedId}/feed-video`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ allowFeedVideo: allowed }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || 'Failed to save feed video permission');
    await refreshAdminLists({ feeds: true });
    showMessage('Feed video permission saved', 'success', 'feed');
  } catch (error) {
    if (control?.type === 'checkbox') control.checked = !allowed;
    showMessage(error.message, 'error', 'feed');
  } finally {
    if (control) control.disabled = false;
  }
}

async function renderFeedList(feeds) {
  renderedBridgeCollections.feeds = feeds.map(feed => ({ ...feed }));
  const feedList = document.getElementById('feed-list');
  feedList.innerHTML = '';

  for (const feed of feeds) {
    const safeName = escapeHtml(feed.name);
    const formKey = `feed-${feed.id}`;
    const isBridgeEndpoint = Boolean(feed.bridge_enabled);
    const bridgeBadge = isBridgeEndpoint
      ? '<span class="badge bridge">Bridge</span>'
      : '';
    const li = document.createElement('li');
    li.className = 'list-item entity-detail-item';
    li.dataset.entityId = String(feed.id);
    li.hidden = true;
    li.innerHTML = `
      <div class="list-item-header">
        <div class="list-item-title">
          <span>${safeName}</span>
          ${bridgeBadge}
        </div>
        <div class="inline-controls" onclick="event.stopPropagation()">
          <button type="button" class="small" onclick='openEntityLoginQr("feed", ${feed.id}, ${JSON.stringify(feed.name)}, this)'>QR Code</button>
          <button type="button" class="small warning" onclick='editFeed(${feed.id}, ${JSON.stringify(feed.name)})'>Rename</button>
          <button type="button" class="small warning" onclick='resetFeedPassword(${feed.id}, ${JSON.stringify(feed.name)})'>Reset Password</button>
          <button type="button" class="small danger" onclick="deleteFeed(${feed.id})">Delete</button>
        </div>
      </div>
      <div class="nested" id="feed-nested-${feed.id}" onclick="event.stopPropagation()">
        <div class="nested-block feed-video-permission">
          <label class="admin-switch" title="Allow this feed to transmit video. Audio is unaffected.">
            <input type="checkbox" role="switch" onchange="saveFeedVideoPermission(${feed.id}, this.checked, this)" ${feed.allowFeedVideo ? 'checked' : ''}>
            <span class="admin-switch__track" aria-hidden="true"></span>
            <span>Allow Feed-Video</span>
          </label>
        </div>
        <div class="nested-block feed-bridge-controls" data-bridge-audio-port="feed:${feed.id}">
          <form class="bridge-config-form" id="bridge-config-${formKey}" data-bridge-config-key="${formKey}">
            <label class="admin-switch bridge-input-switch" for="bridge-enabled-${formKey}">
              <input type="checkbox" id="bridge-enabled-${formKey}" role="switch" ${isBridgeEndpoint ? 'checked' : ''}>
              <span class="admin-switch__track" aria-hidden="true"></span>
              <span>Use this feed as bridge input</span>
            </label>
            <div class="bridge-config-options" id="bridge-options-${formKey}" ${isBridgeEndpoint ? '' : 'hidden'}>
              <div class="bridge-scope-row">
                <div class="field-group bridge-instance-field">
                  <label for="bridge-device-${formKey}">Bridge device</label>
                  <select id="bridge-device-${formKey}">
                    ${renderBridgeInstanceOptions(feed.bridge_device || '')}
                  </select>
                </div>
              </div>
              <div class="bridge-channel-row">
                <div class="field-group">
                  <label for="bridge-input-device-${formKey}">Input device</label>
                  <select id="bridge-input-device-${formKey}" data-saved-value="${escapeHtml(feed.bridge_input_device)}"></select>
                </div>
                <div class="field-group">
                  <label for="bridge-input-pair-${formKey}">Input channel</label>
                  <select id="bridge-input-pair-${formKey}" data-saved-left="${escapeHtml(valueOrEmpty(feed.bridge_input_left_channel))}" data-saved-right="${escapeHtml(valueOrEmpty(feed.bridge_input_right_channel))}"></select>
                </div>
              </div>
              ${renderAdminBridgeAudio("feed", feed.id, "input")}
              <div class="field-group">
                <label for="bridge-video-source-${formKey}">Video source (optional)</label>
                <select id="bridge-video-source-${formKey}" data-saved-value="${escapeHtml(feed.bridge_video_source || '')}"></select>
              </div>
            </div>
          </form>
          <div class="bridge-audio-footer" ${feed.bridge_enabled ? '' : 'hidden'}><span data-port-state role="status">Loading port audio…</span></div>
          <div class="bridge-config-actions"><span id="bridge-auto-save-feed-${feed.id}" class="auto-save-feedback" role="status" aria-live="polite"></span></div>
        </div>
      </div>
    `;
    feedList.appendChild(li);
  }
  initializeBridgeEndpointForms();
  await syncEntityMasterDetail('feeds', feeds);
}

async function renderConferenceList(conferences, users) {
  const confList = document.getElementById('conf-list');
  confList.innerHTML = '';

  for (const conf of conferences) {
    const safeName = escapeHtml(conf.name);
    const participantControls = multipleProductionsEnabled
      ? ''
      : `
        <div class="nested" id="conf-controls-${conf.id}" onclick="event.stopPropagation()">
          <strong>Participants</strong>
          <div class="inline-controls">
            <select id="add-conf-user-${conf.id}"></select>
            <button type="button" class="small" id="add-conf-user-btn-${conf.id}" onclick="assignConferenceParticipant(${conf.id})">Add participant</button>
          </div>
          <ul id="conf-users-${conf.id}"></ul>
        </div>
      `;
    const li = document.createElement('li');
    li.className = 'list-item entity-detail-item';
    li.dataset.entityId = String(conf.id);
    li.hidden = true;
    li.innerHTML = `
      <div class="list-item-header">
        <div class="list-item-title">
          <span>${safeName}</span>
        </div>
        <div class="inline-controls" onclick="event.stopPropagation()">
          <button type="button" class="small warning" onclick='editConference(${conf.id}, ${JSON.stringify(conf.name)})'>Rename</button>
          <button type="button" class="small danger" onclick="deleteConference(${conf.id})">Delete</button>
        </div>
      </div>
      ${participantControls}
    `;
    confList.appendChild(li);
  }

  if (!multipleProductionsEnabled) {
    await Promise.all(conferences.map(conf => updateConferenceParticipantOptions(conf.id, users)));
  }
  await syncEntityMasterDetail('conferences', conferences);
}

const webAccessFields = { tlsMode: 'web-access-mode', httpsPort: 'web-access-port', publicUrl: 'web-access-public-url', trustedProxies: 'web-access-trusted-proxies' };

function syncWebAccessProxyFields() {
  const isProxy = document.getElementById('web-access-mode').value === 'proxy';
  document.querySelectorAll('[data-web-access-proxy-field]').forEach(group => {
    group.classList.toggle('is-hidden', !isProxy);
  });
}

document.getElementById('web-access-mode').addEventListener('change', syncWebAccessProxyFields);

async function loadWebAccessSettings() {
  const payload = await fetchJSON('/admin/settings/web-access');
  const overrides = payload.environmentOverrides || [];
  for (const [key, id] of Object.entries(webAccessFields)) {
    const field = document.getElementById(id);
    field.disabled = overrides.includes(key);
    field.value = field.disabled ? payload.active[key] : payload.saved[key];
  }
  syncWebAccessProxyFields();
  document.getElementById('web-access-active').textContent = `${payload.active.tlsMode === 'proxy' ? 'HTTP behind HTTPS reverse proxy' : 'Built-in HTTPS'} · port ${payload.active.httpsPort}`;
  document.getElementById('web-access-restart-hint').textContent = payload.restartRequired
    ? 'Saved. Restart the server to apply the web access settings.'
    : 'Changes require a server restart to take effect.';
  const hint = document.getElementById('web-access-override-hint');
  hint.classList.toggle('is-hidden', overrides.length === 0);
  hint.textContent = `Environment overrides are active for: ${overrides.join(', ')}. These fields are managed by the deployment configuration.`;
}

async function loadMdnsSettings() {
  const payload = await fetchJSON('/admin/settings/mdns');
  const activeHostEl = document.getElementById('mdns-active-host');
  const inputEl = document.getElementById('mdns-host');
  const restartHintEl = document.getElementById('mdns-restart-hint');
  const containerHintEl = document.getElementById('mdns-container-hint');

  const activeHost = payload?.activeMdnsHost || 'off';
  const savedHost = payload?.mdnsHost || 'off';
  const runningInContainer = Boolean(payload?.runningInContainer);

  if (activeHostEl) activeHostEl.textContent = activeHost;
  if (inputEl) inputEl.value = savedHost === 'off' ? 'off' : savedHost;
  if (restartHintEl) {
    restartHintEl.textContent = payload?.restartRequired
      ? 'Saved. Restart the server to apply the new mDNS alias.'
      : 'Current server alias matches the saved setting.';
  }
  if (containerHintEl) {
    containerHintEl.classList.toggle('is-hidden', !runningInContainer);
  }
}

function updateMediaNetworkFormVisibility() {
  const modeEl = document.getElementById('media-network-mode');
  const interfaceGroupEl = document.getElementById('media-interface-group');
  const manualGroupEl = document.getElementById('media-announced-address-group');
  const mode = modeEl?.value || 'auto';

  if (interfaceGroupEl) {
    interfaceGroupEl.classList.toggle('is-hidden', mode !== 'interface');
  }
  if (manualGroupEl) {
    manualGroupEl.classList.toggle('is-hidden', mode !== 'manual');
  }
}

function renderMediaInterfaceOptions(container, interfaces, selectedName) {
  const selected = new Set(String(selectedName || '').split(',').map(name => name.trim()).filter(Boolean));
  const entries = new Map();
  for (const entry of interfaces || []) {
    if (!entry?.name) continue;
    const previous = entries.get(entry.name);
    entries.set(entry.name, previous ? `${previous}, ${entry.address}` : (entry.label || `${entry.name} - ${entry.address}`));
  }
  for (const name of selected) {
    if (!entries.has(name)) entries.set(name, `${name} (saved, unavailable)`);
  }
  container.replaceChildren();
  for (const [name, description] of entries) {
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.setAttribute('role', 'switch');
    checkbox.value = name;
    checkbox.checked = selected.has(name);
    const text = document.createElement('span');
    text.textContent = description;
    const control = document.createElement('span');
    control.className = 'admin-switch';
    const track = document.createElement('span');
    track.className = 'admin-switch__track';
    track.setAttribute('aria-hidden', 'true');
    control.append(checkbox, track);
    label.append(text, control);
    container.append(label);
  }
  if (!entries.size) container.textContent = 'No network adapters available';
}

async function loadMediaNetworkSettings() {
  const payload = await fetchJSON('/admin/settings/media-network');
  const activeAddressEl = document.getElementById('media-network-active-address');
  const modeEl = document.getElementById('media-network-mode');
  const interfaceEl = document.getElementById('media-interface-name');
  const addressEl = document.getElementById('media-announced-address');
  const restartHintEl = document.getElementById('media-network-restart-hint');
  const overrideHintEl = document.getElementById('media-network-override-hint');
  const warningEl = document.getElementById('media-network-warning');

  const activeAddress = payload?.activeAnnouncedAddress || 'Unavailable';
  const activeRtcAddresses = Array.isArray(payload?.activeRtcAddresses)
    ? payload.activeRtcAddresses.filter(Boolean)
    : [activeAddress].filter(Boolean);
  const savedMode = payload?.mediaNetworkMode || 'auto';
  const savedInterfaceName = payload?.mediaInterfaceName || '';
  const savedAddress = payload?.mediaAnnouncedAddress || '';
  const availableInterfaces = Array.isArray(payload?.availableInterfaces) ? payload.availableInterfaces : [];
  if (activeAddressEl) {
    activeAddressEl.textContent = payload?.activeResolutionError || activeRtcAddresses.join(', ') || activeAddress;
  }

  if (modeEl) {
    modeEl.value = savedMode;
  }
  if (interfaceEl) {
    renderMediaInterfaceOptions(interfaceEl, availableInterfaces, savedInterfaceName);
  }
  if (addressEl) {
    addressEl.value = savedAddress;
  }

  updateMediaNetworkFormVisibility();

  if (restartHintEl) {
    if (payload?.environmentOverride) {
      restartHintEl.textContent = 'An environment override is currently active for media routing.';
    } else {
      restartHintEl.textContent = payload?.restartRequired
        ? 'Saved. Restart the server to apply the new media network.'
        : 'Current media network matches the saved setting.';
    }
  }
  if (overrideHintEl) {
    overrideHintEl.classList.toggle('is-hidden', !payload?.environmentOverride);
  }
  if (warningEl) {
    warningEl.textContent = payload?.mediaNetworkWarning || '';
    warningEl.classList.toggle('is-hidden', !payload?.mediaNetworkWarning);
  }

  renderMediaNetworkQr(payload);
}

function formatRtcPortRange(start, end) {
  const startNumber = Number(start);
  const endNumber = Number(end);
  if (!Number.isInteger(startNumber) || !Number.isInteger(endNumber)) {
    return 'Unavailable';
  }
  return `${startNumber}-${endNumber}`;
}

const rtcPortsForm = document.getElementById('rtc-ports-form');
const rtcSharedPortEnabled = document.getElementById('rtc-shared-port-enabled');
const rtcPortTooltip = document.getElementById('rtc-port-tooltip');
const rtcPortMode = rtcPortTooltip?.parentElement;

function syncRtcPortFields() {
  const shared = rtcSharedPortEnabled.checked;
  const sharedField = document.getElementById('rtc-shared-port-field');
  sharedField.hidden = !shared;
  sharedField.querySelector('input').disabled = !shared;
  document.getElementById('rtc-port-start-label').textContent = shared ? 'Plain RTP start port' : 'Range start port';
  document.getElementById('rtc-port-count-label').textContent = shared ? 'Plain RTP port count' : 'Number of ports';
}

rtcSharedPortEnabled?.addEventListener('change', syncRtcPortFields);
for (const event of ['pointerenter', 'focusin']) {
  rtcPortMode?.addEventListener(event, () => rtcPortMode.removeAttribute('data-tip-dismissed'));
}
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && rtcPortTooltip && getComputedStyle(rtcPortTooltip).visibility === 'visible') {
    rtcPortMode.setAttribute('data-tip-dismissed', '');
  }
});

async function loadRtcPortSettings() {
  const payload = await fetchJSON('/admin/settings/rtc-ports');
  const activeWebRtcEl = document.getElementById('rtc-ports-active-webrtc');
  const activeRangeEl = document.getElementById('rtc-ports-active-range');
  const sharedPortInput = document.getElementById('rtc-shared-port');
  const startInput = document.getElementById('rtc-port-start');
  const countInput = document.getElementById('rtc-port-count');
  const restartHintEl = document.getElementById('rtc-ports-restart-hint');
  const overrideHintEl = document.getElementById('rtc-ports-override-hint');

  const activeRange = formatRtcPortRange(payload?.activeRtcPortStart, payload?.activeRtcPortEnd);
  if (activeWebRtcEl) {
    activeWebRtcEl.textContent = payload?.activeWebRtcSharedPort
      ? `${payload.activeWebRtcSharedPort} (UDP/TCP, shared)`
      : `${activeRange} (per transport)`;
  }
  if (activeRangeEl) {
    activeRangeEl.textContent = activeRange;
  }
  if (sharedPortInput) {
    sharedPortInput.value = payload?.webRtcSharedPort ?? sharedPortInput.defaultValue;
    rtcSharedPortEnabled.checked = payload?.webRtcSharedPort != null;
    syncRtcPortFields();
  }
  if (startInput) {
    startInput.value = payload?.rtcPortStart ?? '';
  }
  if (countInput) {
    countInput.value = payload?.rtcPortCount ?? '';
  }
  if (restartHintEl) {
    restartHintEl.textContent = payload?.restartRequired
      ? 'Saved. Restart the server to apply the RTC port changes.'
      : 'Changes require a server restart to take effect.';
  }
  if (overrideHintEl) {
    overrideHintEl.classList.toggle('is-hidden', !payload?.environmentOverride);
  }
}

async function loadGuestLoginSettings() {
  const payload = await fetchJSON('/admin/settings/guest-login');
  const enabled = payload?.enabled === true;
  guestLoginEnabled = enabled;
  if (guestLoginEnabledInput) {
    guestLoginEnabledInput.checked = enabled;
  }
  if (guestLoginStatus) {
    guestLoginStatus.textContent = enabled ? 'Enabled' : 'Disabled';
  }
  if (guestLoginProfile) {
    const profileName = payload?.profileName || 'Guest';
    guestLoginProfile.textContent = profileName;
  }
  return payload;
}

async function loadDefaultClientSettings() {
  const payload = await fetchJSON('/admin/settings/default-client');
  const settings = payload?.settings || {};
  window.targetEditor.setTargetColors(settings.targetAppearance?.colors);
  const keepTargetBackground = document.getElementById('default-client-keep-target-background');
  if (keepTargetBackground) keepTargetBackground.checked = settings.targetAppearance?.keepBackgroundWhileTalking === true;
  if (defaultClientAudioProfile) defaultClientAudioProfile.value = settings.audioProfile || 'ultra-low';
  if (defaultClientDimAmount) defaultClientDimAmount.value = String(settings.dimAmountDb ?? -15);
  if (defaultClientDimSelf) defaultClientDimSelf.checked = settings.dimFeedsWhileSpeaking === true;
  if (defaultClientDimIncoming) defaultClientDimIncoming.checked = settings.dimWhenAddressed === true;
  if (defaultClientAudioProcessing) defaultClientAudioProcessing.checked = settings.audioAutoProcessing === true;
  if (defaultClientConnectionSounds) defaultClientConnectionSounds.checked = settings.playConnectionSounds !== false;
  if (defaultClientIncomingLevels) defaultClientIncomingLevels.checked = settings.showIncomingLevels === true;
  if (defaultClientLeftHand) defaultClientLeftHand.checked = settings.leftHandMode === true;
  if (defaultClientBigMainButton) defaultClientBigMainButton.checked = settings.bigMainButton === true;
  if (defaultClientLockMultiple) defaultClientLockMultiple.checked = settings.lockMultipleTargets === true;
  const tapToLock = document.getElementById('default-client-tap-to-lock');
  if (tapToLock) tapToLock.checked = settings.tapToLock !== false;
  if (defaultClientAllowTargetRearrange) defaultClientAllowTargetRearrange.checked = settings.allowTargetRearrange !== false;
  if (defaultClientAllowTargetAddRemove) defaultClientAllowTargetAddRemove.checked = settings.allowTargetAddRemove === true;
  if (defaultClientAllowFeedVideo) defaultClientAllowFeedVideo.checked = settings.allowFeedVideo === true;
  defaultClientSettingsForm?.dispatchEvent(new Event('defaults-loaded'));
  return payload;
}

function renderAutomaticBackupSettings(settings = {}) {
  savedAutomaticBackupSettings = settings;
  if (automaticBackupEnabled) automaticBackupEnabled.checked = settings.enabled === true;
  if (automaticBackupInterval) automaticBackupInterval.value = String(settings.intervalDays ?? 7);
  const directory = document.getElementById('config-auto-backup-directory');
  const last = document.getElementById('config-auto-backup-last');
  const next = document.getElementById('config-auto-backup-next');
  const error = document.getElementById('config-auto-backup-error');
  const formatTime = (value) => {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? date.toLocaleString() : 'Unavailable';
  };
  if (directory) directory.textContent = settings.directory || 'Unavailable';
  if (last) last.textContent = settings.lastBackupAt ? formatTime(settings.lastBackupAt) : 'Never';
  if (next) {
    next.textContent = !settings.enabled
      ? 'Disabled'
      : settings.nextBackupAt ? formatTime(settings.nextBackupAt) : 'Pending';
    next.dataset.savedValue = next.textContent;
  }
  if (error) {
    error.textContent = settings.lastError ? `Last error: ${settings.lastError}` : '';
    error.classList.toggle('is-hidden', !settings.lastError);
  }
  syncAutomaticBackupVisibility();
}

function syncAutomaticBackupVisibility() {
  if (!automaticBackupForm) return;
  const enabled = automaticBackupEnabled?.checked === true;
  automaticBackupForm.classList.toggle('is-collapsed', !enabled);
  const next = document.getElementById('config-auto-backup-next');
  if (next && savedAutomaticBackupSettings) {
    const changed = enabled !== Boolean(savedAutomaticBackupSettings.enabled)
      || Number(automaticBackupInterval?.value || 7) !== Number(savedAutomaticBackupSettings.intervalDays ?? 7);
    next.textContent = enabled && changed ? 'Updating…' : next.dataset.savedValue || 'Disabled';
  }
  const details = document.getElementById('config-auto-backup-details');
  if (details) details.hidden = !enabled;
  const intervalField = document.getElementById('config-auto-backup-interval-field');
  const status = document.getElementById('config-auto-backup-status');
  const error = document.getElementById('config-auto-backup-error');
  if (intervalField) intervalField.hidden = !enabled;
  if (status) status.hidden = !enabled;
  if (error) error.hidden = !enabled;
  automaticBackupForm.querySelectorAll('.config-auto-backup-time').forEach((item) => {
    item.hidden = !enabled;
  });
}

async function loadAutomaticBackupSettings() {
  const settings = await fetchJSON('/admin/settings/automatic-backup');
  renderAutomaticBackupSettings(settings);
  return settings;
}

function clearApiKeyField() {
  currentApiKey = '';
  if (!apiKeyValueInput) return;
  apiKeyValueInput.value = '';
  apiKeyValueInput.type = 'password';
  apiKeyValueInput.placeholder = 'Loading…';
  const toggle = document.querySelector('[data-password-toggle="api-key-value"]');
  if (toggle) {
    toggle.setAttribute('aria-label', 'Show API key');
    toggle.setAttribute('aria-pressed', 'false');
    toggle.title = 'Show API key';
  }
}

async function loadApiKeyField() {
  if (!apiKeyValueInput) return '';
  try {
    const res = await authedFetch('/admin/api-key');
    const payload = await res.json().catch(() => ({}));
    if (!res.ok || !payload.apiKey) {
      throw new Error(payload.error || 'Failed to load API key');
    }
    currentApiKey = payload.apiKey;
    apiKeyValueInput.value = currentApiKey;
    apiKeyValueInput.placeholder = '';
    return currentApiKey;
  } catch (err) {
    currentApiKey = '';
    apiKeyValueInput.value = '';
    apiKeyValueInput.placeholder = 'API key unavailable';
    console.error('Failed to load API key:', err);
    return '';
  }
}

async function updateUserConferenceOptions(userId, allConfs, previousIndex) {
  const select = document.getElementById(`add-user-conf-${userId}`);
  if (!select) return;
  const button = select.parentElement?.querySelector('button');
  let assigned = [];
  try {
    assigned = await fetchJSON(`/users/${userId}/conferences`);
  } catch (err) {
    console.error('Failed to load user conferences for select', err);
  }

  const assignedIds = new Set(assigned.map(c => String(c.id)));
  const conferences = Array.isArray(allConfs) ? allConfs : [];
  const available = conferences.filter(c => !assignedIds.has(String(c.id)));

  if (!available.length) {
    select.disabled = true;
    select.innerHTML = '<option value="" disabled selected>No conferences available</option>';
    if (button) button.disabled = true;
    return;
  }

  select.disabled = false;
  select.innerHTML = available
    .map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`)
    .join('');
  if (button) button.disabled = false;
  selectNextByIndex(select, previousIndex);
}

async function updateConferenceParticipantOptions(confId, allUsers, previousIndex) {
  const select = document.getElementById(`add-conf-user-${confId}`);
  if (!select) return;
  const button = document.getElementById(`add-conf-user-btn-${confId}`) || select.parentElement?.querySelector('button');

  let assignedUsers = [];
  try {
    assignedUsers = await fetchJSON(`/conferences/${confId}/users`);
    cacheConferenceMemberships(confId, assignedUsers);
  } catch (err) {
    console.error('Failed to load conference participants for select', err);
  }

  const assignedIds = new Set(assignedUsers.map(u => String(u.id)));
  const users = Array.isArray(allUsers) ? allUsers : [];
  const available = users.filter(u => (
    !u.is_superadmin
    && !assignedIds.has(String(u.id))
  ));

  if (!available.length) {
    select.disabled = true;
    select.innerHTML = '<option value="" disabled selected>No users available</option>';
    if (button) button.disabled = true;
    return;
  }

  select.disabled = false;
  select.innerHTML = available
    .map(u => `<option value="${u.id}">${escapeHtml(u.name)}</option>`)
    .join('');
  if (button) button.disabled = false;
  selectNextByIndex(select, previousIndex);
}

function createAssignmentChip(label, onRemove, { icon = false } = {}) {
  const chip = document.createElement('li');
  chip.className = 'list-chip';
  const name = document.createElement('span');
  name.className = 'chip-label';
  name.textContent = String(label ?? '');
  const remove = icon
    ? window.targetEditor.createRemoveButton(label, onRemove, 'small danger icon-button target-remove-button')
    : document.createElement('button');
  if (!icon) {
    remove.type = 'button';
    remove.className = 'small danger';
    remove.textContent = 'Remove';
    remove.addEventListener('click', onRemove);
  }
  chip.append(name, remove);
  return chip;
}

async function renderUserConferenceList(userId) {
  const confUl = document.getElementById(`user-confs-${userId}`);
  if (!confUl) return;

  const confs = await fetchJSON(`/users/${userId}/conferences`);
  confUl.replaceChildren(...confs.map(c => (
    createAssignmentChip(c.name, () => confirmUnassign(userId, c.id))
  )));
}

async function renderConferenceParticipantList(confId) {
  const usersUl = document.getElementById(`conf-users-${confId}`);
  if (!usersUl) return;

  const users = await fetchJSON(`/conferences/${confId}/users`);
  cacheConferenceMemberships(confId, users);
  usersUl.replaceChildren(...users.map(u => (
    createAssignmentChip(u.name, () => confirmUnassign(u.id, confId))
  )));
}

function adminUserTargetPath(userId, productionId) {
  return productionId ? `/admin/productions/${productionId}/users/${userId}/targets` : `/users/${userId}/targets`;
}

async function loadUserTargets(userId, allUsers, allConfs, allFeeds = []) {
  const ul = document.getElementById(`user-targets-${userId}`);
  if (!ul) return;
  const productionSelect = document.getElementById(`target-production-${userId}`);
  const productionId = productionSelect?.value;
  const path = adminUserTargetPath(userId, productionId);
  const selType = document.getElementById(`add-target-type-${userId}`);
  const selId = document.getElementById(`add-target-id-${userId}`);
  const addBtn = document.getElementById(`add-target-btn-${userId}`);
  const resetColors = document.getElementById(`reset-target-colors-${userId}`);
  const status = document.getElementById(`user-targets-status-${userId}`);
  const load = Symbol();
  ul.targetLoad = load;
  selType.disabled = selId.disabled = addBtn.disabled = true;
  if (resetColors) resetColors.disabled = true;
  if (ul.dataset.productionId !== (productionId || '')) ul.replaceChildren();
  ul.dataset.productionId = productionId || '';
  updateBridgeTriggerTargetOptions(userId, [
    ...allUsers.filter(user => !user.is_superadmin && !user.is_guest_profile && Number(user.id) !== Number(userId))
      .map(user => ({ type: 'user', id: user.id, name: user.name })),
    ...allConfs.map(conference => ({ type: 'conference', id: conference.id, name: conference.name })),
  ]);
  if (productionSelect && !productionId) return;

  status.hidden = false;
  status.textContent = 'Loading targets…';
  let targets, available;
  try {
    const payload = await fetchJSON(path);
    if (!ul.isConnected || ul.targetLoad !== load) return;
    targets = productionId ? payload.targets : payload;
    available = productionId ? payload.available : [
      ...allUsers.filter(user => !user.is_superadmin && !user.is_guest_profile && Number(user.id) !== Number(userId))
        .map(user => ({ targetType: 'user', targetId: user.id, name: user.name })),
      ...allConfs.map(conference => ({ targetType: 'conference', targetId: conference.id, name: conference.name })),
      ...allFeeds.map(feed => ({ targetType: 'feed', targetId: feed.id, name: feed.name })),
    ];
  } catch (error) {
    if (ul.isConnected && ul.targetLoad === load) status.textContent = error.message || 'Could not load targets';
    throw error;
  }

  if (!productionId) cacheUserTargetAssignments(userId, targets);
  const used = new Set(targets.map(target => targetAssignmentKey(target.targetType, target.targetId)));
  const colorProductionId = productionId || productionSummaries.find(production => production.isPrimary)?.id;
  let resetting = false;
  const syncResetButton = () => {
    if (resetColors && ul.targetLoad === load) {
      resetColors.disabled = resetting || !colorProductionId || !targets.some(target => target.color);
    }
  };
  if (resetColors) {
    resetColors.onclick = async () => {
      resetting = true;
      syncResetButton();
      try {
        const response = await productionRequest(`/admin/productions/${colorProductionId}/users/${userId}/targets/colors`, {
          method: 'DELETE',
        });
        if (response.status !== 204) throw new Error('Server did not confirm the target color reset');
        if (Number(selectedProductionPayload?.production.id) === Number(colorProductionId)) {
          selectedProductionPayload.targets[String(userId)]?.forEach(target => { delete target.color; });
          renderProductionOrder(selectedProductionPayload, productionOrderUser?.value);
        }
        if (ul.isConnected && ul.targetLoad === load) await loadUserTargets(userId, allUsers, allConfs, allFeeds);
        showMessage('Target colors reset', 'success', 'user');
      } catch (error) {
        showMessage(error.message || 'Could not reset target colors', 'error', 'user');
      } finally {
        resetting = false;
        syncResetButton();
      }
    };
    syncResetButton();
  }
  status.hidden = targets.length > 0;
  status.textContent = targets.length ? '' : 'No target buttons assigned.';
  ul.replaceChildren(...targets.map(t => {
    const targetType = String(t.targetType ?? '');
    const targetId = String(t.targetId ?? '');
    const chip = createAssignmentChip(t.name, () => removeTarget(userId, targetType, targetId, productionId), { icon: true });
    chip.classList.add('draggable-target');
    chip.draggable = true;
    chip.dataset.type = targetType;
    chip.dataset.id = targetId;
    const handle = document.createElement('span');
    handle.className = 'drag-handle';
    handle.title = 'Drag to reorder';
    handle.textContent = '☰';
    chip.prepend(handle);
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = targetType;
    chip.insertBefore(badge, chip.lastElementChild);
    if (targetType === 'conference' && t.canTalk === false) {
      const listenOnly = document.createElement('span');
      listenOnly.className = 'badge';
      listenOnly.textContent = 'Listen only';
      chip.insertBefore(listenOnly, chip.lastElementChild);
    }
    if (colorProductionId) {
      const colorButton = createAdminTargetColorButton(colorProductionId, userId, t, {
        preview: chip,
        onSaved(color) {
          t.color = color;
          syncResetButton();
        },
      });
      chip.insertBefore(colorButton, chip.lastElementChild);
    }
    return chip;
  }));
  initTargetOrdering(userId, ul);

  selType.disabled = false;
  const refreshTargetSelectors = () => {
    const options = available.filter(item => (
      item.targetType === selType.value && !used.has(targetAssignmentKey(item.targetType, item.targetId))
    )).map(item => `<option value="${item.targetId}">${escapeHtml(item.name)}</option>`);
    if (options.length === 0) {
      selId.disabled = true;
      selId.innerHTML = '<option value="" disabled selected>No entries available</option>';
    } else {
      selId.disabled = false;
      selId.innerHTML = options.join('');
    }

    if (addBtn) addBtn.disabled = selId.disabled;
  };

  refreshTargetSelectors();
  selType.onchange = refreshTargetSelectors;
}

function initTargetOrdering(userId, ul) {
  const items = [...ul.querySelectorAll('.draggable-target')];
  items.forEach(item => {
    item.addEventListener('dragstart', () => {
      item.classList.add('dragging');
      showTargetDropIndicator(ul, item);
    });
    item.addEventListener('dragend', () => {
      item.classList.remove('dragging');
      clearTargetDropIndicator(ul);
      saveTargetOrder(userId, ul);
    });
  });

  const onDragOver = e => {
    e.preventDefault();
    const dragging = ul.querySelector('.dragging');
    if (!dragging) return;
    const afterElement = getDragAfterElement(ul, e.clientY);
    if (!afterElement) {
      ul.appendChild(dragging);
    } else if (afterElement !== dragging) {
      ul.insertBefore(dragging, afterElement);
    }
    showTargetDropIndicator(ul, dragging);
  };

  if (ul._dragOverHandler) ul.removeEventListener('dragover', ul._dragOverHandler);
  ul._dragOverHandler = onDragOver;
  ul.addEventListener('dragover', onDragOver);
  ul.addEventListener('drop', e => {
    e.preventDefault();
    clearTargetDropIndicator(ul);
  });
  initTouchTargetOrdering(ul, () => saveTargetOrder(userId, ul));
}

function showTargetDropIndicator(list, item) {
  list.classList.add('is-target-reordering');
  const listBox = list.getBoundingClientRect();
  const itemBox = item.getBoundingClientRect();
  const top = itemBox.top - listBox.top + list.scrollTop - list.clientTop;
  list.style.setProperty('--target-drop-y', `${top}px`);
}

function clearTargetDropIndicator(list) {
  list.classList.remove('is-target-reordering');
  list.style.removeProperty('--target-drop-y');
}

function getDragAfterElement(container, y) {
  const elements = [...container.querySelectorAll('.draggable-target:not(.dragging)')];
  return elements.reduce((closest, child) => {
    const box = child.getBoundingClientRect();
    const offset = y - box.top - box.height / 2;
    if (offset < 0 && offset > closest.offset) {
      return { offset, element: child };
    }
    return closest;
  }, { offset: Number.NEGATIVE_INFINITY, element: null }).element;
}

function initTouchTargetOrdering(list, onCommit) {
  list._touchReorderCommit = onCommit;
  if (list._touchReorderReady) return;

  let session = null;
  const finish = (event, cancelled = false) => {
    if (!session || event.pointerId !== session.pointerId) return;
    const { handle, item, moved, originalNextSibling } = session;
    session = null;
    item.classList.remove('dragging');
    list.classList.remove('is-touch-reordering');
    clearTargetDropIndicator(list);
    try {
      handle.releasePointerCapture(event.pointerId);
    } catch {}

    if (cancelled) {
      list.insertBefore(item, originalNextSibling);
      return;
    }
    if (moved) list._touchReorderCommit?.();
  };

  list.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' || !event.isPrimary) return;
    const handle = event.target.closest('.drag-handle');
    const item = handle?.closest('.draggable-target');
    if (!handle || !item || !list.contains(item)) return;

    event.preventDefault();
    session = {
      pointerId: event.pointerId,
      handle,
      item,
      moved: false,
      originalNextSibling: item.nextSibling,
    };
    item.classList.add('dragging');
    list.classList.add('is-touch-reordering');
    showTargetDropIndicator(list, item);
    try {
      handle.setPointerCapture(event.pointerId);
    } catch {}
  });

  list.addEventListener('pointermove', (event) => {
    if (!session || event.pointerId !== session.pointerId) return;
    event.preventDefault();
    const afterElement = getDragAfterElement(list, event.clientY);
    const previousNextSibling = session.item.nextSibling;
    if (!afterElement) list.appendChild(session.item);
    else if (afterElement !== session.item) list.insertBefore(session.item, afterElement);
    if (session.item.nextSibling !== previousNextSibling) session.moved = true;
    showTargetDropIndicator(list, session.item);

    const edge = 56;
    if (event.clientY < edge) window.scrollBy(0, -12);
    else if (event.clientY > window.innerHeight - edge) window.scrollBy(0, 12);
  }, { passive: false });

  list.addEventListener('pointerup', (event) => finish(event));
  list.addEventListener('pointercancel', (event) => finish(event, true));
  list._touchReorderReady = true;
}

async function saveTargetOrder(userId, ul) {
  const items = Array.from(ul.children).map(li => ({
    targetType: li.dataset.type,
    targetId: li.dataset.id,
  }));

  try {
    const res = await authedFetch(`${adminUserTargetPath(userId, ul.dataset.productionId)}/order`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    });
    if (!res.ok) {
      showMessage('❌ Failed to save order', 'error', 'user');
    } else {
      showMessage('✅ Order updated', 'success', 'user');
    }
  } catch (err) {
    console.error('Failed to save order', err);
    showMessage('❌ Failed to save order', 'error', 'user');
  }
}

// Called by the “➕” button
window.addTarget = async function(userId) {
  const typeSelect = document.getElementById(`add-target-type-${userId}`);
  const idSelect = document.getElementById(`add-target-id-${userId}`);
  const type = typeSelect?.value;
  const id = idSelect?.value;
  const prevIdIndex = idSelect?.selectedIndex ?? -1;
  const productionId = document.getElementById(`target-production-${userId}`)?.value;
  try {
    const res = await authedFetch(adminUserTargetPath(userId, productionId), {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ targetType: type, targetId: id })
    });
    if (!res.ok) {
      showMessage('❌ Failed to add target', 'error', 'user');
    } else {
      if (!productionId) {
        setCachedTargetAssignment(userId, type, id, true);
        if (type === 'conference') scheduleConferenceMembershipEditorRefresh(id, userId);
      } else if (Number(productionId) === selectedProductionId) {
        await loadProductionDetail(productionId);
      }
      // Refresh only that user’s target list
      const users = await fetchJSON('/users');
      const confs = await fetchJSON('/conferences');
      const feeds = await fetchJSON('/feeds');
      await loadUserTargets(userId, users, confs, feeds);
      const nextTypeSelect = document.getElementById(`add-target-type-${userId}`);
      const nextIdSelect = document.getElementById(`add-target-id-${userId}`);
      if (document.getElementById(`target-production-${userId}`)?.value !== productionId) return;
      if (nextTypeSelect && type) {
        nextTypeSelect.value = type;
        nextTypeSelect.dispatchEvent(new Event('change'));
      }
      if (nextIdSelect) {
        selectNextByIndex(nextIdSelect, prevIdIndex);
      }
    }
  } catch (err) {
    showMessage('❌ Failed to add target', 'error', 'user');
    console.error(err);
  }
};

// Called by each 🗑️ in the target list
window.removeTarget = async function(userId, type, tid, productionId) {
  try {
    const res = await authedFetch(
      `${adminUserTargetPath(userId, productionId)}/${type}/${tid}`, { method: 'DELETE' }
    );
    if (!res.ok) {
      showMessage('❌ Failed to remove target', 'error', 'user');
    } else {
      if (!productionId) {
        setCachedTargetAssignment(userId, type, tid, false);
        if (type === 'conference') scheduleConferenceMembershipEditorRefresh(tid, userId);
      } else if (Number(productionId) === selectedProductionId) {
        await loadProductionDetail(productionId);
      }
      const users = await fetchJSON('/users');
      const confs = await fetchJSON('/conferences');
      const feeds = await fetchJSON('/feeds');
      await loadUserTargets(userId, users, confs, feeds);
    }
  } catch (err) {
    showMessage('❌ Failed to remove target', 'error', 'user');
    console.error(err);
  }
};


window.editFeed = async function(feedId, currentName) {
  const newName = await adminPrompt('Enter a new name for this feed.', currentName, {
    title: 'Rename feed',
    label: 'Feed name',
    confirmLabel: 'Save',
  });
  if (!newName || newName === currentName) return;

  try {
    const res = await authedFetch(`/feeds/${feedId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName })
    });

    if (res.status === 409) {
      showMessage('⚠️ Feed name already exists!', 'warning', 'feed');
    } else if (res.ok) {
      showMessage('✅ Feed updated', 'success', 'feed');
      await refreshAdminLists({ users: true, feeds: true });
    } else {
      showMessage('❌ Failed to update feed', 'error', 'feed');
    }
  } catch (err) {
    console.error('Error updating feed:', err);
    showMessage('❌ Error updating feed: ' + err.message, 'error', 'feed');
  }
};

window.resetFeedPassword = async function(feedId, feedName) {
  const label = feedName ?? 'this feed';
  const newPassword = await adminPrompt(`Enter a new password for ${label}.`, '', {
    title: 'Reset feed password',
    label: 'New password',
    inputType: 'password',
    confirmLabel: 'Reset password',
    minLength: 4,
    validationMessage: 'Password must be at least 4 characters.',
  });
  if (!newPassword) return;

  try {
    const res = await authedFetch(`/feeds/${feedId}/password`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: newPassword })
    });

    if (res.ok) {
      showMessage(`✅ Password updated for ${label}`, 'success', 'feed');
    } else {
      const payload = await res.json().catch(() => ({}));
      showMessage(payload.error ? `❌ ${payload.error}` : '❌ Failed to reset password', 'error', 'feed');
    }
  } catch (err) {
    console.error('Error resetting feed password:', err);
    showMessage('❌ Error resetting password: ' + err.message, 'error', 'feed');
  }
};

window.deleteFeed = async function(feedId) {
  if (!await adminConfirm('Are you sure you want to delete this feed?', {
    title: 'Delete feed',
    confirmLabel: 'Delete',
    danger: true,
  })) return;
  try {
    const res = await authedFetch(`/feeds/${feedId}`, { method: 'DELETE' });
    if (res.ok) {
      showMessage('✅ Feed deleted', 'success', 'feed');
      await refreshAdminLists({ users: true, feeds: true });
    } else {
      showMessage('❌ Failed to delete feed', 'error', 'feed');
    }
  } catch (err) {
    console.error('Error deleting feed:', err);
    showMessage('❌ Error deleting feed: ' + err.message, 'error', 'feed');
  }
};


window.editUser = async function (userId, currentName) {
  const newName = await adminPrompt('Enter a new name for this user.', currentName, {
    title: 'Rename user',
    label: 'Username',
    confirmLabel: 'Save',
  });
  if (!newName || newName === currentName) return;

  try {
    const res = await authedFetch(`/users/${userId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName })
    });

    if (res.ok) {
      showMessage('✅ User updated', 'success', 'user');
      await refreshAdminLists({ users: true, conferences: true });
    } else {
      showMessage('❌ Failed to update user', 'error', 'user');
    }
  } catch (err) {
    showMessage('❌ Failed to update user', 'error', 'user');
    console.error(err);
  }
};

window.stopUserTransmission = async function (userId, button) {
  const userName = latestAdminStatus?.users?.find((user) => Number(user.id) === Number(userId))?.name || 'User';
  if (button) {
    button.dataset.requestPending = 'true';
    button.disabled = true;
  }

  try {
    const res = await authedFetch(`/admin/users/${userId}/stop-transmission`, { method: 'POST' });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(payload.error || 'Failed to stop transmission');
    }

    const statusUser = latestAdminStatus?.users?.find((user) => Number(user.id) === Number(userId));
    if (statusUser) statusUser.talking = false;

    showMessage(
      payload.stopped
        ? `✅ Transmission stopped for ${userName}`
        : `ℹ️ ${userName} was no longer transmitting`,
      payload.stopped ? 'success' : 'warning',
      'status'
    );
  } catch (err) {
    console.error('Error stopping user transmission:', err);
    showMessage(`❌ ${err.message}`, 'error', 'status');
  } finally {
    if (button) delete button.dataset.requestPending;
    syncStopTransmissionButtons();
    if (latestAdminStatus) renderAdminStatus(latestAdminStatus);
  }
};

window.toggleUserConfs = async function (userId, toggleBtn) {
  const targetDiv = document.getElementById(`user-nested-${userId}`);
  const button    = toggleBtn || document.getElementById(`user-toggle-${userId}`);
  const willOpen  = !targetDiv.classList.contains('is-open');

  if (willOpen) {
    try {
      await renderUserConferenceList(userId);
      targetDiv.classList.add('is-open');
    } catch (err) {
      showMessage('❌ Failed to load conferences', 'error', 'user');
      console.error(err);
      return;
    }
  } else {
    targetDiv.classList.remove('is-open');
  }

  if (button) {
    button.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  }
};


// === Rename conferences ===
window.editConference = async function(confId, currentName) {
  const newName = await adminPrompt('Enter a new name for this conference.', currentName, {
    title: 'Rename conference',
    label: 'Conference name',
    confirmLabel: 'Save',
  });
  if (!newName || newName === currentName) return;

  try {
    const res = await authedFetch(`/conferences/${confId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName })
    });

    if (res.status === 409) {
      showMessage('⚠️ Conference name already exists!', 'warning', 'conf');
    } else if (res.ok) {
      showMessage('✅ Conference updated', 'success', 'conf');
      await refreshAdminLists({ users: true, conferences: true });
    } else {
      showMessage('❌ Failed to update conference', 'error', 'conf');
    }
  } catch (err) {
    console.error('Error updating conference:', err);
    showMessage('❌ Error updating conference: ' + err.message, 'error', 'conf');
  }
};


window.toggleConfUsers = async function (confId, toggleBtn) {
  const nested   = document.getElementById(`conf-controls-${confId}`);
  const button   = toggleBtn || document.getElementById(`conf-toggle-${confId}`);
  const willOpen = !nested.classList.contains('is-open');

  if (willOpen) {
    try {
      await renderConferenceParticipantList(confId);
      nested.classList.add('is-open');
    } catch (err) {
      showMessage('❌ Failed to load participants', 'error', 'conf');
      console.error(err);
      return;
    }
  } else {
    nested.classList.remove('is-open');
  }

  if (button) {
    button.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  }
};



window.confirmUnassign = async function (userId, confId) {
  if (await adminConfirm('Are you sure you want to remove this user from the conference?', {
    title: 'Remove conference member',
    confirmLabel: 'Remove',
    danger: true,
  })) {
    await unassignUser(userId, confId);
  }
};

window.unassignUser = async function (userId, confId) {
  try {
    const res = await authedFetch(`/conferences/${confId}/users/${userId}`, {
      method: 'DELETE'
    });
    if (res.ok) {
      showMessage('✅ User removed from conference', 'success', 'user');
      scheduleUserTargetEditorRefresh(userId);
      const [users, confs] = await Promise.all([
        fetchJSON('/users'),
        fetchJSON('/conferences'),
      ]);
      await Promise.all([
        updateUserConferenceOptions(userId, confs),
        updateConferenceParticipantOptions(confId, users),
        document.getElementById(`user-nested-${userId}`)?.classList.contains('is-open')
          ? renderUserConferenceList(userId)
          : Promise.resolve(),
        document.getElementById(`conf-controls-${confId}`)?.classList.contains('is-open')
          ? renderConferenceParticipantList(confId)
          : Promise.resolve(),
      ]);
      await loadProductions({ selectId: selectedProductionId });
    } else if (res.status === 404) {
      showMessage('⚠️ Relationship not found', 'warning', 'user');
    } else {
      showMessage('❌ Failed to remove user', 'error', 'user');
    }
  } catch (err) {
    showMessage('❌ Unexpected error: ' + err.message, 'error', 'user');
    console.error(err);
  }
};
window.deleteUser = async function (userId) {
  if (!await adminConfirm('Are you sure you want to delete this user?', {
    title: 'Delete user',
    confirmLabel: 'Delete',
    danger: true,
  })) return;
  try {
    const res = await authedFetch(`/users/${userId}`, {
      method: 'DELETE'
    });
    if (res.ok) {
      showMessage('✅ User deleted', 'success', 'user');
      await refreshAdminLists({ users: true, conferences: true });
    } else {
      const payload = await res.json().catch(() => ({}));
      showMessage(payload.error ? `❌ ${payload.error}` : '❌ Failed to delete user', 'error', 'user');
    }
  } catch (err) {
    showMessage('❌ Error deleting user: ' + err.message, 'error', 'user');
    console.error(err);
  }
};

window.toggleFeedBridge = function(feedId, toggleBtn) {
  const nested = document.getElementById(`feed-nested-${feedId}`);
  const button = toggleBtn || document.getElementById(`feed-toggle-${feedId}`);
  if (!nested) return;

  const willOpen = !nested.classList.contains('is-open');
  nested.classList.toggle('is-open', willOpen);
  if (button) {
    button.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  }
};

window.toggleAdminRole = async function (userId, shouldMakeAdmin) {
  const label = shouldMakeAdmin ? 'grant admin rights' : 'remove admin rights';
  if (!await adminConfirm(`Are you sure you want to ${label} for this user?`, {
    title: 'Change admin rights',
    confirmLabel: shouldMakeAdmin ? 'Make admin' : 'Remove admin',
    danger: !shouldMakeAdmin,
  })) return;
  try {
    const res = await authedFetch(`/admin/users/${userId}/admin`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isAdmin: Boolean(shouldMakeAdmin) })
    });
    if (res.ok) {
      showMessage('✅ Admin role updated', 'success', 'user');
      await refreshAdminLists({ users: true, conferences: true });
    } else {
      const payload = await res.json().catch(() => ({}));
      showMessage(payload.error ? `❌ ${payload.error}` : '❌ Failed to update admin role', 'error', 'user');
    }
  } catch (err) {
    showMessage('❌ Error updating admin role: ' + err.message, 'error', 'user');
    console.error(err);
  }
};

function getAdminLoginLinkPath(kind, entityId, includeQrCode = false) {
  const collection = kind === 'feed' ? 'feeds' : 'users';
  return `/admin/${collection}/${entityId}/login-link${includeQrCode ? '?qr=1' : ''}`;
}

async function requestAdminLoginLink(kind, entityId, includeQrCode = false) {
  const res = await authedFetch(getAdminLoginLinkPath(kind, entityId, includeQrCode), {
    method: 'POST'
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || !payload.loginUrl) {
    throw new Error(payload.error || 'Failed to create login URL');
  }
  return payload;
}

function buildEntityLoginQrFilename(kind, entityName) {
  const safeName = String(entityName || kind)
    .trim()
    .replace(/[^a-z0-9.-]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-+/g, '-') || kind;
  return `talktome-${kind}-${safeName}-login-qr.png`;
}

function holdButtonWidth(button) {
  if (!button) return () => {};
  const originalWidth = button.style.width;
  const width = button.getBoundingClientRect().width;
  if (width > 0) button.style.width = `${Math.ceil(width)}px`;
  return () => {
    button.style.width = originalWidth;
  };
}

window.copyEntityLoginUrl = async function (kind, entityId, entityName, button) {
  const normalizedKind = kind === 'feed' ? 'feed' : kind === 'guest' ? 'guest' : 'user';
  const originalLabel = button?.textContent || 'Copy Login URL';
  const releaseButtonWidth = holdButtonWidth(button);
  if (button) button.disabled = true;
  try {
    const payload = await requestAdminLoginLink(normalizedKind, entityId);

    await copyTextToClipboard(payload.loginUrl);
    if (button) button.textContent = 'Copied';
    showMessage(`✅ Login URL copied for ${entityName}`, 'success', normalizedKind === 'feed' ? 'feed' : 'user');
    window.setTimeout(() => {
      if (button) {
        button.textContent = originalLabel;
        button.disabled = false;
        releaseButtonWidth();
      }
    }, 1800);
  } catch (err) {
    if (button) {
      button.disabled = false;
      releaseButtonWidth();
    }
    showMessage(`❌ ${err.message || 'Failed to copy login URL'}`, 'error', 'user');
    console.error('Failed to copy login URL:', err);
  }
};

window.copyUserLoginUrl = function (userId, userName, button) {
  return window.copyEntityLoginUrl('user', userId, userName, button);
};

window.openEntityLoginQr = async function (kind, entityId, entityName, button) {
  const normalizedKind = kind === 'feed' ? 'feed' : kind === 'guest' ? 'guest' : 'user';
  const messageSection = normalizedKind === 'feed' ? 'feed' : 'user';
  if (button) button.disabled = true;
  try {
    const payload = await requestAdminLoginLink(normalizedKind, entityId, true);
    if (!payload.qrCodeDataUrl || !payload.loginUrl) {
      throw new Error('Failed to create login QR code');
    }
    const typeLabel = normalizedKind === 'feed' ? 'Feed' : normalizedKind === 'guest' ? 'Guest' : 'User';
    openAdminImageLightbox({
      dataUrl: payload.qrCodeDataUrl,
      title: `Login QR Code · ${entityName}`,
      alt: `Login QR code for ${typeLabel.toLowerCase()} ${entityName}`,
      filename: buildEntityLoginQrFilename(normalizedKind, entityName),
      messageSection,
    });
  } catch (err) {
    showMessage(`❌ ${err.message || 'Failed to create login QR code'}`, 'error', messageSection);
    console.error('Failed to create login QR code:', err);
  } finally {
    if (button) button.disabled = false;
  }
};

window.deleteConference = async function (confId) {
  if (!await adminConfirm('Are you sure you want to delete this conference?', {
    title: 'Delete conference',
    confirmLabel: 'Delete',
    danger: true,
  })) return;
  try {
    const res = await authedFetch(`/conferences/${confId}`, {
      method: 'DELETE'
    });
    if (res.ok) {
      showMessage('✅ Conference deleted', 'success', 'conf');
      await refreshAdminLists({ users: true, conferences: true });
    } else {
      let message = `Failed to delete conference (${res.status})`;
      try {
        const payload = await res.json();
        if (payload?.error) message = payload.error;
      } catch {}
      showMessage(`❌ ${message}`, 'error', 'conf');
    }
  } catch (err) {
    showMessage('❌ Error deleting conference: ' + err.message, 'error', 'conf');
    console.error(err);
  }
};


document.getElementById('user-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = document.getElementById('username').value;
  const password = document.getElementById('password').value;

  try {
    const res = await authedFetch('/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, password })
    });

    if (res.status === 409) {
      showMessage('⚠️ Username already exists!', 'warning', 'user');
    } else if (res.ok) {
      const created = await res.json().catch(() => ({}));
      entityMasterDetailState.users.selectedId = created.id ?? null;
      document.getElementById('user-form')?.reset();
      clearEntitySearch(userSearch);
      showMessage('✅ User created', 'success', 'user');
      await refreshAdminLists({ users: true, conferences: true });
    } else {
      showMessage('❌ Failed to create user', 'error', 'user');
    }
  } catch (err) {
    showMessage('❌ Failed to create user', 'error', 'user');
    console.error(err);
  }
});

document.getElementById('conf-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = document.getElementById('confname').value;

  try {
    const res = await authedFetch('/conferences', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name })
    });

    if (res.status === 409) {
      showMessage('⚠️ Conference already exists!', 'warning', 'conf');
    } else if (res.ok) {
      const created = await res.json().catch(() => ({}));
      entityMasterDetailState.conferences.selectedId = created.id ?? null;
      document.getElementById('conf-form')?.reset();
      clearEntitySearch(conferenceSearch);
      showMessage('✅ Conference created', 'success', 'conf');
      await refreshAdminLists({ users: true, conferences: true });
    } else {
      showMessage('❌ Failed to create conference', 'error', 'conf');
    }
  } catch (err) {
    showMessage('❌ Failed to create conference', 'error', 'conf');
    console.error(err);
  }
});

document.getElementById('feed-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = document.getElementById('feedname').value;
  const password = document.getElementById('feedpassword').value;

  try {
    const res = await authedFetch('/feeds', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, password })
    });

    if (res.status === 409) {
      showMessage('⚠️ Feed already exists!', 'warning', 'feed');
    } else if (res.ok) {
      const created = await res.json().catch(() => ({}));
      entityMasterDetailState.feeds.selectedId = created.id ?? null;
      document.getElementById('feed-form')?.reset();
      clearEntitySearch(feedSearch);
      showMessage('✅ Feed created', 'success', 'feed');
      await refreshAdminLists({ users: true, feeds: true });
    } else {
      showMessage('❌ Failed to create feed', 'error', 'feed');
    }
  } catch (err) {
    showMessage('❌ Failed to create feed', 'error', 'feed');
    console.error(err);
  }
});

document.getElementById('web-access-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const settings = Object.fromEntries(Object.entries(webAccessFields).map(([key, id]) => [key, document.getElementById(id).value]));
  try {
    const response = await authedFetch('/admin/settings/web-access', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(settings)
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'Failed to save web access settings');
    await loadWebAccessSettings();
    showMessage(payload.restartRequired ? 'Web access settings saved. Restart the server to apply them.' : 'Web access settings saved.', 'success', 'config');
  } catch (error) {
    showMessage(error.message || 'Failed to save web access settings', 'error', 'config');
  }
});

document.getElementById('mdns-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = document.getElementById('mdns-host');
  const mdnsHost = input?.value?.trim() || '';

  try {
    const res = await authedFetch('/admin/settings/mdns', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mdnsHost })
    });

    if (!res.ok) {
      const payload = await res.json().catch(() => ({}));
      showMessage(payload.error || 'Failed to save mDNS name', 'error', 'config');
      return;
    }

    const payload = await res.json();
    await loadMdnsSettings();
    showMessage(
      payload.restartRequired
        ? '✅ mDNS name saved. Restart the server to apply it.'
        : '✅ mDNS name saved.',
      'success',
      'config'
    );
  } catch (err) {
    console.error('Failed to save mDNS setting:', err);
    showMessage('❌ Failed to save mDNS name', 'error', 'config');
  }
});

document.getElementById('media-network-mode')?.addEventListener('change', () => {
  updateMediaNetworkFormVisibility();
});

document.getElementById('media-network-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const mode = document.getElementById('media-network-mode')?.value || 'auto';
  const mediaInterfaceName = Array.from(document.querySelectorAll('#media-interface-name input:checked'), input => input.value).join(',');
  const mediaAnnouncedAddress = document.getElementById('media-announced-address')?.value?.trim() || '';

  try {
    const res = await authedFetch('/admin/settings/media-network', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mediaNetworkMode: mode,
        mediaInterfaceName,
        mediaAnnouncedAddress,
      }),
    });

    if (!res.ok) {
      const payload = await res.json().catch(() => ({}));
      showMessage(payload.error || 'Failed to save media network', 'error', 'config');
      return;
    }

    const payload = await res.json();
    await loadMediaNetworkSettings();
    showMessage(
      payload.environmentOverride
        ? '✅ Media network setting saved. An environment override is currently active.'
        : payload.restartRequired
          ? '✅ Media network saved. Restart the server to apply it.'
          : '✅ Media network saved.',
      'success',
      'config'
    );
  } catch (err) {
    console.error('Failed to save media network setting:', err);
    showMessage('❌ Failed to save media network', 'error', 'config');
  }
});

rtcPortsForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const settings = Object.fromEntries(new FormData(rtcPortsForm));
  const portInput = rtcPortsForm.elements.webRtcSharedPort;
  settings.webRtcSharedPort = portInput.disabled ? null : portInput.value || portInput.defaultValue;

  try {
    const res = await authedFetch('/admin/settings/rtc-ports', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });

    if (!res.ok) {
      const payload = await res.json().catch(() => ({}));
      showMessage(payload.error || 'Failed to save RTC ports', 'error', 'config');
      return;
    }

    const payload = await res.json();
    await loadRtcPortSettings();
    showMessage(
      payload.restartRequired
        ? '✅ RTC ports saved. Restart the server to apply the changes.'
        : payload.environmentOverride
          ? '✅ RTC ports saved. The active range is set by environment variables.'
          : '✅ RTC ports saved.',
      'success',
      'config'
    );
  } catch (err) {
    console.error('Failed to save RTC port setting:', err);
    showMessage('❌ Failed to save RTC ports', 'error', 'config');
  }
});

if (guestLoginEnabledInput) {
  guestLoginEnabledInput.addEventListener('change', async () => {
    const enabled = Boolean(guestLoginEnabledInput.checked);
    guestLoginEnabledInput.disabled = true;
    let saved = false;
    try {
      const res = await authedFetch('/admin/settings/guest-login', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled })
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.error || 'Failed to save Guest login');
      }
      saved = true;
      showMessage(
        payload.enabled ? '✅ Guest login enabled' : '✅ Guest login disabled',
        'success',
        'config'
      );
      try {
        await loadGuestLoginSettings();
        await refreshAdminLists({ users: true, conferences: true });
      } catch (refreshError) {
        console.error('Failed to refresh Guest login UI:', refreshError);
      }
    } catch (err) {
      if (!saved) guestLoginEnabledInput.checked = !enabled;
      console.error('Failed to save Guest login:', err);
      showMessage(`❌ ${err.message || 'Failed to save Guest login'}`, 'error', 'config');
    } finally {
      guestLoginEnabledInput.disabled = false;
    }
  });
}

function readDefaultClientSettings() {
  return {
    audioProfile: defaultClientAudioProfile?.value || 'ultra-low', dimAmountDb: Number(defaultClientDimAmount?.value ?? -15),
    dimFeedsWhileSpeaking: Boolean(defaultClientDimSelf?.checked), dimWhenAddressed: Boolean(defaultClientDimIncoming?.checked),
    audioAutoProcessing: Boolean(defaultClientAudioProcessing?.checked), playConnectionSounds: Boolean(defaultClientConnectionSounds?.checked),
    showIncomingLevels: Boolean(defaultClientIncomingLevels?.checked), leftHandMode: Boolean(defaultClientLeftHand?.checked),
    bigMainButton: Boolean(defaultClientBigMainButton?.checked), lockMultipleTargets: Boolean(defaultClientLockMultiple?.checked),
    tapToLock: document.getElementById('default-client-tap-to-lock')?.checked !== false,
    allowTargetRearrange: Boolean(defaultClientAllowTargetRearrange?.checked), allowTargetAddRemove: Boolean(defaultClientAllowTargetAddRemove?.checked),
    allowFeedVideo: Boolean(defaultClientAllowFeedVideo?.checked),
  };
}
if (defaultClientSettingsForm) {
  const appearancePath = '/admin/settings/target-appearance';
  const appearanceContainer = document.getElementById('default-client-target-appearance');
  const keepTargetBackground = document.getElementById('default-client-keep-target-background');
  if (appearanceContainer) {
    appearanceContainer.append(window.targetEditor.createAppearanceButton(appearancePath, async () => {
      const { settings } = await fetchJSON('/admin/settings/default-client');
      return settings.targetAppearance;
    }, async appearance => {
      const { targetAppearance } = await saveAdminJson(appearancePath, appearance);
      window.targetEditor.setTargetColors(targetAppearance.colors);
      showMessage('Colors saved.', 'success', 'config');
    }));
  }
  const keys = ['dimFeedsWhileSpeaking', 'dimWhenAddressed', 'audioAutoProcessing', 'playConnectionSounds', 'showIncomingLevels', 'leftHandMode', 'bigMainButton', 'lockMultipleTargets', 'tapToLock', 'allowTargetRearrange', 'allowTargetAddRemove', 'allowFeedVideo'];
  const applyButtons = new Map();
  const saver = globalThis.TalktomeAdminAutoSave.create({
    render: (text, retry) => renderAutoSaveFeedback('defaults-auto-save-status', text, retry),
    async save(key, value) {
      if (key === 'settings') return saveAdminJson('/admin/settings/default-client', { ...value, applyToAll: [] });
      if (key === 'keep-target-background') return saveAdminJson(appearancePath, { keepBackgroundWhileTalking: value });
      const entry = applyButtons.get(value.key);
      try {
        return await saveAdminJson('/admin/settings/default-client', { ...readDefaultClientSettings(), [value.key]: value.value, applyToAll: [value.key] });
      } finally { if (entry) { entry.input.disabled = false; entry.button.disabled = false; } }
    },
    async onSaved(key, value) {
      if (!key.startsWith('apply:')) return;
      const entry = applyButtons.get(value.key);
      if (entry) { entry.original = entry.input.checked; entry.button.hidden = true; }
      saver.request('settings', readDefaultClientSettings);
      await refreshAdminLists({ users: true, feeds: true });
    },
  });
  defaultClientSettingsForm.querySelectorAll('div.default-client-setting-toggle').forEach((row, index) => {
    const input = row.querySelector('input[role="switch"]'), text = row.querySelector('span:first-child');
    text.id = `${input.id}-label`; input.setAttribute('aria-labelledby', text.id);
    const controls = document.createElement('span'); controls.className = 'default-client-setting-controls';
    const button = document.createElement('button'); button.type = 'button'; button.className = 'default-client-apply-all'; button.textContent = 'Apply to all'; button.hidden = true;
    const switchLabel = document.createElement('label'); switchLabel.className = 'admin-switch';
    const oldSwitch = row.querySelector('.admin-switch'); switchLabel.append(...oldSwitch.childNodes); oldSwitch.remove();
    controls.append(button, switchLabel); row.append(controls);
    const entry = { key: keys[index], button, input, original: input.checked }; applyButtons.set(entry.key, entry);
    input.addEventListener('change', () => { button.hidden = input.checked === entry.original; });
    button.addEventListener('click', () => {
      input.disabled = true; button.disabled = true;
      saver.request(`apply:${entry.key}`, () => ({ key: entry.key, value: input.checked }));
    });
    row.addEventListener('click', event => {
      if ((event.target === row || event.target === text) && !input.disabled) {
        input.checked = !input.checked; input.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
  });
  defaultClientSettingsForm.addEventListener('defaults-loaded', () => {
    for (const entry of applyButtons.values()) { entry.original = entry.input.checked; entry.button.hidden = true; }
  });
  defaultClientSettingsForm.addEventListener('change', event => {
    if (event.target === keepTargetBackground) {
      saver.request('keep-target-background', () => keepTargetBackground.checked);
    } else {
      saver.request('settings', readDefaultClientSettings);
    }
  });
  defaultClientSettingsForm.addEventListener('submit', event => { event.preventDefault(); saver.request('settings', readDefaultClientSettings); });
}

if (configExportBtn) {
  configExportBtn.addEventListener('click', async () => {
    try {
      const res = await authedFetch('/admin/config/export');
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        showMessage(payload.error || 'Failed to export configuration', 'error', 'config');
        return;
      }

      const blob = await res.blob();
      const disposition = res.headers.get('content-disposition') || '';
      const match = disposition.match(/filename="?([^"]+)"?/i);
      const filename = match?.[1] || 'talktome-config.json';
      triggerDownload(blob, filename);
      showMessage('✅ Configuration exported', 'success', 'config');
    } catch (err) {
      console.error('Failed to export configuration:', err);
      showMessage('❌ Failed to export configuration', 'error', 'config');
    }
  });
}

if (automaticBackupForm) {
  const saver = globalThis.TalktomeAdminAutoSave.create({
    render: (text, retry) => renderAutoSaveFeedback('backup-auto-save-status', text, retry),
    save: (_key, value) => saveAdminJson('/admin/settings/automatic-backup', value),
    onSaved: (_key, _value, result) => renderAutomaticBackupSettings(result),
  });
  const read = () => ({ enabled: Boolean(automaticBackupEnabled?.checked), intervalDays: Number(automaticBackupInterval?.value || 7) });
  automaticBackupEnabled?.addEventListener('change', syncAutomaticBackupVisibility);
  automaticBackupInterval?.addEventListener('change', syncAutomaticBackupVisibility);
  automaticBackupForm.addEventListener('change', () => saver.request('backup', read));
  automaticBackupForm.addEventListener('submit', event => { event.preventDefault(); saver.request('backup', read); });
}

if (apiKeyCopyBtn) {
  apiKeyCopyBtn.addEventListener('click', async () => {
    const originalLabel = apiKeyCopyBtn.textContent;
    const originalWidth = Math.ceil(apiKeyCopyBtn.getBoundingClientRect().width);
    apiKeyCopyBtn.disabled = true;

    try {
      const apiKey = currentApiKey || await loadApiKeyField();
      if (!apiKey) {
        showMessage('Failed to load API key', 'error', 'config');
        return;
      }

      await copyTextToClipboard(apiKey);
      apiKeyCopyBtn.style.width = `${originalWidth}px`;
      apiKeyCopyBtn.textContent = 'Copied';
      showMessage('✅ API key copied', 'success', 'config');
      window.setTimeout(() => {
        apiKeyCopyBtn.textContent = originalLabel;
        apiKeyCopyBtn.style.removeProperty('width');
      }, 1200);
    } catch (err) {
      console.error('Failed to copy API key:', err);
      showMessage('❌ Failed to copy API key', 'error', 'config');
    } finally {
      window.setTimeout(() => {
        apiKeyCopyBtn.disabled = false;
      }, 250);
    }
  });
}

if (apiKeyRegenerateBtn) {
  apiKeyRegenerateBtn.addEventListener('click', async () => {
    if (!await adminConfirm(
      'Regenerating the API key immediately invalidates the old key. Companion, Bridge and automation clients using it must be updated. Continue?',
      {
        title: 'Regenerate API key',
        confirmLabel: 'Regenerate',
        danger: true,
      },
    )) {
      return;
    }

    apiKeyRegenerateBtn.disabled = true;
    if (apiKeyCopyBtn) apiKeyCopyBtn.disabled = true;
    const originalLabel = apiKeyRegenerateBtn.textContent;
    apiKeyRegenerateBtn.textContent = 'Regenerating…';

    try {
      const res = await authedFetch('/admin/api-key/regenerate', { method: 'POST' });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.apiKey) {
        throw new Error(payload.error || 'Failed to regenerate API key');
      }

      clearApiKeyField();
      currentApiKey = payload.apiKey;
      if (apiKeyValueInput) {
        apiKeyValueInput.value = currentApiKey;
        apiKeyValueInput.placeholder = '';
      }
      showMessage('✅ API key regenerated. Update all clients using the old key.', 'success', 'config');
    } catch (err) {
      console.error('Failed to regenerate API key:', err);
      showMessage(err.message || 'Failed to regenerate API key', 'error', 'config');
    } finally {
      apiKeyRegenerateBtn.disabled = false;
      apiKeyRegenerateBtn.textContent = originalLabel;
      if (apiKeyCopyBtn) apiKeyCopyBtn.disabled = false;
    }
  });
}

if (containerRestartBtn) {
  containerRestartBtn.addEventListener('click', async () => {
    if (!await adminConfirm('Restart the server now? All connected clients will be disconnected briefly.', {
      title: 'Restart server',
      confirmLabel: 'Restart',
      danger: true,
    })) {
      return;
    }

    containerRestartBtn.disabled = true;
    containerRestartBtn.textContent = 'Restarting…';
    try {
      const res = await authedFetch('/admin/restart', { method: 'POST' });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        showMessage(payload.error || 'Failed to restart server', 'error', 'config');
        containerRestartBtn.disabled = false;
        containerRestartBtn.textContent = 'Restart server';
        return;
      }
      showMessage('✅ Server restart requested. Reconnecting…', 'success', 'config');
    } catch (err) {
      console.error('Failed to restart server:', err);
      showMessage('❌ Failed to restart server', 'error', 'config');
      containerRestartBtn.disabled = false;
      containerRestartBtn.textContent = 'Restart server';
    }
  });
}

function syncConfigImportSelection() {
  const file = configImportFile?.files?.[0];
  const filename = document.getElementById('config-import-filename');
  if (filename) filename.textContent = file?.name || 'No file selected';
  if (configImportBtn) configImportBtn.disabled = !file;
}

configImportFile?.addEventListener('change', syncConfigImportSelection);
syncConfigImportSelection();

if (configImportBtn) {
  configImportBtn.addEventListener('click', async () => {
    const file = configImportFile?.files?.[0];
    if (!file) {
      showMessage('⚠️ Select a config file first', 'warning', 'config');
      return;
    }

    const confirmed = await adminConfirm(
      'Importing will replace the current users, conferences, feeds and target configuration. Continue?',
      {
        title: 'Import configuration',
        confirmLabel: 'Import',
        danger: true,
      }
    );
    if (!confirmed) return;

    configImportBtn.disabled = true;

    try {
      const text = await file.text();
      const payload = JSON.parse(text);
      const res = await authedFetch('/admin/config/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const responsePayload = await res.json().catch(() => ({}));
        showMessage(responsePayload.error || 'Failed to import configuration', 'error', 'config');
        configImportBtn.disabled = false;
        return;
      }

      const responsePayload = await res.json();
      await loadData();
      if (configImportFile) {
        configImportFile.value = '';
        syncConfigImportSelection();
      }

      showMessage(
        responsePayload.restartRequired
          ? '✅ Configuration imported. Restart the server to fully apply it.'
          : '✅ Configuration imported.',
        'success',
        'config'
      );
    } catch (err) {
      console.error('Failed to import configuration:', err);
      showMessage('❌ Failed to import configuration', 'error', 'config');
    } finally {
      syncConfigImportSelection();
    }
  });
}


// Called by the "Add to Conf" button inside each user's block
window.assignUserToConference = async function(userId) {
  const sel = document.getElementById(`add-user-conf-${userId}`);
  const confId = sel.value;
  const prevIndex = sel?.selectedIndex ?? -1;
  try {
    const res = await authedFetch(`/conferences/${confId}/users/${userId}`, {
      method: 'POST'
    });
    if (res.ok) {
      showMessage('✅ User assigned to conference', 'success', 'user');
      scheduleUserTargetEditorRefresh(userId);
      const [users, confs] = await Promise.all([
        fetchJSON('/users'),
        fetchJSON('/conferences'),
      ]);
      await Promise.all([
        updateUserConferenceOptions(userId, confs, prevIndex),
        updateConferenceParticipantOptions(confId, users),
        document.getElementById(`user-nested-${userId}`)?.classList.contains('is-open')
          ? renderUserConferenceList(userId)
          : Promise.resolve(),
        document.getElementById(`conf-controls-${confId}`)?.classList.contains('is-open')
          ? renderConferenceParticipantList(confId)
          : Promise.resolve(),
      ]);
      await loadProductions({ selectId: selectedProductionId });
    } else {
      showMessage('❌ Failed to assign user to conference', 'error', 'user');
    }
  } catch (err) {
    showMessage('❌ Failed to assign user to conference', 'error', 'user');
    console.error(err);
  }
};

window.assignConferenceParticipant = async function(confId) {
  const sel = document.getElementById(`add-conf-user-${confId}`);
  const userId = sel?.value;
  const prevIndex = sel?.selectedIndex ?? -1;

  if (!sel || !userId) return;

  try {
    const res = await authedFetch(`/conferences/${confId}/users/${userId}`, {
      method: 'POST'
    });
    if (res.ok) {
      showMessage('✅ User assigned to conference', 'success', 'conf');
      scheduleUserTargetEditorRefresh(userId);
      const [users, confs] = await Promise.all([
        fetchJSON('/users'),
        fetchJSON('/conferences'),
      ]);
      await Promise.all([
        updateConferenceParticipantOptions(confId, users, prevIndex),
        updateUserConferenceOptions(userId, confs),
        document.getElementById(`conf-controls-${confId}`)?.classList.contains('is-open')
          ? renderConferenceParticipantList(confId)
          : Promise.resolve(),
        document.getElementById(`user-nested-${userId}`)?.classList.contains('is-open')
          ? renderUserConferenceList(userId)
          : Promise.resolve(),
      ]);
      await loadProductions({ selectId: selectedProductionId });
    } else {
      showMessage('❌ Failed to assign user to conference', 'error', 'conf');
    }
  } catch (err) {
    showMessage('❌ Failed to assign user to conference', 'error', 'conf');
    console.error(err);
  }
};

window.resetPassword = async function(userId, userName) {
  const label = userName ?? 'this user';
  const newPassword = await adminPrompt(`Enter a new password for ${label}.`, '', {
    title: 'Reset user password',
    label: 'New password',
    inputType: 'password',
    confirmLabel: 'Reset password',
    minLength: 4,
    validationMessage: 'Password must be at least 4 characters.',
  });
  if (!newPassword) return;

  try {
    const res = await authedFetch(`/users/${userId}/password`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: newPassword })
    });

    if (res.ok) {
      showMessage(`✅ Password updated for ${label}`, 'success', 'user');
    } else {
      const payload = await res.json().catch(() => ({}));
      showMessage(payload.error ? `❌ ${payload.error}` : '❌ Failed to reset password', 'error', 'user');
    }
  } catch (err) {
    showMessage('❌ Error resetting password: ' + err.message, 'error', 'user');
  }
};

async function handleProductionTargetToggle(toggle, forcedEnabled = null) {
  if (await openMatrixBridgeConfiguration(toggle, forcedEnabled)) return;
  if (!selectedProductionPayload || !selectedProductionId) return;
  const userId = Number(toggle.dataset.userId);
  const targetType = toggle.dataset.targetType;
  const targetId = Number(toggle.dataset.targetId);
  const previousState = toggle.dataset.state || (toggle.getAttribute('aria-pressed') === 'true' ? 'talk' : 'off');
  let nextState;
  if (typeof forcedEnabled === 'string' && ['off', 'talk', 'listen-only'].includes(forcedEnabled)) {
    nextState = forcedEnabled;
  } else if (typeof forcedEnabled === 'boolean') {
    nextState = forcedEnabled ? 'talk' : 'off';
  } else if (targetType === 'conference') {
    nextState = previousState === 'off' ? 'talk' : previousState === 'talk' ? 'listen-only' : 'off';
  } else {
    nextState = previousState === 'talk' ? 'off' : 'talk';
  }
  if (!Number.isFinite(userId) || !Number.isFinite(targetId) || !targetType || nextState === previousState) return;

  setProductionTargetToggleState(toggle, nextState);
  toggle.disabled = true;
  try {
    const base = `/admin/productions/${selectedProductionId}/users/${userId}/targets`;
    if (nextState === 'talk') {
      await productionRequest(base, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetType, targetId }),
      });
    } else if (nextState === 'listen-only') {
      await productionRequest(`${base}/conference/${targetId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'listen-only' }),
      });
    } else {
      await productionRequest(`${base}/${encodeURIComponent(targetType)}/${targetId}`, { method: 'DELETE' });
    }
    const targets = selectedProductionPayload.targets[String(userId)] || [];
    const existingTarget = targets.find((target) => (
      target.targetType === targetType && Number(target.targetId) === targetId
    ));
    if (nextState === 'talk' && !existingTarget) {
      const catalogs = targetType === 'user'
        ? selectedProductionPayload.members
        : targetType === 'conference'
          ? selectedProductionPayload.conferences
          : selectedProductionPayload.feeds;
      const target = catalogs.find((item) => Number(item.id) === targetId);
      targets.push({ targetType, targetId, name: target?.name || String(targetId), canTalk: true });
    } else if (nextState === 'talk' && existingTarget) {
      existingTarget.canTalk = true;
    } else if (nextState === 'listen-only' && existingTarget) {
      existingTarget.canTalk = false;
    } else if (nextState === 'off') {
      selectedProductionPayload.targets[String(userId)] = targets.filter((target) => !(
        target.targetType === targetType && Number(target.targetId) === targetId
      ));
    }
    renderProductionOrder(selectedProductionPayload, productionOrderUser?.value);
    scheduleUserTargetEditorRefresh(userId);
  } catch (error) {
    setProductionTargetToggleState(toggle, previousState);
    showMessage(error.message || 'Target update failed', 'error', 'productions');
  } finally {
    toggle.disabled = false;
  }
}

productionList?.addEventListener('click', (event) => {
  const button = event.target.closest('[data-production-select]');
  if (!button) return;
  loadProductionDetail(button.dataset.productionSelect);
});

multipleProductionsInput?.addEventListener('change', async () => {
  const enabled = multipleProductionsInput.checked;
  multipleProductionsInput.disabled = true;
  try {
    await productionRequest('/admin/settings/multiple-productions', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    });
    await loadProductions({ selectId: selectedProductionId });
    await fetchAdminCollections();
    await Promise.all([
      renderUserList(
        currentAdminCatalog.users,
        currentAdminCatalog.conferences,
        currentAdminCatalog.feeds,
        currentBridgeRegistry
      ),
      renderConferenceList(currentAdminCatalog.conferences, currentAdminCatalog.users),
      loadAdminStatus({ silent: true }),
    ]);
    showMessage(`Multiple Productions ${enabled ? 'enabled' : 'disabled'}.`, 'success', 'matrix');
  } catch (error) {
    multipleProductionsInput.checked = !enabled;
    if (error?.status === 404) {
      multipleProductionsSupported = false;
      showMessage(
        'Restart the Talktome server to enable Multiple Productions.',
        'warning',
        'matrix'
      );
    } else {
      showMessage(error.message || 'Failed to update production mode', 'error', 'matrix');
    }
  } finally {
    multipleProductionsInput.disabled = !multipleProductionsSupported || !adminState.isGlobalAdmin;
  }
});

productionCreateForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = productionCreateName?.value?.trim() || '';
  if (!name) return;
  try {
    const response = await productionRequest('/admin/productions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    const created = await response.json();
    productionCreateForm.reset();
    clearEntitySearch(productionSearch);
    await loadProductions({ selectId: created.id });
    showMessage('Production created.', 'success', 'productions');
  } catch (error) {
    showMessage(error.message || 'Failed to create production', 'error', 'productions');
  }
});

productionRenameButton?.addEventListener('click', async () => {
  if (!selectedProductionPayload || !selectedProductionId) return;
  const name = (await adminPrompt(
    'Enter a new name for this production.',
    selectedProductionPayload.production.name,
    {
      title: 'Rename production',
      label: 'Production name',
      confirmLabel: 'Save',
    }
  ))?.trim();
  if (!name || name === selectedProductionPayload.production.name) return;
  try {
    await productionRequest(`/admin/productions/${selectedProductionId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    await loadProductions({ selectId: selectedProductionId });
    const { users, conferences, feeds, bridges } = await fetchAdminCollections();
    await renderUserList(users, conferences, feeds, bridges);
    showMessage('Production renamed.', 'success', 'productions');
  } catch (error) {
    showMessage(error.message || 'Failed to rename production', 'error', 'productions');
  }
});

productionDeleteButton?.addEventListener('click', async () => {
  if (!selectedProductionPayload || !selectedProductionId) return;
  if (!await adminConfirm(
    `Delete production “${selectedProductionPayload.production.name}”? Global users, conferences and feeds will not be deleted.`,
    {
      title: 'Delete production',
      confirmLabel: 'Delete',
      danger: true,
    }
  )) return;
  try {
    await productionRequest(`/admin/productions/${selectedProductionId}`, { method: 'DELETE' });
    selectedProductionId = null;
    await loadProductions();
    const { users, conferences, feeds, bridges } = await fetchAdminCollections();
    await renderUserList(users, conferences, feeds, bridges);
    showMessage('Production deleted.', 'success', 'productions');
  } catch (error) {
    showMessage(error.message || 'Failed to delete production', 'error', 'productions');
  }
});

async function updateProductionEntity(button, shouldBeMember) {
  const entityType = button?.dataset.productionEntityType;
  const entityId = Number(button?.dataset.productionEntityId);
  const pathByType = { user: 'users', conference: 'conferences', feed: 'feeds' };
  const path = pathByType[entityType];
  if (!selectedProductionId || !path || !Number.isFinite(entityId)) return;
  button.disabled = true;
  try {
    if (shouldBeMember) {
      await productionRequest(`/admin/productions/${selectedProductionId}/${path}/${entityId}`, {
        method: 'PUT',
        ...(entityType === 'user' ? {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isAdmin: false }),
        } : {}),
      });
    } else {
      await productionRequest(`/admin/productions/${selectedProductionId}/${path}/${entityId}`, { method: 'DELETE' });
    }
    await loadProductionDetail(selectedProductionId, {
      preferredOrderUserId: entityType === 'user' && shouldBeMember ? entityId : null,
    });
    if (entityType === 'user' && adminState.isGlobalAdmin && multipleProductionsEnabled) {
      const { users, conferences, feeds, bridges } = await fetchAdminCollections();
      await renderUserList(users, conferences, feeds, bridges);
    }
  } catch (error) {
    button.disabled = false;
    showMessage(error.message || 'Failed to update production contents', 'error', 'matrix');
  }
}

productionMembersList?.addEventListener('click', async (event) => {
  const adminButton = event.target.closest('[data-production-admin]');
  if (adminButton) {
    event.stopPropagation();
    const userId = Number(adminButton.dataset.productionAdmin);
    const shouldMakeAdmin = adminButton.dataset.shouldMakeAdmin === 'true';
    if (!selectedProductionId || !Number.isFinite(userId)) return;
    const action = shouldMakeAdmin ? 'make this user a production admin' : 'remove production admin rights from this user';
    if (!await adminConfirm(`Are you sure you want to ${action}?`, {
      title: 'Change production admin rights',
      confirmLabel: shouldMakeAdmin ? 'Make admin' : 'Remove admin',
      danger: !shouldMakeAdmin,
    })) return;
    adminButton.disabled = true;
    try {
      await productionRequest(`/admin/productions/${selectedProductionId}/users/${userId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isAdmin: shouldMakeAdmin }),
      });
      await loadProductionDetail(selectedProductionId);
    } catch (error) {
      adminButton.disabled = false;
      showMessage(error.message || 'Failed to update production admin', 'error', 'productions');
    }
    return;
  }

  const memberButton = event.target.closest('[data-production-entity-type][data-production-entity-id]');
  if (memberButton) {
    event.stopPropagation();
    if (!memberButton.disabled) {
      updateProductionEntity(memberButton, memberButton.dataset.isMember !== 'true');
    }
    return;
  }

  if (event.target.closest('button, input, a, select')) return;
  const row = event.target.closest('[data-production-entity-row]');
  const button = row?.querySelector('[data-production-entity-type][data-production-entity-id]');
  if (!button || button.disabled) return;
  updateProductionEntity(button, button.dataset.isMember !== 'true');
});

productionMembersList?.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  if (event.target.closest('button, input, a, select')) return;
  const row = event.target.closest('[data-production-entity-row]');
  const button = row?.querySelector('[data-production-entity-type][data-production-entity-id]');
  if (!button || button.disabled) return;
  event.preventDefault();
  updateProductionEntity(button, button.dataset.isMember !== 'true');
});

productionOrderUser?.addEventListener('change', () => {
  if (selectedProductionPayload) renderProductionOrder(selectedProductionPayload, productionOrderUser.value);
});

if (adminLoginForm) {
  adminLoginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('admin-name')?.value?.trim() || '';
    const password = document.getElementById('admin-password')?.value || '';

    if (!name || !password) {
      showLoginMessage('Username and password are required.', 'warning');
      return;
    }

    try {
      const res = await fetch('/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, password })
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        showLoginMessage(payload.error || 'Login failed.');
        return;
      }

      const payload = await res.json();
      applyAdminState(payload);
      showAdminApp();
      const ok = await enforcePasswordChange();
      if (ok) {
        await loadData();
      }
    } catch (err) {
      showLoginMessage('Login failed.');
      console.error('Admin login error:', err);
    }
  });
}

if (adminLogoutBtn) {
  adminLogoutBtn.addEventListener('click', () => logoutAdmin());
}

document.addEventListener('visibilitychange', () => {
  void checkAdminRelease();
  if (!document.hidden && adminState.isAuthenticated && latestAdminStatus && serverReachable !== false) {
    renderAdminStatus(latestAdminStatus);
  }
});

function setupMatrixInteractions(container, toggleSelector, toggleHandler) {
  if (!container) return;
  let paintSession = null;
  let suppressPointerClick = false;

  const findToggleAtPoint = (event) => {
    const element = document.elementFromPoint(event.clientX, event.clientY);
    const toggle = element?.closest(toggleSelector);
    return toggle && container.contains(toggle) ? toggle : null;
  };

  const paintToggle = (toggle) => {
    if (!paintSession || !toggle || toggle.dataset.bridgeManaged === 'true' || paintSession.visited.has(toggle)) return;
    paintSession.visited.add(toggle);
    toggleHandler(toggle, paintSession.value);
  };

  container.addEventListener('click', (event) => {
    const connect = event.target.closest('[data-matrix-connect]');
    if (connect) {
      handleMatrixConnectAll(container, connect);
      return;
    }
    const toggle = event.target.closest(toggleSelector);
    if (!toggle) return;
    if (suppressPointerClick) {
      event.preventDefault();
      return;
    }
    toggleHandler(toggle);
  });
  container.addEventListener('dblclick', (event) => {
    if (!event.target.closest(toggleSelector)) return;
    event.preventDefault();
  });
  container.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch' || event.button !== 0) return;
    const toggle = event.target.closest(toggleSelector);
    if (!toggle || toggle.disabled || toggle.dataset.bridgeManaged === 'true') return;

    event.preventDefault();
    suppressPointerClick = true;
    const currentState = toggle.dataset.state || (toggle.getAttribute('aria-pressed') === 'true' ? 'talk' : 'off');
    const paintValue = toggle.dataset.matrixMultistate === 'true'
      ? currentState === 'off' ? 'talk' : currentState === 'talk' ? 'listen-only' : 'off'
      : toggle.getAttribute('aria-pressed') !== 'true';
    paintSession = {
      pointerId: event.pointerId,
      value: paintValue,
      visited: new Set(),
    };
    container.classList.add('is-painting');
    try {
      container.setPointerCapture(event.pointerId);
    } catch {}
    paintToggle(toggle);
  });
  container.addEventListener('pointermove', (event) => {
    if (!paintSession || event.pointerId !== paintSession.pointerId) return;
    if ((event.buttons & 1) === 0) {
      finishPainting(event);
      return;
    }

    event.preventDefault();
    const toggle = findToggleAtPoint(event);
    paintToggle(toggle);
    const cell = toggle?.closest('[data-matrix-column]');
    highlightMatrixColumn(container, cell?.dataset.matrixColumn ?? null);
  });

  const finishPainting = (event) => {
    if (!paintSession || event.pointerId !== paintSession.pointerId) return;
    paintSession = null;
    container.classList.remove('is-painting');
    try {
      container.releasePointerCapture(event.pointerId);
    } catch {}
    setTimeout(() => {
      suppressPointerClick = false;
    }, 0);
  };
  container.addEventListener('pointerup', finishPainting);
  container.addEventListener('pointercancel', finishPainting);
  container.addEventListener('pointerover', (event) => {
    const cell = event.target.closest('[data-matrix-column]');
    highlightMatrixColumn(container, cell?.dataset.matrixColumn ?? null);
  });
  container.addEventListener('pointerleave', () => {
    highlightMatrixColumn(container);
  });
  container.addEventListener('focusin', (event) => {
    const cell = event.target.closest('[data-matrix-column]');
    highlightMatrixColumn(container, cell?.dataset.matrixColumn ?? null);
  });
  container.addEventListener('focusout', (event) => {
    if (!container.contains(event.relatedTarget)) {
      highlightMatrixColumn(container);
    }
  });
}

setupMatrixInteractions(targetMatrixContainer, '.target-matrix-toggle', handleTargetMatrixToggle);
setupMatrixInteractions(productionTargetMatrixContainer, '.production-target-toggle', handleProductionTargetToggle);

if (adminImageLightboxClose) {
  adminImageLightboxClose.addEventListener('click', () => closeAdminImageLightbox());
}

if (adminImageLightboxDownloadButton) {
  adminImageLightboxDownloadButton.addEventListener('click', () => downloadAdminImageLightboxImage());
}

if (adminImageLightbox) {
  adminImageLightbox.addEventListener('click', (event) => {
    if (event.target === adminImageLightbox) {
      closeAdminImageLightbox();
    }
  });
}

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && userAudioSettingsDialog && !userAudioSettingsDialog.classList.contains('is-hidden')) {
    closeUserAudioSettings();
    return;
  }
  if (event.key === 'Escape' && adminImageLightbox && !adminImageLightbox.classList.contains('is-hidden')) {
    closeAdminImageLightbox();
  }
});

const userAudioSettingsDialog = document.getElementById('user-audio-settings-dialog');
const userAudioSettingsForm = document.getElementById('user-audio-settings-form');
const userAudioSettingsFields = document.getElementById('user-audio-settings-fields');
const userAudioSettingsTitle = document.getElementById('user-audio-settings-title');
const userAudioSettingsNotice = document.getElementById('user-audio-settings-notice');
const userAudioSettingsError = document.getElementById('user-audio-settings-error');
const userAudioSettingsSave = document.getElementById('user-audio-settings-save');
let editingAudioSettingsUserId = null;
let systemVolumeTimer = null;
let systemVolumeBusy = false;

function renderSystemVolume(value) {
  const container = document.getElementById('admin-system-volume-controls');
  if (!container || systemVolumeBusy || container.querySelector('input:active')) return;
  const slider = document.getElementById('admin-system-volume');
  const mute = document.getElementById('admin-system-mute');
  if (value && slider && Boolean(mute) === Boolean(value.muteSupported)) {
    slider.value = String(Math.round(value.volume * 100));
    document.getElementById('admin-system-volume-value').textContent = `${slider.value}%`;
    if (mute) mute.checked = value.muted;
    return;
  }
  container.innerHTML = value ? `
    <div class="user-audio-settings-range"><label class="user-audio-settings-range__label" for="admin-system-volume"><span>Device main volume</span><output id="admin-system-volume-value">${Math.round(value.volume * 100)}%</output></label><input id="admin-system-volume" type="range" min="0" max="100" step="1" value="${Math.round(value.volume * 100)}"></div>
    ${value.muteSupported ? `<label class="user-audio-settings-switch"><span>Mute device output</span><span class="admin-switch"><input id="admin-system-mute" type="checkbox" role="switch" ${value.muted ? 'checked' : ''}><span class="admin-switch__track" aria-hidden="true"></span></span></label>` : ''}
    <div class="setting-meta">Controls the device output, including other applications. Changes apply immediately.</div>
  ` : '';
  document.getElementById('admin-system-volume')?.addEventListener('input', event => {
    document.getElementById('admin-system-volume-value').textContent = `${event.target.value}%`;
  });
  document.getElementById('admin-system-volume')?.addEventListener('change', event => {
    void changeSystemVolume({ volume: Number(event.target.value) / 100 });
  });
  document.getElementById('admin-system-mute')?.addEventListener('change', event => {
    void changeSystemVolume({ muted: event.target.checked });
  });
}

async function refreshSystemVolume(userId) {
  try {
    const response = await authedFetch(`/admin/users/${userId}/system-volume`);
    const payload = await response.json();
    if (response.ok && editingAudioSettingsUserId === userId) renderSystemVolume(payload.systemVolume);
  } catch { /* Keep the current control on a transient network failure. */ }
}

async function changeSystemVolume(command) {
  const userId = editingAudioSettingsUserId;
  if (!userId || systemVolumeBusy) return;
  systemVolumeBusy = true;
  const controls = document.getElementById('admin-system-volume-controls');
  controls?.querySelectorAll('input').forEach(input => { input.disabled = true; });
  try {
    const response = await authedFetch(`/admin/users/${userId}/system-volume`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(command),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'Unable to change device volume');
  } catch (error) {
    if (editingAudioSettingsUserId === userId) {
      userAudioSettingsError.textContent = error.message;
      userAudioSettingsError.classList.remove('is-hidden');
    }
  } finally {
    systemVolumeBusy = false;
    controls?.querySelectorAll('input').forEach(input => { input.disabled = false; });
    if (editingAudioSettingsUserId === userId) void refreshSystemVolume(userId);
  }
}

function renderUserAudioSettingsFields(settings, targets = []) {
  const settingsApi = window.TalktomeUserAudioSettings;
  const checked = (key) => settings[key] ? 'checked' : '';
  const options = (values, selected, label) => values.map((value) => (
    `<option value="${escapeHtml(value)}" ${String(value) === String(selected) ? 'selected' : ''}>${escapeHtml(label(value))}</option>`
  )).join('');
  const targetOptions = targets.map((target) => {
    const identity = `${target.type}:${target.id}`;
    const typeLabel = target.type === 'conference' ? 'Conference' : 'User';
    return `<option value="${escapeHtml(identity)}" ${identity === settings.voiceTriggerTarget ? 'selected' : ''}>${escapeHtml(target.name)} (${typeLabel})</option>`;
  }).join('');
  userAudioSettingsFields.innerHTML = `
    <div id="admin-system-volume-controls"></div>
    <div class="user-audio-settings-row"><label for="admin-audio-profile">Audio profile</label><select id="admin-audio-profile">${options(settingsApi.AUDIO_PROFILES, settings.audioProfile, (value) => ({ 'ultra-low': 'Ultra low (5 ms frame)', low: 'Low (10 ms frame)', standard: 'Standard (20 ms frame)' }[value]))}</select></div>
    <div class="user-audio-settings-row"><label for="admin-dim-amount">Dim amount</label><select id="admin-dim-amount">${options(settingsApi.DIM_AMOUNT_DB_OPTIONS, settings.dimAmountDb, (value) => `${value} dB`)}</select></div>
    <label class="user-audio-settings-switch"><span>Dim feeds while speaking</span><span class="admin-switch"><input id="admin-dim-speaking" type="checkbox" role="switch" ${checked('dimFeedsWhileSpeaking')}><span class="admin-switch__track" aria-hidden="true"></span></span></label>
    <label class="user-audio-settings-switch"><span>Dim feeds when addressed</span><span class="admin-switch"><input id="admin-dim-addressed" type="checkbox" role="switch" ${checked('dimWhenAddressed')}><span class="admin-switch__track" aria-hidden="true"></span></span></label>
    <label class="user-audio-settings-switch"><span>Audio auto processing</span><span class="admin-switch"><input id="admin-auto-processing" type="checkbox" role="switch" ${checked('audioAutoProcessing')}><span class="admin-switch__track" aria-hidden="true"></span></span></label>
    <label class="user-audio-settings-switch"><span>Play connection sounds</span><span class="admin-switch"><input id="admin-connection-sounds" type="checkbox" role="switch" ${checked('playConnectionSounds')}><span class="admin-switch__track" aria-hidden="true"></span></span></label>
    <label class="user-audio-settings-switch"><span>Incoming level meters</span><span class="admin-switch"><input id="admin-incoming-levels" type="checkbox" role="switch" ${checked('showIncomingLevels')}><span class="admin-switch__track" aria-hidden="true"></span></span></label>
    <label class="user-audio-settings-switch"><span>Left-hand mode</span><span class="admin-switch"><input id="admin-left-hand" type="checkbox" role="switch" ${checked('leftHandMode')}><span class="admin-switch__track" aria-hidden="true"></span></span></label>
    <label class="user-audio-settings-switch"><span>Lock multiple targets</span><span class="admin-switch"><input id="admin-lock-multiple" type="checkbox" role="switch" ${checked('lockMultipleTargets')}><span class="admin-switch__track" aria-hidden="true"></span></span></label>
    <label class="user-audio-settings-switch"><span>Tap to lock</span><span class="admin-switch"><input id="admin-tap-to-lock" type="checkbox" role="switch" ${checked('tapToLock')}><span class="admin-switch__track" aria-hidden="true"></span></span></label>
    <div class="user-audio-settings-range"><label class="user-audio-settings-range__label" for="admin-mic-gain"><span>Manual mic gain</span><output id="admin-mic-gain-value">${Number(settings.userInputGainDb).toFixed(1)} dB</output></label><input id="admin-mic-gain" type="range" min="-40" max="40" step="0.5" value="${settings.userInputGainDb}"></div>
    <label class="user-audio-settings-switch"><span>Level trigger</span><span class="admin-switch"><input id="admin-level-trigger" type="checkbox" role="switch" ${checked('voiceTriggerEnabled')}><span class="admin-switch__track" aria-hidden="true"></span></span></label>
    <div class="user-audio-settings-row"><label for="admin-level-target">Target</label><select id="admin-level-target"><option value="">Select target</option>${targetOptions}</select></div>
    <div class="user-audio-settings-range"><label class="user-audio-settings-range__label" for="admin-level-threshold"><span>Threshold</span><output id="admin-level-threshold-value">${Number(settings.voiceTriggerThresholdDb).toFixed(1)} dB</output></label><input id="admin-level-threshold" type="range" min="-60" max="-6" step="1" value="${settings.voiceTriggerThresholdDb}"></div>
  `;
  document.getElementById('admin-mic-gain')?.addEventListener('input', (event) => {
    document.getElementById('admin-mic-gain-value').textContent = `${Number(event.target.value).toFixed(1)} dB`;
  });
  document.getElementById('admin-level-threshold')?.addEventListener('input', (event) => {
    document.getElementById('admin-level-threshold-value').textContent = `${Number(event.target.value).toFixed(1)} dB`;
  });
}

async function openUserAudioSettings(userId, userName) {
  clearInterval(systemVolumeTimer);
  editingAudioSettingsUserId = Number(userId);
  userAudioSettingsTitle.textContent = `Audio settings · ${userName}`;
  userAudioSettingsFields.innerHTML = '<div class="setting-meta">Loading…</div>';
  userAudioSettingsSave.disabled = true;
  userAudioSettingsNotice?.classList.add('is-hidden');
  userAudioSettingsError.classList.add('is-hidden');
  userAudioSettingsDialog.classList.remove('is-hidden');
  try {
    const response = await authedFetch(`/admin/users/${userId}/audio-settings`);
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || 'Unable to load audio settings');
    if (editingAudioSettingsUserId !== Number(userId)) return;
    userAudioSettingsNotice?.classList.toggle('is-hidden', !payload.configuredAsBridge);
    renderUserAudioSettingsFields(payload.settings, payload.targets);
    renderSystemVolume(payload.systemVolume);
    systemVolumeTimer = setInterval(() => {
      if (!systemVolumeBusy) void refreshSystemVolume(Number(userId));
    }, 2000);
    userAudioSettingsSave.disabled = false;
  } catch (error) {
    userAudioSettingsFields.innerHTML = '';
    userAudioSettingsError.textContent = error.message;
    userAudioSettingsError.classList.remove('is-hidden');
  }
}

function closeUserAudioSettings() {
  clearInterval(systemVolumeTimer);
  systemVolumeTimer = null;
  editingAudioSettingsUserId = null;
  userAudioSettingsDialog.classList.add('is-hidden');
}

userAudioSettingsForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!editingAudioSettingsUserId) return;
  const tapToLock = document.getElementById('admin-tap-to-lock');
  const settings = window.TalktomeUserAudioSettings.normalizeForSave({
    audioProfile: document.getElementById('admin-audio-profile').value,
    dimAmountDb: Number(document.getElementById('admin-dim-amount').value),
    dimFeedsWhileSpeaking: document.getElementById('admin-dim-speaking').checked,
    dimWhenAddressed: document.getElementById('admin-dim-addressed').checked,
    audioAutoProcessing: document.getElementById('admin-auto-processing').checked,
    playConnectionSounds: document.getElementById('admin-connection-sounds').checked,
    showIncomingLevels: document.getElementById('admin-incoming-levels').checked,
    leftHandMode: document.getElementById('admin-left-hand').checked,
    lockMultipleTargets: document.getElementById('admin-lock-multiple').checked,
    ...(tapToLock.checked !== tapToLock.defaultChecked ? { tapToLock: tapToLock.checked } : {}),
    userInputGainDb: Number(document.getElementById('admin-mic-gain').value),
    voiceTriggerEnabled: document.getElementById('admin-level-trigger').checked,
    voiceTriggerTarget: document.getElementById('admin-level-target').value,
    voiceTriggerThresholdDb: Number(document.getElementById('admin-level-threshold').value),
  });
  userAudioSettingsSave.disabled = true;
  try {
    const response = await authedFetch(`/admin/users/${editingAudioSettingsUserId}/audio-settings`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ settings }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || 'Unable to save audio settings');
    closeUserAudioSettings();
    showMessage('Audio settings saved', 'success', 'users');
  } catch (error) {
    userAudioSettingsError.textContent = error.message;
    userAudioSettingsError.classList.remove('is-hidden');
  } finally {
    userAudioSettingsSave.disabled = false;
  }
});
document.getElementById('user-audio-settings-close')?.addEventListener('click', closeUserAudioSettings);
document.getElementById('user-audio-settings-cancel')?.addEventListener('click', closeUserAudioSettings);
userAudioSettingsDialog?.addEventListener('click', (event) => {
  if (event.target === userAudioSettingsDialog) closeUserAudioSettings();
});

ensureAdminSession();


function renderAdminBridgeAudio(kind, id, direction) {
  const input = direction === 'input';
  const gainId = `bridge-audio-gain-${kind}-${id}-${direction}`;
  return `<div class="bridge-audio-row" data-direction="${direction}" aria-label="${input ? 'Input audio' : 'Output audio'}">
    <div class="bridge-audio-inline">
      <label class="admin-switch"><input type="checkbox" data-muted role="switch"><span class="admin-switch__track" aria-hidden="true"></span><span>Mute</span></label>
      ${input ? '<label class="admin-switch"><input type="checkbox" data-noise-suppression role="switch"><span class="admin-switch__track" aria-hidden="true"></span><span>Noise suppression</span></label>' : ''}
      <div class="bridge-audio-meter"><meter data-meter min="-96" max="0" value="-96" aria-label="${direction} RMS level in dBFS"></meter><span data-meter-label>−∞ dBFS</span></div>
    </div>
    <div class="field-group">
      <label for="${gainId}" title="Audio changes are saved and applied immediately">${input ? 'Input' : 'Output'} gain (dB)</label>
      <input id="${gainId}" aria-label="${direction} gain in dB" data-gain required type="number" min="-40" max="40" step="0.5" value="0" title="Saved and applied immediately">
    </div>
  </div>
  ${input ? '<div class="bridge-audio-tone"><label>Input test tone <select data-test-tone aria-label="Input test tone" title="Replaces input at −20 dBFS RMS; applies immediately"><option value="0">Off</option><option value="400">400 Hz</option><option value="1000">1 kHz</option></select></label></div>' : ''}`;
}
let adminBridgeAudioPolling = false;
async function pollAdminBridgeAudio() {
  if (document.hidden || adminBridgeAudioPolling) return;
  adminBridgeAudioPolling = true;
  try {
    for (const control of document.querySelectorAll('[data-bridge-audio-port]')) {
      if (!control.getClientRects().length) continue;
      const key = control.dataset.bridgeAudioPort;
      const saver = adminFormAutoSavers.get(key.replace(':', '-'));
      if (saver?.busy) continue;
      if (!control.querySelector('input[id^="bridge-enabled-"]')?.checked) continue;
      const [kind, id] = key.split(':');
      try {
        const response = await authedFetch(`/admin/bridge/ports/${kind}/${id}`);
        if (!response.ok) throw new Error('Port audio unavailable; save the Bridge assignment first');
        const data = await response.json();
        if (!control.isConnected || saver?.busy) continue;
        for (const row of control.querySelectorAll('[data-direction]')) {
          const direction = row.dataset.direction;
          const gain = row.querySelector('[data-gain]'); const mute = row.querySelector('[data-muted]');
          const preserve = saver?.hasError(`levels/${direction}`);
          if (!preserve && gain !== document.activeElement) gain.value = data.audioLevels[direction].gainDb;
          if (!preserve && mute !== document.activeElement) mute.checked = data.audioLevels[direction].muted;
          const noise = row.querySelector('[data-noise-suppression]');
          if (!preserve && noise && noise !== document.activeElement) noise.checked = Boolean(data.audioLevels[direction].noiseSuppression);
          const db = data.status?.bridgeOnline ? data.status?.[direction]?.rmsDb ?? -120 : -120;
          row.querySelector('[data-meter]').value = Math.max(-96, Math.min(0, db));
          row.querySelector('[data-meter-label]').textContent = db <= -96 ? '−∞ dBFS' : `${db.toFixed(1)} dBFS`;
        }
        const tone = control.querySelector('[data-test-tone]');
        if (!saver?.hasError('tone') && tone !== document.activeElement) tone.value = String(data.status?.testToneHz || 0);
        control.querySelector('[data-port-state]').textContent = [data.status?.state, ...bridgePortProblems(data.status)].filter(Boolean).join(' · ');
      } catch (error) { control.querySelector('[data-port-state]').textContent = error.message; }
    }
  } finally { adminBridgeAudioPolling = false; }
}
setInterval(pollAdminBridgeAudio, 500);
