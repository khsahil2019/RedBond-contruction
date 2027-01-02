/**
 * REDBOND Engineers & Construction — Dynamic CMS & Interactive Functionality
 * Vanilla ES6+ JavaScript (no external dependencies)
 */

(() => {
  'use strict';

  let whatsappNumber = '918174808074';
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Enable progressive reveal styles only when JS runs cleanly
  document.documentElement.classList.add('js-ready');

  /* ========================================================================
     1. Security & DOM Helpers
     ======================================================================== */
  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(raw, fallback = '#') {
    const val = String(raw || '').trim();
    if (!val) return fallback;
    if (
      val.startsWith('#') ||
      val.startsWith('/') ||
      val.startsWith('./') ||
      val.startsWith('assets/') ||
      /^https?:\/\//i.test(val) ||
      /^mailto:/i.test(val) ||
      /^tel:/i.test(val)
    ) {
      return val;
    }
    return fallback;
  }

  const toastEl = document.getElementById('ui-toast');
  let toastTimer = null;

  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.hidden = true;
    }, 4500);
  }

  /* ========================================================================
     2. Responsive Mobile Navigation Drawer
     ======================================================================== */
  const headerEl = document.querySelector('.site-header');
  const menuToggleBtn = document.getElementById('menu-toggle');
  const mobileNav = document.getElementById('mobile-navigation');

  function setMobileMenuOpen(isOpen) {
    if (!menuToggleBtn || !mobileNav) return;
    menuToggleBtn.setAttribute('aria-expanded', String(isOpen));
    menuToggleBtn.setAttribute(
      'aria-label',
      isOpen ? 'Close navigation menu' : 'Open navigation menu'
    );
    mobileNav.hidden = !isOpen;
  }

  if (menuToggleBtn && mobileNav) {
    menuToggleBtn.addEventListener('click', () => {
      const currentlyOpen = menuToggleBtn.getAttribute('aria-expanded') === 'true';
      setMobileMenuOpen(!currentlyOpen);
    });

    // Event delegation so dynamically rendered nav links also close the mobile drawer
    mobileNav.addEventListener('click', (event) => {
      if (event.target.closest('a')) setMobileMenuOpen(false);
    });

    document.addEventListener('keydown', (event) => {
      if (
        event.key === 'Escape' &&
        menuToggleBtn.getAttribute('aria-expanded') === 'true'
      ) {
        setMobileMenuOpen(false);
        menuToggleBtn.focus();
      }
    });

    document.addEventListener('click', (event) => {
      if (
        menuToggleBtn.getAttribute('aria-expanded') === 'true' &&
        headerEl &&
        !headerEl.contains(event.target)
      ) {
        setMobileMenuOpen(false);
      }
    });

    const desktopQuery = window.matchMedia('(min-width: 1024px)');
    desktopQuery.addEventListener('change', (e) => {
      if (e.matches) setMobileMenuOpen(false);
    });
  }

  /* ========================================================================
     3. Scrollspy Active Navigation Tracking
     ======================================================================== */
  let spyObserver = null;

  function initScrollspy() {
    const navLinks = Array.from(document.querySelectorAll('.primary-nav .nav-link'));
    const observedSections = navLinks
      .map((link) => {
        const href = link.getAttribute('href') || '';
        if (!href.startsWith('#')) return null;
        return document.getElementById(href.slice(1));
      })
      .filter((sec) => sec && !sec.hidden);

    function setActiveNavLink(activeId) {
      navLinks.forEach((link) => {
        const matches = link.getAttribute('href') === `#${activeId}`;
        link.classList.toggle('target-current', matches);
        if (matches) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      });
    }

    if (spyObserver) spyObserver.disconnect();

    if (CSS.supports('scroll-target-group: auto')) {
      const syncNativeScrollspy = () => {
        const current = document.querySelector('.primary-nav .nav-link:target-current');
        navLinks.forEach((link) => {
          if (link === current) link.setAttribute('aria-current', 'true');
          else link.removeAttribute('aria-current');
        });
      };
      syncNativeScrollspy();
      document.addEventListener('scrollend', syncNativeScrollspy, { passive: true });
    } else if (observedSections.length > 0 && 'IntersectionObserver' in window) {
      spyObserver = new IntersectionObserver(
        (entries) => {
          const visible = entries
            .filter((entry) => entry.isIntersecting)
            .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
          if (visible.length > 0) {
            setActiveNavLink(visible[0].target.id);
          }
        },
        { rootMargin: '-35% 0px -50% 0px', threshold: [0, 0.25, 0.5] }
      );
      observedSections.forEach((section) => spyObserver.observe(section));
    }
  }

  /* ========================================================================
     4. Scroll-Triggered Reveal Animations (Reusable for Dynamic Content)
     ======================================================================== */
  let revealObserver = null;
  if (!prefersReducedMotion && 'IntersectionObserver' in window) {
    revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
    );
  }

  function observeReveals(root = document) {
    const items = Array.from(root.querySelectorAll('.reveal:not(.is-visible)'));
    items.forEach((item) => {
      if (prefersReducedMotion || !revealObserver) {
        item.classList.add('is-visible');
        return;
      }
      const rect = item.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.96) {
        item.classList.add('is-visible');
      } else {
        revealObserver.observe(item);
      }
    });
  }

  /* ========================================================================
     5. Interactive Construction Phase Tabs (#execution)
     ======================================================================== */
  function bindExecutionTabs() {
    const phaseTabs = Array.from(document.querySelectorAll('.phase-tab[role="tab"]'));
    const phasePanels = Array.from(document.querySelectorAll('.phase-panel[role="tabpanel"]'));

    function activatePhaseTab(selectedTab) {
      if (!selectedTab) return;
      const targetId = selectedTab.getAttribute('aria-controls');

      phaseTabs.forEach((tab) => {
        const active = tab === selectedTab;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
      });

      phasePanels.forEach((panel) => {
        panel.hidden = panel.id !== targetId;
      });
    }

    phaseTabs.forEach((tab, idx) => {
      tab.tabIndex = tab.getAttribute('aria-selected') === 'true' ? 0 : -1;
      tab.addEventListener('click', () => activatePhaseTab(tab));
      tab.addEventListener('keydown', (event) => {
        let nextIdx = null;
        if (event.key === 'ArrowRight') nextIdx = (idx + 1) % phaseTabs.length;
        else if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + phaseTabs.length) % phaseTabs.length;
        else if (event.key === 'Home') nextIdx = 0;
        else if (event.key === 'End') nextIdx = phaseTabs.length - 1;

        if (nextIdx !== null) {
          event.preventDefault();
          activatePhaseTab(phaseTabs[nextIdx]);
          phaseTabs[nextIdx].focus();
        }
      });
    });
  }

  /* ========================================================================
     6. Service CTA Pre-Fill (Event Delegation for Dynamic Service Cards)
     ======================================================================== */
  const serviceSelect = document.getElementById('quote-service');
  const nameInput = document.getElementById('quote-name');

  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-select-service]');
    if (trigger) {
      const chosenService = trigger.getAttribute('data-select-service');
      if (serviceSelect && chosenService) {
        // Add option dynamically if needed
        const exists = Array.from(serviceSelect.options).some((opt) => opt.value === chosenService);
        if (!exists) {
          const opt = document.createElement('option');
          opt.value = chosenService;
          opt.textContent = chosenService;
          serviceSelect.appendChild(opt);
        }
        serviceSelect.value = chosenService;
      }
      if (nameInput) {
        window.setTimeout(() => {
          nameInput.focus({ preventScroll: true });
        }, prefersReducedMotion ? 0 : 450);
      }
      if (!chosenService) event.preventDefault();
    }
  });

  const bannerTalkBtn = document.getElementById('banner-talk-btn');
  if (bannerTalkBtn && nameInput) {
    bannerTalkBtn.addEventListener('click', () => {
      window.setTimeout(() => {
        nameInput.focus({ preventScroll: true });
      }, prefersReducedMotion ? 0 : 450);
    });
  }

  /* ========================================================================
     7. Dynamic Project Gallery Filtering & Native <dialog> Lightbox
     ======================================================================== */
  const lightbox = document.getElementById('project-lightbox');
  const lightboxImg = document.getElementById('lightbox-image');
  const lightboxTitle = document.getElementById('lightbox-title');
  const lightboxCategory = document.getElementById('lightbox-category');
  const lightboxCaption = document.getElementById('lightbox-caption');
  const lightboxCounter = document.getElementById('lightbox-counter');
  const lightboxCloseBtn = document.getElementById('lightbox-close');
  const lightboxPrevBtn = document.getElementById('lightbox-prev');
  const lightboxNextBtn = document.getElementById('lightbox-next');

  let gallerySlides = [];
  let customProjectSlides = null;
  let projectGalleryMap = new Map();
  let activeFilter = 'all';
  let activeLightboxPos = 0;

  function syncGalleryFromDom() {
    const items = Array.from(document.querySelectorAll('.gallery-item'));
    gallerySlides = items.map((item) => {
      const img = item.querySelector('img');
      const title = item.querySelector('.gallery-title')?.textContent?.trim() || '';
      const category = item.getAttribute('data-category') || '';
      return {
        index: Number(item.getAttribute('data-index')),
        src: img?.getAttribute('src') || '',
        alt: img?.getAttribute('alt') || title,
        title,
        category,
      };
    });
  }

  function getActiveSlides() {
    if (customProjectSlides && customProjectSlides.length > 0) return customProjectSlides;
    if (activeFilter === 'all') return gallerySlides;
    const filtered = gallerySlides.filter((item) => item.category === activeFilter);
    return filtered.length > 0 ? filtered : gallerySlides;
  }

  function applyGalleryFilter(category) {
    activeFilter = category;
    const items = Array.from(document.querySelectorAll('.gallery-item'));
    const filterButtons = Array.from(document.querySelectorAll('.filter-btn'));
    const galleryStatus = document.getElementById('gallery-status');
    let visibleCount = 0;

    items.forEach((item) => {
      const matches = category === 'all' || item.getAttribute('data-category') === category;
      item.hidden = !matches;
      if (matches) visibleCount += 1;
    });

    filterButtons.forEach((btn) => {
      const isSelected = btn.getAttribute('data-filter') === category;
      btn.classList.toggle('is-active', isSelected);
      btn.setAttribute('aria-pressed', String(isSelected));
    });

    if (galleryStatus) {
      galleryStatus.textContent = `Showing ${visibleCount} of ${items.length} images`;
    }
  }

  function renderLightboxSlide(slidePos, slides) {
    if (!slides.length) return;
    activeLightboxPos = ((slidePos % slides.length) + slides.length) % slides.length;
    const slide = slides[activeLightboxPos];

    if (lightboxImg) {
      lightboxImg.src = safeUrl(slide.src, '');
      lightboxImg.alt = slide.alt || slide.title || 'REDBOND project photograph';
    }
    if (lightboxTitle) lightboxTitle.textContent = slide.title || '';
    if (lightboxCategory) lightboxCategory.textContent = slide.category || '';
    if (lightboxCaption) lightboxCaption.textContent = slide.caption || slide.alt || '';
    if (lightboxCounter) lightboxCounter.textContent = `${activeLightboxPos + 1} / ${slides.length}`;
  }

  function openLightboxSlides(slides, startPos = 0) {
    if (!lightbox || typeof lightbox.showModal !== 'function' || !slides.length) return;
    customProjectSlides = slides;
    renderLightboxSlide(startPos, slides);
    lightbox.showModal();
  }

  document.addEventListener('click', (event) => {
    const filterBtn = event.target.closest('.filter-btn');
    if (filterBtn) {
      applyGalleryFilter(filterBtn.getAttribute('data-filter') || 'all');
      return;
    }

    const galBtn = event.target.closest('.gallery-item');
    if (galBtn) {
      customProjectSlides = null;
      const idx = Number(galBtn.getAttribute('data-index'));
      const slides = getActiveSlides();
      const pos = Math.max(0, slides.findIndex((s) => s.index === idx));
      if (lightbox && typeof lightbox.showModal === 'function' && slides.length) {
        renderLightboxSlide(pos, slides);
        lightbox.showModal();
      }
      return;
    }

    const projBtn = event.target.closest('.project-trigger');
    if (projBtn) {
      const pid = projBtn.getAttribute('data-project-id');
      if (pid && projectGalleryMap.has(Number(pid))) {
        const slides = projectGalleryMap.get(Number(pid));
        openLightboxSlides(slides, 0);
        return;
      }
      const idx = Number(projBtn.getAttribute('data-project-index') || 0);
      openLightboxSlides(gallerySlides, Math.max(0, gallerySlides.findIndex((s) => s.index === idx)));
    }
  });

  function stepLightbox(delta) {
    if (!lightbox || !lightbox.open) return;
    renderLightboxSlide(activeLightboxPos + delta, getActiveSlides());
  }

  if (lightboxPrevBtn) lightboxPrevBtn.addEventListener('click', () => stepLightbox(-1));
  if (lightboxNextBtn) lightboxNextBtn.addEventListener('click', () => stepLightbox(1));
  if (lightboxCloseBtn && lightbox) lightboxCloseBtn.addEventListener('click', () => lightbox.close('close-button'));

  if (lightbox) {
    lightbox.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepLightbox(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepLightbox(1);
      }
    });

    lightbox.addEventListener('close', () => {
      lightbox.returnValue = '';
      customProjectSlides = null;
    });

    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const isOutsideDialog = (event) => {
        const rect = lightbox.getBoundingClientRect();
        return (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        );
      };
      let pressedOutside = false;
      lightbox.addEventListener('pointerdown', (e) => { pressedOutside = isOutsideDialog(e); });
      lightbox.addEventListener('pointerup', (e) => { if (pressedOutside && isOutsideDialog(e)) lightbox.close('backdrop'); });
    }
  }

  /* ========================================================================
     8. Back-to-Top Floating Button
     ======================================================================== */
  const backToTopBtn = document.getElementById('back-to-top');

  function syncBackToTopVisibility() {
    if (!backToTopBtn) return;
    backToTopBtn.hidden = window.scrollY <= 420;
  }

  if (backToTopBtn) {
    syncBackToTopVisibility();
    window.addEventListener('scroll', syncBackToTopVisibility, { passive: true });
    backToTopBtn.addEventListener('click', () => {
      window.scrollTo({
        top: 0,
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      });
    });
  }

  /* ========================================================================
     9. Contact & Enquiry Form Validation + Live Database Submission
     ======================================================================== */
  const quoteForm = document.getElementById('quote-form');
  const phoneInput = document.getElementById('quote-phone');
  const emailInput = document.getElementById('quote-email');
  const projectInput = document.getElementById('quote-project');
  const submitBtn = document.getElementById('quote-submit-btn');
  const statusPanel = document.getElementById('form-status-panel');
  const statusHeading = document.getElementById('form-status-heading');
  const statusText = document.getElementById('form-status-text');
  const summaryPreview = document.getElementById('form-summary-preview');
  const whatsappDispatchLink = document.getElementById('form-whatsapp-dispatch');
  const copyEnquiryBtn = document.getElementById('copy-enquiry-btn');
  const resetEnquiryBtn = document.getElementById('reset-enquiry-btn');

  const validators = {
    name(value) {
      const trimmed = value.trim();
      if (!trimmed) return 'Please enter your name.';
      if (trimmed.length < 2) return 'Please enter at least 2 characters.';
      if (trimmed.length > 80) return 'Name cannot exceed 80 characters.';
      return '';
    },
    phone(value) {
      const trimmed = value.trim();
      if (!trimmed) return 'Please enter a phone number.';
      if (!/^[+\d\s()-]+$/.test(trimmed)) {
        return 'Use digits and standard phone symbols (+, -, spaces, parentheses) only.';
      }
      const digitsOnly = trimmed.replace(/\D/g, '');
      if (digitsOnly.length < 8 || digitsOnly.length > 15) {
        return 'Please enter a valid 8 to 15 digit phone number.';
      }
      return '';
    },
    email(value) {
      const trimmed = value.trim();
      if (!trimmed) return '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
        return 'Please enter a valid email address or leave this field blank.';
      }
      return '';
    },
    project(value) {
      const trimmed = value.trim();
      if (!trimmed) return 'Please describe your project requirements.';
      if (trimmed.length < 10) return 'Please provide at least 10 characters of project detail.';
      if (trimmed.length > 1200) return 'Project details cannot exceed 1200 characters.';
      return '';
    },
  };

  function setFieldError(inputEl, message) {
    if (!inputEl) return;
    const errorEl = document.getElementById(`${inputEl.id}-error`);
    if (message) {
      inputEl.setAttribute('aria-invalid', 'true');
      if (errorEl) {
        errorEl.textContent = message;
        errorEl.hidden = false;
      }
    } else {
      inputEl.removeAttribute('aria-invalid');
      if (errorEl) {
        errorEl.textContent = '';
        errorEl.hidden = true;
      }
    }
  }

  function buildEnquiryPayload() {
    return {
      name: nameInput?.value.trim() || '',
      phone: phoneInput?.value.trim() || '',
      email: emailInput?.value.trim() || '',
      service: serviceSelect?.value || 'General enquiry',
      project: projectInput?.value.trim() || '',
    };
  }

  function formatWhatsAppText(payload, enquiryId) {
    const lines = [
      enquiryId
        ? `Hello REDBOND, I have submitted Enquiry #ENQ-${enquiryId}.`
        : 'Hello REDBOND, I would like to discuss a project.',
      `Name: ${payload.name}`,
      `Phone: ${payload.phone}`,
    ];
    if (payload.email) lines.push(`Email: ${payload.email}`);
    if (payload.service) lines.push(`Service: ${payload.service}`);
    lines.push(`Project details: ${payload.project}`);
    return lines.join('\n');
  }

  if (quoteForm) {
    const validatedInputs = [
      { el: nameInput, key: 'name' },
      { el: phoneInput, key: 'phone' },
      { el: emailInput, key: 'email' },
      { el: projectInput, key: 'project' },
    ];
    const touchedFields = new WeakSet();

    validatedInputs.forEach(({ el, key }) => {
      if (!el) return;
      el.addEventListener('input', () => {
        if (el.getAttribute('aria-invalid') === 'true') {
          const msg = validators[key](el.value);
          if (!msg) setFieldError(el, '');
        }
        if (touchedFields.has(el)) {
          const msg = validators[key](el.value);
          if (!msg) setFieldError(el, '');
        }
      });

      el.addEventListener('blur', () => {
        if (el.value.trim().length > 0 || touchedFields.has(el)) {
          touchedFields.add(el);
          setFieldError(el, validators[key](el.value));
        }
      });
    });

    quoteForm.addEventListener('submit', async (event) => {
      event.preventDefault();

      let firstInvalidInput = null;
      validatedInputs.forEach(({ el, key }) => {
        if (!el) return;
        touchedFields.add(el);
        const errorMessage = validators[key](el.value);
        setFieldError(el, errorMessage);
        if (errorMessage && !firstInvalidInput) firstInvalidInput = el;
      });

      if (firstInvalidInput) {
        if (statusPanel) statusPanel.hidden = true;
        firstInvalidInput.focus();
        return;
      }

      const payload = buildEnquiryPayload();
      const origBtnHtml = submitBtn ? submitBtn.innerHTML : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Submitting enquiry...';
      }

      try {
        const res = await fetch('/api/public/enquiries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const result = await res.json().catch(() => ({}));
        if (!res.ok) {
          showToast(result.error || 'Unable to submit enquiry. Please try again.');
          return;
        }

        const enquiryId = result.enquiryId;
        const messageText = formatWhatsAppText(payload, enquiryId);
        if (statusHeading) {
          statusHeading.textContent = enquiryId
            ? `Enquiry #ENQ-${enquiryId} received by REDBOND`
            : 'Enquiry received by REDBOND';
        }
        if (statusText) {
          statusText.textContent =
            'Your project enquiry has been stored in the REDBOND engineering desk. You can also send a WhatsApp copy or copy your summary below:';
        }
        if (summaryPreview) summaryPreview.textContent = messageText;
        if (whatsappDispatchLink) {
          whatsappDispatchLink.href = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(messageText)}`;
        }
        if (statusPanel) {
          statusPanel.hidden = false;
          statusPanel.scrollIntoView({
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
            block: 'nearest',
          });
        }
        quoteForm.reset();
        validatedInputs.forEach(({ el }) => {
          if (el) setFieldError(el, '');
        });
        showToast(`Enquiry #ENQ-${enquiryId} submitted successfully.`);
      } catch {
        showToast('Network error submitting enquiry. Check connection or contact us directly via WhatsApp.');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = origBtnHtml;
        }
      }
    });

    if (copyEnquiryBtn && summaryPreview) {
      copyEnquiryBtn.addEventListener('click', async () => {
        const text = summaryPreview.textContent || '';
        if (!text) return;
        try {
          await navigator.clipboard.writeText(text);
          showToast('Enquiry summary copied to clipboard.');
        } catch {
          showToast('Clipboard permission unavailable — please copy the text manually.');
        }
      });
    }

    if (resetEnquiryBtn) {
      resetEnquiryBtn.addEventListener('click', () => {
        quoteForm.reset();
        validatedInputs.forEach(({ el }) => {
          if (el) setFieldError(el, '');
        });
        if (statusPanel) statusPanel.hidden = true;
        nameInput?.focus();
      });
    }
  }

  /* ========================================================================
     10. Placeholder Contact / Social Event Delegation
     ======================================================================== */
  document.addEventListener('click', (event) => {
    const socialBtn = event.target.closest('[data-social-pending]');
    if (socialBtn) {
      const network = socialBtn.getAttribute('data-social-pending') || 'Social';
      showToast(`${network} profile URL can be added under Admin -> Website Settings.`);
      return;
    }

    const placeholderEmail = event.target.closest('[data-placeholder="email"]');
    if (placeholderEmail) {
      event.preventDefault();
      showToast('Verified company email can be updated in Admin -> Website Settings.');
    }
  });

  /* ========================================================================
     11. Dynamic CMS Hydration (/api/public/site) + Visit Analytics
     ======================================================================== */
  const ARROW_SVG =
    '<svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path></svg>';
  const CHECK_SVG =
    '<svg class="icon-svg" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"></path></svg>';
  const PIN_SVG =
    '<svg class="icon-svg text-primary" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"></path><circle cx="12" cy="10" r="3"></circle></svg>';
  const DIAG_ARROW_SVG =
    '<svg class="icon-svg project-arrow text-primary" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10"></path><path d="M17 7v10H7"></path></svg>';

  function applySettings(settings) {
    if (!settings) return;

    if (settings.website_title) document.title = settings.website_title;
    const metaDesc = document.getElementById('meta-description');
    if (metaDesc && settings.meta_description) metaDesc.setAttribute('content', settings.meta_description);
    const metaKw = document.getElementById('meta-keywords');
    if (metaKw && settings.seo_keywords) metaKw.setAttribute('content', settings.seo_keywords);
    const ogTitle = document.getElementById('og-title');
    if (ogTitle && settings.website_title) ogTitle.setAttribute('content', settings.website_title);
    const ogDesc = document.getElementById('og-description');
    if (ogDesc && settings.meta_description) ogDesc.setAttribute('content', settings.meta_description);
    const ogSite = document.getElementById('og-site-name');
    if (ogSite && settings.legal_name) ogSite.setAttribute('content', settings.legal_name);
    const twTitle = document.getElementById('twitter-title');
    if (twTitle && settings.website_title) twTitle.setAttribute('content', settings.website_title);
    const twDesc = document.getElementById('twitter-description');
    if (twDesc && settings.meta_description) twDesc.setAttribute('content', settings.meta_description);
    const fav = document.getElementById('site-favicon');
    const appleIcon = document.getElementById('site-apple-icon');
    const rawFav = settings.favicon_url || settings.logo_image_url || 'assets/images/redbond-favicon.png';
    if (rawFav) {
      const cleanFav = safeUrl(rawFav, 'assets/images/redbond-favicon.png');
      const favVer = settings.updated_at ? Date.parse(settings.updated_at) : 0;
      const favHref = favVer ? `${cleanFav}${cleanFav.includes('?') ? '&' : '?'}v=${favVer}` : cleanFav;
      const cleanExt = cleanFav.split('?')[0].toLowerCase();
      let favType = 'image/x-icon';
      if (cleanExt.endsWith('.png')) favType = 'image/png';
      else if (cleanExt.endsWith('.svg')) favType = 'image/svg+xml';
      else if (cleanExt.endsWith('.webp')) favType = 'image/webp';
      else if (cleanExt.endsWith('.jpg') || cleanExt.endsWith('.jpeg')) favType = 'image/jpeg';

      if (fav) {
        fav.setAttribute('href', favHref);
        fav.setAttribute('type', favType);
      }
      if (appleIcon) {
        appleIcon.setAttribute('href', favHref);
      }
    }

    // Brand identity & custom logo
    const logoImg = document.getElementById('brand-logo-img');
    const logoMark = document.getElementById('brand-mark-box');
    const headerBrandText = document.getElementById('brand-text-wrap');
    const footerLogoImg = document.getElementById('footer-logo-img');
    const footerLogoMark = document.getElementById('footer-logo-mark');
    const footerBrandText = document.getElementById('footer-brand-text-wrap');
    const theme = settings.theme_colors || {};
    const cleanLogo = settings.logo_image_url ? safeUrl(settings.logo_image_url, '') : '';
    const lightPill = theme.logoBgMode === 'light-pill';
    const logoShape = theme.logoShape || 'rounded';
    const hideTextWithLogo = Boolean(theme.logoHideText && cleanLogo);

    if (cleanLogo) {
      if (logoImg) {
        logoImg.src = cleanLogo;
        logoImg.alt = `${settings.company_name || 'REDBOND'} logo`;
        logoImg.classList.toggle('has-light-pill', lightPill);
        logoImg.classList.toggle('is-circle', logoShape === 'circle');
        logoImg.classList.toggle('is-square', logoShape === 'square');
        logoImg.hidden = false;
      }
      if (logoMark) logoMark.hidden = true;
      if (footerLogoImg) {
        footerLogoImg.src = cleanLogo;
        footerLogoImg.alt = `${settings.company_name || 'REDBOND'} logo`;
        footerLogoImg.classList.toggle('has-light-pill', lightPill);
        footerLogoImg.classList.toggle('is-circle', logoShape === 'circle');
        footerLogoImg.classList.toggle('is-square', logoShape === 'square');
        footerLogoImg.hidden = false;
      }
      if (footerLogoMark) footerLogoMark.hidden = true;
    } else {
      if (logoImg) {
        logoImg.hidden = true;
        logoImg.removeAttribute('src');
      }
      if (logoMark) {
        logoMark.hidden = false;
        if (settings.logo_text) logoMark.textContent = settings.logo_text;
      }
      if (footerLogoImg) {
        footerLogoImg.hidden = true;
        footerLogoImg.removeAttribute('src');
      }
      if (footerLogoMark) {
        footerLogoMark.hidden = false;
        if (settings.logo_text) footerLogoMark.textContent = settings.logo_text;
      }
    }
    if (headerBrandText) headerBrandText.hidden = hideTextWithLogo;
    if (footerBrandText) footerBrandText.hidden = hideTextWithLogo;

    const cname = document.getElementById('brand-company-name');
    if (cname && settings.company_name) cname.textContent = settings.company_name;
    const fcname = document.getElementById('footer-company-name');
    if (fcname && settings.company_name) fcname.textContent = settings.company_name;
    const flegal = document.getElementById('footer-legal-name');
    if (flegal && settings.legal_name) flegal.textContent = settings.legal_name;
    const ftag = document.getElementById('footer-tagline');
    if (ftag && settings.footer_tagline) ftag.textContent = settings.footer_tagline;
    const fcopy = document.getElementById('footer-copyright');
    if (fcopy && settings.copyright_text) fcopy.textContent = settings.copyright_text;
    const fcity = document.getElementById('footer-city');
    if (fcity && settings.city_label) fcity.textContent = settings.city_label;

    // Header CTA + PDF
    const hCtaLink = document.getElementById('header-cta-link');
    const hCtaLbl = document.getElementById('header-cta-label');
    const mCtaLink = document.getElementById('mobile-cta-link');
    const mCtaLbl = document.getElementById('mobile-cta-label');
    if (settings.header_cta_text) {
      if (hCtaLbl) hCtaLbl.textContent = settings.header_cta_text;
      if (mCtaLbl) mCtaLbl.textContent = settings.header_cta_text;
    }
    if (settings.header_cta_url) {
      const ctaUrl = safeUrl(settings.header_cta_url, '#contact');
      if (hCtaLink) hCtaLink.href = ctaUrl;
      if (mCtaLink) mCtaLink.href = ctaUrl;
    }
    if (settings.company_profile_pdf_url) {
      const basePdfUrl = safeUrl(settings.company_profile_pdf_url, 'assets/downloads/redbond-company-profile.pdf');
      const isExternalPdf = /^https?:\/\//i.test(basePdfUrl);
      const stamp = settings.updated_at ? Date.parse(settings.updated_at) : 0;
      const pdfHref = !isExternalPdf && stamp
        ? `${basePdfUrl}${basePdfUrl.includes('?') ? '&' : '?'}v=${stamp}`
        : basePdfUrl;
      const rawName = basePdfUrl.split('?')[0].split('/').pop() || 'REDBOND-Company-Profile.pdf';
      const downloadName = rawName.toLowerCase().endsWith('.pdf') ? rawName : 'REDBOND-Company-Profile.pdf';
      ['header-pdf-link', 'mobile-pdf-link', 'spec-pdf-link', 'footer-pdf-link'].forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.href = pdfHref;
        if (isExternalPdf) {
          el.removeAttribute('download');
          el.target = '_blank';
          el.rel = 'noopener noreferrer';
        } else {
          el.setAttribute('download', downloadName);
          el.removeAttribute('target');
          el.removeAttribute('rel');
        }
      });
    }

    // Contact Details
    const phone = settings.phone || '+91 81748 08074';
    const telHref = `tel:${phone.replace(/[^+\d]/g, '')}`;
    const uPhone = document.getElementById('utility-phone');
    if (uPhone) { uPhone.textContent = phone; uPhone.href = telHref; }
    const cPhoneLink = document.getElementById('contact-phone-link');
    const cPhoneText = document.getElementById('contact-phone-text');
    if (cPhoneLink) cPhoneLink.href = telHref;
    if (cPhoneText) cPhoneText.textContent = phone;
    const cCallBtn = document.getElementById('contact-call-btn');
    if (cCallBtn) cCallBtn.href = telHref;
    const fPhoneLink = document.getElementById('footer-phone-link');
    const fPhoneText = document.getElementById('footer-phone-text');
    if (fPhoneLink) fPhoneLink.href = telHref;
    if (fPhoneText) fPhoneText.textContent = phone;

    whatsappNumber = (settings.whatsapp_number || '918174808074').replace(/\D/g, '') || '918174808074';
    const waUrl = `https://wa.me/${whatsappNumber}`;
    const waEnabled = settings.whatsapp_enabled !== false;
    const floatWa = document.getElementById('floating-whatsapp-btn');
    if (floatWa) { floatWa.href = waUrl; floatWa.hidden = !waEnabled; }
    const uWa = document.getElementById('utility-whatsapp');
    if (uWa) uWa.href = waUrl;
    const cWa = document.getElementById('contact-wa-btn');
    if (cWa) cWa.href = waUrl;
    if (whatsappDispatchLink) whatsappDispatchLink.href = waUrl;

    // Official Email
    const email = (settings.email || '').trim();
    const cEmailLink = document.getElementById('contact-email-link');
    const cEmailText = document.getElementById('contact-email-text');
    const cEmailNote = document.getElementById('contact-email-note');
    const fEmailLink = document.getElementById('footer-email-link');
    const fEmailText = document.getElementById('footer-email-text');
    if (email) {
      const mailHref = `mailto:${email}?subject=REDBOND%20Project%20Enquiry`;
      if (cEmailLink) {
        cEmailLink.href = mailHref;
        cEmailLink.classList.remove('contact-placeholder-link');
        cEmailLink.removeAttribute('data-placeholder');
      }
      if (cEmailText) cEmailText.textContent = email;
      if (cEmailNote) cEmailNote.hidden = true;
      if (fEmailLink) {
        fEmailLink.href = mailHref;
        fEmailLink.removeAttribute('data-placeholder');
      }
      if (fEmailText) fEmailText.textContent = email;
    }

    // Office Address & Google Maps
    if (settings.office_address) {
      const uAddr = document.getElementById('utility-address');
      if (uAddr) uAddr.textContent = settings.office_address;
      const covHq = document.getElementById('coverage-hq-address');
      if (covHq) covHq.textContent = settings.office_address;
      const cAddrText = document.getElementById('contact-address-text');
      if (cAddrText) cAddrText.textContent = settings.office_address;
      const fAddrText = document.getElementById('footer-address-text');
      if (fAddrText) fAddrText.textContent = settings.office_address;
    }
    if (settings.city_label) {
      const cCity = document.getElementById('contact-city-label');
      if (cCity) cCity.textContent = settings.city_label;
    }
    if (settings.business_hours) {
      const cHours = document.getElementById('contact-hours-text');
      if (cHours) cHours.textContent = settings.business_hours;
    }
    if (settings.google_maps_link_url) {
      const mapHref = safeUrl(settings.google_maps_link_url, '#');
      const cAddrLink = document.getElementById('contact-address-link');
      const fAddrLink = document.getElementById('footer-address-link');
      if (cAddrLink) cAddrLink.href = mapHref;
      if (fAddrLink) fAddrLink.href = mapHref;
    }
    if (settings.google_maps_embed_url) {
      const mapIframe = document.getElementById('contact-map-iframe');
      if (mapIframe) mapIframe.src = safeUrl(settings.google_maps_embed_url, mapIframe.src);
    }

    // Footer Connect Links (WhatsApp + Configured Socials)
    const social = settings.social_links || {};
    const connectList = document.getElementById('footer-connect-links');
    if (connectList) {
      const rows = [
        `<li><a href="${esc(waUrl)}" target="_blank" rel="noreferrer">WhatsApp (${esc(phone)})</a></li>`,
      ];
      if (social.linkedin) {
        rows.push(`<li><a href="${esc(safeUrl(social.linkedin))}" target="_blank" rel="noreferrer">LinkedIn</a></li>`);
      } else {
        rows.push('<li><button type="button" class="footer-social-btn" data-social-pending="LinkedIn">LinkedIn [Add verified URL]</button></li>');
      }
      if (social.instagram) {
        rows.push(`<li><a href="${esc(safeUrl(social.instagram))}" target="_blank" rel="noreferrer">Instagram</a></li>`);
      } else {
        rows.push('<li><button type="button" class="footer-social-btn" data-social-pending="Instagram">Instagram [Add verified URL]</button></li>');
      }
      if (social.facebook) {
        rows.push(`<li><a href="${esc(safeUrl(social.facebook))}" target="_blank" rel="noreferrer">Facebook</a></li>`);
      }
      connectList.innerHTML = rows.join('');
    }

    // Dynamic Theme Colors
    if (theme.primary) document.documentElement.style.setProperty('--primary', theme.primary);
    if (theme.steelDark) document.documentElement.style.setProperty('--steel-900', theme.steelDark);
    if (theme.limestoneBg) document.documentElement.style.setProperty('--bg', theme.limestoneBg);
  }

  function applyNavigation(navigation) {
    if (!navigation) return;
    const headerItems = navigation.header || [];
    const footerItems = navigation.footer || [];

    const headerList = document.getElementById('header-nav-list');
    if (headerList && headerItems.length) {
      headerList.innerHTML = headerItems
        .map(
          (item, idx) =>
            `<li><a href="${esc(safeUrl(item.url))}" class="nav-link" ${idx === 0 ? 'aria-current="true"' : ''} ${item.open_in_new_tab ? 'target="_blank" rel="noreferrer"' : ''}>${esc(item.label)}</a></li>`
        )
        .join('');
    }

    const mobileList = document.getElementById('mobile-nav-list');
    if (mobileList && headerItems.length) {
      mobileList.innerHTML = headerItems
        .map(
          (item) =>
            `<li><a href="${esc(safeUrl(item.url))}" class="mobile-nav-link" ${item.open_in_new_tab ? 'target="_blank" rel="noreferrer"' : ''}><span>${esc(item.label)}</span>${ARROW_SVG}</a></li>`
        )
        .join('');
    }

    const footerList = document.getElementById('footer-explore-links');
    if (footerList && footerItems.length) {
      footerList.innerHTML = footerItems
        .map(
          (item) =>
            `<li><a href="${esc(safeUrl(item.url))}" ${item.open_in_new_tab ? 'target="_blank" rel="noreferrer"' : ''}>${esc(item.label)}</a></li>`
        )
        .join('');
    }

    initScrollspy();
  }

  function applySections(sections, testimonials) {
    if (!Array.isArray(sections)) return;
    const hasTestimonials = Array.isArray(testimonials) && testimonials.length > 0;

    sections.forEach((sec) => {
      const el = document.querySelector(`[data-section-key="${CSS.escape(sec.section_key)}"]`);
      if (!el) return;

      // Testimonials section only renders visibly when enabled in settings AND >= 1 verified testimonial exists
      const visible =
        sec.section_key === 'testimonials'
          ? Boolean(sec.is_visible && hasTestimonials)
          : Boolean(sec.is_visible);

      el.hidden = !visible;
      el.style.order = String(sec.sort_order ?? 0);

      // Update configurable section headings
      const keyPrefixMap = {
        execution: 'execution',
        services: 'services',
        projects: 'projects',
        testimonials: 'testimonials',
        why_redbond: 'why',
        contact: 'contact',
      };
      const prefix = keyPrefixMap[sec.section_key];
      if (prefix) {
        const eb = document.getElementById(`${prefix}-eyebrow`);
        const hd = document.getElementById(`${prefix}-heading`) || (prefix === 'contact' ? document.getElementById('contact-form-heading') : null);
        const sb = document.getElementById(`${prefix}-sub`);
        if (eb && sec.eyebrow) eb.textContent = sec.eyebrow;
        if (hd && sec.heading) hd.textContent = sec.heading;
        if (sb && sec.subheading) sb.textContent = sec.subheading;
      }
    });
  }

  function applyHomepageAndStats(homepage, stats) {
    if (homepage) {
      const heroImg = document.getElementById('hero-bg-img');
      if (heroImg && homepage.hero_image_url) heroImg.src = safeUrl(homepage.hero_image_url, heroImg.src);

      const mapText = [
        ['hero-eyebrow', homepage.hero_eyebrow],
        ['hero-title', homepage.hero_title],
        ['hero-tagline-prefix', homepage.hero_tagline_prefix],
        ['hero-tagline-highlight', homepage.hero_tagline_highlight],
        ['hero-lead', homepage.hero_description],
        ['hero-cta-primary-text', homepage.hero_cta_primary_text],
        ['hero-cta-secondary-text', homepage.hero_cta_secondary_text],
        ['spec-card-kicker', homepage.spec_card_kicker],
        ['spec-card-location', homepage.spec_card_location],
        ['banner-eyebrow', homepage.banner_eyebrow],
        ['banner-title', homepage.banner_title],
        ['banner-cta-text', homepage.banner_cta_text],
      ];
      mapText.forEach(([id, val]) => {
        const el = document.getElementById(id);
        if (el && val) el.textContent = val;
      });

      const cta1 = document.getElementById('hero-cta-primary');
      if (cta1 && homepage.hero_cta_primary_url) cta1.href = safeUrl(homepage.hero_cta_primary_url, '#contact');
      const cta2 = document.getElementById('hero-cta-secondary');
      if (cta2 && homepage.hero_cta_secondary_url) cta2.href = safeUrl(homepage.hero_cta_secondary_url, '#projects');
      const bCta = document.getElementById('banner-talk-btn');
      if (bCta && homepage.banner_cta_url) bCta.href = safeUrl(homepage.banner_cta_url, '#contact-form-heading');
    }

    if (Array.isArray(stats) && stats.length) {
      const metricsGrid = document.getElementById('metrics-grid');
      if (metricsGrid) {
        metricsGrid.innerHTML = stats
          .map(
            (st) => `
          <div class="metric-item">
            <dt class="metric-label">${esc(st.label)}</dt>
            <dd class="metric-num">${esc(st.value)}</dd>
            <dd class="metric-note">${esc(st.note)}</dd>
          </div>`
          )
          .join('');
      }
      const specList = document.getElementById('hero-spec-list');
      if (specList) {
        specList.innerHTML = stats
          .slice(0, 4)
          .map(
            (st) => `
          <div class="spec-row">
            <dt>${esc(st.label)}</dt>
            <dd>${esc(st.value)}</dd>
          </div>`
          )
          .join('');
      }
    }
  }

  function applyAboutAndTeam(about, team) {
    if (about) {
      const aboutImg = document.getElementById('about-image');
      if (aboutImg && about.image_url) aboutImg.src = safeUrl(about.image_url, aboutImg.src);
      const est = document.getElementById('about-est-year');
      if (est && about.established_year) est.textContent = `EST. ${about.established_year}`;
      const fsum = document.getElementById('about-founders-summary');
      if (fsum && about.founders_summary) fsum.textContent = about.founders_summary;
      const eb = document.getElementById('about-eyebrow');
      if (eb && about.eyebrow) eb.textContent = about.eyebrow;
      const hd = document.getElementById('about-heading');
      if (hd && about.heading) hd.textContent = about.heading;
      const intro = document.getElementById('about-intro');
      if (intro && about.introduction) intro.textContent = about.introduction;
      const hist = document.getElementById('about-history');
      if (hist) {
        if (about.history) {
          hist.textContent = about.history;
          hist.hidden = false;
        } else {
          hist.hidden = true;
        }
      }

      const pillars = document.getElementById('about-pillars-grid');
      const values = Array.isArray(about.values_json) ? about.values_json : [];
      if (pillars && values.length) {
        pillars.innerHTML = values
          .map((v, idx) => {
            const isLastOdd = idx === values.length - 1 && values.length % 2 === 1;
            return `
              <li class="pillar-card ${isLastOdd ? 'pillar-card-wide' : ''}">
                <span class="pillar-icon" aria-hidden="true">${CHECK_SVG}</span>
                <div>
                  <h3 class="pillar-title">${esc(v.title)}</h3>
                  <p class="pillar-sub">${esc(v.subtitle)}</p>
                </div>
              </li>`;
          })
          .join('');
      }

      // Vision & Mission
      const vmMap = [
        ['vision-eyebrow', about.vision_eyebrow],
        ['vision-title', about.vision_title],
        ['vision-text', about.vision_text],
        ['mission-eyebrow', about.mission_eyebrow],
        ['mission-title', about.mission_title],
        ['mission-text', about.mission_text],
      ];
      vmMap.forEach(([id, val]) => {
        const el = document.getElementById(id);
        if (el && val) el.textContent = val;
      });

      // Execution Phases Tabs
      const phases = Array.isArray(about.execution_phases_json) ? about.execution_phases_json : [];
      const tabList = document.getElementById('execution-tabs');
      const panelWrap = document.getElementById('execution-panels');
      if (tabList && panelWrap && phases.length) {
        tabList.innerHTML = phases
          .map(
            (p, idx) => `
          <button type="button" role="tab" id="tab-${esc(p.id)}" class="phase-tab ${idx === 0 ? 'is-active' : ''}" aria-selected="${idx === 0 ? 'true' : 'false'}" aria-controls="panel-${esc(p.id)}">
            ${esc(p.tabLabel)}
          </button>`
          )
          .join('');
        panelWrap.innerHTML = phases
          .map(
            (p, idx) => `
          <div role="tabpanel" id="panel-${esc(p.id)}" aria-labelledby="tab-${esc(p.id)}" class="phase-panel" ${idx === 0 ? '' : 'hidden'}>
            <div class="stage-grid">
              ${(p.stages || [])
                .map(
                  (st) => `
                <article class="stage-card">
                  <span class="stage-num">${esc(st.num)}</span>
                  <h3 class="stage-title">${esc(st.title)}</h3>
                  <p class="stage-desc">${esc(st.desc)}</p>
                </article>`
                )
                .join('')}
            </div>
          </div>`
          )
          .join('');
        bindExecutionTabs();
      }
    }

    if (Array.isArray(team) && team.length) {
      const teamGrid = document.getElementById('team-grid');
      const staffBlock = document.getElementById('team-staff-block');
      const staffGrid = document.getElementById('team-staff-grid');

      const leaders = team.filter((m) => Boolean(m.is_founder));
      const staff = team.filter((m) => !m.is_founder);
      const featuredList = leaders.length ? leaders : team;

      const buildPhotoHref = (m) => {
        const raw = safeUrl(m.photo_url, '');
        if (!raw) return '';
        const ver = m.updated_at ? Date.parse(m.updated_at) : 0;
        return ver ? `${raw}${raw.includes('?') ? '&' : '?'}v=${ver}` : raw;
      };

      const getInitials = (name) =>
        String(name || 'R')
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((p) => p[0] || '')
          .join('')
          .toUpperCase() || 'R';

      if (teamGrid) {
        teamGrid.innerHTML = featuredList
          .map((m) => {
            const photoSrc = buildPhotoHref(m);
            const roleText = m.role_title || 'Leadership';
            const qualHtml =
              m.qualification && m.qualification !== roleText
                ? `<p class="team-qualification">${esc(m.qualification)}</p>`
                : '';
            const mediaHtml = photoSrc
              ? `<img src="${esc(photoSrc)}" alt="${esc(m.name)}" loading="lazy" class="team-portrait">`
              : `<div class="team-portrait-initials" aria-hidden="true">${esc(getInitials(m.name))}</div>`;
            return `
          <article class="team-card reveal">
            ${mediaHtml}
            <div class="team-info">
              <p class="team-role">${esc(roleText)}</p>
              <h3 class="team-name">${esc(m.name)}</h3>
              ${qualHtml}
              <p class="team-bio">${esc(m.bio)}</p>
            </div>
          </article>`;
          })
          .join('');
      }

      if (staffBlock && staffGrid) {
        if (leaders.length && staff.length) {
          staffBlock.hidden = false;
          staffGrid.innerHTML = staff
            .map((m) => {
              const photoSrc = buildPhotoHref(m);
              const roleText = m.role_title || 'Civil Engineer';
              const qualHtml =
                m.qualification && m.qualification !== roleText
                  ? `<p class="team-qualification">${esc(m.qualification)}</p>`
                  : '';
              const avatarHtml = photoSrc
                ? `<img src="${esc(photoSrc)}" alt="${esc(m.name)}" loading="lazy" class="team-roster-avatar">`
                : `<div class="team-roster-initials" aria-hidden="true">${esc(getInitials(m.name))}</div>`;
              return `
            <article class="team-roster-card reveal">
              <div class="team-roster-head">
                ${avatarHtml}
                <div>
                  <p class="team-role">${esc(roleText)}</p>
                  <h3 class="team-roster-name">${esc(m.name)}</h3>
                  ${qualHtml}
                </div>
              </div>
              ${m.bio ? `<p class="team-bio">${esc(m.bio)}</p>` : ''}
            </article>`;
            })
            .join('');
        } else {
          staffBlock.hidden = true;
          staffGrid.innerHTML = '';
        }
      }
    }
  }

  function applyServices(services) {
    if (!Array.isArray(services)) return;
    const servicesGrid = document.getElementById('services-grid');
    const featuredServices = services.filter((s) => s.is_featured !== false);
    const listToShow = featuredServices.length > 0 ? featuredServices : services;

    if (servicesGrid) {
      servicesGrid.innerHTML = listToShow
        .map((sv) => {
          const isTurnkey = /turnkey/i.test(sv.title);
          return `
            <article class="service-card reveal ${isTurnkey ? 'service-card-wide' : ''}">
              <div class="service-media">
                <img src="${esc(safeUrl(sv.image_url))}" alt="${esc(sv.title)}" loading="lazy" class="service-img">
                <span class="service-num">${esc(sv.service_number || '01')}${isTurnkey ? ' &middot; END-TO-END' : ''}</span>
              </div>
              <div class="service-body">
                ${isTurnkey ? '<span class="turnkey-tag">Single-Point Accountability</span>' : ''}
                <h3 class="service-title">${esc(sv.title)}</h3>
                <p class="service-desc">${esc(sv.short_description)}</p>
                <a href="#contact" class="service-action" data-select-service="${esc(sv.title)}">
                  <span>Enquire about ${esc(sv.title.toLowerCase())}</span>
                  ${ARROW_SVG}
                </a>
              </div>
            </article>`;
        })
        .join('');
    }

    if (serviceSelect) {
      const currentVal = serviceSelect.value;
      serviceSelect.innerHTML = [
        '<option value="General enquiry">General enquiry / Not sure yet</option>',
        ...services.map(
          (sv) =>
            `<option value="${esc(sv.title)}">${esc(sv.service_number || '')}${sv.service_number ? ' · ' : ''}${esc(sv.title)}</option>`
        ),
      ].join('');
      if (currentVal) serviceSelect.value = currentVal;
    }
  }

  function applyProjectsAndGallery(projects, galleryImages) {
    if (Array.isArray(projects)) {
      projectGalleryMap = new Map();
      projects.forEach((p) => {
        const imgs = (p.images || []).map((img) => ({
          src: img.imageUrl || p.cover_image_url,
          alt: img.caption || p.title,
          title: p.title,
          category: p.scope_badge || p.category,
          caption: p.location ? `${img.caption || p.title} — ${p.location}` : img.caption || p.title,
        }));
        if (imgs.length) projectGalleryMap.set(p.id, imgs);
      });

      const featuredGrid = document.getElementById('featured-projects-grid');
      if (featuredGrid) {
        const featured = projects.filter((p) => p.is_featured);
        const cards = featured.length > 0 ? featured : projects;
        featuredGrid.innerHTML = cards
          .map(
            (p) => `
          <article class="project-card reveal">
            <div class="project-media">
              <img src="${esc(safeUrl(p.cover_image_url))}" alt="${esc(p.title)}" loading="lazy" class="project-img">
              ${p.scope_badge ? `<span class="project-badge">${esc(p.scope_badge)}</span>` : ''}
            </div>
            <div class="project-meta">
              <div>
                <h3 class="project-title">
                  <button type="button" class="project-trigger" data-project-id="${p.id}" aria-label="View ${esc(p.title)} project photos">
                    ${esc(p.title)}
                  </button>
                </h3>
                <p class="project-location">
                  ${PIN_SVG}
                  <span>${esc(p.location || p.category)}${p.status ? ` &middot; ${esc(p.status)}` : ''}</span>
                </p>
              </div>
              ${DIAG_ARROW_SVG}
            </div>
          </article>`
          )
          .join('');
      }
    }

    if (Array.isArray(galleryImages)) {
      const filterBar = document.getElementById('gallery-filter-bar');
      const galleryGrid = document.getElementById('gallery-grid');

      const categories = Array.from(
        new Set(galleryImages.map((g) => g.categoryTag || 'Projects').filter(Boolean))
      );

      if (filterBar) {
        filterBar.innerHTML = [
          '<button type="button" class="filter-btn is-active" data-filter="all" aria-pressed="true">All</button>',
          ...categories.map(
            (cat) => `<button type="button" class="filter-btn" data-filter="${esc(cat)}" aria-pressed="false">${esc(cat)}</button>`
          ),
        ].join('');
      }

      if (galleryGrid) {
        galleryGrid.innerHTML = galleryImages
          .map(
            (g, idx) => `
          <button type="button" class="gallery-item" data-category="${esc(g.categoryTag || 'Projects')}" data-index="${idx}" aria-label="View ${esc(g.caption)}">
            <span class="gallery-frame">
              <img src="${esc(safeUrl(g.imageUrl))}" alt="${esc(g.caption)}" loading="lazy">
              <span class="gallery-overlay">
                <span class="gallery-caption">
                  <span class="gallery-title">${esc(g.caption)}</span>
                  <span class="gallery-cat">${esc(g.categoryTag || 'Projects')}</span>
                </span>
              </span>
            </span>
          </button>`
          )
          .join('');
      }

      syncGalleryFromDom();
      applyGalleryFilter('all');
    }
  }

  function applyTestimonials(testimonials) {
    const grid = document.getElementById('testimonials-grid');
    if (!grid || !Array.isArray(testimonials) || !testimonials.length) return;
    grid.innerHTML = testimonials
      .map((t) => {
        const initials = esc((t.customer_name || 'C').slice(0, 2).toUpperCase());
        const stars = '★'.repeat(Math.max(1, Math.min(5, Number(t.rating || 5))));
        const meta = [t.designation, t.company_or_project].filter(Boolean).join(' · ');
        return `
          <article class="testimonial-card reveal">
            <div>
              <div class="testimonial-stars" aria-label="${esc(t.rating || 5)} out of 5 stars">${stars}</div>
              <blockquote class="testimonial-quote">“${esc(t.review_text)}”</blockquote>
            </div>
            <div class="testimonial-author">
              ${t.photo_url
            ? `<img src="${esc(safeUrl(t.photo_url))}" alt="${esc(t.customer_name)}" class="testimonial-avatar" loading="lazy">`
            : `<span class="testimonial-avatar-initials" aria-hidden="true">${initials}</span>`
          }
              <div>
                <h3 class="testimonial-name">${esc(t.customer_name)}</h3>
                ${meta ? `<p class="testimonial-meta">${esc(meta)}</p>` : ''}
              </div>
            </div>
          </article>`;
      })
      .join('');
  }

  function updateClientStructuredData(payload) {
    const scriptEl = document.getElementById('seo-structured-data');
    if (!scriptEl || !payload) return;
    try {
      const settings = payload.settings || {};
      const homepage = payload.homepage || {};
      const services = Array.isArray(payload.services) ? payload.services : [];
      const team = Array.isArray(payload.team) ? payload.team : [];
      const origin = window.location.origin || 'https://redbondengineers.in';
      const abs = (u, fb) => {
        const s = String(u || fb || '').trim();
        if (!s) return `${origin}/assets/images/hero-construction-pro.jpg`;
        if (/^https?:\/\//i.test(s)) return s;
        return `${origin}/${s.replace(/^\/+/, '')}`;
      };
      const heroAbs = abs(homepage.hero_image_url, 'assets/images/hero-construction-pro.jpg');
      const ogImg = document.getElementById('og-image');
      if (ogImg) ogImg.setAttribute('content', heroAbs);
      const twImg = document.getElementById('twitter-image');
      if (twImg) twImg.setAttribute('content', heroAbs);

      const socialObj = settings.social_links || {};
      const sameAs = Object.values(socialObj).filter((v) => typeof v === 'string' && /^https?:\/\//i.test(v));
      const existing = JSON.parse(scriptEl.textContent || '{}');
      const graph = Array.isArray(existing['@graph']) ? existing['@graph'] : [];
      const org = graph.find((n) => Array.isArray(n['@type']) && n['@type'].includes('LocalBusiness'));
      if (org) {
        if (settings.legal_name) org.name = settings.legal_name;
        if (settings.company_name) org.alternateName = settings.company_name;
        if (settings.meta_description) org.description = settings.meta_description;
        if (settings.phone) org.telephone = settings.phone;
        if (settings.email) org.email = settings.email;
        if (settings.office_address && org.address) org.address.streetAddress = settings.office_address;
        org.image = heroAbs;
        org.logo = abs(settings.logo_image_url, 'assets/images/redbond-favicon.png');
        if (sameAs.length) org.sameAs = sameAs;
        if (services.length) {
          org.hasOfferCatalog = {
            '@type': 'OfferCatalog',
            name: 'Civil Construction & Engineering Divisions',
            itemListElement: services.map((sv) => ({
              '@type': 'Offer',
              itemOffered: {
                '@type': 'Service',
                name: sv.title,
                description: sv.short_description,
                areaServed: ['Lucknow', 'Uttar Pradesh', 'Delhi NCR'],
              },
            })),
          };
        }
        const founders = team.filter((m) => m.is_founder);
        if (founders.length) {
          org.founder = founders.map((m) => ({
            '@type': 'Person',
            name: m.name,
            jobTitle: m.role_title || 'Director & Co-Founder',
            description: m.qualification || 'Civil Engineer',
          }));
        }
        scriptEl.textContent = JSON.stringify(existing);
      }
    } catch {
      // Preserve existing SSR structured data if parsing fails
    }
  }

  function bindCoverageQuickLinks() {
    document.querySelectorAll('.coverage-tag-link[data-service-pick]').forEach((link) => {
      link.addEventListener('click', () => {
        const picked = link.getAttribute('data-service-pick');
        if (serviceSelect && picked) {
          const match = Array.from(serviceSelect.options).find((opt) => opt.value === picked);
          if (match) serviceSelect.value = match.value;
        }
      });
    });
  }

  async function hydrateFromCms() {
    try {
      const res = await fetch('/api/public/site', { cache: 'no-store' });
      if (!res.ok) throw new Error('CMS fetch returned non-OK');
      const data = await res.json();

      applySettings(data.settings);
      applyNavigation(data.navigation);
      applyHomepageAndStats(data.homepage, data.stats);
      applyAboutAndTeam(data.about, data.team);
      applyServices(data.services);
      applyProjectsAndGallery(data.projects, data.galleryImages);
      applyTestimonials(data.testimonials);
      applySections(data.sections, data.testimonials);
      updateClientStructuredData(data);

      observeReveals(document);
      document.documentElement.dataset.cmsLoaded = 'true';
    } catch {
      document.documentElement.dataset.cmsLoaded = 'fallback';
    }
  }

  function recordVisitOnce() {
    try {
      if (window.sessionStorage.getItem('redbond_visited')) return;
      window.sessionStorage.setItem('redbond_visited', '1');
      fetch('/api/public/visit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: window.location.pathname || '/',
          referrer: document.referrer || '',
        }),
      }).catch(() => { });
    } catch {
      // Ignore storage / analytics errors
    }
  }

  // Initial static setup + immediate CMS hydration
  bindExecutionTabs();
  bindCoverageQuickLinks();
  syncGalleryFromDom();
  initScrollspy();
  observeReveals(document);
  hydrateFromCms();
  recordVisitOnce();
})();
