(() => {
  // ==========================================================================
  // MyAEW Zoom-to-Fill & Pinch-to-Zoom Controller
  // Removes black bars on non-16:9 screens via touch pinch, trackpad pinch,
  // or manual popup controls (videoZoomEnabled + videoZoomFilled).
  // ==========================================================================

  const DEFAULT_SETTINGS = {
    videoZoomEnabled: true,
    videoZoomFilled: false,
  };

  const PINCH_IN_THRESHOLD = 1.12;
  const PINCH_OUT_THRESHOLD = 0.88;
  const WHEEL_THRESHOLD = 22;

  let settings = { ...DEFAULT_SETTINGS };
  let hasInitialized = false;
  let lastAppliedFilled = false;
  let pinchState = null;
  let suppressClickUntil = 0;
  let toastEl = null;
  let toastTimer = null;
  let wheelAccum = 0;
  let wheelResetTimer = null;
  let wheelCooldownUntil = 0;

  function readSettings() {
    try {
      const raw = document.documentElement?.dataset?.myaewSettings;
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          videoZoomEnabled:
            typeof parsed.videoZoomEnabled === 'boolean'
              ? parsed.videoZoomEnabled
              : DEFAULT_SETTINGS.videoZoomEnabled,
          videoZoomFilled: Boolean(parsed.videoZoomFilled),
        };
      }
    } catch (e) {}
    return { ...DEFAULT_SETTINGS };
  }

  function persistFilled(filled) {
    window.dispatchEvent(
      new CustomEvent('myaew:update-settings', {
        detail: { videoZoomFilled: Boolean(filled) },
      })
    );
  }

  function getPlayerContainer() {
    return (
      document.getElementById('videoPlayer') ||
      document.querySelector('.bitmovinplayer-container') ||
      document.querySelector('.bm-wrapper') ||
      document.querySelector('video')?.parentElement ||
      null
    );
  }

  function getActiveVideo() {
    const container = getPlayerContainer();
    return (container && container.querySelector('video')) || document.querySelector('video');
  }

  function getToastHost() {
    return (
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      getPlayerContainer() ||
      document.body
    );
  }

  function showToast(label, isFilled) {
    const host = getToastHost();
    if (!host) return;

    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'myaew-zoom-toast';
      toastEl.innerHTML =
        '<span class="myaew-zoom-toast-dot"></span><span class="myaew-zoom-toast-label"></span>';
    }

    if (toastEl.parentElement !== host) {
      host.appendChild(toastEl);
    }

    const textNode = toastEl.querySelector('.myaew-zoom-toast-label');
    if (textNode) textNode.textContent = label;
    toastEl.classList.toggle('is-filled', Boolean(isFilled));
    toastEl.classList.add('is-visible');

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (toastEl) toastEl.classList.remove('is-visible');
    }, 1300);
  }

  function getFillScale(video, container) {
    const vw = (video && video.videoWidth) || 16;
    const vh = (video && video.videoHeight) || 9;
    const rect = (container || video)?.getBoundingClientRect();
    const cw = (rect && rect.width) || window.innerWidth || 16;
    const ch = (rect && rect.height) || window.innerHeight || 9;
    const videoAspect = vw / vh;
    const containerAspect = cw / ch;
    const ratio = Math.max(containerAspect / videoAspect, videoAspect / containerAspect);
    if (!isFinite(ratio) || ratio <= 1) return 1.12;
    return Math.max(1.06, Math.min(2.6, ratio));
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function isInteractiveTarget(target) {
    if (!target || typeof target.closest !== 'function') return false;
    return Boolean(
      target.closest(
        '.myaew-speed-popup, .player-controls, .myaew-top-overlay, button, input, select, textarea, a'
      )
    );
  }

  function isInsidePlayer(target) {
    if (!target) return false;
    if (target.tagName === 'VIDEO') return true;
    if (typeof target.closest !== 'function') return false;
    return Boolean(
      target.closest('#videoPlayer, .bitmovinplayer-container, .bm-wrapper, #video-container')
    );
  }

  function applyZoomState(showToastOnChange = false) {
    const root = document.documentElement;
    if (!root) return;

    const videos = document.querySelectorAll('video');
    const hasVideo = videos.length > 0;
    const enabled = Boolean(settings.videoZoomEnabled) && hasVideo;
    const filled = enabled && Boolean(settings.videoZoomFilled);

    root.classList.toggle('myaew-zoom-enabled', enabled);
    root.classList.toggle('myaew-zoom-filled', filled);

    videos.forEach((video) => {
      if (filled) {
        video.style.setProperty('object-fit', 'cover', 'important');
        video.dataset.myaewZoom = 'fill';
      } else if (video.dataset.myaewZoom === 'fill') {
        video.style.removeProperty('object-fit');
        delete video.dataset.myaewZoom;
      }
    });

    if (showToastOnChange && hasInitialized && enabled && filled !== lastAppliedFilled) {
      showToast(filled ? 'Zoomed to fill' : 'Original', filled);
    }

    lastAppliedFilled = filled;
  }

  function setZoomFilled(nextFilled, persist = true) {
    const normalized = Boolean(nextFilled);
    const changed = Boolean(settings.videoZoomFilled) !== normalized;
    settings.videoZoomFilled = normalized;
    applyZoomState(false);
    showToast(normalized ? 'Zoomed to fill' : 'Original', normalized);
    if (persist && changed) {
      persistFilled(normalized);
    }
  }

  function getTouchDistance(t1, t2) {
    return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
  }

  function clearPreviewTransform(video, animate) {
    if (!video) return;
    if (animate) {
      video.classList.add('myaew-video-zoom-animating');
      setTimeout(() => video.classList.remove('myaew-video-zoom-animating'), 220);
    } else {
      video.classList.remove('myaew-video-zoom-animating');
    }
    video.style.removeProperty('transform');
  }

  function handleTouchStart(e) {
    if (!settings.videoZoomEnabled || e.touches.length !== 2) return;
    if (!isInsidePlayer(e.target) || isInteractiveTarget(e.target)) return;

    const video = getActiveVideo();
    if (!video) return;

    const startDist = getTouchDistance(e.touches[0], e.touches[1]);
    if (startDist < 10) return;

    const container = getPlayerContainer() || video.parentElement;
    pinchState = {
      video,
      container,
      startDist,
      startFilled: Boolean(settings.videoZoomFilled),
      fillScale: getFillScale(video, container),
      lastRatio: 1,
      previewLabelShown: null,
    };

    video.classList.remove('myaew-video-zoom-animating');
    e.preventDefault();
  }

  function handleTouchMove(e) {
    if (!pinchState || e.touches.length !== 2) return;
    e.preventDefault();

    const dist = getTouchDistance(e.touches[0], e.touches[1]);
    const ratio = dist / pinchState.startDist;
    pinchState.lastRatio = ratio;

    let previewScale;
    if (!pinchState.startFilled) {
      previewScale = clamp(ratio, 0.92, pinchState.fillScale * 1.08);
      if (ratio >= PINCH_IN_THRESHOLD && pinchState.previewLabelShown !== 'fill') {
        pinchState.previewLabelShown = 'fill';
        showToast('Zoomed to fill', true);
      } else if (ratio < PINCH_IN_THRESHOLD && pinchState.previewLabelShown === 'fill') {
        pinchState.previewLabelShown = 'fit';
        showToast('Original', false);
      }
    } else {
      const minScale = Math.max(0.45, (1 / pinchState.fillScale) * 0.92);
      previewScale = clamp(ratio, minScale, 1.08);
      if (ratio <= PINCH_OUT_THRESHOLD && pinchState.previewLabelShown !== 'fit') {
        pinchState.previewLabelShown = 'fit';
        showToast('Original', false);
      } else if (ratio > PINCH_OUT_THRESHOLD && pinchState.previewLabelShown === 'fit') {
        pinchState.previewLabelShown = 'fill';
        showToast('Zoomed to fill', true);
      }
    }

    pinchState.video.style.transform = `scale(${previewScale.toFixed(4)})`;
  }

  function handleTouchEnd(e) {
    if (!pinchState) return;
    if (e.touches && e.touches.length >= 2) return;

    const { video, startFilled, lastRatio } = pinchState;
    pinchState = null;
    suppressClickUntil = Date.now() + 320;

    let nextFilled = startFilled;
    if (!startFilled && lastRatio >= PINCH_IN_THRESHOLD) {
      nextFilled = true;
    } else if (startFilled && lastRatio <= PINCH_OUT_THRESHOLD) {
      nextFilled = false;
    }

    clearPreviewTransform(video, nextFilled === startFilled);

    if (nextFilled !== startFilled) {
      setZoomFilled(nextFilled, true);
    }
  }

  function handleWheelPinch(e) {
    if (!settings.videoZoomEnabled || !e.ctrlKey) return;
    if (!isInsidePlayer(e.target) || isInteractiveTarget(e.target)) return;

    const video = getActiveVideo();
    if (!video) return;

    e.preventDefault();
    if (Date.now() < wheelCooldownUntil) return;

    wheelAccum += e.deltaY;
    clearTimeout(wheelResetTimer);
    wheelResetTimer = setTimeout(() => {
      wheelAccum = 0;
    }, 260);

    if (wheelAccum <= -WHEEL_THRESHOLD) {
      wheelAccum = 0;
      wheelCooldownUntil = Date.now() + 450;
      if (!settings.videoZoomFilled) {
        setZoomFilled(true, true);
      }
    } else if (wheelAccum >= WHEEL_THRESHOLD) {
      wheelAccum = 0;
      wheelCooldownUntil = Date.now() + 450;
      if (settings.videoZoomFilled) {
        setZoomFilled(false, true);
      }
    }
  }

  function handleClickCapture(e) {
    if (Date.now() < suppressClickUntil && isInsidePlayer(e.target)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  function syncFromSettings(showToastOnChange) {
    settings = readSettings();
    applyZoomState(showToastOnChange);
    hasInitialized = true;
  }

  document.addEventListener('touchstart', handleTouchStart, { passive: false });
  document.addEventListener('touchmove', handleTouchMove, { passive: false });
  document.addEventListener('touchend', handleTouchEnd, { passive: true });
  document.addEventListener('touchcancel', handleTouchEnd, { passive: true });
  document.addEventListener('wheel', handleWheelPinch, { passive: false });
  document.addEventListener('click', handleClickCapture, true);

  window.addEventListener('myaew:settings-updated', () => {
    syncFromSettings(true);
  });

  const onLayoutChange = () => applyZoomState(false);
  document.addEventListener('fullscreenchange', onLayoutChange);
  document.addEventListener('webkitfullscreenchange', onLayoutChange);
  window.addEventListener('resize', onLayoutChange);
  window.addEventListener('popstate', () => setTimeout(onLayoutChange, 60));

  let mutationTimer = null;
  const observer = new MutationObserver(() => {
    if (mutationTimer) return;
    mutationTimer = setTimeout(() => {
      mutationTimer = null;
      applyZoomState(false);
    }, 120);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  syncFromSettings(false);
  window.dispatchEvent(new Event('myaew:request-settings'));
})();