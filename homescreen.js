(() => {
  if (window.self !== window.top) return;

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
    hideHero: true,
    hideFastChannel: true,
    hidePromoBanners: true,
    enableContinueWatching: true,
    homescreenMode: 'default',
    customSections: DEFAULT_CUSTOM_SECTIONS.slice(),
    showCustomHubBar: false,
  };

  let settings = { ...DEFAULT_SETTINGS };

  function readSettings() {
    try {
      const raw = document.documentElement?.dataset?.myaewSettings;
      if (raw) {
        const parsed = JSON.parse(raw);
        const merged = { ...DEFAULT_SETTINGS, ...parsed };
        if (!Array.isArray(merged.customSections)) {
          merged.customSections = DEFAULT_CUSTOM_SECTIONS.slice();
        }
        return merged;
      }
    } catch (e) {}
    return { ...DEFAULT_SETTINGS };
  }

  const HERO_ID = 'fc7b02e2-2c71-44c3-81bd-11cd3e6348ab_block';
  const ROW_SELECTOR = 'main > div > div.w-full.flex.flex-col';
  const FAST_RE = /watch aew fast channel/i;
  const PROMO_TITLE_RE = /coming soon|click here!/i;

  function isHomeRoute() {
    const path = (window.location.pathname || '/').replace(/\/+$/, '') || '/';
    return path === '/';
  }

  function toTitleCase(str) {
    return str
      .toLowerCase()
      .replace(/\b([a-z])/g, (m, c) => c.toUpperCase())
      .replace(/\b(Aew|Roh|Gcw|Cmll|Ppv|Ppvs|Myaew|Tv|1fw|Mlp|Eve|Uwn|Wxw|Tjpw)\b/g, (m) => m.toUpperCase());
  }

  function slugify(str) {
    return str
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
  }

  const SECTION_RULES = [
    { id: 'whats-new', match: /what's new/i, order: 10, category: 'aew', cleanTitle: () => "What's New" },
    { id: 'live-upcoming', match: /live\s*&\s*upcoming/i, order: 15, category: 'live', cleanTitle: () => 'Live & Upcoming' },
    {
      id: 'featured-event',
      match: /on sale now/i,
      order: 20,
      category: 'ppv',
      cleanTitle: (raw) => {
        const base = raw.replace(/\s*on sale now!?\s*$/i, '').trim();
        return base ? `Featured Event: ${toTitleCase(base)}` : 'Featured Event';
      },
    },
    {
      id: 'classic-ppv-matches',
      match: /relive classic|before the .*ppv/i,
      order: 22,
      category: 'ppv',
      cleanTitle: (raw) => {
        const m = raw.match(/relive classic\s+(.+?)\s+matches/i);
        return m ? `Classic ${m[1].trim()} Matches` : raw;
      },
    },
    { id: 'upcoming-ppvs', match: /upcoming.*(pay[- ]per[- ]views?|ppvs?)/i, order: 25, category: 'ppv', cleanTitle: () => 'Upcoming Live PPVs' },
    { id: 'dynamite-collision', match: /dynamite\s*&\s*collision/i, order: 30, category: 'aew', cleanTitle: () => 'Dynamite & Collision' },
    { id: 'ring-of-honor', match: /ring of honor|\broh\b/i, order: 31, category: 'aew', cleanTitle: () => 'Ring of Honor' },
    {
      id: 'yearly-ppvs',
      match: /\b(20\d{2})\s+ppvs?\b/i,
      order: 35,
      category: 'ppv',
      cleanTitle: (raw) => {
        const m = raw.match(/\b(20\d{2})\b/);
        return m ? `${m[1]} Pay-Per-Views` : 'Pay-Per-Views';
      },
    },
    { id: 'ppv-archive', match: /ppv archive/i, order: 40, category: 'ppv', cleanTitle: () => 'PPV Archive' },
    { id: 'previous-ppvs', match: /previous ppv events/i, order: 45, category: 'ppv', cleanTitle: () => 'Partner & Previous PPVs' },
    { id: 'memorable-matches', match: /memorable matches/i, order: 55, category: 'aew', cleanTitle: () => 'Memorable Matches' },
    { id: 'blood-and-guts', match: /blood (?:and|&) guts/i, order: 60, category: 'aew', cleanTitle: () => 'Blood & Guts' },
    { id: 'dark-elevation', match: /dark\s*&\s*elevation/i, order: 70, category: 'aew', cleanTitle: () => 'Dark & Elevation' },
    { id: 'toni-storm-tapes', match: /toni storm tapes/i, order: 72, category: 'originals', cleanTitle: () => 'Toni Storm Tapes' },
    { id: 'close-up', match: /close up/i, order: 75, category: 'originals', cleanTitle: () => 'Close Up w/ Renee Paquette' },
    { id: 'hey-ew', match: /hey!\s*\(ew\)/i, order: 80, category: 'originals', cleanTitle: () => 'Hey! (EW)' },
    { id: 'podcasts', match: /podcasts/i, order: 85, category: 'originals', cleanTitle: () => 'Podcasts' },
    { id: 'upcoming-gcw', match: /upcoming\s+gcw|\bgcw\b/i, order: 88, category: 'indies', cleanTitle: () => 'Upcoming GCW on MyAEW' },
    { id: 'cmll', match: /cmll/i, order: 90, category: 'indies', cleanTitle: () => 'CMLL Lucha Libre' },
    { id: 'maple-leaf-pro', match: /maple leaf pro/i, order: 95, category: 'indies', cleanTitle: () => 'Maple Leaf Pro Wrestling' },
    { id: 'pro-wrestling-eve', match: /pro[- ]?wrestling:\s*eve/i, order: 100, category: 'indies', cleanTitle: () => 'Pro-Wrestling: EVE' },
    { id: '1fw', match: /1fw/i, order: 105, category: 'indies', cleanTitle: () => '1FW (Atlanta)' },
    { id: 'myaew-plus-spotlight', match: /myaew\+\s*matches/i, order: 110, category: 'indies', cleanTitle: () => 'MyAEW+ Partner Spotlight' },
    { id: 'broadcast-schedule', match: /full schedule/i, order: 130, category: 'live', cleanTitle: () => 'Broadcast Schedule' },
  ];

  // ------------------------------------------------------------------ 1. SCOPED CSS
  function injectStyles() {
    if (!document.getElementById('myaew-plus-font')) {
      const font = document.createElement('link');
      font.id = 'myaew-plus-font';
      font.rel = 'stylesheet';
      font.href =
        'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=Barlow:wght@400;500;600&display=swap';
      (document.head || document.documentElement).appendChild(font);
    }

    if (document.getElementById('myaew-plus-styles')) return;

    const style = document.createElement('style');
    style.id = 'myaew-plus-styles';
    style.textContent = `
      html.myaew-home-active {
        --aew-bg: #0a0a0b;
        --aew-bg-lift: #101012;
        --aew-surface: #16161a;
        --aew-surface-2: #1f1f25;
        --aew-gold: #f2c230;
        --aew-gold-dim: #b88f1c;
        --aew-gold-soft: rgba(242, 194, 48, 0.14);
        --aew-line: rgba(255, 255, 255, 0.08);
        --aew-line-strong: rgba(255, 255, 255, 0.16);
        --aew-text: #f4f4f5;
        --aew-muted: #8b8d96;
        --aew-display: 'Barlow Condensed', 'Arial Narrow', 'Helvetica Neue', system-ui, sans-serif;
        --aew-body: 'Barlow', 'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif;
        --aew-edge: 24px;
        --aew-radius: 8px;
        --aew-ease: cubic-bezier(0.22, 0.8, 0.24, 1);
      }

      html.myaew-home-active,
      html.myaew-home-active body {
        background-color: var(--aew-bg) !important;
        background-image: linear-gradient(180deg, var(--aew-bg-lift) 0, var(--aew-bg) 420px) !important;
        background-repeat: no-repeat !important;
        overflow-x: clip !important;
      }

      html.myaew-home-active .myaew-hidden { display: none !important; }
      html.myaew-cinema-active #myaew-hub-bar { display: none !important; }

      /* Keep pending Vue lazy-load sentinels in layout (never display:none) so IntersectionObserver fires */
      html.myaew-home-active .myaew-pending-stealth {
        height: 6px !important;
        min-height: 6px !important;
        max-height: 6px !important;
        overflow: hidden !important;
        opacity: 0 !important;
        pointer-events: none !important;
        margin: 0 !important;
        padding: 0 !important;
      }
      html.myaew-home-active .myaew-pending-stealth * {
        min-height: 0 !important;
      }

      /* Fix site lazy-load opacity/transform stall after reordering */
      html.myaew-home-active main > div > div > div.w-full.flex.flex-col.relative:not(.myaew-pending-stealth) {
        opacity: 1 !important;
        transform: none !important;
      }

      /* Hide native scrollbars under carousels */
      html.myaew-home-active .schedule-carousel *,
      html.myaew-home-active .video-list-container *,
      html.myaew-home-active .swiper,
      html.myaew-home-active .swiper-wrapper {
        scrollbar-width: none !important;
        -ms-overflow-style: none !important;
      }
      html.myaew-home-active .schedule-carousel *::-webkit-scrollbar,
      html.myaew-home-active .video-list-container *::-webkit-scrollbar,
      html.myaew-home-active .swiper::-webkit-scrollbar,
      html.myaew-home-active .swiper-wrapper::-webkit-scrollbar {
        display: none !important;
        height: 0 !important;
        width: 0 !important;
      }

      html.myaew-home-active .myaew-tab:focus-visible,
      html.myaew-home-active .myaew-cw-btn:focus-visible,
      html.myaew-home-active .schedule-tile:focus-visible,
      html.myaew-home-active .schedule-tile a:focus-visible {
        outline: 2px solid var(--aew-gold) !important;
        outline-offset: 3px !important;
      }

      /* ---------- Static Floating Pill Nav ---------- */
      #myaew-hub-bar {
        position: sticky;
        top: calc(var(--u-total-nav-height, 55px) + 12px);
        z-index: 800;
        align-self: center;
        box-sizing: border-box;
        width: fit-content;
        max-width: calc(100% - (var(--aew-edge) * 2));
        margin: 14px auto 6px;
        padding: 6px;
        border-radius: 999px;
        background: rgba(34, 34, 38, 0.82);
        border: 1px solid rgba(255, 255, 255, 0.1);
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.06);
        backdrop-filter: blur(18px) saturate(150%);
        -webkit-backdrop-filter: blur(18px) saturate(150%);
      }

      .myaew-hub-pills {
        display: flex;
        align-items: center;
        gap: 4px;
        overflow-x: auto;
        scrollbar-width: none;
      }
      .myaew-hub-pills::-webkit-scrollbar { display: none; }

      .myaew-tab {
        background: transparent;
        border: 0;
        border-radius: 999px;
        color: #c9cad1;
        padding: 10px 22px;
        font-family: var(--aew-display);
        font-weight: 600;
        font-size: 18px;
        letter-spacing: 0.02em;
        white-space: nowrap;
        cursor: pointer;
        transition: background 0.2s var(--aew-ease), color 0.2s ease;
      }
      .myaew-tab:hover { color: #fff; background: rgba(255, 255, 255, 0.08); }
      .myaew-tab.active,
      .myaew-tab.active:hover {
        background: var(--aew-gold);
        color: #0a0a0b;
      }

      /* ---------- Rows ---------- */
      html.myaew-home-active main > div > div.w-full.flex.flex-col > div > div > .schedule-carousel,
      html.myaew-home-active main > div > div.w-full.flex.flex-col > div > div > .video-list-container,
      html.myaew-home-active .myaew-custom-row {
        padding: 18px var(--aew-edge) 4px var(--aew-edge) !important;
        margin: 0 !important;
        box-sizing: border-box !important;
        overflow-x: clip !important;
      }

      html.myaew-home-active .video-list-container > .schedule-carousel {
        padding: 0 !important;
        margin: 0 !important;
      }

      /* Section titles */
      html.myaew-home-active .heading-font-size {
        font-family: var(--aew-display) !important;
        font-size: 28px !important;
        font-weight: 700 !important;
        line-height: 1.1 !important;
        letter-spacing: 0.01em !important;
        text-transform: none !important;
        color: var(--aew-text) !important;
        display: flex !important;
        align-items: center !important;
        gap: 16px !important;
      }
      html.myaew-home-active .heading-font-size::before { content: none !important; }
      html.myaew-home-active .heading-font-size::after {
        content: "" !important;
        flex: 1 1 auto;
        height: 1px;
        background: linear-gradient(90deg, var(--aew-line-strong), transparent);
      }

      html.myaew-home-active .myaew-synth-header { margin-bottom: 12px; }

      /* Room for hover-lift */
      html.myaew-home-active .schedule-carousel .swiper,
      html.myaew-home-active .video-list-container .swiper {
        padding: 10px 0 14px 0 !important;
        margin: 0 !important;
        overflow: visible !important;
      }

      /* ---------- Cards ---------- */
      html.myaew-home-active .schedule-tile {
        border-radius: var(--aew-radius) !important;
        padding: 0 !important;
        transition: transform 0.22s var(--aew-ease) !important;
        will-change: transform;
      }
      html.myaew-home-active .schedule-tile:hover {
        transform: translateY(-3px) !important;
        z-index: 25;
      }
      html.myaew-home-active .schedule-tile .top-half,
      html.myaew-home-active .schedule-tile .inner-tile {
        border-radius: var(--aew-radius) !important;
        overflow: hidden !important;
        background: var(--aew-surface);
        box-shadow: 0 0 0 1px var(--aew-line), 0 8px 20px rgba(0, 0, 0, 0.5);
        transition: box-shadow 0.22s var(--aew-ease);
      }
      html.myaew-home-active .schedule-tile:hover .top-half,
      html.myaew-home-active .schedule-tile:hover .inner-tile {
        box-shadow: 0 0 0 2px var(--aew-gold), 0 14px 30px rgba(0, 0, 0, 0.7) !important;
      }
      html.myaew-home-active .schedule-tile img {
        transition: transform 0.5s var(--aew-ease), filter 0.3s ease;
      }
      html.myaew-home-active .schedule-tile:hover img {
        transform: scale(1.04);
        filter: brightness(1.06);
      }
      html.myaew-home-active .schedule-tile .tile-title,
      html.myaew-home-active .schedule-tile h2 {
        font-family: var(--aew-body) !important;
        font-size: 14.5px !important;
        font-weight: 600 !important;
        line-height: 1.35 !important;
        margin-top: 6px !important;
        display: -webkit-box !important;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        color: var(--aew-text) !important;
        transition: color 0.16s ease;
      }
      html.myaew-home-active .schedule-tile:hover .tile-title,
      html.myaew-home-active .schedule-tile:hover h2 { color: #fff !important; }
      html.myaew-home-active .schedule-tile span.font-normal,
      html.myaew-home-active .schedule-tile p {
        font-family: var(--aew-body) !important;
        font-size: 12.5px !important;
        color: var(--aew-muted) !important;
        margin-top: 3px !important;
        font-weight: 400 !important;
      }

      /* Progress bar */
      html.myaew-home-active .progress-bar-container {
        height: 3px !important;
        margin: 8px 0 2px !important;
        border-radius: 3px;
        overflow: hidden;
      }
      html.myaew-home-active .progress-bar {
        background: rgba(255, 255, 255, 0.14) !important;
        height: 100% !important;
      }
      html.myaew-home-active .progress-bar .progress {
        background: var(--aew-gold) !important;
        height: 100% !important;
        border-radius: 3px;
      }

      /* ---------- Continue Watching ---------- */
      #myaew-continue-watching { width: 100%; box-sizing: border-box; }
      .myaew-cw-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        margin-bottom: 2px;
      }
      .myaew-cw-header .heading-font-size { flex: 1 1 auto; }
      .myaew-cw-nav { display: flex; gap: 8px; flex-shrink: 0; }
      .myaew-cw-btn {
        width: 34px;
        height: 34px;
        border-radius: 50%;
        border: 1px solid var(--aew-line-strong);
        background: transparent;
        color: var(--aew-text);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 18px;
        line-height: 1;
        transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease;
      }
      .myaew-cw-btn:hover {
        background: var(--aew-gold);
        color: #0a0a0b;
        border-color: var(--aew-gold);
      }
      .myaew-custom-scroller {
        display: flex;
        gap: 16px;
        overflow-x: auto;
        padding: 10px 0 14px 0;
        scroll-behavior: smooth;
        scrollbar-width: none;
      }
      .myaew-custom-scroller::-webkit-scrollbar { display: none; }
      .myaew-custom-card { flex: 0 0 290px; width: 290px; max-width: 290px; }

      /* ---------- Custom Blank / Loading State ---------- */
      #myaew-blank-state {
        order: 3;
        margin: 48px auto;
        padding: 28px 24px;
        max-width: 480px;
        width: calc(100% - 48px);
        border-radius: 14px;
        background: var(--aew-surface);
        border: 1px solid var(--aew-line-strong);
        text-align: center;
        font-family: var(--aew-body);
        box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55);
      }
      #myaew-blank-state h3 {
        font-family: var(--aew-display);
        font-size: 26px;
        font-weight: 700;
        color: var(--aew-gold);
        margin: 0 0 8px;
      }
      #myaew-blank-state p {
        font-size: 14px;
        line-height: 1.5;
        color: var(--aew-muted);
        margin: 0 0 16px;
      }
      .myaew-blank-btn {
        background: var(--aew-gold);
        color: #0a0a0b;
        border: 0;
        border-radius: 999px;
        padding: 8px 18px;
        font-family: var(--aew-body);
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
        transition: opacity 0.16s ease;
      }
      .myaew-blank-btn:hover { opacity: 0.9; }

      @media (max-width: 768px) {
        html.myaew-home-active { --aew-edge: 14px; }
        .myaew-tab { padding: 8px 16px; font-size: 16px; }
        .myaew-custom-card { flex: 0 0 230px; width: 230px; max-width: 230px; }
        html.myaew-home-active .heading-font-size { font-size: 23px !important; }
      }

      @media (prefers-reduced-motion: reduce) {
        html.myaew-home-active .schedule-tile,
        html.myaew-home-active .schedule-tile img,
        .myaew-tab,
        .myaew-custom-scroller {
          transition: none !important;
          scroll-behavior: auto !important;
        }
        html.myaew-home-active .schedule-tile:hover,
        html.myaew-home-active .schedule-tile:hover img { transform: none !important; }
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  // --------------------------------------------------------------- 2. HELPERS
  const getMain = () =>
    document.querySelector(ROW_SELECTOR) || document.querySelector('main .w-full.flex.flex-col');

  function getTileTitle(tile) {
    const el = tile.querySelector('.tile-title, h2');
    return el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
  }

  function findSectionHeading(wrapper) {
    const headings = wrapper.querySelectorAll('h2:not(.myaew-synth-h2)');
    for (let i = 0; i < headings.length; i++) {
      if (!headings[i].closest('.schedule-tile')) return headings[i];
    }
    return null;
  }

  function setHeadingText(headingEl, text) {
    const textNode = Array.from(headingEl.childNodes).find(
      (n) => n.nodeType === Node.TEXT_NODE && n.nodeValue.trim().length > 0
    );
    if (textNode) {
      if (textNode.nodeValue !== text) textNode.nodeValue = text;
    } else if (headingEl.textContent !== text) {
      headingEl.textContent = text;
    }
  }

  function ensureSynthHeader(wrapper, title) {
    const slider = wrapper.querySelector('.content-slider');
    if (!slider || slider.querySelector('h2')) return;
    const header = document.createElement('div');
    header.className = 'myaew-synth-header w-full flex flex-row items-center justify-between';
    header.innerHTML = `<h2 class="myaew-synth-h2 heading-font-size text-left w-full">${title}</h2>`;
    slider.insertBefore(header, slider.firstChild);
  }

  function isHeroWrapper(wrapper, nonMyAewIndex) {
    if (wrapper.querySelector('#' + CSS.escape(HERO_ID))) return true;
    if (nonMyAewIndex === 0) {
      const hasTiles = Boolean(wrapper.querySelector('.schedule-tile'));
      const hasHeading = Boolean(findSectionHeading(wrapper));
      const hasBannerImg = Boolean(wrapper.querySelector('.content-slider img'));
      if (!hasTiles && !hasHeading && hasBannerImg) return true;
    }
    return false;
  }

  function isFastChannelWrapper(wrapper, rawTitle) {
    if (FAST_RE.test(rawTitle)) return true;
    return Boolean(wrapper.querySelector('.epg-header, .epg-content'));
  }

  const discoveredSections = new Map();
  let lastDispatchedCount = 0;

  function recordDiscovered(id, label, category) {
    if (!id || !label) return;
    const prev = discoveredSections.get(id);
    if (!prev || prev.label !== label || prev.category !== category) {
      discoveredSections.set(id, { id, label, category });
    }
  }

  function flushDiscoveredSections() {
    if (discoveredSections.size === 0 || discoveredSections.size === lastDispatchedCount) return;
    lastDispatchedCount = discoveredSections.size;
    window.dispatchEvent(
      new CustomEvent('myaew:sections-discovered', {
        detail: Array.from(discoveredSections.values()),
      })
    );
  }

  // ------------------------------------------------------ 3. ORGANIZE SECTIONS
  function organizeAndTagSections() {
    const mainColumn = getMain();
    if (!mainColumn) return;

    const children = Array.from(mainColumn.children);
    let untitledRowCount = 0;
    let nonMyAewIndex = 0;

    for (let i = 0; i < children.length; i++) {
      const wrapper = children[i];
      if (wrapper.id && wrapper.id.startsWith('myaew-')) continue;

      const idx = nonMyAewIndex++;
      const hasTiles = Boolean(wrapper.querySelector('.schedule-tile'));
      const hasMedia = Boolean(wrapper.querySelector('img, video, .epg-content'));
      const headingEl = findSectionHeading(wrapper);
      const synthHeader = wrapper.querySelector('.myaew-synth-header');

      // Pending lazy-load skeleton or empty Vue placeholder: NEVER hide with display:none!
      if (!hasTiles && !hasMedia && !headingEl) {
        wrapper.dataset.myaewRole = 'pending';
        delete wrapper.dataset.myaewCategory;
        delete wrapper.dataset.myaewSectionKey;
        wrapper.classList.remove('myaew-hidden');
        wrapper.style.order = '999';
        continue;
      }

      wrapper.classList.remove('myaew-pending-stealth');

      // 1. Hero banner
      if (isHeroWrapper(wrapper, idx)) {
        wrapper.dataset.myaewRole = 'hero';
        wrapper.dataset.myaewCategory = 'all';
        wrapper.dataset.myaewSectionKey = 'hero';
        wrapper.dataset.myaewDefaultOrder = '1';
        recordDiscovered('hero', 'Hero Banner', 'essentials');
        continue;
      }

      const rawTitle = headingEl
        ? (headingEl.dataset.myaewRaw || headingEl.textContent).replace(/\s+/g, ' ').trim()
        : '';

      // 2. FAST Channel EPG
      if (isFastChannelWrapper(wrapper, rawTitle)) {
        if (headingEl && rawTitle) headingEl.dataset.myaewRaw = rawTitle;
        wrapper.dataset.myaewRole = 'fast';
        wrapper.dataset.myaewCategory = 'live';
        wrapper.dataset.myaewSectionKey = 'fast-channel';
        wrapper.dataset.myaewDefaultOrder = '18';
        recordDiscovered('fast-channel', 'AEW FAST Channel', 'live');
        continue;
      }

      // 3. Untitled blocks (promo image banner OR untitled video spotlight carousel)
      if (!headingEl || synthHeader) {
        if (hasTiles) {
          untitledRowCount++;
          const title = untitledRowCount === 1 ? 'Featured Spotlight' : 'Featured';
          wrapper.dataset.myaewRole = 'section';
          wrapper.dataset.myaewCategory = 'aew';
          wrapper.dataset.myaewSectionKey = 'featured-spotlight';
          wrapper.dataset.myaewDefaultOrder = String(12 + untitledRowCount);
          ensureSynthHeader(wrapper, title);
          recordDiscovered('featured-spotlight', 'Featured Spotlight', 'aew');
        } else {
          wrapper.dataset.myaewRole = 'promo';
          wrapper.dataset.myaewCategory = 'all';
          wrapper.dataset.myaewSectionKey = 'promo-banners';
          wrapper.dataset.myaewDefaultOrder = '200';
          recordDiscovered('promo-banners', 'Promo Banners', 'essentials');
        }
        continue;
      }

      if (!rawTitle) continue;
      headingEl.dataset.myaewRaw = rawTitle;

      // 4. Titled promo banners
      if (!hasTiles && PROMO_TITLE_RE.test(rawTitle)) {
        wrapper.dataset.myaewRole = 'promo';
        wrapper.dataset.myaewCategory = 'all';
        wrapper.dataset.myaewSectionKey = 'promo-banners';
        wrapper.dataset.myaewDefaultOrder = '200';
        recordDiscovered('promo-banners', 'Promo Banners', 'essentials');
        continue;
      }

      // 5. Standard content rows
      const matched = SECTION_RULES.find((c) => c.match.test(rawTitle));
      const order = matched ? matched.order : 115;
      const category = matched ? matched.category : 'aew';
      const cleanTitle = matched ? matched.cleanTitle(rawTitle) : toTitleCase(rawTitle);
      const sectionKey = matched ? matched.id : 'custom:' + slugify(rawTitle);

      wrapper.dataset.myaewRole = 'section';
      wrapper.dataset.myaewCategory = category;
      wrapper.dataset.myaewSectionKey = sectionKey;
      wrapper.dataset.myaewDefaultOrder = String(order);

      setHeadingText(headingEl, cleanTitle);
      recordDiscovered(sectionKey, cleanTitle, category);
    }

    flushDiscoveredSections();
  }

  // -------------------------------------------------------- 4. CONTINUE WATCHING
  const cwSeenTitles = new Set();

  function isContinueWatchingEnabled() {
    if (settings.homescreenMode === 'custom') {
      return Array.isArray(settings.customSections) && settings.customSections.includes('continue-watching');
    }
    return Boolean(settings.enableContinueWatching);
  }

  function updateContinueWatchingRow() {
    const existingRow = document.getElementById('myaew-continue-watching');
    if (!isContinueWatchingEnabled()) {
      if (existingRow) existingRow.remove();
      cwSeenTitles.clear();
      return;
    }

    const mainColumn = getMain();
    if (!mainColumn) return;

    if (!existingRow && cwSeenTitles.size > 0) cwSeenTitles.clear();

    const newTiles = [];
    const tiles = document.querySelectorAll('.schedule-tile');

    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i];
      if (tile.closest('#myaew-continue-watching')) continue;

      const bar = tile.querySelector('.progress-bar .progress');
      if (!bar || !bar.style.width) continue;

      const pct = parseFloat(bar.style.width);
      if (!(pct > 1 && pct < 95)) continue;

      const title = getTileTitle(tile);
      if (!title || cwSeenTitles.has(title)) continue;

      cwSeenTitles.add(title);
      newTiles.push(tile);
    }

    if (!newTiles.length) return;

    let row = document.getElementById('myaew-continue-watching');
    if (!row) {
      row = document.createElement('div');
      row.id = 'myaew-continue-watching';
      row.className = 'myaew-custom-row';
      row.style.order = '5';
      row.dataset.myaewCategory = 'all';
      row.dataset.myaewSectionKey = 'continue-watching';
      row.innerHTML = `
        <div class="myaew-cw-header">
          <h2 class="heading-font-size">Continue Watching</h2>
          <div class="myaew-cw-nav">
            <button type="button" class="myaew-cw-btn" id="myaew-cw-prev" aria-label="Scroll Left">&#8249;</button>
            <button type="button" class="myaew-cw-btn" id="myaew-cw-next" aria-label="Scroll Right">&#8250;</button>
          </div>
        </div>
        <div class="myaew-custom-scroller"></div>
      `;
      mainColumn.appendChild(row);

      const scroller = row.querySelector('.myaew-custom-scroller');
      row.querySelector('#myaew-cw-prev').addEventListener('click', () => {
        scroller.scrollBy({ left: -620, behavior: 'smooth' });
      });
      row.querySelector('#myaew-cw-next').addEventListener('click', () => {
        scroller.scrollBy({ left: 620, behavior: 'smooth' });
      });
    }

    const scroller = row.querySelector('.myaew-custom-scroller');
    newTiles.forEach((tile) => {
      const card = document.createElement('div');
      card.className = 'myaew-custom-card';
      const clone = tile.cloneNode(true);

      clone.querySelectorAll('.spinner-component').forEach((sp) => {
        (sp.closest('.absolute') || sp).remove();
      });
      clone.querySelectorAll('img').forEach((img) => {
        img.loading = 'eager';
        img.classList.remove('opacity-0');
        img.classList.add('opacity-100');
        img.style.opacity = '1';
      });

      clone.addEventListener('click', (e) => {
        e.preventDefault();
        const link = tile.querySelector('a') || tile;
        link.click();
      });

      card.appendChild(clone);
      scroller.appendChild(card);
    });
  }

  // ------------------------------------------------------------ 5. HUB BAR & FILTERS
  function buildHubBar() {
    const mainColumn = getMain();
    if (!mainColumn || document.getElementById('myaew-hub-bar')) return;

    const hub = document.createElement('div');
    hub.id = 'myaew-hub-bar';
    hub.style.order = '2';

    const categories = [
      { id: 'all', label: 'All' },
      { id: 'aew', label: 'AEW TV' },
      { id: 'ppv', label: 'Pay-Per-Views' },
      { id: 'indies', label: 'Partners' },
      { id: 'originals', label: 'Originals' },
      { id: 'live', label: 'Live & Schedule' },
    ];

    const pills = document.createElement('div');
    pills.className = 'myaew-hub-pills';
    pills.setAttribute('role', 'tablist');

    categories.forEach((cat, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'myaew-tab' + (i === 0 ? ' active' : '');
      btn.dataset.cat = cat.id;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', i === 0 ? 'true' : 'false');
      btn.textContent = cat.label;
      btn.addEventListener('click', () => {
        pills.querySelectorAll('.myaew-tab').forEach((p) => {
          p.classList.remove('active');
          p.setAttribute('aria-selected', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-selected', 'true');
        applyFilters();
      });
      pills.appendChild(btn);
    });

    hub.appendChild(pills);
    mainColumn.appendChild(hub);
  }

  function updateBlankState(mode, customList, visibleCount, pendingCount) {
    const mainColumn = getMain();
    let box = document.getElementById('myaew-blank-state');

    const showBlank = mode === 'custom' && customList.length === 0;
    const showLoading = mode === 'custom' && customList.length > 0 && visibleCount === 0 && pendingCount > 0;

    if (!showBlank && !showLoading) {
      if (box) box.remove();
      return;
    }

    if (!mainColumn) return;
    if (!box) {
      box = document.createElement('div');
      box.id = 'myaew-blank-state';
      mainColumn.appendChild(box);
    }

    if (showBlank) {
      if (box.dataset.state !== 'blank') {
        box.dataset.state = 'blank';
        box.innerHTML = `
          <h3>Custom Homescreen is Blank</h3>
          <p>Open the <strong>MyAEW Plus</strong> extension popup to pick the categories and sections you want to build your homescreen with.</p>
          <button type="button" class="myaew-blank-btn" id="myaew-blank-default-btn">Switch to Default Homescreen</button>
        `;
        box.querySelector('#myaew-blank-default-btn').addEventListener('click', () => {
          window.dispatchEvent(new CustomEvent('myaew:update-settings', { detail: { homescreenMode: 'default' } }));
        });
      }
    } else if (box.dataset.state !== 'loading') {
      box.dataset.state = 'loading';
      box.innerHTML = `
        <h3>Loading Your Custom Sections</h3>
        <p>Hydrating your selected shelves from MyAEW…</p>
      `;
    }
  }

  function applyFilters() {
    const mainColumn = getMain();
    if (!mainColumn) return;

    const isCustom = settings.homescreenMode === 'custom';
    const customList = Array.isArray(settings.customSections) ? settings.customSections : [];
    const customIndex = new Map();
    customList.forEach((id, idx) => customIndex.set(id, idx));

    const hub = document.getElementById('myaew-hub-bar');
    const showHub = !isCustom || (Boolean(settings.showCustomHubBar) && customList.length > 0);
    if (hub) hub.classList.toggle('myaew-hidden', !showHub);

    const activeCat = showHub
      ? document.querySelector('.myaew-tab.active')?.dataset.cat || 'all'
      : 'all';

    let visibleCount = 0;
    let pendingCount = 0;

    const cw = document.getElementById('myaew-continue-watching');
    if (cw) {
      if (isCustom) {
        const idx = customIndex.get('continue-watching');
        const showCw = idx !== undefined && activeCat === 'all';
        cw.style.order = idx !== undefined ? String(10 + idx) : '5';
        cw.classList.toggle('myaew-hidden', !showCw);
        if (showCw) visibleCount++;
      } else {
        cw.style.order = '5';
        const showCw = activeCat === 'all';
        cw.classList.toggle('myaew-hidden', !showCw);
        if (showCw) visibleCount++;
      }
    }

    const useStealthPending = isCustom || activeCat !== 'all';
    const children = Array.from(mainColumn.children);

    for (let i = 0; i < children.length; i++) {
      const row = children[i];
      if (row.id && row.id.startsWith('myaew-')) continue;

      const role = row.dataset.myaewRole;
      if (role === 'pending') {
        pendingCount++;
        row.classList.remove('myaew-hidden');
        row.classList.toggle('myaew-pending-stealth', useStealthPending);
        row.style.order = '999';
        continue;
      }

      row.classList.remove('myaew-pending-stealth');

      if (isCustom) {
        const key = row.dataset.myaewSectionKey;
        const idx = customIndex.get(key);
        if (idx === undefined) {
          row.classList.add('myaew-hidden');
          continue;
        }
        row.style.order = String(10 + idx);
        const catOk = activeCat === 'all' || row.dataset.myaewCategory === activeCat;
        row.classList.toggle('myaew-hidden', !catOk);
        if (catOk) visibleCount++;
        continue;
      }

      // Default mode
      row.style.order = row.dataset.myaewDefaultOrder || '115';
      if (role === 'hero' && settings.hideHero) {
        row.classList.add('myaew-hidden');
        continue;
      }
      if (role === 'fast' && settings.hideFastChannel) {
        row.classList.add('myaew-hidden');
        continue;
      }
      if (role === 'promo' && settings.hidePromoBanners) {
        row.classList.add('myaew-hidden');
        continue;
      }
      const catOk = activeCat === 'all' || row.dataset.myaewCategory === activeCat;
      row.classList.toggle('myaew-hidden', !catOk);
      if (catOk) visibleCount++;
    }

    updateBlankState(settings.homescreenMode, customList, visibleCount, pendingCount);
  }

  function dismissUpgradeModal() {
    document.querySelectorAll('div.fixed.bottom-0').forEach((m) => {
      if (m.textContent.includes('Get more for less!')) m.style.display = 'none';
    });
  }

  function teardownHomescreen() {
    document.documentElement.classList.remove('myaew-home-active');
    document.getElementById('myaew-hub-bar')?.remove();
    document.getElementById('myaew-continue-watching')?.remove();
    document.getElementById('myaew-blank-state')?.remove();
    document.querySelectorAll('.myaew-synth-header').forEach((el) => el.remove());
    cwSeenTitles.clear();

    const mainColumn = getMain();
    if (mainColumn) {
      Array.from(mainColumn.children).forEach((wrapper) => {
        wrapper.classList.remove('myaew-hidden', 'myaew-pending-stealth');
        wrapper.style.order = '';
        delete wrapper.dataset.myaewCategory;
        delete wrapper.dataset.myaewRole;
        delete wrapper.dataset.myaewSectionKey;
        delete wrapper.dataset.myaewDefaultOrder;
        const h2 = wrapper.querySelector('h2[data-myaew-raw]');
        if (h2 && h2.dataset.myaewRaw) {
          setHeadingText(h2, h2.dataset.myaewRaw);
          delete h2.dataset.myaewRaw;
        }
      });
    }
  }

  // ---------------------------------------------------------------- 6. ENGINE
  let rafScheduled = false;

  function runUpdate() {
    rafScheduled = false;
    settings = readSettings();

    if (!settings.homescreenUI || !isHomeRoute()) {
      teardownHomescreen();
      return;
    }

    injectStyles();
    document.documentElement.classList.add('myaew-home-active');

    if (!getMain()) return;

    buildHubBar();
    organizeAndTagSections();
    updateContinueWatchingRow();
    dismissUpgradeModal();
    applyFilters();
  }

  function scheduleUpdate() {
    if (!rafScheduled) {
      rafScheduled = true;
      requestAnimationFrame(runUpdate);
    }
  }

  const origPushState = history.pushState;
  const origReplaceState = history.replaceState;
  history.pushState = function () {
    origPushState.apply(this, arguments);
    scheduleUpdate();
  };
  history.replaceState = function () {
    origReplaceState.apply(this, arguments);
    scheduleUpdate();
  };
  window.addEventListener('popstate', scheduleUpdate);
  window.addEventListener('myaew:settings-updated', scheduleUpdate);

  settings = readSettings();
  window.dispatchEvent(new Event('myaew:request-settings'));

  function boot() {
    settings = readSettings();
    if (!settings.homescreenUI || !isHomeRoute()) {
      teardownHomescreen();
      return;
    }
    if (getMain()) {
      runUpdate();
    } else {
      requestAnimationFrame(boot);
    }
  }

  boot();

  const startObserver = () => {
    const observer = new MutationObserver((mutations) => {
      if (!settings.homescreenUI || !isHomeRoute()) return;
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        if (m.addedNodes.length > 0) {
          const t = m.target;
          if (t && t.closest && t.closest('#myaew-hub-bar, #myaew-continue-watching, #myaew-blank-state')) {
            continue;
          }
          scheduleUpdate();
          break;
        }
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  };

  if (document.body) startObserver();
  else document.addEventListener('DOMContentLoaded', startObserver, { once: true });
})();