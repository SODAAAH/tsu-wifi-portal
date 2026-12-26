(() => {
  'use strict';

  // 1. Mobile navigation disclosure
  const navToggle = document.querySelector('[data-nav-toggle]');
  const navMenu = document.querySelector('[data-nav-menu]');
  if (navToggle && navMenu) {
    navToggle.addEventListener('click', () => {
      const expanded = navToggle.getAttribute('aria-expanded') === 'true';
      navToggle.setAttribute('aria-expanded', String(!expanded));
      navMenu.classList.toggle('is-open', !expanded);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && navMenu.classList.contains('is-open')) {
        navToggle.setAttribute('aria-expanded', 'false');
        navMenu.classList.remove('is-open');
        navToggle.focus();
      }
    });
  }

  // 2. Automatic 5-second three-campus hero crossfade (NO manual navigation controls)
  const carousel = document.querySelector('[data-campus-stage]');
  if (carousel) {
    const slides = Array.from(carousel.querySelectorAll('[data-campus-slide]'));
    const captions = Array.from(carousel.querySelectorAll('[data-campus-caption]'));
    const intervalMs = 5000;
    const crossfadeMs = 520;
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    let currentIndex = 0;
    let timerId = null;
    let lastTickAt = Date.now();
    let remainingMs = intervalMs;
    let fadeCleanupId = null;
    let preloadAheadId = null;
    let activateRafId = null;

    // Progressively hydrate deferred local campus images so slide 1 loads first
    const ensureImageLoaded = (slide) => {
      const img = slide ? slide.querySelector('img[data-src]') : null;
      if (!img) return;
      if (img.dataset.srcset) {
        img.srcset = img.dataset.srcset;
        img.removeAttribute('data-srcset');
      }
      if (img.dataset.src) {
        img.src = img.dataset.src;
        img.removeAttribute('data-src');
      }
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {});
      }
    };

    const showSlide = (nextIndex) => {
      if (slides.length < 2 || nextIndex === currentIndex) return;
      const prevSlide = slides[currentIndex];
      const nextSlide = slides[nextIndex];
      const prevCaption = captions[currentIndex];
      const nextCaption = captions[nextIndex];

      ensureImageLoaded(nextSlide);

      slides.forEach((s) => s.classList.remove('is-outgoing'));
      prevSlide.classList.remove('is-active');
      prevSlide.classList.add('is-outgoing');
      prevSlide.setAttribute('aria-hidden', 'true');

      // Synchronize photograph and campus-name crossfade on the same frame
      if (activateRafId !== null) window.cancelAnimationFrame(activateRafId);
      activateRafId = window.requestAnimationFrame(() => {
        activateRafId = null;
        nextSlide.classList.add('is-active');
        nextSlide.removeAttribute('aria-hidden');
        captions.forEach((c) => {
          c.classList.toggle('is-active', c === nextCaption);
        });
      });

      currentIndex = nextIndex;
      clearTimeout(fadeCleanupId);
      clearTimeout(preloadAheadId);
      fadeCleanupId = window.setTimeout(() => {
        prevSlide.classList.remove('is-outgoing');
      }, crossfadeMs);
      // Preload & decode the upcoming slide well before the next 5s transition
      preloadAheadId = window.setTimeout(() => {
        ensureImageLoaded(slides[(nextIndex + 1) % slides.length]);
      }, Math.max(crossfadeMs + 120, 600));
    };

    const stopTimer = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    const scheduleNext = (delay) => {
      stopTimer();
      if (reducedMotionQuery.matches || document.hidden || slides.length < 2) return;
      lastTickAt = Date.now();
      timerId = window.setTimeout(() => {
        remainingMs = intervalMs;
        showSlide((currentIndex + 1) % slides.length);
        scheduleNext(intervalMs);
      }, Math.max(250, delay));
    };

    if (!reducedMotionQuery.matches && slides.length >= 2) {
      // Progressively preload slide 2 first; subsequent slides preload one step ahead on each transition
      window.setTimeout(() => ensureImageLoaded(slides[1]), 600);
      if (slides.length > 2) {
        window.setTimeout(() => ensureImageLoaded(slides[2]), 2400);
      }
      scheduleNext(intervalMs);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (timerId !== null) {
          remainingMs = Math.max(250, remainingMs - (Date.now() - lastTickAt));
          stopTimer();
        }
      } else if (!reducedMotionQuery.matches) {
        scheduleNext(remainingMs);
      }
    });

    const handleMotionChange = () => {
      if (reducedMotionQuery.matches) {
        stopTimer();
        if (currentIndex !== 0) {
          showSlide(0);
        }
      } else if (!document.hidden) {
        remainingMs = intervalMs;
        scheduleNext(intervalMs);
      }
    };

    if (typeof reducedMotionQuery.addEventListener === 'function') {
      reducedMotionQuery.addEventListener('change', handleMotionChange);
    }

    window.addEventListener('pagehide', () => {
      stopTimer();
      clearTimeout(fadeCleanupId);
      clearTimeout(preloadAheadId);
      if (activateRafId !== null) window.cancelAnimationFrame(activateRafId);
    });
  }

  // 3. Submit button busy feedback (keeps button enabled until submit event fires)
  document.querySelectorAll('form[data-busy-form]').forEach((form) => {
    form.addEventListener('submit', () => {
      const btn = form.querySelector('button[type="submit"]');
      if (!btn || btn.getAttribute('aria-busy') === 'true') return;
      btn.setAttribute('aria-busy', 'true');
      const labelEl = btn.querySelector('[data-busy-label]');
      if (labelEl && btn.dataset.busyText) {
        labelEl.textContent = btn.dataset.busyText;
      }
    });
  });

  // 4. Official CSM form conditional controls & accessible error focus
  const csmForm = document.querySelector('[data-csm-form]');
  if (csmForm) {
    const errorSummary = document.getElementById('csm-error-summary');
    if (errorSummary) {
      errorSummary.focus();
    }

    const syncClientTypeExtras = () => {
      const selected = csmForm.querySelector('input[name="clientType"]:checked');
      const val = selected ? selected.value : '';
      const collegeWrap = csmForm.querySelector('[data-conditional="college"]');
      const othersWrap = csmForm.querySelector('[data-conditional="clientTypeOther"]');
      if (collegeWrap) collegeWrap.hidden = val !== 'student';
      if (othersWrap) {
        othersWrap.hidden = val !== 'others';
        const input = othersWrap.querySelector('input');
        if (input) input.required = val === 'others';
      }
    };

    const syncCcRules = () => {
      const selected = csmForm.querySelector('input[name="cc1"]:checked');
      const val = selected ? selected.value : '';
      const notAware = val === '4';
      const blocks = csmForm.querySelectorAll('[data-cc-conditional]');
      blocks.forEach((block) => {
        block.classList.toggle('is-conditional-muted', notAware);
        const note = block.querySelector('[data-cc-note]');
        if (note) note.hidden = !notAware;
      });
    };

    csmForm.querySelectorAll('input[name="clientType"]').forEach((el) => {
      el.addEventListener('change', syncClientTypeExtras);
    });
    csmForm.querySelectorAll('input[name="cc1"]').forEach((el) => {
      el.addEventListener('change', syncCcRules);
    });

    syncClientTypeExtras();
    syncCcRules();
  }

  // 5. Password show/hide toggle controls (accessible aria-pressed + aria-label)
  document.querySelectorAll('[data-password-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-password-toggle');
      const input = targetId ? document.getElementById(targetId) : null;
      if (!input) return;
      const revealing = input.type === 'password';
      input.type = revealing ? 'text' : 'password';
      btn.setAttribute('aria-pressed', String(revealing));
      btn.setAttribute('aria-label', revealing ? 'Hide password' : 'Show password');
      const eyeOpen = btn.querySelector('[data-eye-open]');
      const eyeClosed = btn.querySelector('[data-eye-closed]');
      if (eyeOpen && eyeClosed) {
        eyeOpen.hidden = revealing;
        eyeClosed.hidden = !revealing;
      } else {
        btn.textContent = revealing ? 'Hide' : 'Show';
      }
    });
  });

  // Helper: submit voucher directly from browser to validated HotSpot endpoint (HTTP-CHAP or HTTPS)
  const submitDirectToHotspot = ({ loginUrl, authMode, dst, popup, chapId, chapChallenge }, username, password) => {
    const form = document.createElement('form');
    form.method = 'post';
    form.action = loginUrl;
    form.hidden = true;

    const add = (name, value) => {
      const field = document.createElement('input');
      field.type = 'hidden';
      field.name = name;
      field.value = value;
      form.appendChild(field);
    };

    add('username', username);
    if ((authMode === 'http-chap' || authMode === 'https-chap') && chapId && chapChallenge && typeof window.tsuHexMD5 === 'function') {
      add('password', window.tsuHexMD5(chapId + password + chapChallenge));
    } else {
      add('password', password);
    }
    if (dst) add('dst', dst);
    add('popup', popup || 'false');

    document.body.appendChild(form);
    form.submit();
  };

  const setFieldError = (inputEl, errorEl, msg) => {
    if (!inputEl || !errorEl) return;
    if (msg) {
      inputEl.setAttribute('aria-invalid', 'true');
      errorEl.textContent = msg;
      errorEl.hidden = false;
    } else {
      inputEl.setAttribute('aria-invalid', 'false');
      errorEl.textContent = '';
      errorEl.hidden = true;
    }
  };

  // 6. Welcome page Wi-Fi Voucher form: sends username ONLY to Express to verify CSM before direct HotSpot handoff
  const voucherForm = document.querySelector('[data-voucher-form]');
  if (voucherForm) {
    let inFlight = false;
    voucherForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (inFlight) return;

      const userInput = voucherForm.querySelector('input[name="username"]');
      const passInput = voucherForm.querySelector('input[name="password"]');
      const csrfInput = voucherForm.querySelector('input[name="_csrf"]');
      const userErr = document.getElementById('err-voucher-username');
      const passErr = document.getElementById('err-voucher-password');
      const submitBtn = voucherForm.querySelector('button[type="submit"]');
      const labelEl = submitBtn ? submitBtn.querySelector('[data-busy-label]') : null;

      const username = userInput ? userInput.value.trim() : '';
      const password = passInput ? passInput.value : '';

      setFieldError(userInput, userErr, username ? '' : 'Please enter your voucher username.');
      setFieldError(passInput, passErr, password ? '' : 'Please enter your voucher password.');

      if (!username) {
        if (userInput) userInput.focus();
        return;
      }
      if (!password) {
        if (passInput) passInput.focus();
        return;
      }

      inFlight = true;
      if (submitBtn) submitBtn.setAttribute('aria-busy', 'true');
      if (labelEl) labelEl.textContent = 'Checking…';

      try {
        // Password is intentionally NOT sent to Express; only username is sent for semester CSM check.
        const response = await fetch('/auth/voucher/check', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-csrf-token': csrfInput ? csrfInput.value : ''
          },
          body: JSON.stringify({
            username,
            _csrf: csrfInput ? csrfInput.value : ''
          })
        });
        const data = await response.json();
        if (!response.ok || !data.ok) {
          setFieldError(userInput, userErr, (data && data.message) || 'We couldn’t complete your connection. Please try again.');
          inFlight = false;
          if (submitBtn) submitBtn.removeAttribute('aria-busy');
          if (labelEl) labelEl.textContent = 'Continue with Voucher';
          return;
        }

        if (data.next === 'hotspot_handoff' && data.handoff && data.handoff.available) {
          submitDirectToHotspot(data.handoff, username, password);
          return;
        }

        // Clear password field immediately before leaving page
        if (passInput) passInput.value = '';
        window.location.assign(data.next || '/csm');
      } catch {
        setFieldError(userInput, userErr, 'We couldn’t complete your connection. Please try again.');
        inFlight = false;
        if (submitBtn) submitBtn.removeAttribute('aria-busy');
        if (labelEl) labelEl.textContent = 'Continue with Voucher';
      }
    });
  }

  // 7. Standalone /voucher/connect direct HotSpot handoff form (post-CSM / retry)
  const hotspotForm = document.querySelector('[data-hotspot-form]');
  if (hotspotForm) {
    let submitting = false;
    hotspotForm.addEventListener('submit', (event) => {
      const userInput = hotspotForm.querySelector('input[name="username"]');
      const passInput = hotspotForm.querySelector('input[name="password"]');
      const userErr = document.getElementById('err-voucher-connect-username');
      const passErr = document.getElementById('err-voucher-connect-password');
      const username = userInput ? userInput.value.trim() : '';
      const password = passInput ? passInput.value : '';

      setFieldError(userInput, userErr, username ? '' : 'Please enter your voucher username.');
      setFieldError(passInput, passErr, password ? '' : 'Please enter your voucher password.');
      if (!username || !password || submitting) {
        event.preventDefault();
        if (!username && userInput) userInput.focus();
        else if (!password && passInput) passInput.focus();
        return;
      }

      const authMode = hotspotForm.dataset.authMode || '';
      const chapId = hotspotForm.dataset.chapId || '';
      const chapChallenge = hotspotForm.dataset.chapChallenge || '';
      if ((authMode === 'http-chap' || authMode === 'https-chap') && chapId && chapChallenge && typeof window.tsuHexMD5 === 'function') {
        passInput.value = window.tsuHexMD5(chapId + password + chapChallenge);
      }
      submitting = true;
      const btn = hotspotForm.querySelector('button[type="submit"]');
      if (btn) btn.setAttribute('aria-busy', 'true');
    });
  }
})();
