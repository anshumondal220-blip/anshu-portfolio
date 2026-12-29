(() => {
  'use strict';

  const CONFIG = Object.freeze({
    frameCount: 120,
    frameWidth: 1280,
    frameHeight: 720,
    smoothingSpeed: 14,
    settleEpsilon: 0.002,
    maxDeltaSeconds: 0.05,
    maxConcurrentLoads: 6,
    localWindowRadius: 12,
    getFramePath(index) {
      const number = String(index + 1).padStart(6, '0');
      return `frames/frame_${number}.png`;
    },
  });

  const LIGHTBOX_ITEMS = Object.freeze([
    {
      src: 'assets/projects/swar-sarathi.jpeg',
      category: 'Hardware Project · Team Project, IEM',
      title: 'SWAR SARATHI — Voice-Controlled Bluetooth Car',
      alt: 'SWAR SARATHI four-wheel Arduino Bluetooth car prototype',
    },
    {
      src: 'assets/projects/auraflow.jpeg',
      category: 'Hardware Project · Completed (IEM, 4-Member Team)',
      title: 'AuraFlow — Smart Water-Saving Tap Attachment',
      alt: 'AuraFlow touch-free Arduino smart water-saving tap attachment prototype',
    },
    {
      src: 'assets/projects/vayu-rakshak.jpeg',
      category: 'Hardware Project · Team Project, Team Leader',
      title: 'VAYU RAKSHAK — Automatic Air Quality Monitor with Fan Control',
      alt: 'VAYU RAKSHAK MQ-135 air quality monitor with DC fan, LEDs, buzzer and LCD',
    },
    {
      src: 'assets/projects/agni-drishti.jpeg',
      category: 'Hardware Project · Completed Workshop Project (IEM)',
      title: 'AGNI Drishti — Workshop Project',
      alt: 'AGNI Drishti four-wheel Arduino prototype with front flame sensors, SG90 servo water tube, and water tank',
    },
    {
      src: 'assets/projects/polyglot.jpeg',
      category: 'Software Project · Live Web App',
      title: 'Polyglot — Multilingual Translation Web App',
      alt: 'Polyglot multilingual translation web app preview',
    },
    {
      src: 'assets/projects/dukaan-helper.jpeg',
      category: 'Software Project · Live Web App',
      title: 'Dukaan Helper — Smart Shop Management Web App',
      alt: 'Dukaan Helper smart shop management web app preview',
    },
    {
      src: 'assets/projects/playverse.jpeg',
      category: 'Software Project · Live Web App',
      title: 'PLAYVERSE — Online Multiplayer Games Platform',
      alt: 'PLAYVERSE online multiplayer Chess, Ludo and Snake gaming platform preview',
    },
    {
      src: 'assets/projects/smartfaq-ai.jpeg',
      category: 'Software Project · Live Web App',
      title: 'SmartFAQ AI — AI-Powered FAQ Chatbot',
      alt: 'SmartFAQ AI chatbot web app preview',
    },
  ]);

  function buildAnchorOrder(count) {
    if (count <= 0) return [];
    const seen = new Uint8Array(count);
    const order = [];
    const queue = [[0, count - 1]];

    const push = (idx) => {
      if (idx >= 0 && idx < count && !seen[idx]) {
        seen[idx] = 1;
        order.push(idx);
      }
    };

    push(0);
    push(count - 1);

    while (queue.length > 0) {
      const [start, end] = queue.shift();
      if (end - start <= 1) continue;
      const mid = (start + end) >> 1;
      push(mid);
      queue.push([start, mid], [mid, end]);
    }

    return order;
  }

  /**
   * Priority-driven, concurrency-capped frame preloader using HTMLImageElement
   * and asynchronous decoding. Works identically over HTTP and file://.
   */
  function createFrameLoader(config, onFrameReady) {
    const entries = Array.from({ length: config.frameCount }, (_, index) => ({
      index,
      src: config.getFramePath(index),
      status: 'idle',
      img: null,
    }));

    const anchorOrder = buildAnchorOrder(config.frameCount);
    let anchorCursor = 0;
    let activeLoads = 0;
    let targetIndex = 0;
    let scrollDirection = 1;
    let destroyed = false;

    const clampIndex = (idx) =>
      Math.max(0, Math.min(config.frameCount - 1, idx));

    function pickNextIdleIndex() {
      const dir = scrollDirection >= 0 ? 1 : -1;

      if (entries[targetIndex].status === 'idle') {
        return targetIndex;
      }

      for (let offset = 1; offset <= config.localWindowRadius; offset += 1) {
        const ahead = targetIndex + offset * dir;
        if (ahead >= 0 && ahead < config.frameCount && entries[ahead].status === 'idle') {
          return ahead;
        }
        const behind = targetIndex - offset * dir;
        if (behind >= 0 && behind < config.frameCount && entries[behind].status === 'idle') {
          return behind;
        }
      }

      while (anchorCursor < anchorOrder.length) {
        const candidate = anchorOrder[anchorCursor];
        anchorCursor += 1;
        if (entries[candidate].status === 'idle') {
          return candidate;
        }
      }

      return -1;
    }

    function loadEntry(entry) {
      entry.status = 'loading';
      activeLoads += 1;

      const img = new Image();
      img.decoding = 'async';

      const completeReady = () => {
        if (destroyed) return;
        entry.img = img;
        entry.status = 'ready';
        activeLoads -= 1;
        onFrameReady(entry.index);
        pumpQueue();
      };

      const completeError = () => {
        if (destroyed) return;
        entry.status = 'error';
        activeLoads -= 1;
        pumpQueue();
      };

      img.onload = () => {
        if (destroyed) return;
        if (typeof img.decode === 'function') {
          img.decode().then(completeReady, () => {
            if (img.naturalWidth > 0) {
              completeReady();
            } else {
              completeError();
            }
          });
        } else {
          completeReady();
        }
      };

      img.onerror = completeError;
      img.src = entry.src;
    }

    function pumpQueue() {
      if (destroyed) return;
      while (activeLoads < config.maxConcurrentLoads) {
        const nextIndex = pickNextIdleIndex();
        if (nextIndex === -1) break;
        loadEntry(entries[nextIndex]);
      }
    }

    function findNearestReadyIndex(desiredIndex) {
      const clamped = clampIndex(desiredIndex);
      if (entries[clamped].status === 'ready') {
        return clamped;
      }

      for (let offset = 1; offset < config.frameCount; offset += 1) {
        const forward = clamped + offset;
        if (forward < config.frameCount && entries[forward].status === 'ready') {
          return forward;
        }
        const backward = clamped - offset;
        if (backward >= 0 && entries[backward].status === 'ready') {
          return backward;
        }
      }

      return -1;
    }

    return {
      start(initialIndex) {
        targetIndex = clampIndex(initialIndex);
        pumpQueue();
      },
      setTarget(nextIndex, direction) {
        targetIndex = clampIndex(nextIndex);
        scrollDirection = direction >= 0 ? 1 : -1;
        pumpQueue();
      },
      getFrame(index) {
        return entries[index];
      },
      findNearestReadyIndex,
      destroy() {
        destroyed = true;
        for (const entry of entries) {
          if (entry.img) {
            entry.img.onload = null;
            entry.img.onerror = null;
          }
          entry.img = null;
        }
      },
    };
  }

  /**
   * Drives the fixed background canvas across all 120 sequential 30 FPS frames
   * smoothly via requestAnimationFrame and scroll-position mapping.
   */
  function createScrollAnimation(canvas, config, onDestroy) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return null;

    canvas.width = config.frameWidth;
    canvas.height = config.frameHeight;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const controller = new AbortController();
    const { signal } = controller;
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    let destroyed = false;
    let rafId = 0;
    let lastTimestamp = 0;
    let scrollDirection = 1;
    let desiredIndex = 0;
    let drawnIndex = -1;

    function getScrollProgress() {
      const doc = document.documentElement;
      const maxScroll = Math.max(0, doc.scrollHeight - doc.clientHeight);
      if (maxScroll <= 0) return 0;
      const scrollTop = window.scrollY || doc.scrollTop || 0;
      return Math.min(1, Math.max(0, scrollTop / maxScroll));
    }

    const clampIndex = (idx) =>
      Math.max(0, Math.min(config.frameCount - 1, idx));

    let targetFrameFloat = getScrollProgress() * (config.frameCount - 1);
    let currentFrameFloat = targetFrameFloat;
    desiredIndex = clampIndex(Math.round(currentFrameFloat));

    function renderFrame(index) {
      const resolvedIndex = loader.findNearestReadyIndex(index);
      if (resolvedIndex === -1 || resolvedIndex === drawnIndex) {
        return;
      }

      const entry = loader.getFrame(resolvedIndex);
      if (!entry || !entry.img) return;

      ctx.drawImage(entry.img, 0, 0, config.frameWidth, config.frameHeight);
      drawnIndex = resolvedIndex;
    }

    function onFrameReady(loadedIndex) {
      if (destroyed) return;
      if (
        drawnIndex === -1 ||
        loadedIndex === desiredIndex ||
        Math.abs(loadedIndex - desiredIndex) < Math.abs(drawnIndex - desiredIndex)
      ) {
        renderFrame(desiredIndex);
      }
    }

    const loader = createFrameLoader(config, onFrameReady);

    function cancelLoop() {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastTimestamp = 0;
    }

    function tick(now) {
      rafId = 0;
      if (destroyed || document.hidden) {
        lastTimestamp = 0;
        return;
      }

      const dt = lastTimestamp
        ? Math.min((now - lastTimestamp) / 1000, config.maxDeltaSeconds)
        : 1 / 60;
      lastTimestamp = now;

      const diff = targetFrameFloat - currentFrameFloat;
      if (reducedMotionQuery.matches || Math.abs(diff) < config.settleEpsilon) {
        currentFrameFloat = targetFrameFloat;
      } else {
        const alpha = 1 - Math.exp(-config.smoothingSpeed * dt);
        currentFrameFloat += diff * alpha;
        if (Math.abs(targetFrameFloat - currentFrameFloat) < config.settleEpsilon) {
          currentFrameFloat = targetFrameFloat;
        }
      }

      desiredIndex = clampIndex(Math.round(currentFrameFloat));
      renderFrame(desiredIndex);

      if (Math.abs(targetFrameFloat - currentFrameFloat) >= config.settleEpsilon) {
        scheduleTick();
      } else {
        lastTimestamp = 0;
      }
    }

    function scheduleTick() {
      if (destroyed || document.hidden || rafId !== 0) return;
      rafId = requestAnimationFrame(tick);
    }

    function syncFromScroll() {
      if (destroyed) return;
      const nextTarget = getScrollProgress() * (config.frameCount - 1);
      if (nextTarget !== targetFrameFloat) {
        scrollDirection = nextTarget >= targetFrameFloat ? 1 : -1;
        targetFrameFloat = nextTarget;
      }
      loader.setTarget(clampIndex(Math.round(targetFrameFloat)), scrollDirection);
      scheduleTick();
    }

    function handleVisibilityChange() {
      if (document.hidden) {
        cancelLoop();
      } else if (Math.abs(targetFrameFloat - currentFrameFloat) >= config.settleEpsilon) {
        scheduleTick();
      } else {
        renderFrame(desiredIndex);
      }
    }

    function handlePageHide(event) {
      if (event.persisted) {
        cancelLoop();
      } else {
        destroy();
      }
    }

    function handlePageShow(event) {
      if (event.persisted) {
        drawnIndex = -1;
        syncFromScroll();
        renderFrame(desiredIndex);
      }
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      cancelLoop();
      controller.abort();
      loader.destroy();
      if (typeof onDestroy === 'function') {
        onDestroy();
      }
    }

    window.addEventListener('scroll', syncFromScroll, { passive: true, signal });
    window.addEventListener('resize', syncFromScroll, { passive: true, signal });
    window.addEventListener('orientationchange', syncFromScroll, { passive: true, signal });
    document.addEventListener('visibilitychange', handleVisibilityChange, { signal });
    window.addEventListener('pagehide', handlePageHide, { signal });
    window.addEventListener('pageshow', handlePageShow, { signal });

    if (typeof reducedMotionQuery.addEventListener === 'function') {
      reducedMotionQuery.addEventListener('change', syncFromScroll, { signal });
    }

    loader.start(desiredIndex);
    renderFrame(desiredIndex);

    return { destroy, sync: syncFromScroll };
  }

  /**
   * Manages the "Words That Drive Me" motivational quotes carousel with
   * auto-rotation, hover/focus pause, arrow & dot navigation, and swipe.
   */
  function createQuoteCarousel(signal) {
    const quotes = Array.isArray(window.ANSHU_QUOTES) ? window.ANSHU_QUOTES : [];
    const carouselEl = document.getElementById('quote-carousel');
    const textEl = document.getElementById('quote-text');
    const sourceEl = document.getElementById('quote-source');
    const dotsEl = document.getElementById('quote-dots');
    const prevBtn = document.getElementById('quote-prev');
    const nextBtn = document.getElementById('quote-next');

    if (!carouselEl || !textEl || !sourceEl || !dotsEl || quotes.length === 0) {
      return () => {};
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let activeIndex = 0;
    let timerId = 0;
    let isHovered = false;
    let isFocused = false;
    let touchStartX = null;

    const dotButtons = quotes.map((quote, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quote-dot';
      btn.setAttribute('aria-label', `Show quote ${index + 1} (${quote.source})`);
      btn.addEventListener('click', () => goTo(index), { signal });
      return btn;
    });
    dotsEl.replaceChildren(...dotButtons);

    function renderQuote(index) {
      const total = quotes.length;
      activeIndex = ((index % total) + total) % total;
      const q = quotes[activeIndex];

      textEl.textContent = `\u201C${q.text}\u201D`;
      sourceEl.textContent = `\u2014 ${q.reference}`;

      dotButtons.forEach((btn, i) => {
        const active = i === activeIndex;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-current', active ? 'true' : 'false');
      });
    }

    function stopAuto() {
      if (timerId !== 0) {
        window.clearInterval(timerId);
        timerId = 0;
      }
    }

    function startAuto() {
      stopAuto();
      if (reducedMotion.matches || isHovered || isFocused || document.hidden) return;
      timerId = window.setInterval(() => {
        renderQuote(activeIndex + 1);
      }, 5500);
    }

    function goTo(index) {
      renderQuote(index);
      startAuto();
    }

    if (prevBtn) prevBtn.addEventListener('click', () => goTo(activeIndex - 1), { signal });
    if (nextBtn) nextBtn.addEventListener('click', () => goTo(activeIndex + 1), { signal });

    carouselEl.addEventListener('mouseenter', () => {
      isHovered = true;
      stopAuto();
    }, { signal });

    carouselEl.addEventListener('mouseleave', () => {
      isHovered = false;
      startAuto();
    }, { signal });

    const isKeyboardFocus = (el) => {
      if (!(el instanceof Element)) return false;
      try {
        return el.matches(':focus-visible');
      } catch {
        return true;
      }
    };

    carouselEl.addEventListener('focusin', (event) => {
      if (!isKeyboardFocus(event.target)) return;
      isFocused = true;
      stopAuto();
    }, { signal });

    carouselEl.addEventListener('focusout', (event) => {
      if (event.relatedTarget instanceof Node && carouselEl.contains(event.relatedTarget)) {
        return;
      }
      isFocused = false;
      startAuto();
    }, { signal });

    carouselEl.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft') goTo(activeIndex - 1);
      if (event.key === 'ArrowRight') goTo(activeIndex + 1);
    }, { signal });

    carouselEl.addEventListener('touchstart', (event) => {
      if (event.touches.length === 1) touchStartX = event.touches[0].clientX;
    }, { passive: true, signal });

    carouselEl.addEventListener('touchend', (event) => {
      if (touchStartX === null || event.changedTouches.length === 0) return;
      const dx = event.changedTouches[0].clientX - touchStartX;
      touchStartX = null;
      if (Math.abs(dx) > 40) {
        goTo(dx < 0 ? activeIndex + 1 : activeIndex - 1);
      }
    }, { passive: true, signal });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopAuto();
      else startAuto();
    }, { signal });

    if (typeof reducedMotion.addEventListener === 'function') {
      reducedMotion.addEventListener('change', startAuto, { signal });
    }

    renderQuote(0);
    startAuto();

    return stopAuto;
  }

  /**
   * User-controlled Krishna Flute background audio widget with 2-second fade-in/out,
   * localStorage state memory (never autoplaying before click), and tab-hide pause/resume.
   */
  function createMusicPlayer(signal) {
    const widget = document.getElementById('music-widget');
    const audio = document.getElementById('bg-music');
    const toggleBtn = document.getElementById('music-toggle');
    const volumeSlider = document.getElementById('music-volume');

    if (!widget || !(audio instanceof HTMLAudioElement) || !toggleBtn || !(volumeSlider instanceof HTMLInputElement)) {
      return () => {};
    }

    const PREF_KEY = 'anshu_bg_music_pref';
    const VOL_KEY = 'anshu_bg_music_vol';
    const FADE_MS = 2000;

    let targetVolume = 0.25;
    try {
      const savedVol = Number(localStorage.getItem(VOL_KEY));
      if (!Number.isNaN(savedVol) && savedVol >= 0 && savedVol <= 1 && localStorage.getItem(VOL_KEY) !== null) {
        targetVolume = savedVol;
      }
    } catch {
      // Ignore storage access restrictions
    }

    volumeSlider.value = String(targetVolume);
    audio.volume = 0;

    let isPlaying = false;
    let userEnabledInSession = false;
    let fadeRaf = 0;

    function cancelFade() {
      if (fadeRaf !== 0) {
        cancelAnimationFrame(fadeRaf);
        fadeRaf = 0;
      }
    }

    function updateButtonUI(playing) {
      toggleBtn.classList.toggle('is-playing', playing);
      toggleBtn.setAttribute('aria-pressed', String(playing));
      toggleBtn.setAttribute(
        'aria-label',
        playing ? 'Pause background music' : 'Play background music'
      );
    }

    function fadeVolume(from, to, duration, onComplete) {
      cancelFade();
      const start = performance.now();

      function step(now) {
        const t = duration <= 0 ? 1 : Math.min(1, (now - start) / duration);
        try {
          audio.volume = Math.max(0, Math.min(1, from + (to - from) * t));
        } catch {
          // Ignore read-only volume platforms (iOS Safari)
        }
        if (t < 1) {
          fadeRaf = requestAnimationFrame(step);
        } else {
          fadeRaf = 0;
          if (typeof onComplete === 'function') onComplete();
        }
      }

      fadeRaf = requestAnimationFrame(step);
    }

    async function startPlayback() {
      cancelFade();
      try {
        audio.volume = 0;
        await audio.play();
        if (!userEnabledInSession || document.hidden || signal.aborted) {
          audio.pause();
          isPlaying = false;
          updateButtonUI(false);
          return;
        }
        isPlaying = true;
        updateButtonUI(true);
        fadeVolume(0, targetVolume, FADE_MS);
      } catch {
        userEnabledInSession = false;
        isPlaying = false;
        widget.classList.remove('is-volume-open');
        updateButtonUI(false);
      }
    }

    function stopPlayback() {
      isPlaying = false;
      updateButtonUI(false);
      fadeVolume(audio.volume, 0, FADE_MS, () => {
        if (!isPlaying) {
          audio.pause();
        }
      });
    }

    toggleBtn.addEventListener(
      'click',
      () => {
        if (isPlaying || userEnabledInSession) {
          widget.classList.remove('is-volume-open');
          userEnabledInSession = false;
          try {
            localStorage.setItem(PREF_KEY, 'off');
          } catch {
            // Ignore storage restrictions
          }
          stopPlayback();
        } else {
          widget.classList.add('is-volume-open');
          userEnabledInSession = true;
          try {
            localStorage.setItem(PREF_KEY, 'on');
          } catch {
            // Ignore storage restrictions
          }
          startPlayback();
        }
      },
      { signal }
    );

    volumeSlider.addEventListener(
      'input',
      () => {
        const nextVol = Number(volumeSlider.value);
        if (Number.isNaN(nextVol)) return;
        targetVolume = Math.max(0, Math.min(1, nextVol));
        try {
          localStorage.setItem(VOL_KEY, String(targetVolume));
        } catch {
          // Ignore storage restrictions
        }
        if (isPlaying) {
          cancelFade();
          try {
            audio.volume = targetVolume;
          } catch {
            // Ignore read-only volume platforms
          }
        }
      },
      { signal }
    );

    document.addEventListener(
      'click',
      (event) => {
        if (event.target instanceof Node && !widget.contains(event.target)) {
          widget.classList.remove('is-volume-open');
        }
      },
      { signal }
    );

    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) {
          if (isPlaying) {
            cancelFade();
            audio.pause();
            isPlaying = false;
            updateButtonUI(false);
          }
        } else if (userEnabledInSession && !isPlaying) {
          startPlayback();
        }
      },
      { signal }
    );

    audio.addEventListener(
      'error',
      () => {
        cancelFade();
        widget.hidden = true;
      },
      { signal }
    );

    updateButtonUI(false);

    return () => {
      cancelFade();
      audio.pause();
    };
  }

  /**
   * Wires navigation scroll-spy, mobile drawer, project tabs, video overlay,
   * lightbox with swipe/keys, quotes carousel, music player, and contact form.
   */
  function createPortfolioUI(onLayoutChange) {
    const controller = new AbortController();
    const { signal } = controller;

    // 1. Mobile Navigation Drawer
    const navToggle = document.querySelector('.nav-toggle');
    const mobileDrawer = document.getElementById('mobile-drawer');

    function setDrawerOpen(open) {
      if (!navToggle || !mobileDrawer) return;
      navToggle.setAttribute('aria-expanded', String(open));
      mobileDrawer.hidden = !open;
    }

    if (navToggle && mobileDrawer) {
      navToggle.addEventListener(
        'click',
        () => {
          const isOpen = navToggle.getAttribute('aria-expanded') === 'true';
          setDrawerOpen(!isOpen);
        },
        { signal }
      );

      mobileDrawer.addEventListener(
        'click',
        (event) => {
          if (event.target instanceof Element && event.target.closest('a')) {
            setDrawerOpen(false);
          }
        },
        { signal }
      );
    }

    // 2. Active Nav Pill Scroll-Spy
    const navLinks = Array.from(document.querySelectorAll('.nav-link[data-section]'));
    const observedSections = Array.from(document.querySelectorAll('[data-observe]'));
    let sectionObserver = null;

    function setActiveNav(sectionId) {
      for (const link of navLinks) {
        link.classList.toggle('is-active', link.dataset.section === sectionId);
      }
    }

    if ('IntersectionObserver' in window && observedSections.length > 0) {
      sectionObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              const id = entry.target.getAttribute('data-observe');
              if (id) setActiveNav(id);
            }
          }
        },
        { rootMargin: '-36% 0px -48% 0px', threshold: 0.01 }
      );
      for (const section of observedSections) {
        sectionObserver.observe(section);
      }
    }

    // 3. Scroll Reveal Observer
    const revealItems = Array.from(document.querySelectorAll('.reveal'));
    let revealObserver = null;

    function revealVisibleNow() {
      const viewTop = -40;
      const viewBottom = (window.innerHeight || document.documentElement.clientHeight) + 40;
      for (const item of revealItems) {
        if (item.classList.contains('is-visible')) continue;
        const rect = item.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;
        if (rect.top < viewBottom && rect.bottom > viewTop) {
          item.classList.add('is-visible');
          revealObserver?.unobserve(item);
        }
      }
    }

    if ('IntersectionObserver' in window && revealItems.length > 0) {
      revealObserver = new IntersectionObserver(
        (entries, obs) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible');
              obs.unobserve(entry.target);
            }
          }
        },
        { rootMargin: '0px 0px 40px 0px', threshold: 0.01 }
      );
      for (const item of revealItems) {
        revealObserver.observe(item);
      }
      requestAnimationFrame(revealVisibleNow);
      window.addEventListener('hashchange', () => requestAnimationFrame(revealVisibleNow), { signal });
    } else {
      for (const item of revealItems) {
        item.classList.add('is-visible');
      }
    }

    // 4. Hardware / Software / Video Project Filter Tabs
    const tabButtons = Array.from(document.querySelectorAll('.tab-btn[data-filter]'));
    const projectGroups = Array.from(document.querySelectorAll('.project-group[data-group]'));

    function applyFilter(filter) {
      for (const btn of tabButtons) {
        const active = btn.dataset.filter === filter;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      }

      for (const group of projectGroups) {
        const matches = filter === 'all' || group.dataset.group === filter;
        group.hidden = !matches;
        if (matches) {
          for (const el of group.querySelectorAll('.reveal')) {
            el.classList.add('is-visible');
          }
        }
      }

      if (typeof onLayoutChange === 'function') {
        onLayoutChange();
      }
    }

    for (const btn of tabButtons) {
      btn.addEventListener('click', () => applyFilter(btn.dataset.filter || 'all'), { signal });
    }

    // 5. Featured Video Player Overlay
    const featureVideo = document.getElementById('breathe-easy-video');
    const playOverlay = document.getElementById('video-play-overlay');

    if (featureVideo instanceof HTMLVideoElement && playOverlay) {
      playOverlay.addEventListener(
        'click',
        () => {
          playOverlay.hidden = true;
          featureVideo.play().catch(() => {
            playOverlay.hidden = false;
          });
        },
        { signal }
      );

      featureVideo.addEventListener(
        'play',
        () => {
          playOverlay.hidden = true;
        },
        { signal }
      );

      featureVideo.addEventListener(
        'ended',
        () => {
          playOverlay.hidden = false;
        },
        { signal }
      );
    }

    // 6. Project Image Lightbox (click, arrow keys, horizontal swipe)
    const lightbox = document.getElementById('lightbox');
    const lightboxMedia = document.getElementById('lightbox-media');
    const lightboxImg = document.getElementById('lightbox-img');
    const lightboxCategory = document.getElementById('lightbox-category');
    const lightboxTitle = document.getElementById('lightbox-title');
    const lightboxClose = document.getElementById('lightbox-close');
    const lightboxPrev = document.getElementById('lightbox-prev');
    const lightboxNext = document.getElementById('lightbox-next');

    let currentLightboxIndex = 0;
    let lastTriggerEl = null;
    let lbTouchStartX = null;

    function updateLightbox(index) {
      const total = LIGHTBOX_ITEMS.length;
      currentLightboxIndex = ((index % total) + total) % total;
      const item = LIGHTBOX_ITEMS[currentLightboxIndex];
      if (!item) return;

      if (lightboxImg instanceof HTMLImageElement) {
        lightboxImg.src = item.src;
        lightboxImg.alt = item.alt;
      }
      if (lightboxCategory) lightboxCategory.textContent = item.category;
      if (lightboxTitle) lightboxTitle.textContent = item.title;
    }

    function openLightbox(index, triggerEl) {
      if (!lightbox) return;
      lastTriggerEl = triggerEl || document.activeElement;
      updateLightbox(index);
      lightbox.hidden = false;
      if (lightboxClose instanceof HTMLElement) {
        lightboxClose.focus();
      }
    }

    function closeLightbox() {
      if (!lightbox || lightbox.hidden) return;
      lightbox.hidden = true;
      if (lastTriggerEl instanceof HTMLElement) {
        lastTriggerEl.focus();
        lastTriggerEl = null;
      }
    }

    const lightboxTriggers = Array.from(document.querySelectorAll('[data-lightbox-index]'));
    for (const trigger of lightboxTriggers) {
      trigger.addEventListener(
        'click',
        () => {
          const idx = Number(trigger.getAttribute('data-lightbox-index'));
          if (!Number.isNaN(idx)) {
            openLightbox(idx, trigger);
          }
        },
        { signal }
      );
    }

    if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox, { signal });
    if (lightboxPrev) lightboxPrev.addEventListener('click', () => updateLightbox(currentLightboxIndex - 1), { signal });
    if (lightboxNext) lightboxNext.addEventListener('click', () => updateLightbox(currentLightboxIndex + 1), { signal });

    if (lightbox) {
      lightbox.addEventListener(
        'click',
        (event) => {
          if (event.target === lightbox) closeLightbox();
        },
        { signal }
      );
    }

    if (lightboxMedia) {
      lightboxMedia.addEventListener(
        'touchstart',
        (event) => {
          if (event.touches.length === 1) lbTouchStartX = event.touches[0].clientX;
        },
        { passive: true, signal }
      );

      lightboxMedia.addEventListener(
        'touchend',
        (event) => {
          if (lbTouchStartX === null || event.changedTouches.length === 0) return;
          const dx = event.changedTouches[0].clientX - lbTouchStartX;
          lbTouchStartX = null;
          if (Math.abs(dx) > 40) {
            updateLightbox(dx < 0 ? currentLightboxIndex + 1 : currentLightboxIndex - 1);
          }
        },
        { passive: true, signal }
      );
    }

    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape') {
          setDrawerOpen(false);
          closeLightbox();
        } else if (lightbox && !lightbox.hidden) {
          if (event.key === 'ArrowLeft') updateLightbox(currentLightboxIndex - 1);
          if (event.key === 'ArrowRight') updateLightbox(currentLightboxIndex + 1);
        }
      },
      { signal }
    );

    // 7. Quotes Carousel & Background Music
    const stopQuotes = createQuoteCarousel(signal);
    const stopMusic = createMusicPlayer(signal);

    // 8. Contact Quick-Message Mail Composer
    const contactForm = document.getElementById('contact-form');
    const formStatus = document.getElementById('form-status');
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (contactForm instanceof HTMLFormElement && formStatus) {
      contactForm.addEventListener(
        'submit',
        (event) => {
          event.preventDefault();
          const formData = new FormData(contactForm);
          const name = String(formData.get('name') || '').trim();
          const email = String(formData.get('email') || '').trim();
          const subject = String(formData.get('subject') || '').trim();
          const message = String(formData.get('message') || '').trim();

          const checks = [
            { field: contactForm.elements.namedItem('name'), valid: Boolean(name) },
            { field: contactForm.elements.namedItem('email'), valid: emailPattern.test(email) },
            { field: contactForm.elements.namedItem('subject'), valid: Boolean(subject) },
            { field: contactForm.elements.namedItem('message'), valid: Boolean(message) },
          ];

          let firstInvalid = null;
          for (const { field, valid } of checks) {
            if (field instanceof HTMLElement) {
              if (valid) {
                field.removeAttribute('aria-invalid');
              } else {
                field.setAttribute('aria-invalid', 'true');
                if (!firstInvalid) firstInvalid = field;
              }
            }
          }

          if (firstInvalid) {
            formStatus.textContent = 'Please complete your name, valid email, subject, and message.';
            firstInvalid.focus();
            return;
          }

          const body = `Hi Anshu,\n\n${message}\n\nFrom: ${name} (${email})`;
          const mailtoUrl =
            `mailto:anshumondal220@gmail.com` +
            `?subject=${encodeURIComponent(subject)}` +
            `&body=${encodeURIComponent(body)}`;

          formStatus.textContent = 'Opening your email client to send to anshumondal220@gmail.com...';
          window.location.href = mailtoUrl;
        },
        { signal }
      );
    }

    return function destroyUI() {
      stopQuotes();
      stopMusic();
      controller.abort();
      if (sectionObserver) sectionObserver.disconnect();
      if (revealObserver) revealObserver.disconnect();
    };
  }

  function init() {
    const canvas = document.getElementById('animation-canvas');
    let scrollSync = null;
    const destroyUI = createPortfolioUI(() => {
      if (typeof scrollSync === 'function') scrollSync();
    });

    if (canvas instanceof HTMLCanvasElement) {
      const anim = createScrollAnimation(canvas, CONFIG, destroyUI);
      scrollSync = anim ? anim.sync : null;
    } else {
      window.addEventListener('pagehide', destroyUI, { once: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
