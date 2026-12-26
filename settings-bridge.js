(() => {
  const STORAGE_KEY = 'myaewSettings';
  const DISCOVERED_KEY = 'myaewDiscoveredSections';
  const SPOILER_CACHE_KEY = 'myaewSpoilerDateCache';
  const SPOILER_BOOT_LS_KEY = 'myaew_spoiler_boot';
  const MAX_CACHE_ENTRIES = 2500;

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
    spoilerPreventionEnabled: false,
    spoilerCutoffDate: '',
    videoZoomEnabled: true,
    videoZoomFilled: false,
  };

  let currentSettings = { ...DEFAULT_SETTINGS };
  let lastDiscoveredJson = '';
  let hasLoadedFromStorage = false;

  function getLocalTodayStr() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function isValidDateStr(val) {
    return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);
  }

  function applySpoilerRootClasses(enabled, cutoffDate) {
    const root = document.documentElement;
    if (!root) return;
    const active = Boolean(enabled);
    const effectiveCutoff = isValidDateStr(cutoffDate) ? cutoffDate : getLocalTodayStr();
    const isPast = active && effectiveCutoff < getLocalTodayStr();
    root.classList.toggle('myaew-spoiler-active', active);
    root.classList.toggle('myaew-spoiler-past', isPast);
    if (active) {
      root.dataset.myaewSpoilerCutoff = effectiveCutoff;
    } else {
      delete root.dataset.myaewSpoilerCutoff;
    }
  }

  function writeSpoilerBootCache(enabled, cutoffDate) {
    try {
      localStorage.setItem(
        SPOILER_BOOT_LS_KEY,
        JSON.stringify({
          enabled: Boolean(enabled),
          cutoffDate: isValidDateStr(cutoffDate) ? cutoffDate : '',
        })
      );
    } catch (e) {}
  }

  function applySyncSpoilerBoot() {
    try {
      const raw = localStorage.getItem(SPOILER_BOOT_LS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.enabled) {
        applySpoilerRootClasses(true, parsed.cutoffDate);
      }
    } catch (e) {}
  }

  function normalizeSettings(raw) {
    const merged = { ...DEFAULT_SETTINGS, ...(raw || {}) };
    if (!Array.isArray(merged.customSections)) {
      merged.customSections = DEFAULT_CUSTOM_SECTIONS.slice();
    }
    if (merged.homescreenMode !== 'custom') {
      merged.homescreenMode = 'default';
    }
    merged.spoilerPreventionEnabled = Boolean(merged.spoilerPreventionEnabled);
    merged.spoilerCutoffDate = isValidDateStr(merged.spoilerCutoffDate)
      ? merged.spoilerCutoffDate
      : '';
    if (merged.spoilerPreventionEnabled && !merged.spoilerCutoffDate) {
      merged.spoilerCutoffDate = getLocalTodayStr();
    }
    merged.videoZoomEnabled =
      raw && typeof raw.videoZoomEnabled === 'boolean'
        ? raw.videoZoomEnabled
        : DEFAULT_SETTINGS.videoZoomEnabled;
    merged.videoZoomFilled = Boolean(merged.videoZoomFilled);
    return merged;
  }

  function publishSettings(settings, persistBoot = false) {
    currentSettings = normalizeSettings(settings);
    const root = document.documentElement;
    if (root) {
      root.dataset.myaewSettings = JSON.stringify(currentSettings);
    }
    if (persistBoot) {
      applySpoilerRootClasses(
        currentSettings.spoilerPreventionEnabled,
        currentSettings.spoilerCutoffDate
      );
      writeSpoilerBootCache(
        currentSettings.spoilerPreventionEnabled,
        currentSettings.spoilerCutoffDate
      );
    }
    window.dispatchEvent(new Event('myaew:settings-updated'));
  }

  function loadSettings() {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
      hasLoadedFromStorage = true;
      publishSettings(DEFAULT_SETTINGS, true);
      return;
    }
    chrome.storage.local.get([STORAGE_KEY], (result) => {
      hasLoadedFromStorage = true;
      if (chrome.runtime && chrome.runtime.lastError) {
        publishSettings(DEFAULT_SETTINGS, true);
        return;
      }
      publishSettings(result[STORAGE_KEY], true);
    });
  }

  applySyncSpoilerBoot();
  publishSettings(DEFAULT_SETTINGS, false);
  loadSettings();

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes[STORAGE_KEY]) {
        hasLoadedFromStorage = true;
        publishSettings(changes[STORAGE_KEY].newValue, true);
      }
    });
  }

  window.addEventListener('myaew:request-settings', () => {
    publishSettings(currentSettings, hasLoadedFromStorage);
  });

  window.addEventListener('myaew:update-settings', (e) => {
    if (!e || !e.detail || typeof e.detail !== 'object') return;
    const next = normalizeSettings({ ...currentSettings, ...e.detail });
    currentSettings = next;
    publishSettings(next, true);
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
    chrome.storage.local.set({ [STORAGE_KEY]: next });
  });

  function trimCacheMap(obj) {
    if (!obj || typeof obj !== 'object') return {};
    const entries = Object.entries(obj).filter(
      ([k, v]) => typeof k === 'string' && k.length > 0 && isValidDateStr(v)
    );
    if (entries.length <= MAX_CACHE_ENTRIES) {
      return Object.fromEntries(entries);
    }
    return Object.fromEntries(entries.slice(entries.length - MAX_CACHE_ENTRIES));
  }

  window.addEventListener('myaew:request-spoiler-cache', () => {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
    chrome.storage.local.get([SPOILER_CACHE_KEY], (res) => {
      if (chrome.runtime && chrome.runtime.lastError) return;
      const stored = res[SPOILER_CACHE_KEY] || { byTitle: {}, byImg: {} };
      const root = document.documentElement;
      if (root) {
        root.dataset.myaewSpoilerCache = JSON.stringify({
          byTitle: stored.byTitle || {},
          byImg: stored.byImg || {},
        });
      }
      window.dispatchEvent(new Event('myaew:spoiler-cache-loaded'));
    });
  });

  window.addEventListener('myaew:save-spoiler-cache', (e) => {
    const incoming = e && e.detail && typeof e.detail === 'object' ? e.detail : null;
    if (!incoming) return;
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;

    chrome.storage.local.get([SPOILER_CACHE_KEY], (res) => {
      if (chrome.runtime && chrome.runtime.lastError) return;
      const existing = res[SPOILER_CACHE_KEY] || { byTitle: {}, byImg: {} };
      const nextByTitle = trimCacheMap({ ...(existing.byTitle || {}), ...(incoming.byTitle || {}) });
      const nextByImg = trimCacheMap({ ...(existing.byImg || {}), ...(incoming.byImg || {}) });
      chrome.storage.local.set({
        [SPOILER_CACHE_KEY]: { byTitle: nextByTitle, byImg: nextByImg },
      });
    });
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