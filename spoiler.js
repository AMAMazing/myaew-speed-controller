(() => {
  if (window.self !== window.top) return;

  const HERO_ID = 'fc7b02e2-2c71-44c3-81bd-11cd3e6348ab_block';
  const ROW_SELECTOR = 'main > div > div.w-full.flex.flex-col';
  const FAST_RE = /watch aew fast channel/i;
  const PROMO_TITLE_RE = /coming soon|click here!/i;

  const MONTHS = {
    jan: 1, january: 1,
    feb: 2, february: 2,
    mar: 3, march: 3,
    apr: 4, april: 4,
    may: 5,
    jun: 6, june: 6,
    jul: 7, july: 7,
    aug: 8, august: 8,
    sep: 9, sept: 9, september: 9,
    oct: 10, october: 10,
    nov: 11, november: 11,
    dec: 12, december: 12,
  };

  const SLASH_DATE_RE = /(?:^|[^\d])(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?!\d)/;
  const DOT_DATE_RE = /\b(\d{1,2})\.(\d{1,2})\.(\d{2,4})\b/;
  const WRITTEN_DATE_RE =
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i;
  const SUBTITLE_FULL_RE =
    /^(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(\d{1,2}),\s*(\d{4})$/i;
  const SCHEDULE_SUBTITLE_RE =
    /^(?:Sun|Mon|Tue|Wed|Thu|Fri|Sat),\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2}),\s+\d{1,2}:\d{2}\s*(?:AM|PM)/i;
  const IMG_YMD_RE = /(?:^|[^\d])((?:199\d|20\d{2}))[_-](\d{2})[_-](\d{2})(?!\d)/;
  const IMG_MDY4_RE = /(?:^|[^\d])(\d{2})[_-](\d{2})[_-]((?:199\d|20\d{2}))(?!\d)/;
  const IMG_MDY2_RE = /(?:^|[_-])(\d{2})[_-](\d{2})[_-](\d{2})(?=[_-]|\.|$)/;
  const PARTIAL_MY_RE =
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(199\d|20\d{2})\b/i;
  const PARTIAL_YEAR_RE = /\b(20\d{2}|199\d)\b/;
  const UPLOAD_TS_RE = /^(\d{13})_/;

  let state = {
    enabled: false,
    cutoffDate: '',
  };

  const dateCache = {
    byTitle: new Map(),
    byImg: new Map(),
  };

  let pendingCacheSave = { byTitle: {}, byImg: {} };
  let cacheSaveTimer = null;
  let evalTimer = null;
  let resizeTimer = null;
  let lastCutoffApplied = '';

  // ------------------------------------------------------------------ 1. DATE UTILS
  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function getLocalTodayStr() {
    const now = new Date();
    return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  }

  function isValidDateStr(val) {
    return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);
  }

  function makeDateStr(year, month, day) {
    const y = Number(year);
    const m = Number(month);
    const d = Number(day);
    const maxYear = new Date().getFullYear() + 3;
    if (!Number.isInteger(y) || y < 1990 || y > maxYear) return null;
    if (!Number.isInteger(m) || m < 1 || m > 12) return null;
    if (!Number.isInteger(d) || d < 1 || d > 31) return null;
    const dt = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
    return `${y}-${pad2(m)}-${pad2(d)}`;
  }

  function normalizeYear(raw) {
    const n = Number(raw);
    if (String(raw).length <= 2) {
      return n < 70 ? 2000 + n : 1900 + n;
    }
    return n;
  }

  function stepDateStr(dateStr, deltaDays) {
    const base = isValidDateStr(dateStr) ? dateStr : getLocalTodayStr();
    const [y, m, d] = base.split('-').map(Number);
    const dt = new Date(y, m - 1, d + deltaDays);
    return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
  }

  function formatDisplayDate(dateStr) {
    if (!isValidDateStr(dateStr)) return '';
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  function dayDiffUtc(y1, m1, d1, y2, m2, d2) {
    const t1 = Date.UTC(y1, m1 - 1, d1);
    const t2 = Date.UTC(y2, m2 - 1, d2);
    return Math.round((t1 - t2) / 86400000);
  }

  function normalizeTitle(title) {
    return (title || '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '')
      .trim();
  }

  function getImgBasename(src) {
    if (!src) return '';
    try {
      const clean = src.split('#')[0].split('?')[0];
      const parts = clean.split('/');
      return decodeURIComponent(parts[parts.length - 1] || '').trim().toLowerCase();
    } catch (e) {
      const clean = String(src).split('#')[0].split('?')[0];
      return (clean.split('/').pop() || '').trim().toLowerCase();
    }
  }

  // ------------------------------------------------------------------ 2. DATE PARSER
  function parseExplicitTitleDate(title) {
    if (!title) return null;

    let m = title.match(SLASH_DATE_RE);
    if (m) {
      const d = makeDateStr(normalizeYear(m[3]), Number(m[1]), Number(m[2]));
      if (d) return d;
    }

    m = title.match(DOT_DATE_RE);
    if (m) {
      const d = makeDateStr(normalizeYear(m[3]), Number(m[1]), Number(m[2]));
      if (d) return d;
    }

    m = title.match(WRITTEN_DATE_RE);
    if (m) {
      const month = MONTHS[m[1].toLowerCase()];
      if (month) {
        const d = makeDateStr(Number(m[3]), month, Number(m[2]));
        if (d) return d;
      }
    }

    return null;
  }

  function parseFullSubtitleDate(subtitle) {
    if (!subtitle) return null;
    const m = subtitle.match(SUBTITLE_FULL_RE);
    if (!m) return null;
    const month = MONTHS[m[1].toLowerCase()];
    if (!month) return null;
    return makeDateStr(Number(m[3]), month, Number(m[2]));
  }

  function parseScheduleSubtitleDate(subtitle, todayStr) {
    if (!subtitle) return null;
    const m = subtitle.match(SCHEDULE_SUBTITLE_RE);
    if (!m) return null;
    const month = MONTHS[m[1].toLowerCase()];
    const day = Number(m[2]);
    if (!month || !day) return null;

    const [ty, tm, td] = todayStr.split('-').map(Number);
    const candidates = [ty - 1, ty, ty + 1];
    let bestDate = null;
    let bestScore = Infinity;

    for (let i = 0; i < candidates.length; i++) {
      const cy = candidates[i];
      const str = makeDateStr(cy, month, day);
      if (!str) continue;
      const diff = dayDiffUtc(cy, month, day, ty, tm, td);
      const score = Math.abs(diff) + (diff < 0 ? 0.25 : 0);
      if (score < bestScore) {
        bestScore = score;
        bestDate = str;
      }
    }
    return bestDate;
  }

  function reconcileTitleAndSubtitle(titleDate, subtitleDate) {
    if (!titleDate) return subtitleDate || null;
    if (!subtitleDate) return titleDate;

    const [ty, tm, td] = titleDate.split('-').map(Number);
    const [sy, sm, sd] = subtitleDate.split('-').map(Number);
    if (ty === sy) return titleDate;

    // Editorial year-typo guard: month/day within +/-2 days (handling Dec 31 / Jan 1 boundary)
    const testYears = [sy, sy - 1, sy + 1];
    for (let i = 0; i < testYears.length; i++) {
      const candidateYear = testYears[i];
      const adjusted = makeDateStr(candidateYear, tm, td);
      if (!adjusted) continue;
      const diff = Math.abs(dayDiffUtc(candidateYear, tm, td, sy, sm, sd));
      if (diff <= 2) {
        return adjusted;
      }
    }

    return titleDate;
  }

  function parseImageFilenameDate(imgBasename) {
    if (!imgBasename) return null;
    const name = imgBasename.replace(/^\d{10,14}_/, '');
    if (!name) return null;

    let m = name.match(IMG_YMD_RE);
    if (m) {
      const d = makeDateStr(Number(m[1]), Number(m[2]), Number(m[3]));
      if (d) return d;
    }

    m = name.match(IMG_MDY4_RE);
    if (m) {
      const d = makeDateStr(Number(m[3]), Number(m[1]), Number(m[2]));
      if (d) return d;
    }

    m = name.match(IMG_MDY2_RE);
    if (m) {
      const d = makeDateStr(normalizeYear(m[3]), Number(m[1]), Number(m[2]));
      if (d) return d;
    }

    return null;
  }

  function parsePartialTitleDate(title) {
    if (!title) return null;

    let m = title.match(PARTIAL_MY_RE);
    if (m) {
      const month = MONTHS[m[1].toLowerCase()];
      const year = Number(m[2]);
      if (month && year) {
        const lastDay = new Date(year, month, 0).getDate();
        return makeDateStr(year, month, lastDay);
      }
    }

    m = title.match(PARTIAL_YEAR_RE);
    if (m) {
      const year = Number(m[1]);
      return makeDateStr(year, 12, 31);
    }

    return null;
  }

  function parseUploadDateUpperBound(imgBasename) {
    if (!imgBasename) return null;
    const m = imgBasename.match(UPLOAD_TS_RE);
    if (!m) return null;
    const ms = Number(m[1]);
    if (!Number.isFinite(ms) || ms < 946684800000) return null;
    const dt = new Date(ms);
    return makeDateStr(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
  }

  // ------------------------------------------------------------------ 3. CACHE BRIDGE
  function queueCacheSave(normTitle, imgBasename, dateStr) {
    let dirty = false;
    if (normTitle && dateCache.byTitle.get(normTitle) !== dateStr) {
      dateCache.byTitle.set(normTitle, dateStr);
      pendingCacheSave.byTitle[normTitle] = dateStr;
      dirty = true;
    }
    if (imgBasename && dateCache.byImg.get(imgBasename) !== dateStr) {
      dateCache.byImg.set(imgBasename, dateStr);
      pendingCacheSave.byImg[imgBasename] = dateStr;
      dirty = true;
    }
    if (!dirty) return;

    clearTimeout(cacheSaveTimer);
    cacheSaveTimer = setTimeout(() => {
      const payload = pendingCacheSave;
      pendingCacheSave = { byTitle: {}, byImg: {} };
      window.dispatchEvent(new CustomEvent('myaew:save-spoiler-cache', { detail: payload }));
    }, 600);
  }

  function ingestStoredCache() {
    try {
      const raw = document.documentElement?.dataset?.myaewSpoilerCache;
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.byTitle && typeof parsed.byTitle === 'object') {
        Object.entries(parsed.byTitle).forEach(([k, v]) => {
          if (k && isValidDateStr(v) && !dateCache.byTitle.has(k)) {
            dateCache.byTitle.set(k, v);
          }
        });
      }
      if (parsed && parsed.byImg && typeof parsed.byImg === 'object') {
        Object.entries(parsed.byImg).forEach(([k, v]) => {
          if (k && isValidDateStr(v) && !dateCache.byImg.has(k)) {
            dateCache.byImg.set(k, v);
          }
        });
      }
    } catch (e) {}
  }

  // ------------------------------------------------------------------ 4. TILE EXTRACTION
  function extractTileMeta(tile) {
    const titleEl = tile.querySelector('.tile-title, h2');
    const title = titleEl ? titleEl.textContent.replace(/\s+/g, ' ').trim() : '';

    let subtitle = '';
    const subEl = tile.querySelector('span.block.font-normal') || tile.querySelector('span.font-normal');
    if (subEl && !subEl.closest('.tile-title')) {
      subtitle = subEl.textContent.replace(/\s+/g, ' ').trim();
    }

    const imgEl = tile.querySelector('img');
    const imgSrc = imgEl ? imgEl.getAttribute('src') || imgEl.getAttribute('data-src') || '' : '';
    const imgBasename = getImgBasename(imgSrc);
    const normTitle = normalizeTitle(title);

    return { title, normTitle, subtitle, imgSrc, imgBasename };
  }

  function resolveExplicitDate(meta, todayStr) {
    const titleDate = parseExplicitTitleDate(meta.title);
    const fullSubDate = parseFullSubtitleDate(meta.subtitle);

    if (titleDate || fullSubDate) {
      return reconcileTitleAndSubtitle(titleDate, fullSubDate);
    }

    const schedDate = parseScheduleSubtitleDate(meta.subtitle, todayStr);
    if (schedDate) return schedDate;

    return null;
  }

  function evaluateTileDecision(meta, todayStr, cutoffDate) {
    const explicitDate = resolveExplicitDate(meta, todayStr);
    if (explicitDate) {
      return { date: explicitDate, isSpoiler: explicitDate > cutoffDate, stage: 'explicit' };
    }

    const cachedDate =
      (meta.normTitle && dateCache.byTitle.get(meta.normTitle)) ||
      (meta.imgBasename && dateCache.byImg.get(meta.imgBasename)) ||
      null;
    if (cachedDate) {
      return { date: cachedDate, isSpoiler: cachedDate > cutoffDate, stage: 'cache' };
    }

    const imgDate = parseImageFilenameDate(meta.imgBasename);
    if (imgDate) {
      return { date: imgDate, isSpoiler: imgDate > cutoffDate, stage: 'img-date' };
    }

    const partialDate = parsePartialTitleDate(meta.title);
    if (partialDate) {
      return { date: partialDate, isSpoiler: partialDate > cutoffDate, stage: 'partial' };
    }

    const uploadDate = parseUploadDateUpperBound(meta.imgBasename);
    if (uploadDate) {
      return { date: uploadDate, isSpoiler: uploadDate > cutoffDate, stage: 'upload-bound' };
    }

    return { date: '', isSpoiler: cutoffDate < todayStr, stage: 'unknown' };
  }

  function getTileWrapper(tile) {
    const slide = tile.closest('.swiper-slide');
    if (slide) return slide;
    const cwCard = tile.closest('.myaew-custom-card');
    if (cwCard) return cwCard;
    const parent = tile.parentElement;
    if (parent && parent.querySelectorAll('.schedule-tile').length === 1) {
      return parent;
    }
    return tile;
  }

  // ------------------------------------------------------------------ 5. GLOBAL SURFACES & SWIPER
  function syncGlobalSpoilerSurfaces(isPast) {
    const targets = new Set();

    document
      .querySelectorAll('[data-myaew-role="hero"], [data-myaew-role="promo"], [data-myaew-role="fast"]')
      .forEach((el) => targets.add(el));

    // Fallback detection when Homescreen UI is disabled
    const mainColumn =
      document.querySelector(ROW_SELECTOR) || document.querySelector('main .w-full.flex.flex-col');
    if (mainColumn) {
      const children = Array.from(mainColumn.children);
      let nonMyAewIdx = 0;
      for (let i = 0; i < children.length; i++) {
        const w = children[i];
        if (w.id && w.id.startsWith('myaew-')) continue;
        if (w.dataset.myaewRole === 'pending' || w.classList.contains('myaew-pending-stealth')) {
          nonMyAewIdx++;
          continue;
        }
        const idx = nonMyAewIdx++;
        if (w.dataset.myaewRole) continue;

        const hasTiles = Boolean(w.querySelector('.schedule-tile'));
        const hasEpg = Boolean(w.querySelector('.epg-header, .epg-content'));
        const heading = w.querySelector('h2');
        const headingText = heading ? heading.textContent.trim() : '';

        if (
          w.querySelector('#' + CSS.escape(HERO_ID)) ||
          (idx === 0 && !hasTiles && !heading && w.querySelector('.content-slider img'))
        ) {
          targets.add(w);
        } else if (hasEpg || FAST_RE.test(headingText)) {
          targets.add(w);
        } else if (!hasTiles && (w.querySelector('img') || PROMO_TITLE_RE.test(headingText))) {
          targets.add(w);
        }
      }
    }

    document.querySelectorAll('.myaew-spoiler-surface').forEach((el) => {
      if (!isPast || !targets.has(el)) {
        el.classList.remove('myaew-spoiler-hidden', 'myaew-spoiler-surface');
      }
    });

    if (isPast) {
      targets.forEach((el) => {
        el.classList.add('myaew-spoiler-hidden', 'myaew-spoiler-surface');
      });
    }
  }

  function syncEmptySections() {
    const sections = new Set();

    document.querySelectorAll('[data-myaew-role="section"]').forEach((el) => sections.add(el));
    const cw = document.getElementById('myaew-continue-watching');
    if (cw) sections.add(cw);

    document.querySelectorAll('.schedule-carousel, .video-list-container').forEach((el) => {
      const tagged = el.closest('[data-myaew-role="section"], #myaew-continue-watching');
      sections.add(tagged || el);
    });

    sections.forEach((section) => {
      if (
        section.dataset.myaewRole === 'pending' ||
        section.classList.contains('myaew-pending-stealth')
      ) {
        section.classList.remove('myaew-spoiler-empty');
        return;
      }

      const tiles = section.querySelectorAll('.schedule-tile');
      if (tiles.length === 0) {
        section.classList.remove('myaew-spoiler-empty');
        return;
      }

      let visibleCount = 0;
      for (let i = 0; i < tiles.length; i++) {
        const wrapper = getTileWrapper(tiles[i]);
        if (!wrapper.classList.contains('myaew-spoiler-hidden')) {
          visibleCount++;
          break;
        }
      }

      section.classList.toggle('myaew-spoiler-empty', visibleCount === 0);
    });
  }

  function refreshSwipers(resetScroll) {
    document.querySelectorAll('.swiper').forEach((el) => {
      const wrapper = el.querySelector('.swiper-wrapper');
      if (resetScroll && wrapper) {
        wrapper.style.transform = 'translate3d(0px, 0px, 0px)';
      }
      if (el.swiper) {
        try {
          if (resetScroll && typeof el.swiper.slideTo === 'function') {
            el.swiper.slideTo(0, 0, false);
          }
          if (typeof el.swiper.update === 'function') {
            el.swiper.update();
          }
        } catch (e) {}
      }
    });

    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 80);
  }

  // ------------------------------------------------------------------ 6. TOP PILL UI
  function updateSettingCutoff(nextDate) {
    if (!isValidDateStr(nextDate)) return;
    state.cutoffDate = nextDate;
    window.dispatchEvent(
      new CustomEvent('myaew:update-settings', {
        detail: { spoilerCutoffDate: nextDate },
      })
    );
  }

  function ensurePill() {
    if (!document.body) return null;
    let pill = document.getElementById('myaew-spoiler-pill');
    if (pill) return pill;

    pill = document.createElement('div');
    pill.id = 'myaew-spoiler-pill';
    pill.setAttribute('role', 'region');
    pill.setAttribute('aria-label', 'Spoiler Prevention Date Controls');
    pill.innerHTML = `
      <span class="myaew-spoiler-badge" title="Spoiler Prevention Active">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
        </svg>
        <span class="myaew-spoiler-badge-text">Up To</span>
      </span>
      <button type="button" class="myaew-spoiler-step" id="myaew-pill-prev" title="Go back 1 day" aria-label="Go back 1 day">&minus;</button>
      <div class="myaew-spoiler-date-wrap">
        <button type="button" class="myaew-spoiler-date-btn" id="myaew-pill-date-btn" title="Select catch-up date">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
            <line x1="16" y1="2" x2="16" y2="6"></line>
            <line x1="8" y1="2" x2="8" y2="6"></line>
            <line x1="3" y1="10" x2="21" y2="10"></line>
          </svg>
          <span id="myaew-pill-date-label"></span>
        </button>
        <input type="date" class="myaew-spoiler-native-date" id="myaew-pill-date-input" aria-label="Choose catch-up date" />
      </div>
      <button type="button" class="myaew-spoiler-step" id="myaew-pill-next" title="Go forward 1 day" aria-label="Go forward 1 day">+</button>
      <span class="myaew-spoiler-count" id="myaew-pill-count"></span>
    `;

    document.body.appendChild(pill);

    const prevBtn = pill.querySelector('#myaew-pill-prev');
    const nextBtn = pill.querySelector('#myaew-pill-next');
    const dateBtn = pill.querySelector('#myaew-pill-date-btn');
    const dateInput = pill.querySelector('#myaew-pill-date-input');

    prevBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      updateSettingCutoff(stepDateStr(state.cutoffDate, -1));
    });

    nextBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      updateSettingCutoff(stepDateStr(state.cutoffDate, 1));
    });

    dateBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      try {
        if (typeof dateInput.showPicker === 'function') {
          dateInput.showPicker();
          return;
        }
      } catch (err) {}
      dateInput.style.pointerEvents = 'auto';
      dateInput.focus();
      dateInput.click();
      setTimeout(() => {
        dateInput.style.pointerEvents = 'none';
      }, 100);
    });

    dateInput.addEventListener('change', () => {
      if (isValidDateStr(dateInput.value)) {
        updateSettingCutoff(dateInput.value);
      }
    });

    return pill;
  }

  function renderPill(cutoffDate, todayStr, hiddenCount) {
    const pill = ensurePill();
    if (!pill) return;

    const labelEl = pill.querySelector('#myaew-pill-date-label');
    const inputEl = pill.querySelector('#myaew-pill-date-input');
    const countEl = pill.querySelector('#myaew-pill-count');

    if (labelEl) {
      const formatted = formatDisplayDate(cutoffDate);
      labelEl.textContent = cutoffDate === todayStr ? `${formatted} (Today)` : formatted;
    }
    if (inputEl && inputEl.value !== cutoffDate) {
      inputEl.value = cutoffDate;
    }
    if (countEl) {
      if (hiddenCount > 0) {
        countEl.textContent = `${hiddenCount} hidden`;
        countEl.classList.add('has-hidden');
      } else {
        countEl.textContent = '0 hidden';
        countEl.classList.remove('has-hidden');
      }
    }
  }

  // ------------------------------------------------------------------ 7. ENGINE
  function readSettings() {
    try {
      const raw = document.documentElement?.dataset?.myaewSettings;
      if (raw) {
        const parsed = JSON.parse(raw);
        const enabled = Boolean(parsed.spoilerPreventionEnabled);
        const cutoff = isValidDateStr(parsed.spoilerCutoffDate)
          ? parsed.spoilerCutoffDate
          : getLocalTodayStr();
        return { enabled, cutoffDate: cutoff };
      }
    } catch (e) {}
    return { enabled: false, cutoffDate: getLocalTodayStr() };
  }

  function clearSpoilerState() {
    const root = document.documentElement;
    if (root) {
      root.classList.remove('myaew-spoiler-active', 'myaew-spoiler-past');
    }

    document.querySelectorAll('.myaew-spoiler-hidden').forEach((el) => {
      el.classList.remove('myaew-spoiler-hidden', 'myaew-spoiler-surface');
    });
    document.querySelectorAll('.myaew-spoiler-empty').forEach((el) => {
      el.classList.remove('myaew-spoiler-empty');
    });
    document.querySelectorAll('.schedule-tile[data-myaew-spoiler]').forEach((tile) => {
      delete tile.dataset.myaewSpoiler;
    });

    const pill = document.getElementById('myaew-spoiler-pill');
    if (pill) pill.remove();

    lastCutoffApplied = '';
    refreshSwipers(false);
  }

  function evaluatePage() {
    evalTimer = null;
    state = readSettings();

    if (!state.enabled) {
      if (
        document.documentElement.classList.contains('myaew-spoiler-active') ||
        document.getElementById('myaew-spoiler-pill') ||
        document.querySelector('.myaew-spoiler-hidden, .myaew-spoiler-empty')
      ) {
        clearSpoilerState();
      }
      return;
    }

    const todayStr = getLocalTodayStr();
    const cutoffDate = isValidDateStr(state.cutoffDate) ? state.cutoffDate : todayStr;
    const isPast = cutoffDate < todayStr;
    const cutoffChanged = lastCutoffApplied !== cutoffDate;

    const root = document.documentElement;
    root.classList.add('myaew-spoiler-active');
    root.classList.toggle('myaew-spoiler-past', isPast);
    root.dataset.myaewSpoilerCutoff = cutoffDate;

    const tiles = Array.from(document.querySelectorAll('.schedule-tile'));
    const metas = new Array(tiles.length);

    // Pass 1: Extract explicit dates from all tiles and populate cross-row cache
    for (let i = 0; i < tiles.length; i++) {
      const meta = extractTileMeta(tiles[i]);
      metas[i] = meta;
      const explicitDate = resolveExplicitDate(meta, todayStr);
      if (explicitDate) {
        queueCacheSave(meta.normTitle, meta.imgBasename, explicitDate);
      }
    }

    // Pass 2: Evaluate every tile and toggle wrapper classes safely
    let hiddenTileCount = 0;
    let layoutChanged = cutoffChanged;

    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i];
      const meta = metas[i];
      const decision = evaluateTileDecision(meta, todayStr, cutoffDate);

      tile.dataset.myaewDate = decision.date || 'unknown';
      tile.dataset.myaewDateStage = decision.stage;
      tile.dataset.myaewSpoiler = decision.isSpoiler ? 'true' : 'false';
      tile.dataset.myaewSpoilerChecked = 'true';

      const wrapper = getTileWrapper(tile);
      const wasHidden = wrapper.classList.contains('myaew-spoiler-hidden');
      if (wasHidden !== decision.isSpoiler) {
        wrapper.classList.toggle('myaew-spoiler-hidden', decision.isSpoiler);
        layoutChanged = true;
      }

      if (decision.isSpoiler && !tile.closest('#myaew-continue-watching')) {
        hiddenTileCount++;
      }
    }

    syncGlobalSpoilerSurfaces(isPast);
    syncEmptySections();

    if (layoutChanged) {
      refreshSwipers(cutoffChanged);
    }

    lastCutoffApplied = cutoffDate;
    renderPill(cutoffDate, todayStr, hiddenTileCount);
  }

  function scheduleEvaluate(delayMs = 30) {
    if (evalTimer !== null) return;
    evalTimer = setTimeout(evaluatePage, delayMs);
  }

  // ------------------------------------------------------------------ 8. EVENTS & OBSERVER
  const origPushState = history.pushState;
  const origReplaceState = history.replaceState;
  history.pushState = function () {
    const res = origPushState.apply(this, arguments);
    scheduleEvaluate(40);
    return res;
  };
  history.replaceState = function () {
    const res = origReplaceState.apply(this, arguments);
    scheduleEvaluate(40);
    return res;
  };

  window.addEventListener('popstate', () => scheduleEvaluate(40));
  window.addEventListener('myaew:settings-updated', () => scheduleEvaluate(0));
  window.addEventListener('myaew:spoiler-cache-loaded', () => {
    ingestStoredCache();
    scheduleEvaluate(10);
  });

  function startObserver() {
    const target = document.getElementById('app') || document.body || document.documentElement;
    if (!target) return;

    const observer = new MutationObserver((mutations) => {
      if (!state.enabled) return;
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        const node = m.target && m.target.nodeType === 1 ? m.target : m.target?.parentElement;
        if (node && node.closest && node.closest('#myaew-spoiler-pill')) {
          continue;
        }
        if (
          m.type === 'childList' ||
          m.type === 'characterData' ||
          (m.type === 'attributes' && m.attributeName === 'src')
        ) {
          scheduleEvaluate(35);
          break;
        }
      }
    });

    observer.observe(target, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['src'],
    });
  }

  ingestStoredCache();
  window.dispatchEvent(new Event('myaew:request-settings'));
  window.dispatchEvent(new Event('myaew:request-spoiler-cache'));

  if (document.body) {
    startObserver();
    evaluatePage();
  } else {
    document.addEventListener(
      'DOMContentLoaded',
      () => {
        startObserver();
        evaluatePage();
      },
      { once: true }
    );
  }
})();