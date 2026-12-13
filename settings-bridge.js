(() => {
  const STORAGE_KEY = 'myaewSettings';
  const DISCOVERED_KEY = 'myaewDiscoveredSections';

  const DEFAULT_CUSTOM_SECTIONS = [
    'continue-watching',
    'whats-new',
    'live-upcoming',
    'upcoming-ppvs',
    'dynamite-collision',
    'ring-of-honor',
    'ppv-archive',
  ];

  const DEFAULT_SETTINGS = {
    homescreenUI: true,
    mediaUI: true,
    speedController: true,
    mediaScope: 'video',
    speedScope: 'all',
    hideHero: true,
    hideFastChannel: true,
    hidePromoBanners: true,
    enableContinueWatching: true,
    homescreenMode: 'default',
    customSections: DEFAULT_CUSTOM_SECTIONS.slice(),
    showCustomHubBar: false,
  };

  let currentSettings = { ...DEFAULT_SETTINGS };
  let lastDiscoveredJson = '';

  function normalizeSettings(raw) {
    const merged = { ...DEFAULT_SETTINGS, ...(raw || {}) };
    if (!Array.isArray(merged.customSections)) {
      merged.customSections = DEFAULT_CUSTOM_SECTIONS.slice();
    }
    if (merged.homescreenMode !== 'custom') {
      merged.homescreenMode = 'default';
    }
    return merged;
  }

  function publishSettings(settings) {
    currentSettings = normalizeSettings(settings);
    const root = document.documentElement;
    if (root) {
      root.dataset.myaewSettings = JSON.stringify(currentSettings);
    }
    window.dispatchEvent(new Event('myaew:settings-updated'));
  }

  function loadSettings() {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
      publishSettings(DEFAULT_SETTINGS);
      return;
    }
    chrome.storage.local.get([STORAGE_KEY], (result) => {
      if (chrome.runtime && chrome.runtime.lastError) {
        publishSettings(DEFAULT_SETTINGS);
        return;
      }
      publishSettings(result[STORAGE_KEY]);
    });
  }

  publishSettings(DEFAULT_SETTINGS);
  loadSettings();

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes[STORAGE_KEY]) {
        publishSettings(changes[STORAGE_KEY].newValue);
      }
    });
  }

  window.addEventListener('myaew:request-settings', () => {
    publishSettings(currentSettings);
  });

  window.addEventListener('myaew:update-settings', (e) => {
    if (!e || !e.detail || typeof e.detail !== 'object') return;
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
    const next = normalizeSettings({ ...currentSettings, ...e.detail });
    currentSettings = next;
    chrome.storage.local.set({ [STORAGE_KEY]: next });
  });

  window.addEventListener('myaew:sections-discovered', (e) => {
    const incoming = e && Array.isArray(e.detail) ? e.detail : null;
    if (!incoming || !incoming.length) return;
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;

    const json = JSON.stringify(incoming);
    if (json === lastDiscoveredJson) return;
    lastDiscoveredJson = json;

    chrome.storage.local.get([DISCOVERED_KEY], (res) => {
      if (chrome.runtime && chrome.runtime.lastError) return;
      const existing = Array.isArray(res[DISCOVERED_KEY]) ? res[DISCOVERED_KEY] : [];
      const map = new Map();
      existing.forEach((item) => {
        if (item && item.id) map.set(item.id, item);
      });
      let changed = false;
      incoming.forEach((item) => {
        if (!item || !item.id || !item.label) return;
        const prev = map.get(item.id);
        if (!prev || prev.label !== item.label || prev.category !== item.category) {
          map.set(item.id, {
            id: String(item.id),
            label: String(item.label),
            category: String(item.category || 'aew'),
          });
          changed = true;
        }
      });
      if (changed) {
        chrome.storage.local.set({ [DISCOVERED_KEY]: Array.from(map.values()) });
      }
    });
  });
})();