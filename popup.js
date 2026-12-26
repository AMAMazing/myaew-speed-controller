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
    spoilerPreventionEnabled: false,
    spoilerCutoffDate: '',
    videoZoomEnabled: true,
    videoZoomFilled: false,
  };

  const BUILTIN_SECTIONS = [
    { id: 'continue-watching', label: 'Continue Watching', category: 'essentials' },
    { id: 'hero', label: 'Hero Banner', category: 'essentials' },
    { id: 'promo-banners', label: 'Promo Banners', category: 'essentials' },
    { id: 'live-upcoming', label: 'Live & Upcoming', category: 'live' },
    { id: 'fast-channel', label: 'AEW FAST Channel', category: 'live' },
    { id: 'broadcast-schedule', label: 'Broadcast Schedule', category: 'live' },
    { id: 'whats-new', label: "What's New", category: 'aew' },
    { id: 'featured-spotlight', label: 'Featured Spotlight', category: 'aew' },
    { id: 'dynamite-collision', label: 'Dynamite & Collision', category: 'aew' },
    { id: 'ring-of-honor', label: 'Ring of Honor', category: 'aew' },
    { id: 'memorable-matches', label: 'Memorable Matches', category: 'aew' },
    { id: 'blood-and-guts', label: 'Blood & Guts', category: 'aew' },
    { id: 'dark-elevation', label: 'Dark & Elevation', category: 'aew' },
    { id: 'upcoming-ppvs', label: 'Upcoming Live PPVs', category: 'ppv' },
    { id: 'featured-event', label: 'Featured Event', category: 'ppv' },
    { id: 'classic-ppv-matches', label: 'Classic PPV Matches', category: 'ppv' },
    { id: 'yearly-ppvs', label: 'Yearly PPVs', category: 'ppv' },
    { id: 'ppv-archive', label: 'PPV Archive', category: 'ppv' },
    { id: 'previous-ppvs', label: 'Partner & Previous PPVs', category: 'ppv' },
    { id: 'toni-storm-tapes', label: 'Toni Storm Tapes', category: 'originals' },
    { id: 'close-up', label: 'Close Up w/ Renee', category: 'originals' },
    { id: 'hey-ew', label: 'Hey! (EW)', category: 'originals' },
    { id: 'podcasts', label: 'Podcasts', category: 'originals' },
    { id: 'upcoming-gcw', label: 'GCW on MyAEW', category: 'indies' },
    { id: 'cmll', label: 'CMLL Lucha Libre', category: 'indies' },
    { id: 'maple-leaf-pro', label: 'Maple Leaf Pro', category: 'indies' },
    { id: 'pro-wrestling-eve', label: 'Pro-Wrestling: EVE', category: 'indies' },
    { id: '1fw', label: '1FW (Atlanta)', category: 'indies' },
    { id: 'myaew-plus-spotlight', label: 'Partner Spotlight', category: 'indies' },
  ];

  const CATEGORY_TABS = [
    { id: 'all', label: 'All' },
    { id: 'essentials', label: 'Extras' },
    { id: 'live', label: 'Live' },
    { id: 'aew', label: 'AEW TV' },
    { id: 'ppv', label: 'PPVs' },
    { id: 'originals', label: 'Originals' },
    { id: 'indies', label: 'Partners' },
  ];

  let state = { ...DEFAULT_SETTINGS, customSections: DEFAULT_CUSTOM_SECTIONS.slice() };
  let discoveredSections = [];
  let activeCatalogCategory = 'all';
  let statusTimer = null;

  const toggleIds = [
    'homescreenUI',
    'mediaUI',
    'videoZoomEnabled',
    'speedController',
    'spoilerPreventionEnabled',
  ];
  const optionIds = [
    'hideHero',
    'hideFastChannel',
    'hidePromoBanners',
    'enableContinueWatching',
    'showCustomHubBar',
  ];

  const statusText = document.getElementById('status-text');
  const versionBadge = document.getElementById('version-badge');
  const resetBtn = document.getElementById('reset-btn');
  const homescreenModeBadge = document.getElementById('badge-homescreenMode');
  const mediaScopeBadge = document.getElementById('badge-mediaScope');
  const videoZoomBadge = document.getElementById('badge-videoZoom');
  const videoZoomToggleBtn = document.getElementById('btn-videoZoom-toggle');
  const videoZoomHint = document.getElementById('zoom-status-hint');
  const speedScopeBadge = document.getElementById('badge-speedScope');
  const spoilerDateBadge = document.getElementById('badge-spoilerDate');
  const spoilerDateInput = document.getElementById('input-spoilerCutoffDate');
  const spoilerPrevBtn = document.getElementById('btn-spoiler-prev');
  const spoilerNextBtn = document.getElementById('btn-spoiler-next');
  const spoilerTodayBtn = document.getElementById('btn-spoiler-today');
  const spoilerStatusHint = document.getElementById('spoiler-status-hint');
  const defaultPanel = document.getElementById('homescreen-default-panel');
  const customPanel = document.getElementById('homescreen-custom-panel');
  const selectedCountEl = document.getElementById('custom-selected-count');
  const selectedListEl = document.getElementById('custom-selected-list');
  const catFiltersEl = document.getElementById('custom-cat-filters');
  const catalogListEl = document.getElementById('custom-catalog-list');

  if (versionBadge && chrome.runtime && chrome.runtime.getManifest) {
    versionBadge.textContent = 'v' + chrome.runtime.getManifest().version;
  }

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

  function stepDateStr(dateStr, deltaDays) {
    const base = isValidDateStr(dateStr) ? dateStr : getLocalTodayStr();
    const [y, m, d] = base.split('-').map(Number);
    const dt = new Date(y, m - 1, d + deltaDays);
    const ny = dt.getFullYear();
    const nm = String(dt.getMonth() + 1).padStart(2, '0');
    const nd = String(dt.getDate()).padStart(2, '0');
    return `${ny}-${nm}-${nd}`;
  }

  function formatShortDate(dateStr) {
    if (!isValidDateStr(dateStr)) return '';
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  function getCatalog() {
    const map = new Map();
    BUILTIN_SECTIONS.forEach((s) => map.set(s.id, { ...s }));
    discoveredSections.forEach((s) => {
      if (!s || !s.id || !s.label) return;
      if (!map.has(s.id)) {
        map.set(s.id, { id: s.id, label: s.label, category: s.category || 'aew' });
      }
    });
    return Array.from(map.values());
  }

  function showSavedStatus(label = 'Saved & applied') {
    if (!statusText) return;
    statusText.textContent = label;
    statusText.classList.add('saved');
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => {
      statusText.textContent = 'Changes apply live';
      statusText.classList.remove('saved');
    }, 1600);
  }

  function renderBuilder() {
    const catalog = getCatalog();
    const labelById = new Map(catalog.map((c) => [c.id, c.label]));
    const selected = Array.isArray(state.customSections) ? state.customSections : [];
    const selectedSet = new Set(selected);

    if (selectedCountEl) {
      selectedCountEl.textContent = `${selected.length} selected`;
    }

    if (selectedListEl) {
      selectedListEl.innerHTML = '';
      if (selected.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'selected-empty';
        empty.textContent = 'Blank homescreen — pick sections below to build your own layout.';
        selectedListEl.appendChild(empty);
      } else {
        selected.forEach((id, idx) => {
          const row = document.createElement('div');
          row.className = 'selected-item';

          const num = document.createElement('span');
          num.className = 'selected-item-idx';
          num.textContent = String(idx + 1);

          const title = document.createElement('span');
          title.className = 'selected-item-title';
          title.textContent = labelById.get(id) || id.replace(/^custom:/, '').replace(/-/g, ' ');

          const btns = document.createElement('div');
          btns.className = 'selected-item-btns';

          const up = document.createElement('button');
          up.type = 'button';
          up.className = 'order-btn';
          up.title = 'Move up';
          up.textContent = '↑';
          up.disabled = idx === 0;
          up.addEventListener('click', () => moveSection(idx, -1));

          const down = document.createElement('button');
          down.type = 'button';
          down.className = 'order-btn';
          down.title = 'Move down';
          down.textContent = '↓';
          down.disabled = idx === selected.length - 1;
          down.addEventListener('click', () => moveSection(idx, 1));

          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'order-btn remove';
          del.title = 'Remove section';
          del.textContent = '×';
          del.addEventListener('click', () => toggleSection(id));

          btns.append(up, down, del);
          row.append(num, title, btns);
          selectedListEl.appendChild(row);
        });
      }
    }

    if (catFiltersEl) {
      catFiltersEl.innerHTML = '';
      CATEGORY_TABS.forEach((tab) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cat-pill' + (activeCatalogCategory === tab.id ? ' active' : '');
        btn.textContent = tab.label;
        btn.addEventListener('click', () => {
          activeCatalogCategory = tab.id;
          renderBuilder();
        });
        catFiltersEl.appendChild(btn);
      });
    }

    if (catalogListEl) {
      catalogListEl.innerHTML = '';
      const filtered = catalog.filter(
        (item) => activeCatalogCategory === 'all' || item.category === activeCatalogCategory
      );
      filtered.forEach((item) => {
        const isActive = selectedSet.has(item.id);
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'catalog-chip' + (isActive ? ' active' : '');
        chip.textContent = (isActive ? '✓ ' : '+ ') + item.label;
        chip.addEventListener('click', () => toggleSection(item.id));
        catalogListEl.appendChild(chip);
      });
    }
  }

  function toggleSection(id) {
    const list = Array.isArray(state.customSections) ? state.customSections.slice() : [];
    const idx = list.indexOf(id);
    if (idx >= 0) list.splice(idx, 1);
    else list.push(id);
    state.customSections = list;
    saveState();
  }

  function moveSection(index, delta) {
    const list = Array.isArray(state.customSections) ? state.customSections.slice() : [];
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    const [item] = list.splice(index, 1);
    list.splice(target, 0, item);
    state.customSections = list;
    saveState();
  }

  function renderVideoZoomControls() {
    const enabled = Boolean(state.videoZoomEnabled);
    const filled = enabled && Boolean(state.videoZoomFilled);

    if (videoZoomBadge) {
      if (!enabled) {
        videoZoomBadge.textContent = 'Off';
      } else {
        videoZoomBadge.textContent = filled ? 'Filled' : 'Original';
      }
    }

    if (videoZoomToggleBtn) {
      videoZoomToggleBtn.textContent = filled ? 'Zoom Out (Fit)' : 'Zoom to Fill';
      videoZoomToggleBtn.classList.toggle('active', filled);
      videoZoomToggleBtn.setAttribute('aria-pressed', String(filled));
    }

    if (videoZoomHint) {
      videoZoomHint.textContent = filled
        ? 'Filled to screen edges — pinch in or click to zoom out'
        : 'Pinch out on video to fill, pinch in to zoom out';
      videoZoomHint.classList.toggle('is-filled', filled);
    }
  }

  function renderSpoilerControls() {
    const todayStr = getLocalTodayStr();
    const enabled = Boolean(state.spoilerPreventionEnabled);
    const cutoff = isValidDateStr(state.spoilerCutoffDate) ? state.spoilerCutoffDate : todayStr;
    const isPast = cutoff < todayStr;

    if (spoilerDateBadge) {
      if (!enabled) {
        spoilerDateBadge.textContent = 'Off';
      } else if (cutoff === todayStr) {
        spoilerDateBadge.textContent = 'Today';
      } else {
        spoilerDateBadge.textContent = formatShortDate(cutoff);
      }
    }

    if (spoilerDateInput && spoilerDateInput.value !== cutoff) {
      spoilerDateInput.value = cutoff;
    }

    if (spoilerStatusHint) {
      if (isPast) {
        spoilerStatusHint.textContent = `Hiding spoilers after ${formatShortDate(cutoff)}`;
      } else if (cutoff === todayStr) {
        spoilerStatusHint.textContent = 'Showing content up to today';
      } else {
        spoilerStatusHint.textContent = `Showing content up to ${formatShortDate(cutoff)}`;
      }
      spoilerStatusHint.classList.toggle('is-past', isPast);
    }

    if (spoilerTodayBtn) {
      spoilerTodayBtn.disabled = cutoff === todayStr;
      spoilerTodayBtn.style.opacity = cutoff === todayStr ? '0.45' : '';
    }
  }

  function render() {
    toggleIds.forEach((key) => {
      const input = document.getElementById('toggle-' + key);
      const card = document.querySelector(`.feature-card[data-feature="${key}"]`);
      if (input) input.checked = Boolean(state[key]);
      if (card) card.classList.toggle('is-disabled', !state[key]);
    });

    optionIds.forEach((key) => {
      const input = document.getElementById('opt-' + key);
      if (input) input.checked = Boolean(state[key]);
    });

    document.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', state[btn.dataset.key] === btn.dataset.val);
    });

    const isCustom = state.homescreenMode === 'custom';
    if (homescreenModeBadge) {
      homescreenModeBadge.textContent = isCustom
        ? `Custom (${state.customSections.length})`
        : 'Default';
    }
    if (defaultPanel) defaultPanel.hidden = isCustom;
    if (customPanel) customPanel.hidden = !isCustom;

    if (mediaScopeBadge) {
      mediaScopeBadge.textContent = state.mediaScope === 'any' ? 'Any Player' : 'Video Pages';
    }
    if (speedScopeBadge) {
      speedScopeBadge.textContent = state.speedScope === 'video' ? 'Video Only' : 'All MyAEW';
    }

    renderVideoZoomControls();
    renderSpoilerControls();

    if (isCustom) renderBuilder();
  }

  function saveState(label) {
    render();
    chrome.storage.local.set({ [STORAGE_KEY]: state }, () => {
      showSavedStatus(label);
    });
  }

  toggleIds.forEach((key) => {
    const input = document.getElementById('toggle-' + key);
    if (!input) return;
    input.addEventListener('change', () => {
      state[key] = input.checked;
      if (key === 'spoilerPreventionEnabled' && state[key] && !isValidDateStr(state.spoilerCutoffDate)) {
        state.spoilerCutoffDate = getLocalTodayStr();
      }
      if (key === 'videoZoomEnabled' && !state[key]) {
        state.videoZoomFilled = false;
      }
      saveState();
    });
  });

  optionIds.forEach((key) => {
    const input = document.getElementById('opt-' + key);
    if (!input) return;
    input.addEventListener('change', () => {
      state[key] = input.checked;
      saveState();
    });
  });

  document.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const { key, val } = btn.dataset;
      if (state[key] === val) return;
      state[key] = val;
      saveState();
    });
  });

  videoZoomToggleBtn?.addEventListener('click', () => {
    if (!state.videoZoomEnabled) return;
    state.videoZoomFilled = !state.videoZoomFilled;
    saveState(state.videoZoomFilled ? 'Zoomed to fill' : 'Reset to original');
  });

  spoilerPrevBtn?.addEventListener('click', () => {
    state.spoilerCutoffDate = stepDateStr(state.spoilerCutoffDate, -1);
    saveState(`Up to ${formatShortDate(state.spoilerCutoffDate)}`);
  });

  spoilerNextBtn?.addEventListener('click', () => {
    state.spoilerCutoffDate = stepDateStr(state.spoilerCutoffDate, 1);
    saveState(`Up to ${formatShortDate(state.spoilerCutoffDate)}`);
  });

  spoilerDateInput?.addEventListener('change', () => {
    if (!isValidDateStr(spoilerDateInput.value)) return;
    state.spoilerCutoffDate = spoilerDateInput.value;
    saveState(`Up to ${formatShortDate(state.spoilerCutoffDate)}`);
  });

  spoilerTodayBtn?.addEventListener('click', () => {
    state.spoilerCutoffDate = getLocalTodayStr();
    saveState('Reset to today');
  });

  document.getElementById('btn-start-blank')?.addEventListener('click', () => {
    state.customSections = [];
    saveState('Started blank');
  });

  document.getElementById('btn-load-starter')?.addEventListener('click', () => {
    state.customSections = DEFAULT_CUSTOM_SECTIONS.slice();
    saveState('Starter layout loaded');
  });

  document.getElementById('btn-select-all')?.addEventListener('click', () => {
    state.customSections = getCatalog().map((s) => s.id);
    saveState('All sections added');
  });

  resetBtn?.addEventListener('click', () => {
    state = { ...DEFAULT_SETTINGS, customSections: DEFAULT_CUSTOM_SECTIONS.slice() };
    saveState('Defaults restored');
  });

  function applyLoadedState(rawSettings, rawDiscovered) {
    const merged = { ...DEFAULT_SETTINGS, ...(rawSettings || {}) };
    if (!Array.isArray(merged.customSections)) {
      merged.customSections = DEFAULT_CUSTOM_SECTIONS.slice();
    }
    if (merged.homescreenMode !== 'custom') merged.homescreenMode = 'default';
    merged.spoilerPreventionEnabled = Boolean(merged.spoilerPreventionEnabled);
    merged.spoilerCutoffDate = isValidDateStr(merged.spoilerCutoffDate)
      ? merged.spoilerCutoffDate
      : '';
    if (merged.spoilerPreventionEnabled && !merged.spoilerCutoffDate) {
      merged.spoilerCutoffDate = getLocalTodayStr();
    }
    merged.videoZoomEnabled =
      rawSettings && typeof rawSettings.videoZoomEnabled === 'boolean'
        ? rawSettings.videoZoomEnabled
        : DEFAULT_SETTINGS.videoZoomEnabled;
    merged.videoZoomFilled = Boolean(merged.videoZoomFilled);
    state = merged;
    discoveredSections = Array.isArray(rawDiscovered) ? rawDiscovered : [];
    render();
  }

  chrome.storage.local.get([STORAGE_KEY, DISCOVERED_KEY], (res) => {
    applyLoadedState(res[STORAGE_KEY], res[DISCOVERED_KEY]);
  });

  if (chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes[STORAGE_KEY] || changes[DISCOVERED_KEY]) {
        applyLoadedState(
          changes[STORAGE_KEY] ? changes[STORAGE_KEY].newValue : state,
          changes[DISCOVERED_KEY] ? changes[DISCOVERED_KEY].newValue : discoveredSections
        );
      }
    });
  }
})();