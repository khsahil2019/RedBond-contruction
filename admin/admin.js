/* REDBOND Engineers & Construction — Complete CMS Admin Controller */
(function () {
  'use strict';

  const VIEW_TITLES = {
    dashboard: 'Dashboard Overview',
    homepage: 'Homepage Management',
    about: 'About Us & Vision',
    team: 'Team Members & Leadership',
    services: 'Services Management',
    projects: 'Projects & Portfolio Gallery',
    testimonials: 'Testimonials Management',
    enquiries: 'Enquiries CRM',
    media: 'Media Library',
    navigation: 'Navigation Management',
    settings: 'Website Global Settings',
    users: 'Admin Users & Roles',
    logs: 'Admin Activity Logs',
  };

  const SERVICE_ICONS = [
    'compass',
    'layers',
    'shield-check',
    'hammer',
    'building',
    'zap',
    'road',
    'wrench',
    'award',
  ];

  const MEDIA_FOLDERS = [
    'general',
    'hero',
    'about',
    'services',
    'projects',
    'testimonials',
    'team',
    'branding',
    'documents',
  ];

  const DEFAULT_PROFILE_PDF_URL = 'assets/downloads/redbond-company-profile.pdf';

  const state = {
    user: null,
    csrfToken: '',
    currentView: 'dashboard',
    pendingFocusId: '',
    enquiriesQuery: { q: '', status: 'all', service: 'all', dateFrom: '', dateTo: '', page: 1 },
    mediaQuery: { folder: 'all', q: '', page: 1 },
    logsQuery: { action: 'all', q: '', page: 1 },
    homepageTab: 'hero',
    aboutTab: 'story',
    cache: {},
  };

  const mainEl = document.getElementById('admin-main');
  const pageTitleEl = document.getElementById('page-title');
  const sidebarEl = document.getElementById('admin-sidebar');
  const sidebarBackdropEl = document.getElementById('sidebar-backdrop');
  const menuToggleBtn = document.getElementById('menu-toggle-btn');
  const sidebarCloseBtn = document.getElementById('sidebar-close-btn');
  const toastStackEl = document.getElementById('toast-stack');

  const formDialog = document.getElementById('form-dialog');
  const formDialogTitle = document.getElementById('form-dialog-title');
  const formDialogBody = document.getElementById('form-dialog-body');
  const mediaPickerDialog = document.getElementById('media-picker-dialog');
  const mediaPickerBody = document.getElementById('media-picker-body');
  const confirmDialog = document.getElementById('confirm-dialog');
  const passwordDialog = document.getElementById('password-dialog');

  /* ==========================================================================
     Utilities: Escaping, Formatting, Toast, API Client & Dialogs
     ========================================================================== */

  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toPreviewSrc(url) {
    const raw = String(url || '').trim();
    if (!raw) return '';
    if (/^https?:\/\//i.test(raw) || raw.startsWith('/')) return raw;
    return `/${raw.replace(/^\.\//, '')}`;
  }

  function formatDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function formatShortDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  }

  function formatBytes(bytes) {
    const n = Number(bytes || 0);
    if (!n) return '0 B';
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  function statusBadge(status) {
    const map = {
      new: 'badge-copper',
      contacted: 'badge-info',
      in_progress: 'badge-warn',
      converted: 'badge-success',
      rejected: 'badge-danger',
      Completed: 'badge-success',
      'In Progress': 'badge-info',
      Planned: 'badge-neutral',
      CREATE: 'badge-success',
      UPDATE: 'badge-info',
      DELETE: 'badge-danger',
      LOGIN: 'badge-neutral',
      LOGOUT: 'badge-neutral',
      EXPORT: 'badge-warn',
      PASSWORD_RESET: 'badge-warn',
      PASSWORD_RESET_REQUEST: 'badge-warn',
    };
    const cls = map[status] || 'badge-neutral';
    return `<span class="badge ${cls}">${esc(String(status).replace(/_/g, ' '))}</span>`;
  }

  function toast(message, kind = 'success') {
    const el = document.createElement('div');
    el.className = `toast is-${kind}`;
    el.textContent = message;
    toastStackEl.appendChild(el);
    window.setTimeout(() => {
      el.remove();
    }, 4200);
  }

  async function api(url, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const headers = { ...(options.headers || {}) };
    if (method !== 'GET' && method !== 'HEAD') {
      headers['X-CSRF-Token'] = state.csrfToken;
    }
    if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(url, {
      credentials: 'same-origin',
      ...options,
      method,
      headers,
      body:
        options.body && !(options.body instanceof FormData) && typeof options.body !== 'string'
          ? JSON.stringify(options.body)
          : options.body,
    });

    if (res.status === 401) {
      redirectToLogin();
      throw new Error('Session expired. Redirecting to login.');
    }

    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json')
      ? await res.json().catch(() => ({}))
      : null;

    if (!res.ok) {
      throw new Error((data && data.error) || `Request failed (${res.status})`);
    }
    return data;
  }

  function wireDialogCloseReset(dialogEl) {
    dialogEl.addEventListener('close', () => {
      dialogEl.returnValue = '';
    });
  }
  wireDialogCloseReset(formDialog);
  wireDialogCloseReset(mediaPickerDialog);
  wireDialogCloseReset(confirmDialog);
  wireDialogCloseReset(passwordDialog);

  function openFormModal(title, wide = false) {
    formDialogTitle.textContent = title;
    formDialog.classList.toggle('is-wide', Boolean(wide));
    formDialogBody.innerHTML = '';
    formDialog.showModal();
    return formDialogBody;
  }

  function closeFormModal() {
    if (formDialog.open) formDialog.close();
  }

  function confirmAction(title, message, okLabel = 'Delete') {
    return new Promise((resolve) => {
      document.getElementById('confirm-dialog-title').textContent = title;
      document.getElementById('confirm-dialog-message').textContent = message;
      document.getElementById('confirm-dialog-ok').textContent = okLabel;

      const onClose = () => {
        confirmDialog.removeEventListener('close', onClose);
        const confirmed = confirmDialog.returnValue === 'confirm';
        confirmDialog.returnValue = '';
        resolve(confirmed);
      };
      confirmDialog.addEventListener('close', onClose);
      confirmDialog.showModal();
    });
  }

  function setNewEnquiriesBadge(count) {
    const badge = document.getElementById('sidebar-new-enquiries-badge');
    if (!badge) return;
    const n = Number(count || 0);
    badge.textContent = String(n);
    badge.hidden = n <= 0;
  }

  function bindImageFieldControls(container, onPicked) {
    // Inject a 1-click Direct Upload button beside every Media Library picker button
    container.querySelectorAll('[data-pick-image]').forEach((btn) => {
      const inputId = btn.getAttribute('data-pick-image');
      const folder = btn.getAttribute('data-folder') || 'general';
      const inputEl = container.querySelector(`#${CSS.escape(inputId)}`);
      const previewEl = container.querySelector(`[data-preview-for="${CSS.escape(inputId)}"]`);

      if (!btn.dataset.directUploadWired) {
        btn.dataset.directUploadWired = '1';
        const uploadBtn = document.createElement('button');
        uploadBtn.type = 'button';
        uploadBtn.className = 'btn btn-primary';
        uploadBtn.textContent = 'Upload';
        if (btn.disabled) uploadBtn.disabled = true;

        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = '.jpg,.jpeg,.png,.webp,.svg,.ico,image/*';
        fileInput.hidden = true;
        btn.parentNode.insertBefore(fileInput, btn);
        btn.parentNode.insertBefore(uploadBtn, btn);

        uploadBtn.addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', async () => {
          const file = fileInput.files?.[0];
          if (!file) return;
          const origLabel = uploadBtn.textContent;
          uploadBtn.disabled = true;
          uploadBtn.textContent = 'Uploading...';
          try {
            const fd = new FormData();
            fd.append('folder', folder);
            fd.append('files[]', file);
            const res = await api('/api/admin/media/upload', { method: 'POST', body: fd });
            const item = res.media?.[0];
            if (item) {
              if (inputEl) {
                inputEl.value = item.url_path;
                inputEl.dispatchEvent(new Event('input', { bubbles: true }));
              }
              if (previewEl) {
                previewEl.src = toPreviewSrc(item.url_path);
                previewEl.hidden = false;
              }
              toast(`Uploaded "${item.original_name}" to ${folder}.`);
              if (onPicked) onPicked(item);
            }
          } catch (err) {
            toast(err.message, 'error');
          } finally {
            uploadBtn.disabled = false;
            uploadBtn.textContent = origLabel;
            fileInput.value = '';
          }
        });
      }

      btn.addEventListener('click', () => {
        openMediaPicker({
          folder,
          mediaKind: 'images',
          onSelect: (mediaItem) => {
            if (inputEl) {
              inputEl.value = mediaItem.url_path;
              inputEl.dispatchEvent(new Event('input', { bubbles: true }));
            }
            if (previewEl) {
              previewEl.src = toPreviewSrc(mediaItem.url_path);
              previewEl.hidden = false;
            }
            if (onPicked) onPicked(mediaItem);
          },
        });
      });
    });

    container.querySelectorAll('[data-preview-source]').forEach((inputEl) => {
      inputEl.addEventListener('input', () => {
        const previewEl = container.querySelector(`[data-preview-for="${CSS.escape(inputEl.id)}"]`);
        if (previewEl) {
          const val = inputEl.value.trim();
          previewEl.src = val ? toPreviewSrc(val) : '';
          previewEl.hidden = !val;
        }
      });
    });
  }

  function syncAdminBrandFromSettings(settings) {
    if (!settings) return;
    const imgEl = document.getElementById('sidebar-brand-img');
    const markEl = document.getElementById('sidebar-brand-mark');
    const nameEl = document.getElementById('sidebar-brand-name');
    if (nameEl && settings.company_name) nameEl.textContent = settings.company_name;
    const logoUrl = String(settings.logo_image_url || '').trim();
    const logoShape = settings.theme_colors?.logoShape || 'rounded';
    if (logoUrl && imgEl && markEl) {
      imgEl.src = toPreviewSrc(logoUrl);
      imgEl.classList.toggle('has-light-pill', settings.theme_colors?.logoBgMode === 'light-pill');
      imgEl.classList.toggle('is-circle', logoShape === 'circle');
      imgEl.hidden = false;
      markEl.hidden = true;
    } else if (imgEl && markEl) {
      imgEl.hidden = true;
      imgEl.removeAttribute('src');
      markEl.hidden = false;
      if (settings.logo_text) markEl.textContent = settings.logo_text;
    }

    const favEl = document.getElementById('admin-favicon');
    const favUrl = String(settings.favicon_url || logoUrl || '').trim();
    if (favEl && favUrl) {
      const base = toPreviewSrc(favUrl);
      const stamp = settings.updated_at ? Date.parse(settings.updated_at) : Date.now();
      favEl.setAttribute('href', `${base}${base.includes('?') ? '&' : '?'}v=${stamp}`);
    }
  }

  /* ==========================================================================
     Reusable Media Picker Dialog (Browse + Live Upload)
     ========================================================================== */

  async function openMediaPicker({ folder = 'all', mediaKind = 'all', onSelect }) {
    let activeFolder = folder || 'all';
    let searchQ = '';
    const acceptAttr =
      mediaKind === 'pdf'
        ? '.pdf,application/pdf'
        : mediaKind === 'images'
          ? '.jpg,.jpeg,.png,.webp,.svg,.ico,image/*'
          : '.jpg,.jpeg,.png,.webp,.svg,.ico,.pdf,image/*,application/pdf';
    const uploadTitle = mediaKind === 'pdf' ? 'Upload new PDF document directly' : 'Upload new image directly';
    const uploadHint =
      mediaKind === 'pdf'
        ? 'PDF documents &middot; up to 25 MB'
        : mediaKind === 'images'
          ? 'JPG, PNG, WEBP, SVG &middot; up to 5 MB each'
          : 'Images (5 MB max) or PDF documents (25 MB max)';

    mediaPickerBody.innerHTML = `
      <div class="upload-dropzone">
        <div>
          <strong>${uploadTitle}</strong>
          <div class="field-hint">${uploadHint}</div>
        </div>
        <div class="page-toolbar-actions">
          <select id="mp-upload-folder" class="select" style="width:auto;min-height:2rem;">
            ${MEDIA_FOLDERS.map(
              (f) => `<option value="${f}" ${f === (folder === 'all' ? 'general' : folder) ? 'selected' : ''}>${f}</option>`
            ).join('')}
          </select>
          <input id="mp-upload-files" type="file" accept="${acceptAttr}" multiple>
          <button type="button" id="mp-upload-btn" class="btn btn-primary btn-sm">Upload</button>
        </div>
      </div>

      <div class="filter-bar" style="margin-bottom:1rem;">
        <div class="field">
          <label for="mp-folder-filter">Folder</label>
          <select id="mp-folder-filter" class="select">
            <option value="all">All folders</option>
            ${MEDIA_FOLDERS.map(
              (f) => `<option value="${f}" ${f === activeFolder ? 'selected' : ''}>${f}</option>`
            ).join('')}
          </select>
        </div>
        <div class="field">
          <label for="mp-search-input">Search</label>
          <input id="mp-search-input" type="search" class="input" placeholder="Filename or alt text">
        </div>
        <button type="button" id="mp-search-btn" class="btn btn-secondary">Filter</button>
      </div>

      <div id="mp-grid-container" class="media-grid">
        <div class="empty-state col-span-full">Loading media assets...</div>
      </div>
    `;

    mediaPickerDialog.showModal();

    const gridEl = document.getElementById('mp-grid-container');
    const folderSel = document.getElementById('mp-folder-filter');
    const searchInput = document.getElementById('mp-search-input');

    async function loadPickerGrid() {
      gridEl.innerHTML = `<div class="empty-state col-span-full">Loading ${mediaKind === 'pdf' ? 'PDF documents' : 'assets'}...</div>`;
      try {
        const params = new URLSearchParams({
          folder: activeFolder,
          q: searchQ,
          limit: '48',
          page: '1',
        });
        if (mediaKind === 'pdf' || mediaKind === 'images') {
          params.set('type', mediaKind);
        }
        const data = await api(`/api/admin/media?${params.toString()}`);
        if (!data.media.length) {
          gridEl.innerHTML =
            `<div class="empty-state col-span-full">No matching ${mediaKind === 'pdf' ? 'PDF documents' : 'media assets'} found. Try switching folder to "all" or upload a new file above.</div>`;
          return;
        }
        gridEl.innerHTML = data.media
          .map((m) => {
            const isPdf = m.mime_type === 'application/pdf' || String(m.url_path || '').toLowerCase().endsWith('.pdf');
            const previewHtml = isPdf
              ? `<div class="media-card-doc"><span class="media-card-doc-tag">PDF</span><span>Brochure / Document</span></div>`
              : `<img class="media-card-img" src="${esc(toPreviewSrc(m.url_path))}" alt="${esc(m.alt_text || m.original_name)}" loading="lazy">`;
            return `
            <article class="media-card">
              <div class="media-card-img-wrap">
                ${previewHtml}
                <span class="media-card-folder">${esc(m.folder)}</span>
              </div>
              <div class="media-card-body">
                <div class="media-card-name" title="${esc(m.original_name)}">${esc(m.original_name)}</div>
                <div class="media-card-meta">${m.width ? `${m.width}×${m.height} · ` : ''}${formatBytes(m.file_size_bytes)}</div>
                <div class="media-card-actions">
                  ${isPdf ? `<a class="btn btn-secondary btn-sm" href="${esc(toPreviewSrc(m.url_path))}" target="_blank" rel="noopener noreferrer">Open</a>` : ''}
                  <button type="button" class="btn btn-primary btn-sm" data-select-media="${m.id}">${isPdf ? 'Select PDF' : 'Select Image'}</button>
                </div>
              </div>
            </article>
          `;
          })
          .join('');

        gridEl.querySelectorAll('[data-select-media]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const id = Number(btn.getAttribute('data-select-media'));
            const item = data.media.find((x) => x.id === id);
            if (item && onSelect) onSelect(item);
            mediaPickerDialog.close();
          });
        });
      } catch (err) {
        gridEl.innerHTML = `<div class="alert alert-error col-span-full">${esc(err.message)}</div>`;
      }
    }

    folderSel.addEventListener('change', () => {
      activeFolder = folderSel.value;
      loadPickerGrid();
    });
    document.getElementById('mp-search-btn').addEventListener('click', () => {
      searchQ = searchInput.value.trim();
      loadPickerGrid();
    });

    document.getElementById('mp-upload-btn').addEventListener('click', async () => {
      const filesInput = document.getElementById('mp-upload-files');
      if (!filesInput.files.length) {
        toast('Please choose image file(s) first.', 'error');
        return;
      }
      const uploadBtn = document.getElementById('mp-upload-btn');
      uploadBtn.disabled = true;
      uploadBtn.textContent = 'Uploading...';
      try {
        const fd = new FormData();
        const targetFolder = document.getElementById('mp-upload-folder').value;
        fd.append('folder', targetFolder);
        for (const f of filesInput.files) fd.append('files[]', f);
        const res = await api('/api/admin/media/upload', { method: 'POST', body: fd });
        toast(`Uploaded ${res.media.length} file(s).`);
        filesInput.value = '';
        activeFolder = targetFolder;
        folderSel.value = targetFolder;
        await loadPickerGrid();
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        uploadBtn.disabled = false;
        uploadBtn.textContent = 'Upload';
      }
    });

    await loadPickerGrid();
  }

  /* ==========================================================================
     View 1: Dashboard Overview
     ========================================================================== */

  async function renderDashboard() {
    const data = await api('/api/admin/dashboard');
    const s = data.stats;
    setNewEnquiriesBadge(s.newEnquiries);

    const maxVisits = Math.max(1, ...data.visitorsChart.map((d) => Number(d.visits || 0)));

    mainEl.innerHTML = `
      <div class="kpi-grid">
        <article class="kpi-card">
          <div class="kpi-label">Total Website Visitors</div>
          <div class="kpi-value">${esc(s.totalVisitors)}</div>
          <div class="kpi-sub">Recorded page visits across site</div>
        </article>
        <article class="kpi-card is-accent">
          <div class="kpi-label">Total Enquiries</div>
          <div class="kpi-value">${esc(s.totalEnquiries)}</div>
          <div class="kpi-sub"><strong>${esc(s.newEnquiries)}</strong> new awaiting contact</div>
        </article>
        <article class="kpi-card">
          <div class="kpi-label">Projects Portfolio</div>
          <div class="kpi-value">${esc(s.publishedProjects)} <span style="font-size:1.1rem;color:var(--muted-fg);">/ ${esc(s.totalProjects)}</span></div>
          <div class="kpi-sub">Published vs total in database</div>
        </article>
        <article class="kpi-card">
          <div class="kpi-label">Services &amp; Assets</div>
          <div class="kpi-value">${esc(s.publishedServices)} <span style="font-size:1.1rem;color:var(--muted-fg);">Services</span></div>
          <div class="kpi-sub">${esc(s.totalMedia)} media files &middot; ${esc(s.enabledTestimonials)} testimonial(s)</div>
        </article>
      </div>

      <div class="panel-grid-2">
        <section class="panel" aria-labelledby="chart-title">
          <div class="panel-header">
            <h2 id="chart-title" class="panel-title">7-Day Website Traffic</h2>
            <span class="badge badge-neutral">Daily Page Views</span>
          </div>
          <div class="panel-body">
            <div class="chart-bars">
              ${data.visitorsChart
                .map((row) => {
                  const pct = Math.max(6, Math.round((Number(row.visits || 0) / maxVisits) * 100));
                  return `
                    <div class="chart-col">
                      <span class="chart-val">${esc(row.visits)}</span>
                      <div class="chart-bar-track" title="${esc(formatShortDate(row.day))}: ${esc(row.visits)} visits">
                        <div class="chart-bar-fill" style="height:${row.visits ? pct : 3}%"></div>
                      </div>
                      <span class="chart-day">${esc(formatShortDate(row.day))}</span>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        </section>

        <section class="panel" aria-labelledby="quick-actions-title">
          <div class="panel-header">
            <h2 id="quick-actions-title" class="panel-title">Quick CMS Actions &amp; Lead Funnel</h2>
          </div>
          <div class="panel-body">
            <div class="quick-actions-grid" style="margin-bottom:1.1rem;">
              <button type="button" class="btn btn-primary" data-jump="projects">+ Manage Projects</button>
              <button type="button" class="btn btn-secondary" data-jump="team">+ Team Members</button>
              <button type="button" class="btn btn-secondary" data-jump="services">+ Manage Services</button>
              <button type="button" class="btn btn-secondary" data-jump="homepage">Edit Hero &amp; Sections</button>
              <button type="button" class="btn btn-secondary" data-jump="settings" data-jump-focus="profile-pdf-studio">Upload Profile PDF</button>
              <button type="button" class="btn btn-secondary" data-jump="enquiries">Review Enquiries</button>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:0.45rem;">
              <span class="badge badge-copper">New: ${esc(s.enquiryBreakdown.new_count)}</span>
              <span class="badge badge-info">Contacted: ${esc(s.enquiryBreakdown.contacted_count)}</span>
              <span class="badge badge-warn">In Progress: ${esc(s.enquiryBreakdown.in_progress_count)}</span>
              <span class="badge badge-success">Converted: ${esc(s.enquiryBreakdown.converted_count)}</span>
              <span class="badge badge-danger">Rejected: ${esc(s.enquiryBreakdown.rejected_count)}</span>
            </div>
          </div>
        </section>
      </div>

      <div class="panel-grid-2">
        <section class="panel" aria-labelledby="recent-enq-title">
          <div class="panel-header">
            <h2 id="recent-enq-title" class="panel-title">Recent Enquiries</h2>
            <button type="button" class="btn btn-secondary btn-sm" data-jump="enquiries">Open Enquiries CRM</button>
          </div>
          <div class="table-wrap" tabindex="0">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Service</th>
                  <th>Status</th>
                  <th>Received</th>
                </tr>
              </thead>
              <tbody>
                ${
                  data.recentEnquiries.length
                    ? data.recentEnquiries
                        .map(
                          (e) => `
                        <tr>
                          <td>
                            <strong>${esc(e.customer_name)}</strong><br>
                            <span class="field-hint">${esc(e.phone)}</span>
                          </td>
                          <td>${esc(e.service_requested)}</td>
                          <td>${statusBadge(e.status)}</td>
                          <td class="field-hint">${esc(formatDate(e.created_at))}</td>
                        </tr>`
                        )
                        .join('')
                    : '<tr><td colspan="4" class="empty-state">No enquiries received yet.</td></tr>'
                }
              </tbody>
            </table>
          </div>
        </section>

        <section class="panel" aria-labelledby="recent-act-title">
          <div class="panel-header">
            <h2 id="recent-act-title" class="panel-title">Recent Admin Activity</h2>
            <button type="button" class="btn btn-secondary btn-sm" data-jump="logs">Full Logs</button>
          </div>
          <div class="panel-body">
            <div class="activity-list">
              ${
                data.recentActivities.length
                  ? data.recentActivities
                      .map(
                        (a) => `
                      <div class="activity-item">
                        <div>
                          <div>${esc(a.summary)}</div>
                          <div class="field-hint">${esc(a.admin_email)} &middot; ${esc(formatDate(a.created_at))}</div>
                        </div>
                        ${statusBadge(a.action)}
                      </div>`
                      )
                      .join('')
                  : '<div class="empty-state">No activity recorded yet.</div>'
              }
            </div>
          </div>
        </section>
      </div>
    `;

    mainEl.querySelectorAll('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', () =>
        navigateTo(btn.getAttribute('data-jump'), {
          focusTarget: btn.getAttribute('data-jump-focus') || '',
        })
      );
    });
  }

  /* ==========================================================================
     View 2: Homepage Management (Hero/Banner, Sections, Stats)
     ========================================================================== */

  async function renderHomepage() {
    const data = await api('/api/admin/homepage');
    state.cache.homepage = data;
    const c = data.content;

    mainEl.innerHTML = `
      <div class="tab-strip" role="tablist">
        <button type="button" class="tab-btn" role="tab" data-hp-tab="hero" aria-selected="${state.homepageTab === 'hero'}">Hero &amp; Planning Banner</button>
        <button type="button" class="tab-btn" role="tab" data-hp-tab="sections" aria-selected="${state.homepageTab === 'sections'}">Section Visibility &amp; Ordering</button>
        <button type="button" class="tab-btn" role="tab" data-hp-tab="stats" aria-selected="${state.homepageTab === 'stats'}">Homepage Statistics</button>
      </div>

      <div id="hp-tab-hero" ${state.homepageTab === 'hero' ? '' : 'hidden'}>
        <form id="hp-hero-form" class="panel">
          <div class="panel-header">
            <h2 class="panel-title">Hero Section &amp; Mid-Page CTA Banner</h2>
            <button type="submit" class="btn btn-primary">Save Hero Content</button>
          </div>
          <div class="panel-body form-grid">
            <div class="field">
              <label for="hp-hero-eyebrow">Hero Eyebrow</label>
              <input id="hp-hero-eyebrow" name="hero_eyebrow" class="input" value="${esc(c.hero_eyebrow)}">
            </div>
            <div class="field">
              <label for="hp-hero-title">Hero Heading (H1)</label>
              <input id="hp-hero-title" name="hero_title" class="input" value="${esc(c.hero_title)}" required>
            </div>
            <div class="field">
              <label for="hp-tagline-prefix">Hero Subtitle Prefix</label>
              <input id="hp-tagline-prefix" name="hero_tagline_prefix" class="input" value="${esc(c.hero_tagline_prefix)}">
            </div>
            <div class="field">
              <label for="hp-tagline-highlight">Hero Subtitle Highlight (Copper)</label>
              <input id="hp-tagline-highlight" name="hero_tagline_highlight" class="input" value="${esc(c.hero_tagline_highlight)}">
            </div>
            <div class="field col-span-full">
              <label for="hp-hero-desc">Hero Description</label>
              <textarea id="hp-hero-desc" name="hero_description" class="textarea">${esc(c.hero_description)}</textarea>
            </div>
            <div class="field col-span-full">
              <label for="hp-hero-img">Hero Image</label>
              <div class="image-field-row">
                <img class="image-preview-thumb" data-preview-for="hp-hero-img" src="${esc(toPreviewSrc(c.hero_image_url))}" alt="Hero preview">
                <input id="hp-hero-img" name="hero_image_url" class="input" data-preview-source="true" value="${esc(c.hero_image_url)}">
                <button type="button" class="btn btn-secondary" data-pick-image="hp-hero-img" data-folder="hero">Choose / Upload</button>
              </div>
            </div>
            <div class="field">
              <label for="hp-cta1-text">Primary CTA Text</label>
              <input id="hp-cta1-text" name="hero_cta_primary_text" class="input" value="${esc(c.hero_cta_primary_text)}">
            </div>
            <div class="field">
              <label for="hp-cta1-url">Primary CTA Link</label>
              <input id="hp-cta1-url" name="hero_cta_primary_url" class="input" value="${esc(c.hero_cta_primary_url)}">
            </div>
            <div class="field">
              <label for="hp-cta2-text">Secondary CTA Text</label>
              <input id="hp-cta2-text" name="hero_cta_secondary_text" class="input" value="${esc(c.hero_cta_secondary_text)}">
            </div>
            <div class="field">
              <label for="hp-cta2-url">Secondary CTA Link</label>
              <input id="hp-cta2-url" name="hero_cta_secondary_url" class="input" value="${esc(c.hero_cta_secondary_url)}">
            </div>
            <div class="field">
              <label for="hp-spec-kicker">Hero Card Kicker</label>
              <input id="hp-spec-kicker" name="spec_card_kicker" class="input" value="${esc(c.spec_card_kicker)}">
            </div>
            <div class="field">
              <label for="hp-spec-loc">Hero Card Location</label>
              <input id="hp-spec-loc" name="spec_card_location" class="input" value="${esc(c.spec_card_location)}">
            </div>
            <div class="field">
              <label for="hp-banner-eyebrow">CTA Banner Eyebrow</label>
              <input id="hp-banner-eyebrow" name="banner_eyebrow" class="input" value="${esc(c.banner_eyebrow)}">
            </div>
            <div class="field">
              <label for="hp-banner-title">CTA Banner Heading</label>
              <input id="hp-banner-title" name="banner_title" class="input" value="${esc(c.banner_title)}">
            </div>
            <div class="field">
              <label for="hp-banner-cta-text">CTA Banner Button Text</label>
              <input id="hp-banner-cta-text" name="banner_cta_text" class="input" value="${esc(c.banner_cta_text)}">
            </div>
            <div class="field">
              <label for="hp-banner-cta-url">CTA Banner Button URL</label>
              <input id="hp-banner-cta-url" name="banner_cta_url" class="input" value="${esc(c.banner_cta_url)}">
            </div>
          </div>
        </form>
      </div>

      <div id="hp-tab-sections" ${state.homepageTab === 'sections' ? '' : 'hidden'}>
        <form id="hp-sections-form" class="panel">
          <div class="panel-header">
            <div>
              <h2 class="panel-title">Section Visibility, Headings &amp; Display Order</h2>
              <div class="field-hint">Show/hide sections and customize ordering or section headings live on the homepage.</div>
            </div>
            <button type="submit" class="btn btn-primary">Save Section Layout</button>
          </div>
          <div class="table-wrap" tabindex="0">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Visible</th>
                  <th>Section</th>
                  <th>Eyebrow</th>
                  <th>Heading</th>
                  <th>Subheading</th>
                  <th>Move</th>
                </tr>
              </thead>
              <tbody id="hp-sections-tbody">
                ${data.sections
                  .map(
                    (sec, idx) => `
                  <tr data-sec-id="${sec.id}">
                    <td style="width:4.5rem;">
                      <input type="number" class="input sec-order" value="${sec.sort_order}" min="0" max="100" aria-label="Order for ${esc(sec.label)}">
                    </td>
                    <td>
                      <label class="checkbox-row">
                        <input type="checkbox" class="sec-visible" ${sec.is_visible ? 'checked' : ''}>
                        <span>${sec.is_visible ? 'Shown' : 'Hidden'}</span>
                      </label>
                    </td>
                    <td>
                      <strong>${esc(sec.label)}</strong><br>
                      <span class="mono field-hint">${esc(sec.section_key)}</span>
                    </td>
                    <td><input type="text" class="input sec-eyebrow" value="${esc(sec.eyebrow)}"></td>
                    <td><input type="text" class="input sec-heading" value="${esc(sec.heading)}"></td>
                    <td><input type="text" class="input sec-subheading" value="${esc(sec.subheading)}"></td>
                    <td>
                      <div class="table-actions">
                        <button type="button" class="btn btn-secondary btn-sm" data-move-sec="-1" ${idx === 0 ? 'disabled' : ''}>&uarr;</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-move-sec="1" ${idx === data.sections.length - 1 ? 'disabled' : ''}>&darr;</button>
                      </div>
                    </td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </form>
      </div>

      <div id="hp-tab-stats" ${state.homepageTab === 'stats' ? '' : 'hidden'}>
        <section class="panel">
          <div class="panel-header">
            <h2 class="panel-title">Homepage Verification Metrics &amp; Statistics</h2>
            <button type="button" id="add-stat-btn" class="btn btn-primary">+ Add Statistic</button>
          </div>
          <div class="table-wrap" tabindex="0">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Label</th>
                  <th>Value</th>
                  <th>Supporting Note</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${data.stats
                  .map(
                    (st) => `
                  <tr>
                    <td class="mono">${st.sort_order}</td>
                    <td><strong>${esc(st.label)}</strong></td>
                    <td class="mono"><strong>${esc(st.value)}</strong></td>
                    <td>${esc(st.note)}</td>
                    <td>${st.is_visible ? '<span class="badge badge-success">Visible</span>' : '<span class="badge badge-neutral">Hidden</span>'}</td>
                    <td>
                      <div class="table-actions">
                        <button type="button" class="btn btn-secondary btn-sm" data-edit-stat="${st.id}">Edit</button>
                        <button type="button" class="btn btn-danger btn-sm" data-del-stat="${st.id}">Delete</button>
                      </div>
                    </td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    `;

    bindImageFieldControls(mainEl);

    mainEl.querySelectorAll('[data-hp-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.homepageTab = btn.getAttribute('data-hp-tab');
        renderHomepage();
      });
    });

    document.getElementById('hp-hero-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = Object.fromEntries(fd.entries());
      await api('/api/admin/homepage', { method: 'PUT', body: payload });
      toast('Homepage hero & banner saved.');
    });

    const secTbody = document.getElementById('hp-sections-tbody');
    secTbody.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-move-sec]');
      if (!btn) return;
      const dir = Number(btn.getAttribute('data-move-sec'));
      const row = btn.closest('tr');
      const sibling = dir < 0 ? row.previousElementSibling : row.nextElementSibling;
      if (!sibling) return;
      if (dir < 0) secTbody.insertBefore(row, sibling);
      else secTbody.insertBefore(sibling, row);
      Array.from(secTbody.querySelectorAll('tr')).forEach((r, idx) => {
        r.querySelector('.sec-order').value = String(idx + 1);
      });
    });

    document.getElementById('hp-sections-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const rows = Array.from(secTbody.querySelectorAll('tr'));
      const sections = rows.map((r, idx) => ({
        id: Number(r.getAttribute('data-sec-id')),
        sort_order: Number(r.querySelector('.sec-order').value || idx + 1),
        is_visible: r.querySelector('.sec-visible').checked,
        eyebrow: r.querySelector('.sec-eyebrow').value.trim(),
        heading: r.querySelector('.sec-heading').value.trim(),
        subheading: r.querySelector('.sec-subheading').value.trim(),
      }));
      await api('/api/admin/sections', { method: 'PUT', body: { sections } });
      toast('Section visibility and ordering updated.');
      await renderHomepage();
    });

    document.getElementById('add-stat-btn').addEventListener('click', () => openStatModal(null));
    mainEl.querySelectorAll('[data-edit-stat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-edit-stat'));
        openStatModal(data.stats.find((x) => x.id === id));
      });
    });
    mainEl.querySelectorAll('[data-del-stat]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.getAttribute('data-del-stat'));
        if (!(await confirmAction('Delete Statistic', 'Remove this homepage metric card?'))) return;
        await api(`/api/admin/stats/${id}`, { method: 'DELETE' });
        toast('Statistic deleted.');
        renderHomepage();
      });
    });
  }

  function openStatModal(stat) {
    const isEdit = Boolean(stat);
    const body = openFormModal(isEdit ? 'Edit Statistic' : 'Add Statistic');
    body.innerHTML = `
      <form id="stat-modal-form" class="form-grid">
        <div class="field">
          <label for="st-label">Label *</label>
          <input id="st-label" name="label" class="input" required value="${esc(stat?.label || '')}">
        </div>
        <div class="field">
          <label for="st-value">Display Value *</label>
          <input id="st-value" name="value" class="input" required value="${esc(stat?.value || '')}">
        </div>
        <div class="field col-span-full">
          <label for="st-note">Supporting Note</label>
          <input id="st-note" name="note" class="input" value="${esc(stat?.note || '')}">
        </div>
        <div class="field">
          <label for="st-order">Sort Order</label>
          <input id="st-order" name="sort_order" type="number" class="input" value="${esc(stat?.sort_order ?? 10)}">
        </div>
        <div class="field" style="justify-content:flex-end;">
          <label class="checkbox-row">
            <input type="checkbox" name="is_visible" ${stat?.is_visible !== false ? 'checked' : ''}>
            <span>Visible on Homepage</span>
          </label>
        </div>
        <div class="dialog-foot col-span-full" style="margin:0 -1.25rem -1.25rem;">
          <button type="button" class="btn btn-secondary" data-close-form-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Add Statistic'}</button>
        </div>
      </form>
    `;
    body.querySelector('[data-close-form-modal]').addEventListener('click', closeFormModal);
    body.querySelector('#stat-modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        label: fd.get('label'),
        value: fd.get('value'),
        note: fd.get('note'),
        sort_order: Number(fd.get('sort_order') || 1),
        is_visible: fd.has('is_visible'),
      };
      if (isEdit) await api(`/api/admin/stats/${stat.id}`, { method: 'PUT', body: payload });
      else await api('/api/admin/stats', { method: 'POST', body: payload });
      closeFormModal();
      toast(isEdit ? 'Statistic updated.' : 'Statistic added.');
      renderHomepage();
    });
  }

  /* ==========================================================================
     View 3: About Us, Values, Execution Phases & Team Members
     ========================================================================== */

  async function renderAbout() {
    const data = await api('/api/admin/about');
    const a = data.about;
    const values = Array.isArray(a.values_json) ? a.values_json : [];
    const phases = Array.isArray(a.execution_phases_json) ? a.execution_phases_json : [];

    mainEl.innerHTML = `
      <div class="tab-strip" role="tablist">
        <button type="button" class="tab-btn" role="tab" data-about-tab="story" aria-selected="${state.aboutTab === 'story'}">Company Intro &amp; Vision/Mission</button>
        <button type="button" class="tab-btn" role="tab" data-about-tab="values" aria-selected="${state.aboutTab === 'values'}">Company Values &amp; Field Workflow</button>
        <button type="button" class="tab-btn" role="tab" data-about-tab="team" aria-selected="${state.aboutTab === 'team'}">Founders &amp; Team Members (${data.team.length})</button>
      </div>

      <form id="about-main-form" class="panel" ${state.aboutTab === 'team' ? 'hidden' : ''}>
        <div class="panel-header">
          <h2 class="panel-title">${state.aboutTab === 'story' ? 'About Us, History, Vision &amp; Mission' : 'Company Core Values &amp; Execution Phases'}</h2>
          <button type="submit" class="btn btn-primary">Save About Us</button>
        </div>

        <div class="panel-body form-grid" ${state.aboutTab === 'story' ? '' : 'hidden'}>
          <div class="field">
            <label for="ab-eyebrow">Section Eyebrow</label>
            <input id="ab-eyebrow" name="eyebrow" class="input" value="${esc(a.eyebrow)}">
          </div>
          <div class="field">
            <label for="ab-year">Established Year</label>
            <input id="ab-year" name="established_year" class="input" value="${esc(a.established_year)}">
          </div>
          <div class="field col-span-full">
            <label for="ab-heading">About Heading</label>
            <input id="ab-heading" name="heading" class="input" value="${esc(a.heading)}">
          </div>
          <div class="field col-span-full">
            <label for="ab-founders">Founders Summary Line</label>
            <input id="ab-founders" name="founders_summary" class="input" value="${esc(a.founders_summary)}">
          </div>
          <div class="field col-span-full">
            <label for="ab-intro">Company Introduction</label>
            <textarea id="ab-intro" name="introduction" class="textarea">${esc(a.introduction)}</textarea>
          </div>
          <div class="field col-span-full">
            <label for="ab-history">Company History &amp; Approach</label>
            <textarea id="ab-history" name="history" class="textarea">${esc(a.history)}</textarea>
          </div>
          <div class="field col-span-full">
            <label for="ab-img">About Section Image</label>
            <div class="image-field-row">
              <img class="image-preview-thumb" data-preview-for="ab-img" src="${esc(toPreviewSrc(a.image_url))}" alt="About preview">
              <input id="ab-img" name="image_url" class="input" data-preview-source="true" value="${esc(a.image_url)}">
              <button type="button" class="btn btn-secondary" data-pick-image="ab-img" data-folder="about">Choose / Upload</button>
            </div>
          </div>

          <div class="field">
            <label for="ab-vis-eyebrow">Vision Eyebrow</label>
            <input id="ab-vis-eyebrow" name="vision_eyebrow" class="input" value="${esc(a.vision_eyebrow)}">
          </div>
          <div class="field">
            <label for="ab-vis-title">Vision Title</label>
            <input id="ab-vis-title" name="vision_title" class="input" value="${esc(a.vision_title)}">
          </div>
          <div class="field col-span-full">
            <label for="ab-vis-text">Vision Statement</label>
            <textarea id="ab-vis-text" name="vision_text" class="textarea">${esc(a.vision_text)}</textarea>
          </div>

          <div class="field">
            <label for="ab-mis-eyebrow">Mission Eyebrow</label>
            <input id="ab-mis-eyebrow" name="mission_eyebrow" class="input" value="${esc(a.mission_eyebrow)}">
          </div>
          <div class="field">
            <label for="ab-mis-title">Mission Title</label>
            <input id="ab-mis-title" name="mission_title" class="input" value="${esc(a.mission_title)}">
          </div>
          <div class="field col-span-full">
            <label for="ab-mis-text">Mission Statement</label>
            <textarea id="ab-mis-text" name="mission_text" class="textarea">${esc(a.mission_text)}</textarea>
          </div>
        </div>

        <div class="panel-body" ${state.aboutTab === 'values' ? '' : 'hidden'}>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.75rem;">
            <strong>Company Values / Pillars (4 cards below Mission &amp; Vision)</strong>
            <button type="button" id="add-value-row-btn" class="btn btn-secondary btn-sm">+ Add Value</button>
          </div>
          <div id="ab-values-list" class="gallery-rows" style="margin-bottom:1.5rem;">
            ${values
              .map(
                (v) => `
              <div class="gallery-item-row" style="grid-template-columns:1fr 1fr auto;">
                <input type="text" class="input val-title" value="${esc(v.title)}" placeholder="Value title">
                <input type="text" class="input val-sub" value="${esc(v.subtitle)}" placeholder="Subtitle">
                <button type="button" class="btn btn-danger btn-sm" data-remove-row>Remove</button>
              </div>`
              )
              .join('')}
          </div>

          <strong style="display:block;margin-bottom:0.75rem;">Field Execution Workflow Phases</strong>
          <div id="ab-phases-list" style="display:flex;flex-direction:column;gap:1rem;">
            ${phases
              .map(
                (p, pIdx) => `
              <fieldset style="border:1px solid var(--border);border-radius:var(--radius-sm);padding:1rem;" data-phase-idx="${pIdx}" data-phase-id="${esc(p.id)}">
                <legend style="font-weight:700;padding:0 0.4rem;">Phase ${pIdx + 1}: ${esc(p.tabLabel)}</legend>
                <div class="field" style="margin-bottom:0.75rem;">
                  <label>Phase Tab Label</label>
                  <input type="text" class="input phase-label" value="${esc(p.tabLabel)}">
                </div>
                <div style="display:flex;flex-direction:column;gap:0.55rem;">
                  ${(p.stages || [])
                    .map(
                      (st) => `
                    <div class="gallery-item-row stage-row" style="grid-template-columns:7rem 14rem 1fr;">
                      <input type="text" class="input st-num" value="${esc(st.num)}" placeholder="01 / Label">
                      <input type="text" class="input st-title" value="${esc(st.title)}" placeholder="Stage heading">
                      <input type="text" class="input st-desc" value="${esc(st.desc)}" placeholder="Stage description">
                    </div>`
                    )
                    .join('')}
                </div>
              </fieldset>`
              )
              .join('')}
          </div>
        </div>
      </form>

      <section class="panel" ${state.aboutTab === 'team' ? '' : 'hidden'}>
        <div class="panel-header">
          <h2 class="panel-title">Founders &amp; Team Members (${data.team.length})</h2>
          <button type="button" id="add-team-btn" class="btn btn-primary">+ Add Team Member</button>
        </div>
        ${buildTeamTableHtml(data.team)}
      </section>
    `;

    bindImageFieldControls(mainEl);

    mainEl.querySelectorAll('[data-about-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.aboutTab = btn.getAttribute('data-about-tab');
        renderAbout();
      });
    });

    const valuesList = document.getElementById('ab-values-list');
    document.getElementById('add-value-row-btn')?.addEventListener('click', () => {
      const row = document.createElement('div');
      row.className = 'gallery-item-row';
      row.style.gridTemplateColumns = '1fr 1fr auto';
      row.innerHTML = `
        <input type="text" class="input val-title" placeholder="Value title">
        <input type="text" class="input val-sub" placeholder="Subtitle">
        <button type="button" class="btn btn-danger btn-sm" data-remove-row>Remove</button>
      `;
      valuesList.appendChild(row);
    });
    valuesList?.addEventListener('click', (e) => {
      if (e.target.closest('[data-remove-row]')) e.target.closest('.gallery-item-row').remove();
    });

    document.getElementById('about-main-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.target;
      const valuesJson = Array.from(document.querySelectorAll('#ab-values-list .gallery-item-row'))
        .map((r) => ({
          title: r.querySelector('.val-title').value.trim(),
          subtitle: r.querySelector('.val-sub').value.trim(),
        }))
        .filter((v) => v.title);

      const phasesJson = Array.from(document.querySelectorAll('#ab-phases-list fieldset')).map((fs) => ({
        id: fs.getAttribute('data-phase-id'),
        tabLabel: fs.querySelector('.phase-label').value.trim(),
        stages: Array.from(fs.querySelectorAll('.stage-row')).map((sr) => ({
          num: sr.querySelector('.st-num').value.trim(),
          title: sr.querySelector('.st-title').value.trim(),
          desc: sr.querySelector('.st-desc').value.trim(),
        })),
      }));

      const fd = new FormData(form);
      const payload = {
        ...Object.fromEntries(fd.entries()),
        values_json: valuesJson,
        execution_phases_json: phasesJson,
      };
      await api('/api/admin/about', { method: 'PUT', body: payload });
      toast('About Us content updated.');
    });

    wireTeamTableActions(mainEl, data.team || [], renderAbout);
  }

  function buildTeamTableHtml(team) {
    return `
      <div class="table-wrap" tabindex="0">
        <table class="data-table">
          <thead>
            <tr>
              <th>Order</th>
              <th>Photo</th>
              <th>Name</th>
              <th>Role / Qualification</th>
              <th>Placement</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${
              team.length
                ? team
                    .map((m) => {
                      const initials = esc(
                        String(m.name || 'R')
                          .trim()
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((p) => p[0] || '')
                          .join('')
                          .toUpperCase() || 'R'
                      );
                      const thumbHtml = m.photo_url
                        ? `<img class="table-thumb" src="${esc(toPreviewSrc(m.photo_url))}" alt="${esc(m.name)}">`
                        : `<span class="badge badge-neutral mono" style="padding:0.45rem 0.65rem;">${initials}</span>`;
                      return `
                    <tr>
                      <td class="mono">${m.sort_order}</td>
                      <td>${thumbHtml}</td>
                      <td><strong>${esc(m.name)}</strong></td>
                      <td>
                        ${esc(m.role_title)}<br>
                        <span class="field-hint">${esc(m.qualification)}</span>
                      </td>
                      <td>${m.is_founder ? '<span class="badge badge-copper">Directors Row</span>' : '<span class="badge badge-neutral">Engineering Team</span>'}</td>
                      <td>${m.is_visible ? '<span class="badge badge-success">Visible</span>' : '<span class="badge badge-neutral">Hidden</span>'}</td>
                      <td>
                        <div class="table-actions">
                          <button type="button" class="btn btn-secondary btn-sm" data-toggle-team="${m.id}">
                            ${m.is_visible ? 'Hide' : 'Show'}
                          </button>
                          <button type="button" class="btn btn-secondary btn-sm" data-edit-team="${m.id}">Edit</button>
                          <button type="button" class="btn btn-danger btn-sm" data-del-team="${m.id}">Delete</button>
                        </div>
                      </td>
                    </tr>`;
                    })
                    .join('')
                : '<tr><td colspan="7" class="empty-state">No team members added yet.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    `;
  }

  function wireTeamTableActions(container, team, onRefresh) {
    container.querySelector('#add-team-btn')?.addEventListener('click', () => {
      openTeamModal(null, team.length + 1, onRefresh);
    });
    container.querySelectorAll('[data-edit-team]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-edit-team'));
        openTeamModal(team.find((x) => x.id === id), team.length + 1, onRefresh);
      });
    });
    container.querySelectorAll('[data-toggle-team]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.getAttribute('data-toggle-team'));
        const item = team.find((x) => x.id === id);
        if (!item) return;
        await api(`/api/admin/team/${id}`, {
          method: 'PUT',
          body: { ...item, is_visible: !item.is_visible },
        });
        toast(`"${item.name}" is now ${item.is_visible ? 'hidden' : 'visible'}.`);
        onRefresh();
      });
    });
    container.querySelectorAll('[data-del-team]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.getAttribute('data-del-team'));
        if (!(await confirmAction('Remove Team Member', 'Delete this team/director entry?'))) return;
        await api(`/api/admin/team/${id}`, { method: 'DELETE' });
        toast('Team member removed.');
        onRefresh();
      });
    });
  }

  async function renderTeam() {
    const data = await api('/api/admin/about');
    const team = data.team || [];

    mainEl.innerHTML = `
      <div class="page-toolbar">
        <p class="page-toolbar-desc">Add directors, civil engineers, site supervisors, and project staff. Changes publish immediately to Leadership &amp; Team on the website.</p>
        <div class="page-toolbar-actions">
          <button type="button" id="add-team-btn" class="btn btn-primary">+ Add Team Member</button>
        </div>
      </div>

      <section class="panel">
        <div class="panel-header">
          <h2 class="panel-title">Directors &amp; Engineering Team (${team.length})</h2>
        </div>
        ${buildTeamTableHtml(team)}
      </section>
    `;

    wireTeamTableActions(mainEl, team, renderTeam);
  }

  function openTeamModal(member, nextSortOrder = 5, onRefresh = renderAbout) {
    const isEdit = Boolean(member);
    const body = openFormModal(isEdit ? `Edit ${member.name}` : 'Add Director / Team Member');
    const photoVal = member ? (member.photo_url || '') : '';
    body.innerHTML = `
      <form id="team-modal-form" class="form-grid">
        <div class="field">
          <label for="tm-name">Full Name *</label>
          <input id="tm-name" name="name" class="input" required value="${esc(member?.name || '')}" placeholder="e.g. Mohd Tariq Khan">
        </div>
        <div class="field">
          <label for="tm-role">Role / Designation *</label>
          <input id="tm-role" name="role_title" class="input" required value="${esc(member?.role_title || '')}" placeholder="e.g. Senior Site Engineer / Director">
        </div>
        <div class="field">
          <label for="tm-qual">Qualification / Experience</label>
          <input id="tm-qual" name="qualification" class="input" value="${esc(member?.qualification || '')}" placeholder="e.g. Civil Engineer · B.Tech · 4+ Years">
        </div>
        <div class="field">
          <label for="tm-order">Sort Order</label>
          <input id="tm-order" name="sort_order" type="number" class="input" value="${esc(member?.sort_order ?? nextSortOrder)}">
        </div>
        <div class="field col-span-full">
          <label for="tm-photo">Portrait Photo (optional — leave blank for initials badge)</label>
          <div class="image-field-row">
            <img class="image-preview-thumb" data-preview-for="tm-photo" src="${esc(toPreviewSrc(photoVal))}" ${photoVal ? '' : 'hidden'} alt="Team preview">
            <input id="tm-photo" name="photo_url" class="input" data-preview-source="true" value="${esc(photoVal)}" placeholder="Upload portrait or select from Media Library">
            <button type="button" class="btn btn-secondary" data-pick-image="tm-photo" data-folder="team">Library</button>
          </div>
        </div>
        <div class="field col-span-full">
          <label for="tm-bio">Biography / Engineering Focus</label>
          <textarea id="tm-bio" name="bio" class="textarea" placeholder="Site execution responsibilities, specializations, project experience...">${esc(member?.bio || '')}</textarea>
        </div>
        <div class="field">
          <label class="checkbox-row">
            <input type="checkbox" name="is_founder" ${member?.is_founder ? 'checked' : ''}>
            <span>Featured in Directors / Leadership Row (leave unchecked for Engineering Team roster)</span>
          </label>
        </div>
        <div class="field">
          <label class="checkbox-row">
            <input type="checkbox" name="is_visible" ${member?.is_visible !== false ? 'checked' : ''}>
            <span>Visible on Public Site</span>
          </label>
        </div>
        <div class="dialog-foot col-span-full" style="margin:0 -1.25rem -1.25rem;">
          <button type="button" class="btn btn-secondary" data-close-form-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Add Member'}</button>
        </div>
      </form>
    `;
    bindImageFieldControls(body);
    body.querySelector('[data-close-form-modal]').addEventListener('click', closeFormModal);
    body.querySelector('#team-modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        ...Object.fromEntries(fd.entries()),
        sort_order: Number(fd.get('sort_order') || 1),
        is_founder: fd.has('is_founder'),
        is_visible: fd.has('is_visible'),
      };
      if (isEdit) await api(`/api/admin/team/${member.id}`, { method: 'PUT', body: payload });
      else await api('/api/admin/team', { method: 'POST', body: payload });
      closeFormModal();
      toast(isEdit ? 'Team member updated.' : 'Team member added.');
      onRefresh();
    });
  }

  /* ==========================================================================
     View 4: Services Management (CRUD, Publish/Feature, Order, Images)
     ========================================================================== */

  async function renderServices() {
    const data = await api('/api/admin/services');
    const services = data.services || [];

    mainEl.innerHTML = `
      <div class="page-toolbar">
        <p class="page-toolbar-desc">Add, edit, reorder, publish/unpublish, and feature construction engineering services.</p>
        <div class="page-toolbar-actions">
          <button type="button" id="add-service-btn" class="btn btn-primary">+ Add Service</button>
        </div>
      </div>

      <div class="table-wrap" tabindex="0">
        <table class="data-table">
          <thead>
            <tr>
              <th>Order</th>
              <th>Image</th>
              <th>#</th>
              <th>Service Title &amp; Summary</th>
              <th>Homepage Feature</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${
              services.length
                ? services
                    .map(
                      (sv) => `
                    <tr>
                      <td class="mono">${sv.sort_order}</td>
                      <td><img class="table-thumb" src="${esc(toPreviewSrc(sv.image_url))}" alt="${esc(sv.title)}"></td>
                      <td class="mono">${esc(sv.service_number)}</td>
                      <td>
                        <strong>${esc(sv.title)}</strong>
                        <div class="truncate-2 field-hint">${esc(sv.short_description)}</div>
                      </td>
                      <td>${sv.is_featured ? '<span class="badge badge-copper">Featured</span>' : '<span class="badge badge-neutral">Standard</span>'}</td>
                      <td>${sv.is_published ? '<span class="badge badge-success">Published</span>' : '<span class="badge badge-neutral">Draft</span>'}</td>
                      <td>
                        <div class="table-actions">
                          <button type="button" class="btn btn-secondary btn-sm" data-toggle-sv="${sv.id}">
                            ${sv.is_published ? 'Unpublish' : 'Publish'}
                          </button>
                          <button type="button" class="btn btn-secondary btn-sm" data-edit-sv="${sv.id}">Edit</button>
                          <button type="button" class="btn btn-danger btn-sm" data-del-sv="${sv.id}">Delete</button>
                        </div>
                      </td>
                    </tr>`
                    )
                    .join('')
                : '<tr><td colspan="7" class="empty-state">No services created yet.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('add-service-btn').addEventListener('click', () => openServiceModal(null));
    mainEl.querySelectorAll('[data-edit-sv]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-edit-sv'));
        openServiceModal(services.find((x) => x.id === id));
      });
    });
    mainEl.querySelectorAll('[data-toggle-sv]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.getAttribute('data-toggle-sv'));
        const sv = services.find((x) => x.id === id);
        if (!sv) return;
        await api(`/api/admin/services/${id}`, {
          method: 'PUT',
          body: { ...sv, is_published: !sv.is_published },
        });
        toast(`Service "${sv.title}" ${sv.is_published ? 'unpublished' : 'published'}.`);
        renderServices();
      });
    });
    mainEl.querySelectorAll('[data-del-sv]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.getAttribute('data-del-sv'));
        if (!(await confirmAction('Delete Service', 'Permanently delete this engineering service?'))) return;
        await api(`/api/admin/services/${id}`, { method: 'DELETE' });
        toast('Service deleted.');
        renderServices();
      });
    });
  }

  function openServiceModal(sv) {
    const isEdit = Boolean(sv);
    const body = openFormModal(isEdit ? `Edit Service: ${sv.title}` : 'Create New Service');
    body.innerHTML = `
      <form id="service-modal-form" class="form-grid">
        <div class="field">
          <label for="sv-title">Service Title *</label>
          <input id="sv-title" name="title" class="input" required value="${esc(sv?.title || '')}">
        </div>
        <div class="field">
          <label for="sv-num">Number Tag (e.g. 01)</label>
          <input id="sv-num" name="service_number" class="input" value="${esc(sv?.service_number || '08')}">
        </div>
        <div class="field">
          <label for="sv-icon">Icon</label>
          <select id="sv-icon" name="icon_name" class="select">
            ${SERVICE_ICONS.map(
              (ic) => `<option value="${ic}" ${sv?.icon_name === ic ? 'selected' : ''}>${ic}</option>`
            ).join('')}
          </select>
        </div>
        <div class="field">
          <label for="sv-order">Display Order</label>
          <input id="sv-order" name="sort_order" type="number" class="input" value="${esc(sv?.sort_order ?? 10)}">
        </div>
        <div class="field col-span-full">
          <label for="sv-img">Service Image</label>
          <div class="image-field-row">
            <img class="image-preview-thumb" data-preview-for="sv-img" src="${esc(toPreviewSrc(sv?.image_url || 'assets/images/new-construction.jpg'))}" alt="Service preview">
            <input id="sv-img" name="image_url" class="input" data-preview-source="true" value="${esc(sv?.image_url || 'assets/images/new-construction.jpg')}">
            <button type="button" class="btn btn-secondary" data-pick-image="sv-img" data-folder="services">Choose / Upload</button>
          </div>
        </div>
        <div class="field col-span-full">
          <label for="sv-short">Short Card Description *</label>
          <textarea id="sv-short" name="short_description" class="textarea" required>${esc(sv?.short_description || '')}</textarea>
        </div>
        <div class="field col-span-full">
          <label for="sv-detail">Detailed Scope Specification (Modal / Enquiry Notes)</label>
          <textarea id="sv-detail" name="detailed_description" class="textarea">${esc(sv?.detailed_description || '')}</textarea>
        </div>
        <div class="field">
          <label class="checkbox-row">
            <input type="checkbox" name="is_featured" ${sv?.is_featured !== false ? 'checked' : ''}>
            <span>Feature on Homepage</span>
          </label>
        </div>
        <div class="field">
          <label class="checkbox-row">
            <input type="checkbox" name="is_published" ${sv?.is_published !== false ? 'checked' : ''}>
            <span>Published Live</span>
          </label>
        </div>
        <div class="dialog-foot col-span-full" style="margin:0 -1.25rem -1.25rem;">
          <button type="button" class="btn btn-secondary" data-close-form-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Save Service' : 'Create Service'}</button>
        </div>
      </form>
    `;
    bindImageFieldControls(body);
    body.querySelector('[data-close-form-modal]').addEventListener('click', closeFormModal);
    body.querySelector('#service-modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        ...Object.fromEntries(fd.entries()),
        sort_order: Number(fd.get('sort_order') || 1),
        is_featured: fd.has('is_featured'),
        is_published: fd.has('is_published'),
      };
      if (isEdit) await api(`/api/admin/services/${sv.id}`, { method: 'PUT', body: payload });
      else await api('/api/admin/services', { method: 'POST', body: payload });
      closeFormModal();
      toast(isEdit ? 'Service updated.' : 'Service created.');
      renderServices();
    });
  }

  /* ==========================================================================
     View 5: Projects & Multi-Image Portfolio Gallery
     ========================================================================== */

  async function renderProjects() {
    const data = await api('/api/admin/projects');
    const projects = data.projects || [];
    const standalone = data.standaloneGallery || [];

    mainEl.innerHTML = `
      <div class="page-toolbar">
        <p class="page-toolbar-desc">Manage project cards, locations, statuses, multiple gallery images per project, and work gallery photos.</p>
        <div class="page-toolbar-actions">
          <button type="button" id="add-gallery-photo-btn" class="btn btn-secondary">+ Add Gallery Photo</button>
          <button type="button" id="add-project-btn" class="btn btn-primary">+ Create Project</button>
        </div>
      </div>

      <section class="panel">
        <div class="panel-header">
          <h2 class="panel-title">Projects Portfolio (${projects.length})</h2>
        </div>
        <div class="table-wrap" tabindex="0">
          <table class="data-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Cover</th>
                <th>Title &amp; Location</th>
                <th>Category &amp; Scope</th>
                <th>Status</th>
                <th>Images</th>
                <th>Publish</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${
                projects.length
                  ? projects
                      .map(
                        (p) => `
                      <tr>
                        <td class="mono">${p.sort_order}</td>
                        <td><img class="table-thumb" src="${esc(toPreviewSrc(p.cover_image_url))}" alt="${esc(p.title)}"></td>
                        <td>
                          <strong>${esc(p.title)}</strong><br>
                          <span class="field-hint">${esc(p.location || 'Location pending')} &middot; ${esc(p.completion_date || 'Date N/A')}</span>
                        </td>
                        <td>
                          <span class="badge badge-neutral">${esc(p.category)}</span>
                          ${p.is_featured ? '<span class="badge badge-copper">Featured</span>' : ''}
                          <div class="field-hint">${esc(p.scope_badge)}</div>
                        </td>
                        <td>${statusBadge(p.status)}</td>
                        <td class="mono">${p.images ? p.images.length : 1} photo(s)</td>
                        <td>${p.is_published ? '<span class="badge badge-success">Published</span>' : '<span class="badge badge-neutral">Draft</span>'}</td>
                        <td>
                          <div class="table-actions">
                            <button type="button" class="btn btn-secondary btn-sm" data-toggle-proj="${p.id}">
                              ${p.is_published ? 'Unpublish' : 'Publish'}
                            </button>
                            <button type="button" class="btn btn-secondary btn-sm" data-edit-proj="${p.id}">Edit</button>
                            <button type="button" class="btn btn-danger btn-sm" data-del-proj="${p.id}">Delete</button>
                          </div>
                        </td>
                      </tr>`
                      )
                      .join('')
                  : '<tr><td colspan="8" class="empty-state">No projects found.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel">
        <div class="panel-header">
          <h2 class="panel-title">Additional Work Gallery Photos (${standalone.length})</h2>
        </div>
        <div class="panel-body">
          ${
            standalone.length
              ? `<div class="media-grid">
                  ${standalone
                    .map(
                      (img) => `
                    <article class="media-card">
                      <div class="media-card-img-wrap">
                        <img class="media-card-img" src="${esc(toPreviewSrc(img.image_url))}" alt="${esc(img.caption)}">
                        <span class="media-card-folder">${esc(img.category_tag)}</span>
                      </div>
                      <div class="media-card-body">
                        <div class="media-card-name" title="${esc(img.caption)}">${esc(img.caption)}</div>
                        <div class="media-card-actions">
                          <button type="button" class="btn btn-danger btn-sm" data-del-gal="${img.id}">Remove</button>
                        </div>
                      </div>
                    </article>`
                    )
                    .join('')}
                </div>`
              : '<div class="empty-state">No standalone site work photos. Add extra construction photos above.</div>'
          }
        </div>
      </section>
    `;

    document.getElementById('add-project-btn').addEventListener('click', () => openProjectModal(null));
    document.getElementById('add-gallery-photo-btn').addEventListener('click', openStandaloneGalleryModal);

    mainEl.querySelectorAll('[data-edit-proj]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-edit-proj'));
        openProjectModal(projects.find((x) => x.id === id));
      });
    });

    mainEl.querySelectorAll('[data-toggle-proj]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.getAttribute('data-toggle-proj'));
        const p = projects.find((x) => x.id === id);
        if (!p) return;
        await api(`/api/admin/projects/${id}`, {
          method: 'PUT',
          body: { ...p, is_published: !p.is_published },
        });
        toast(`Project "${p.title}" ${p.is_published ? 'unpublished' : 'published'}.`);
        renderProjects();
      });
    });

    mainEl.querySelectorAll('[data-del-proj]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.getAttribute('data-del-proj'));
        if (!(await confirmAction('Delete Project', 'Delete this project and its attached gallery images?'))) return;
        await api(`/api/admin/projects/${id}`, { method: 'DELETE' });
        toast('Project deleted.');
        renderProjects();
      });
    });

    mainEl.querySelectorAll('[data-del-gal]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.getAttribute('data-del-gal'));
        if (!(await confirmAction('Remove Gallery Photo', 'Remove this photo from the work gallery?'))) return;
        await api(`/api/admin/project-images/${id}`, { method: 'DELETE' });
        toast('Gallery photo removed.');
        renderProjects();
      });
    });
  }

  function openProjectModal(proj) {
    const isEdit = Boolean(proj);
    const body = openFormModal(isEdit ? `Edit Project: ${proj.title}` : 'Create New Project', true);
    let galleryImgs = (proj?.images || []).map((img) => ({
      image_url: img.image_url,
      caption: img.caption || '',
      category_tag: img.category_tag || proj?.category || 'Projects',
      show_in_gallery: img.show_in_gallery !== false,
    }));

    body.innerHTML = `
      <form id="project-modal-form" class="form-grid">
        <div class="field">
          <label for="pr-title">Project Title *</label>
          <input id="pr-title" name="title" class="input" required value="${esc(proj?.title || '')}">
        </div>
        <div class="field">
          <label for="pr-loc">Location</label>
          <input id="pr-loc" name="location" class="input" value="${esc(proj?.location || '')}" placeholder="e.g. Lucknow, UP">
        </div>
        <div class="field">
          <label for="pr-cat">Category</label>
          <input id="pr-cat" name="category" class="input" list="pr-cat-list" value="${esc(proj?.category || 'Projects')}">
          <datalist id="pr-cat-list">
            <option value="Projects">
            <option value="Civil">
            <option value="Waterproofing">
            <option value="Interiors">
            <option value="MEP">
            <option value="Turnkey">
          </datalist>
        </div>
        <div class="field">
          <label for="pr-scope">Scope Badge</label>
          <input id="pr-scope" name="scope_badge" class="input" value="${esc(proj?.scope_badge || '')}" placeholder="e.g. Interior &amp; Turnkey Fit-Out">
        </div>
        <div class="field">
          <label for="pr-date">Completion Date / Timeline</label>
          <input id="pr-date" name="completion_date" class="input" value="${esc(proj?.completion_date || '')}" placeholder="e.g. Oct 2025">
        </div>
        <div class="field">
          <label for="pr-status">Project Status</label>
          <select id="pr-status" name="status" class="select">
            ${['Completed', 'In Progress', 'Planned']
              .map((st) => `<option value="${st}" ${proj?.status === st ? 'selected' : ''}>${st}</option>`)
              .join('')}
          </select>
        </div>
        <div class="field">
          <label for="pr-order">Display Order</label>
          <input id="pr-order" name="sort_order" type="number" class="input" value="${esc(proj?.sort_order ?? 5)}">
        </div>
        <div class="field" style="justify-content:flex-end;gap:0.25rem;">
          <label class="checkbox-row">
            <input type="checkbox" name="is_featured" ${proj ? (proj.is_featured ? 'checked' : '') : 'checked'}>
            <span>Feature on Homepage Portfolio</span>
          </label>
          <label class="checkbox-row">
            <input type="checkbox" name="is_published" ${proj?.is_published !== false ? 'checked' : ''}>
            <span>Published Live</span>
          </label>
        </div>
        <div class="field col-span-full">
          <label for="pr-cover">Cover Image *</label>
          <div class="image-field-row">
            <img class="image-preview-thumb" data-preview-for="pr-cover" src="${esc(toPreviewSrc(proj?.cover_image_url || 'assets/images/arun-goyel-project.jpg'))}" alt="Cover preview">
            <input id="pr-cover" name="cover_image_url" class="input" data-preview-source="true" required value="${esc(proj?.cover_image_url || 'assets/images/arun-goyel-project.jpg')}">
            <button type="button" class="btn btn-secondary" data-pick-image="pr-cover" data-folder="projects">Choose / Upload</button>
          </div>
        </div>
        <div class="field col-span-full">
          <label for="pr-desc">Project Description</label>
          <textarea id="pr-desc" name="description" class="textarea">${esc(proj?.description || '')}</textarea>
        </div>

        <div class="field col-span-full">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;margin-bottom:0.4rem;">
            <label>Project Gallery Images (Multiple Images Per Project)</label>
            <button type="button" id="pr-add-img-btn" class="btn btn-secondary btn-sm">+ Add Project Image</button>
          </div>
          <div id="pr-gallery-rows" class="gallery-rows"></div>
        </div>

        <div class="dialog-foot col-span-full" style="margin:0 -1.25rem -1.25rem;">
          <button type="button" class="btn btn-secondary" data-close-form-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Save Project' : 'Create Project'}</button>
        </div>
      </form>
    `;

    bindImageFieldControls(body);
    const galleryRowsEl = document.getElementById('pr-gallery-rows');

    function renderProjectImageRows() {
      if (!galleryImgs.length) {
        galleryRowsEl.innerHTML =
          '<div class="field-hint">No extra gallery images yet. If left empty, the Cover Image will be added automatically.</div>';
        return;
      }
      galleryRowsEl.innerHTML = galleryImgs
        .map(
          (img, idx) => `
        <div class="gallery-item-row" data-img-idx="${idx}">
          <img class="table-thumb" src="${esc(toPreviewSrc(img.image_url))}" alt="Gallery item ${idx + 1}">
          <input type="text" class="input img-caption" value="${esc(img.caption)}" placeholder="Image caption">
          <input type="text" class="input img-tag" value="${esc(img.category_tag)}" placeholder="Filter tag">
          <label class="checkbox-row" style="font-size:0.75rem;">
            <input type="checkbox" class="img-in-gal" ${img.show_in_gallery ? 'checked' : ''}>
            <span>In Gallery</span>
          </label>
          <button type="button" class="btn btn-danger btn-sm" data-rem-img="${idx}">&times;</button>
        </div>`
        )
        .join('');

      galleryRowsEl.querySelectorAll('.gallery-item-row').forEach((row) => {
        const idx = Number(row.getAttribute('data-img-idx'));
        row.querySelector('.img-caption').addEventListener('input', (e) => {
          galleryImgs[idx].caption = e.target.value;
        });
        row.querySelector('.img-tag').addEventListener('input', (e) => {
          galleryImgs[idx].category_tag = e.target.value;
        });
        row.querySelector('.img-in-gal').addEventListener('change', (e) => {
          galleryImgs[idx].show_in_gallery = e.target.checked;
        });
      });

      galleryRowsEl.querySelectorAll('[data-rem-img]').forEach((btn) => {
        btn.addEventListener('click', () => {
          galleryImgs.splice(Number(btn.getAttribute('data-rem-img')), 1);
          renderProjectImageRows();
        });
      });
    }

    renderProjectImageRows();

    document.getElementById('pr-add-img-btn').addEventListener('click', () => {
      openMediaPicker({
        folder: 'projects',
        onSelect: (mediaItem) => {
          galleryImgs.push({
            image_url: mediaItem.url_path,
            caption: mediaItem.alt_text || document.getElementById('pr-title').value || mediaItem.original_name,
            category_tag: document.getElementById('pr-cat').value || 'Projects',
            show_in_gallery: true,
          });
          renderProjectImageRows();
        },
      });
    });

    body.querySelector('[data-close-form-modal]').addEventListener('click', closeFormModal);
    body.querySelector('#project-modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        ...Object.fromEntries(fd.entries()),
        sort_order: Number(fd.get('sort_order') || 1),
        is_featured: fd.has('is_featured'),
        is_published: fd.has('is_published'),
        images: galleryImgs,
      };
      if (isEdit) await api(`/api/admin/projects/${proj.id}`, { method: 'PUT', body: payload });
      else await api('/api/admin/projects', { method: 'POST', body: payload });
      closeFormModal();
      toast(isEdit ? 'Project saved.' : 'Project created.');
      renderProjects();
    });
  }

  function openStandaloneGalleryModal() {
    const body = openFormModal('Add Standalone Work Gallery Photo');
    body.innerHTML = `
      <form id="gal-modal-form" class="form-grid">
        <div class="field col-span-full">
          <label for="gal-img-url">Photo *</label>
          <div class="image-field-row">
            <img class="image-preview-thumb" data-preview-for="gal-img-url" hidden alt="Gallery preview">
            <input id="gal-img-url" name="image_url" class="input" data-preview-source="true" required>
            <button type="button" class="btn btn-secondary" data-pick-image="gal-img-url" data-folder="projects">Choose / Upload</button>
          </div>
        </div>
        <div class="field">
          <label for="gal-cap">Caption *</label>
          <input id="gal-cap" name="caption" class="input" required placeholder="e.g. Slab curing and rebar spacing inspection">
        </div>
        <div class="field">
          <label for="gal-tag">Category Filter Tag *</label>
          <select id="gal-tag" name="category_tag" class="select">
            <option value="Civil">Civil</option>
            <option value="Waterproofing">Waterproofing</option>
            <option value="Interiors">Interiors</option>
            <option value="MEP">MEP</option>
            <option value="Projects">Projects</option>
          </select>
        </div>
        <div class="dialog-foot col-span-full" style="margin:0 -1.25rem -1.25rem;">
          <button type="button" class="btn btn-secondary" data-close-form-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Add to Gallery</button>
        </div>
      </form>
    `;
    bindImageFieldControls(body);
    body.querySelector('[data-close-form-modal]').addEventListener('click', closeFormModal);
    body.querySelector('#gal-modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      await api('/api/admin/gallery-images', {
        method: 'POST',
        body: { ...Object.fromEntries(fd.entries()), show_in_gallery: true },
      });
      closeFormModal();
      toast('Gallery image added.');
      renderProjects();
    });
  }

  /* ==========================================================================
     View 6: Testimonials Management
     ========================================================================== */

  async function renderTestimonials() {
    const [testRes, hpRes] = await Promise.all([
      api('/api/admin/testimonials'),
      api('/api/admin/homepage'),
    ]);
    const list = testRes.testimonials || [];
    const testSec = (hpRes.sections || []).find((s) => s.section_key === 'testimonials');

    mainEl.innerHTML = `
      <div class="page-toolbar">
        <p class="page-toolbar-desc">Add verified client reviews. The public Testimonials section displays automatically when section visibility and at least one testimonial are enabled.</p>
        <div class="page-toolbar-actions">
          ${
            testSec && !testSec.is_visible
              ? `<button type="button" id="enable-test-sec-btn" class="btn btn-secondary">Show Section on Homepage</button>`
              : `<span class="badge badge-success">Homepage Section Visible</span>`
          }
          <button type="button" id="add-testimonial-btn" class="btn btn-primary">+ Add Testimonial</button>
        </div>
      </div>

      <div class="table-wrap" tabindex="0">
        <table class="data-table">
          <thead>
            <tr>
              <th>Order</th>
              <th>Photo</th>
              <th>Customer</th>
              <th>Rating</th>
              <th>Review Text</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${
              list.length
                ? list
                    .map(
                      (t) => `
                    <tr>
                      <td class="mono">${t.sort_order}</td>
                      <td>
                        ${
                          t.photo_url
                            ? `<img class="table-thumb" src="${esc(toPreviewSrc(t.photo_url))}" alt="${esc(t.customer_name)}">`
                            : `<span class="badge badge-neutral">${esc(t.customer_name.slice(0, 2).toUpperCase())}</span>`
                        }
                      </td>
                      <td>
                        <strong>${esc(t.customer_name)}</strong><br>
                        <span class="field-hint">${esc(t.designation)}${t.company_or_project ? ` &middot; ${esc(t.company_or_project)}` : ''}</span>
                      </td>
                      <td class="mono">${'★'.repeat(t.rating || 5)}</td>
                      <td><div class="truncate-2">${esc(t.review_text)}</div></td>
                      <td>${t.is_enabled ? '<span class="badge badge-success">Enabled</span>' : '<span class="badge badge-neutral">Disabled</span>'}</td>
                      <td>
                        <div class="table-actions">
                          <button type="button" class="btn btn-secondary btn-sm" data-toggle-test="${t.id}">
                            ${t.is_enabled ? 'Disable' : 'Enable'}
                          </button>
                          <button type="button" class="btn btn-secondary btn-sm" data-edit-test="${t.id}">Edit</button>
                          <button type="button" class="btn btn-danger btn-sm" data-del-test="${t.id}">Delete</button>
                        </div>
                      </td>
                    </tr>`
                    )
                    .join('')
                : '<tr><td colspan="7" class="empty-state">No testimonials added yet. Zero fake reviews are shown publicly until you add verified client feedback here.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('enable-test-sec-btn')?.addEventListener('click', async () => {
      const updatedSections = (hpRes.sections || []).map((s) =>
        s.section_key === 'testimonials' ? { ...s, is_visible: true } : s
      );
      await api('/api/admin/sections', { method: 'PUT', body: { sections: updatedSections } });
      toast('Testimonials section enabled on Homepage.');
      renderTestimonials();
    });

    document.getElementById('add-testimonial-btn').addEventListener('click', () => openTestimonialModal(null));
    mainEl.querySelectorAll('[data-edit-test]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-edit-test'));
        openTestimonialModal(list.find((x) => x.id === id));
      });
    });
    mainEl.querySelectorAll('[data-toggle-test]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.getAttribute('data-toggle-test'));
        const item = list.find((x) => x.id === id);
        if (!item) return;
        await api(`/api/admin/testimonials/${id}`, {
          method: 'PUT',
          body: { ...item, is_enabled: !item.is_enabled },
        });
        toast(`Testimonial ${item.is_enabled ? 'disabled' : 'enabled'}.`);
        renderTestimonials();
      });
    });
    mainEl.querySelectorAll('[data-del-test]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.getAttribute('data-del-test'));
        if (!(await confirmAction('Delete Testimonial', 'Remove this client testimonial?'))) return;
        await api(`/api/admin/testimonials/${id}`, { method: 'DELETE' });
        toast('Testimonial deleted.');
        renderTestimonials();
      });
    });
  }

  function openTestimonialModal(item) {
    const isEdit = Boolean(item);
    const body = openFormModal(isEdit ? 'Edit Testimonial' : 'Add Client Testimonial');
    body.innerHTML = `
      <form id="test-modal-form" class="form-grid">
        <div class="field">
          <label for="ts-name">Customer Name *</label>
          <input id="ts-name" name="customer_name" class="input" required value="${esc(item?.customer_name || '')}">
        </div>
        <div class="field">
          <label for="ts-desig">Designation / Role</label>
          <input id="ts-desig" name="designation" class="input" value="${esc(item?.designation || '')}" placeholder="e.g. Director / Homeowner">
        </div>
        <div class="field">
          <label for="ts-comp">Project / Organization</label>
          <input id="ts-comp" name="company_or_project" class="input" value="${esc(item?.company_or_project || '')}">
        </div>
        <div class="field">
          <label for="ts-rating">Rating (1–5)</label>
          <select id="ts-rating" name="rating" class="select">
            ${[5, 4, 3, 2, 1]
              .map((r) => `<option value="${r}" ${Number(item?.rating || 5) === r ? 'selected' : ''}>${r} Star${r > 1 ? 's' : ''}</option>`)
              .join('')}
          </select>
        </div>
        <div class="field col-span-full">
          <label for="ts-photo">Customer Photo (Optional)</label>
          <div class="image-field-row">
            <img class="image-preview-thumb" data-preview-for="ts-photo" src="${esc(toPreviewSrc(item?.photo_url || ''))}" ${item?.photo_url ? '' : 'hidden'} alt="Customer preview">
            <input id="ts-photo" name="photo_url" class="input" data-preview-source="true" value="${esc(item?.photo_url || '')}">
            <button type="button" class="btn btn-secondary" data-pick-image="ts-photo" data-folder="testimonials">Choose / Upload</button>
          </div>
        </div>
        <div class="field col-span-full">
          <label for="ts-review">Verified Review Text *</label>
          <textarea id="ts-review" name="review_text" class="textarea" required>${esc(item?.review_text || '')}</textarea>
        </div>
        <div class="field">
          <label for="ts-order">Display Order</label>
          <input id="ts-order" name="sort_order" type="number" class="input" value="${esc(item?.sort_order ?? 1)}">
        </div>
        <div class="field" style="justify-content:flex-end;">
          <label class="checkbox-row">
            <input type="checkbox" name="is_enabled" ${item?.is_enabled !== false ? 'checked' : ''}>
            <span>Enabled on Public Site</span>
          </label>
        </div>
        <div class="dialog-foot col-span-full" style="margin:0 -1.25rem -1.25rem;">
          <button type="button" class="btn btn-secondary" data-close-form-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Save Testimonial' : 'Add Testimonial'}</button>
        </div>
      </form>
    `;
    bindImageFieldControls(body);
    body.querySelector('[data-close-form-modal]').addEventListener('click', closeFormModal);
    body.querySelector('#test-modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        ...Object.fromEntries(fd.entries()),
        rating: Number(fd.get('rating') || 5),
        sort_order: Number(fd.get('sort_order') || 1),
        is_enabled: fd.has('is_enabled'),
      };
      if (isEdit) await api(`/api/admin/testimonials/${item.id}`, { method: 'PUT', body: payload });
      else await api('/api/admin/testimonials', { method: 'POST', body: payload });
      closeFormModal();
      toast(isEdit ? 'Testimonial updated.' : 'Testimonial added.');
      renderTestimonials();
    });
  }

  /* ==========================================================================
     View 7: Enquiries CRM & CSV Export
     ========================================================================== */

  async function renderEnquiries() {
    const qObj = state.enquiriesQuery;
    const params = new URLSearchParams({
      q: qObj.q,
      status: qObj.status,
      service: qObj.service,
      dateFrom: qObj.dateFrom,
      dateTo: qObj.dateTo,
      page: String(qObj.page),
      limit: '15',
    });

    const [data, servicesData] = await Promise.all([
      api(`/api/admin/enquiries?${params.toString()}`),
      api('/api/admin/services'),
    ]);

    const serviceNames = Array.from(
      new Set([
        'General enquiry',
        ...(servicesData.services || []).map((s) => s.title),
      ])
    );

    const exportUrl = `/api/admin/enquiries/export.csv?${params.toString()}`;
    const totalPages = Math.max(1, Math.ceil((data.total || 0) / data.limit));

    mainEl.innerHTML = `
      <div class="page-toolbar">
        <p class="page-toolbar-desc">Track website consultation leads, assign team owners, record internal engineering notes, and export CSV.</p>
        <div class="page-toolbar-actions">
          <a href="${esc(exportUrl)}" class="btn btn-dark" download="redbond-enquiries.csv">Export Filtered CSV</a>
        </div>
      </div>

      <form id="enq-filter-form" class="filter-bar">
        <div class="field">
          <label for="enq-q">Search Client / Phone / Message</label>
          <input id="enq-q" type="search" class="input" value="${esc(qObj.q)}" placeholder="Name, phone, email...">
        </div>
        <div class="field">
          <label for="enq-status">Status</label>
          <select id="enq-status" class="select">
            ${['all', 'new', 'contacted', 'in_progress', 'converted', 'rejected']
              .map((st) => `<option value="${st}" ${qObj.status === st ? 'selected' : ''}>${st === 'all' ? 'All statuses' : st.replace(/_/g, ' ')}</option>`)
              .join('')}
          </select>
        </div>
        <div class="field">
          <label for="enq-service">Service Requested</label>
          <select id="enq-service" class="select">
            <option value="all">All services</option>
            ${serviceNames
              .map((sv) => `<option value="${esc(sv)}" ${qObj.service === sv ? 'selected' : ''}>${esc(sv)}</option>`)
              .join('')}
          </select>
        </div>
        <div class="field">
          <label for="enq-from">From Date</label>
          <input id="enq-from" type="date" class="input" value="${esc(qObj.dateFrom)}">
        </div>
        <div class="field">
          <label for="enq-to">To Date</label>
          <input id="enq-to" type="date" class="input" value="${esc(qObj.dateTo)}">
        </div>
        <button type="submit" class="btn btn-primary">Apply</button>
        <button type="button" id="enq-reset-btn" class="btn btn-secondary">Reset</button>
      </form>

      <div class="table-wrap" tabindex="0">
        <table class="data-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Customer &amp; Contact</th>
              <th>Service &amp; Brief</th>
              <th>Status</th>
              <th>Assigned</th>
              <th>Submitted</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${
              data.enquiries.length
                ? data.enquiries
                    .map(
                      (e) => `
                    <tr>
                      <td class="mono">#${e.id}</td>
                      <td>
                        <strong>${esc(e.customer_name)}</strong><br>
                        <a href="tel:${esc(e.phone)}" class="field-hint">${esc(e.phone)}</a>
                        ${e.email ? `<div class="field-hint">${esc(e.email)}</div>` : ''}
                      </td>
                      <td>
                        <strong>${esc(e.service_requested)}</strong>
                        <div class="truncate-2 field-hint">${esc(e.message)}</div>
                      </td>
                      <td>${statusBadge(e.status)}</td>
                      <td>${esc(e.assigned_to_name || 'Unassigned')}</td>
                      <td class="field-hint">${esc(formatDate(e.created_at))}</td>
                      <td>
                        <div class="table-actions">
                          <button type="button" class="btn btn-secondary btn-sm" data-manage-enq="${e.id}">Manage</button>
                          ${
                            state.user.roleSlug === 'super_admin'
                              ? `<button type="button" class="btn btn-danger btn-sm" data-del-enq="${e.id}">Delete</button>`
                              : ''
                          }
                        </div>
                      </td>
                    </tr>`
                    )
                    .join('')
                : '<tr><td colspan="7" class="empty-state">No enquiries match your current filters.</td></tr>'
            }
          </tbody>
        </table>
      </div>

      <div class="pagination">
        <span>Showing page ${data.page} of ${totalPages} (${data.total} total enquiry record(s))</span>
        <div class="pagination-controls">
          <button type="button" class="btn btn-secondary btn-sm" id="enq-prev-btn" ${data.page <= 1 ? 'disabled' : ''}>&larr; Prev</button>
          <button type="button" class="btn btn-secondary btn-sm" id="enq-next-btn" ${data.page >= totalPages ? 'disabled' : ''}>Next &rarr;</button>
        </div>
      </div>
    `;

    document.getElementById('enq-filter-form').addEventListener('submit', (e) => {
      e.preventDefault();
      state.enquiriesQuery = {
        q: document.getElementById('enq-q').value.trim(),
        status: document.getElementById('enq-status').value,
        service: document.getElementById('enq-service').value,
        dateFrom: document.getElementById('enq-from').value,
        dateTo: document.getElementById('enq-to').value,
        page: 1,
      };
      renderEnquiries();
    });

    document.getElementById('enq-reset-btn').addEventListener('click', () => {
      state.enquiriesQuery = { q: '', status: 'all', service: 'all', dateFrom: '', dateTo: '', page: 1 };
      renderEnquiries();
    });

    document.getElementById('enq-prev-btn').addEventListener('click', () => {
      state.enquiriesQuery.page = Math.max(1, state.enquiriesQuery.page - 1);
      renderEnquiries();
    });
    document.getElementById('enq-next-btn').addEventListener('click', () => {
      state.enquiriesQuery.page += 1;
      renderEnquiries();
    });

    mainEl.querySelectorAll('[data-manage-enq]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-manage-enq'));
        const item = data.enquiries.find((x) => x.id === id);
        if (item) openEnquiryModal(item, data.assignees);
      });
    });

    mainEl.querySelectorAll('[data-del-enq]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.getAttribute('data-del-enq'));
        if (!(await confirmAction('Delete Enquiry', `Delete enquiry #${id} permanently?`))) return;
        await api(`/api/admin/enquiries/${id}`, { method: 'DELETE' });
        toast(`Enquiry #${id} deleted.`);
        renderEnquiries();
      });
    });
  }

  function openEnquiryModal(enq, assignees) {
    const body = openFormModal(`Enquiry #${enq.id} — ${enq.customer_name}`);
    body.innerHTML = `
      <div class="alert alert-info">
        <strong>Service:</strong> ${esc(enq.service_requested)}<br>
        <strong>Phone:</strong> <a href="tel:${esc(enq.phone)}">${esc(enq.phone)}</a>
        ${enq.email ? ` &middot; <strong>Email:</strong> <a href="mailto:${esc(enq.email)}">${esc(enq.email)}</a>` : ''}
        <br><strong>Submitted:</strong> ${esc(formatDate(enq.created_at))}
      </div>

      <div style="margin-bottom:1rem;">
        <div class="field-label" style="margin-bottom:0.35rem;">Project Brief / Message</div>
        <div style="padding:0.85rem;background:var(--bg);border:1px solid var(--border);border-radius:var(--radius-sm);white-space:pre-wrap;">${esc(enq.message)}</div>
      </div>

      <form id="enq-update-form" class="form-grid">
        <div class="field">
          <label for="eq-status">Lead Status</label>
          <select id="eq-status" name="status" class="select">
            ${['new', 'contacted', 'in_progress', 'converted', 'rejected']
              .map((s) => `<option value="${s}" ${enq.status === s ? 'selected' : ''}>${s.replace(/_/g, ' ')}</option>`)
              .join('')}
          </select>
        </div>
        <div class="field">
          <label for="eq-assign">Assign Team Owner</label>
          <select id="eq-assign" name="assigned_to_user_id" class="select">
            <option value="">Unassigned</option>
            ${assignees
              .map(
                (u) => `<option value="${u.id}" ${Number(enq.assigned_to_user_id) === u.id ? 'selected' : ''}>${esc(u.name)} (${esc(u.email)})</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="field col-span-full">
          <label for="eq-notes">Internal Engineering Notes</label>
          <textarea id="eq-notes" name="internal_notes" class="textarea" placeholder="Site visit schedule, BOQ notes, follow-up call summary...">${esc(enq.internal_notes || '')}</textarea>
        </div>
        <div class="dialog-foot col-span-full" style="margin:0 -1.25rem -1.25rem;">
          <button type="button" class="btn btn-secondary" data-close-form-modal>Close</button>
          <button type="submit" class="btn btn-primary">Save CRM Update</button>
        </div>
      </form>
    `;
    body.querySelector('[data-close-form-modal]').addEventListener('click', closeFormModal);
    body.querySelector('#enq-update-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      await api(`/api/admin/enquiries/${enq.id}`, {
        method: 'PATCH',
        body: {
          status: fd.get('status'),
          assigned_to_user_id: fd.get('assigned_to_user_id') ? Number(fd.get('assigned_to_user_id')) : null,
          internal_notes: fd.get('internal_notes'),
        },
      });
      closeFormModal();
      toast(`Enquiry #${enq.id} updated.`);
      renderEnquiries();
    });
  }

  /* ==========================================================================
     View 8: Media Library
     ========================================================================== */

  async function renderMedia() {
    const mq = state.mediaQuery;
    const params = new URLSearchParams({
      folder: mq.folder,
      q: mq.q,
      page: String(mq.page),
      limit: '24',
    });

    const data = await api(`/api/admin/media?${params.toString()}`);
    const totalPages = Math.max(1, Math.ceil((data.total || 0) / data.limit));

    mainEl.innerHTML = `
      <form id="media-upload-form" class="upload-dropzone">
        <div>
          <strong>Upload Images &amp; PDF Documents (Multi-File Supported)</strong>
          <div class="field-hint">Images: JPG, PNG, WEBP, SVG (max 5 MB) &middot; Documents: PDF (max 25 MB) &middot; Up to 12 files per batch.</div>
        </div>
        <div class="page-toolbar-actions">
          <select id="ml-upload-folder" name="folder" class="select" style="width:auto;">
            ${MEDIA_FOLDERS.map((f) => `<option value="${f}">${f}</option>`).join('')}
          </select>
          <input id="ml-upload-alt" name="alt_text" class="input" style="width:12rem;" placeholder="Optional title / alt text">
          <input id="ml-upload-files" name="files" type="file" accept=".jpg,.jpeg,.png,.webp,.svg,.ico,.pdf,image/*,application/pdf" multiple required>
          <button type="submit" id="ml-upload-btn" class="btn btn-primary">Upload Files</button>
        </div>
      </form>

      <form id="media-filter-form" class="filter-bar">
        <div class="field">
          <label for="ml-folder">Folder Filter</label>
          <select id="ml-folder" class="select">
            <option value="all" ${mq.folder === 'all' ? 'selected' : ''}>All Folders</option>
            ${MEDIA_FOLDERS.map((f) => {
              const found = (data.folders || []).find((x) => x.folder === f);
              return `<option value="${f}" ${mq.folder === f ? 'selected' : ''}>${f} (${found ? found.cnt : 0})</option>`;
            }).join('')}
          </select>
        </div>
        <div class="field">
          <label for="ml-q">Search Media</label>
          <input id="ml-q" type="search" class="input" value="${esc(mq.q)}" placeholder="Filename or alt text...">
        </div>
        <button type="submit" class="btn btn-secondary">Search</button>
      </form>

      <div class="media-grid">
        ${
          data.media.length
            ? data.media
                .map((m) => {
                  const isPdf = m.mime_type === 'application/pdf' || String(m.url_path || '').toLowerCase().endsWith('.pdf');
                  const thumbMarkup = isPdf
                    ? `<div class="media-card-doc"><span class="media-card-doc-tag">PDF</span><span>Brochure / Document</span></div>`
                    : `<img class="media-card-img" src="${esc(toPreviewSrc(m.url_path))}" alt="${esc(m.alt_text || m.original_name)}" loading="lazy">`;
                  return `
                <article class="media-card">
                  <div class="media-card-img-wrap">
                    ${thumbMarkup}
                    <span class="media-card-folder">${esc(m.folder)}</span>
                  </div>
                  <div class="media-card-body">
                    <div class="media-card-name" title="${esc(m.original_name)}">${esc(m.original_name)}</div>
                    <div class="media-card-meta">${m.width ? `${m.width}×${m.height}px · ` : ''}${formatBytes(m.file_size_bytes)}</div>
                    <div class="field-hint truncate-2">${esc(m.alt_text || 'No description')}</div>
                    <div class="media-card-actions">
                      ${isPdf ? `<a class="btn btn-secondary btn-sm" href="${esc(toPreviewSrc(m.url_path))}" target="_blank" rel="noopener noreferrer">Open</a>` : ''}
                      <button type="button" class="btn btn-secondary btn-sm" data-copy-url="${esc(m.url_path)}">Copy Path</button>
                      <button type="button" class="btn btn-secondary btn-sm" data-edit-media="${m.id}">Edit</button>
                      <button type="button" class="btn btn-danger btn-sm" data-del-media="${m.id}">Delete</button>
                    </div>
                  </div>
                </article>`;
                })
                .join('')
            : '<div class="empty-state col-span-full">No media files match this filter.</div>'
        }
      </div>

      <div class="pagination">
        <span>Page ${data.page} of ${totalPages} (${data.total} asset(s))</span>
        <div class="pagination-controls">
          <button type="button" class="btn btn-secondary btn-sm" id="ml-prev" ${data.page <= 1 ? 'disabled' : ''}>&larr; Prev</button>
          <button type="button" class="btn btn-secondary btn-sm" id="ml-next" ${data.page >= totalPages ? 'disabled' : ''}>Next &rarr;</button>
        </div>
      </div>
    `;

    document.getElementById('media-upload-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const filesEl = document.getElementById('ml-upload-files');
      if (!filesEl.files.length) return;
      const btn = document.getElementById('ml-upload-btn');
      btn.disabled = true;
      btn.textContent = 'Uploading...';
      try {
        const fd = new FormData();
        fd.append('folder', document.getElementById('ml-upload-folder').value);
        fd.append('alt_text', document.getElementById('ml-upload-alt').value.trim());
        for (const f of filesEl.files) fd.append('files[]', f);
        const res = await api('/api/admin/media/upload', { method: 'POST', body: fd });
        toast(`Uploaded ${res.media.length} media file(s).`);
        state.mediaQuery.page = 1;
        renderMedia();
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Upload Files';
      }
    });

    document.getElementById('media-filter-form').addEventListener('submit', (e) => {
      e.preventDefault();
      state.mediaQuery.folder = document.getElementById('ml-folder').value;
      state.mediaQuery.q = document.getElementById('ml-q').value.trim();
      state.mediaQuery.page = 1;
      renderMedia();
    });
    document.getElementById('ml-folder').addEventListener('change', (e) => {
      state.mediaQuery.folder = e.target.value;
      state.mediaQuery.page = 1;
      renderMedia();
    });

    document.getElementById('ml-prev').addEventListener('click', () => {
      state.mediaQuery.page = Math.max(1, state.mediaQuery.page - 1);
      renderMedia();
    });
    document.getElementById('ml-next').addEventListener('click', () => {
      state.mediaQuery.page += 1;
      renderMedia();
    });

    mainEl.querySelectorAll('[data-copy-url]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const path = btn.getAttribute('data-copy-url');
        await navigator.clipboard?.writeText(path).catch(() => {});
        toast(`Copied: ${path}`);
      });
    });

    mainEl.querySelectorAll('[data-edit-media]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-edit-media'));
        const item = data.media.find((x) => x.id === id);
        if (!item) return;
        const body = openFormModal('Edit Media Metadata', false);
        body.innerHTML = `
          <form id="media-edit-form" class="auth-form">
            <div class="field">
              <label for="me-folder">Folder</label>
              <select id="me-folder" name="folder" class="select">
                ${MEDIA_FOLDERS.map((f) => `<option value="${f}" ${item.folder === f ? 'selected' : ''}>${f}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="me-alt">Alt Text</label>
              <input id="me-alt" name="alt_text" class="input" value="${esc(item.alt_text)}">
            </div>
            <div class="dialog-foot" style="margin:0 -1.25rem -1.25rem;">
              <button type="button" class="btn btn-secondary" data-close-form-modal>Cancel</button>
              <button type="submit" class="btn btn-primary">Save</button>
            </div>
          </form>
        `;
        body.querySelector('[data-close-form-modal]').addEventListener('click', closeFormModal);
        body.querySelector('#media-edit-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          await api(`/api/admin/media/${id}`, {
            method: 'PATCH',
            body: Object.fromEntries(fd.entries()),
          });
          closeFormModal();
          toast('Media updated.');
          renderMedia();
        });
      });
    });

    mainEl.querySelectorAll('[data-del-media]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.getAttribute('data-del-media'));
        const item = data.media.find((x) => x.id === id);
        if (!(await confirmAction('Delete Media Asset', `Delete "${item?.original_name || id}" from Media Library?`))) return;
        await api(`/api/admin/media/${id}`, { method: 'DELETE' });
        toast('Media file deleted.');
        renderMedia();
      });
    });
  }

  /* ==========================================================================
     View 9: Navigation Management
     ========================================================================== */

  async function renderNavigation() {
    const data = await api('/api/admin/navigation');
    const items = data.items || [];
    const headerItems = items.filter((i) => i.location === 'header');
    const footerItems = items.filter((i) => i.location === 'footer');

    function renderNavTable(title, list, loc) {
      return `
        <section class="panel">
          <div class="panel-header">
            <h2 class="panel-title">${title} (${list.length})</h2>
            <button type="button" class="btn btn-primary btn-sm" data-add-nav="${loc}">+ Add ${loc === 'header' ? 'Header' : 'Footer'} Link</button>
          </div>
          <div class="table-wrap" tabindex="0">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Label</th>
                  <th>Target URL</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${
                  list.length
                    ? list
                        .map(
                          (item) => `
                        <tr>
                          <td class="mono">${item.sort_order}</td>
                          <td><strong>${esc(item.label)}</strong></td>
                          <td class="mono">${esc(item.url)} ${item.open_in_new_tab ? '<span class="badge badge-neutral">New tab</span>' : ''}</td>
                          <td>${item.is_enabled ? '<span class="badge badge-success">Enabled</span>' : '<span class="badge badge-neutral">Disabled</span>'}</td>
                          <td>
                            <div class="table-actions">
                              <button type="button" class="btn btn-secondary btn-sm" data-toggle-nav="${item.id}">
                                ${item.is_enabled ? 'Disable' : 'Enable'}
                              </button>
                              <button type="button" class="btn btn-secondary btn-sm" data-edit-nav="${item.id}">Edit</button>
                              <button type="button" class="btn btn-danger btn-sm" data-del-nav="${item.id}">Delete</button>
                            </div>
                          </td>
                        </tr>`
                        )
                        .join('')
                    : '<tr><td colspan="5" class="empty-state">No navigation links configured.</td></tr>'
                }
              </tbody>
            </table>
          </div>
        </section>
      `;
    }

    mainEl.innerHTML = `
      <div class="page-toolbar">
        <p class="page-toolbar-desc">Add, rename, reorder, enable, or disable navigation links for the site header &amp; footer.</p>
      </div>
      ${renderNavTable('Header &amp; Mobile Drawer Navigation', headerItems, 'header')}
      ${renderNavTable('Footer Quick Navigation', footerItems, 'footer')}
    `;

    mainEl.querySelectorAll('[data-add-nav]').forEach((btn) => {
      btn.addEventListener('click', () => openNavModal(null, btn.getAttribute('data-add-nav')));
    });
    mainEl.querySelectorAll('[data-edit-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-edit-nav'));
        openNavModal(items.find((x) => x.id === id));
      });
    });
    mainEl.querySelectorAll('[data-toggle-nav]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.getAttribute('data-toggle-nav'));
        const item = items.find((x) => x.id === id);
        if (!item) return;
        await api(`/api/admin/navigation/${id}`, {
          method: 'PUT',
          body: { ...item, is_enabled: !item.is_enabled },
        });
        toast(`Navigation link "${item.label}" ${item.is_enabled ? 'disabled' : 'enabled'}.`);
        renderNavigation();
      });
    });
    mainEl.querySelectorAll('[data-del-nav]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.getAttribute('data-del-nav'));
        if (!(await confirmAction('Delete Navigation Link', 'Remove this menu link?'))) return;
        await api(`/api/admin/navigation/${id}`, { method: 'DELETE' });
        toast('Navigation link deleted.');
        renderNavigation();
      });
    });
  }

  function openNavModal(item, defaultLoc = 'header') {
    const isEdit = Boolean(item);
    const body = openFormModal(isEdit ? 'Edit Navigation Link' : 'Add Navigation Link');
    body.innerHTML = `
      <form id="nav-modal-form" class="form-grid">
        <div class="field">
          <label for="nv-loc">Menu Location</label>
          <select id="nv-loc" name="location" class="select">
            <option value="header" ${(item?.location || defaultLoc) === 'header' ? 'selected' : ''}>Header Navigation</option>
            <option value="footer" ${(item?.location || defaultLoc) === 'footer' ? 'selected' : ''}>Footer Navigation</option>
          </select>
        </div>
        <div class="field">
          <label for="nv-order">Sort Order</label>
          <input id="nv-order" name="sort_order" type="number" class="input" value="${esc(item?.sort_order ?? 10)}">
        </div>
        <div class="field">
          <label for="nv-label">Menu Label *</label>
          <input id="nv-label" name="label" class="input" required value="${esc(item?.label || '')}">
        </div>
        <div class="field">
          <label for="nv-url">Target URL / Anchor *</label>
          <input id="nv-url" name="url" class="input" required value="${esc(item?.url || '#contact')}" placeholder="e.g. #services or https://...">
        </div>
        <div class="field">
          <label class="checkbox-row">
            <input type="checkbox" name="is_enabled" ${item?.is_enabled !== false ? 'checked' : ''}>
            <span>Enabled on Public Site</span>
          </label>
        </div>
        <div class="field">
          <label class="checkbox-row">
            <input type="checkbox" name="open_in_new_tab" ${item?.open_in_new_tab ? 'checked' : ''}>
            <span>Open in New Tab</span>
          </label>
        </div>
        <div class="dialog-foot col-span-full" style="margin:0 -1.25rem -1.25rem;">
          <button type="button" class="btn btn-secondary" data-close-form-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Save Link' : 'Add Link'}</button>
        </div>
      </form>
    `;
    body.querySelector('[data-close-form-modal]').addEventListener('click', closeFormModal);
    body.querySelector('#nav-modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        ...Object.fromEntries(fd.entries()),
        sort_order: Number(fd.get('sort_order') || 1),
        is_enabled: fd.has('is_enabled'),
        open_in_new_tab: fd.has('open_in_new_tab'),
      };
      if (isEdit) await api(`/api/admin/navigation/${item.id}`, { method: 'PUT', body: payload });
      else await api('/api/admin/navigation', { method: 'POST', body: payload });
      closeFormModal();
      toast(isEdit ? 'Navigation updated.' : 'Navigation link added.');
      renderNavigation();
    });
  }

  /* ==========================================================================
     View 10: Website Global Settings & Contact Info (Super Admin writes)
     ========================================================================== */

  async function renderSettings() {
    const data = await api('/api/admin/settings');
    const st = data.settings || {};
    const social = st.social_links || {};
    const theme = st.theme_colors || {};
    const canSave = state.user.roleSlug === 'super_admin';

    mainEl.innerHTML = `
      ${
        !canSave
          ? `<div class="alert alert-info">You are signed in with the <strong>${esc(state.user.roleName)}</strong> role. Global Settings &amp; Branding can only be modified by a Super Admin.</div>`
          : ''
      }

      <form id="settings-form">
        <div class="page-toolbar">
          <p class="page-toolbar-desc">Update branding, SEO metadata, contact numbers, Google Maps location, WhatsApp button, footer text, and theme colors.</p>
          <div class="page-toolbar-actions">
            <button type="button" id="reset-theme-btn" class="btn btn-secondary" ${canSave ? '' : 'disabled'}>Reset Theme Palette</button>
            <button type="submit" class="btn btn-primary" ${canSave ? '' : 'disabled'}>Save All Website Settings</button>
          </div>
        </div>

        <section class="panel">
          <div class="panel-header"><h2 class="panel-title">Contact Information &amp; Location</h2></div>
          <div class="panel-body form-grid">
            <div class="field">
              <label for="st-phone">Company Phone Number</label>
              <input id="st-phone" name="phone" class="input" value="${esc(st.phone)}">
            </div>
            <div class="field">
              <label for="st-wa">WhatsApp Number (Digits with country code, e.g. 918174808074)</label>
              <input id="st-wa" name="whatsapp_number" class="input" value="${esc(st.whatsapp_number)}">
            </div>
            <div class="field">
              <label for="st-email">Official Email Address</label>
              <input id="st-email" name="email" type="email" class="input" value="${esc(st.email)}">
            </div>
            <div class="field">
              <label for="st-hours">Business Hours</label>
              <input id="st-hours" name="business_hours" class="input" value="${esc(st.business_hours)}">
            </div>
            <div class="field col-span-full">
              <label for="st-addr">Office Address</label>
              <input id="st-addr" name="office_address" class="input" value="${esc(st.office_address)}">
            </div>
            <div class="field">
              <label for="st-city">City / Utility Bar Tag</label>
              <input id="st-city" name="city_label" class="input" value="${esc(st.city_label)}">
            </div>
            <div class="field" style="justify-content:flex-end;">
              <label class="checkbox-row">
                <input type="checkbox" name="whatsapp_enabled" ${st.whatsapp_enabled !== false ? 'checked' : ''}>
                <span>Enable Floating WhatsApp Button</span>
              </label>
            </div>
            <div class="field">
              <label for="st-map-link">Google Maps Direction Link URL</label>
              <input id="st-map-link" name="google_maps_link_url" class="input" value="${esc(st.google_maps_link_url)}">
            </div>
            <div class="field">
              <label for="st-map-embed">Google Maps Embed Iframe URL</label>
              <input id="st-map-embed" name="google_maps_embed_url" class="input" value="${esc(st.google_maps_embed_url)}">
            </div>
          </div>
        </section>

        <section class="panel">
          <div class="panel-header"><h2 class="panel-title">Brand Identity, Logo Studio, Header &amp; Footer</h2></div>
          <div class="panel-body form-grid">
            <div class="logo-studio col-span-full">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:0.75rem;flex-wrap:wrap;">
                <div>
                  <strong>Live Header Brand Preview &amp; Easy Logo Upload</strong>
                  <div class="field-hint">Upload PNG, SVG, JPG, or WEBP directly — automatically saved &amp; synced live to header, footer, and admin portal.</div>
                </div>
                <span id="logo-save-state" class="badge badge-neutral">${st.logo_image_url ? 'Custom Logo Active' : 'Using Monogram'}</span>
              </div>

              <div class="logo-preview-stage" aria-label="Live header logo preview">
                <div class="logo-preview-lockup">
                  <img
                    id="brand-live-img"
                    class="logo-preview-img ${theme.logoBgMode === 'light-pill' ? 'has-light-pill' : ''} ${theme.logoShape === 'circle' ? 'is-circle' : ''}"
                    src="${esc(toPreviewSrc(st.logo_image_url))}"
                    alt="Header logo preview"
                    ${st.logo_image_url ? '' : 'hidden'}
                  >
                  <span id="brand-live-mark" class="logo-preview-mark" ${st.logo_image_url ? 'hidden' : ''}>${esc(st.logo_text || 'R')}</span>
                  <div id="brand-live-text" ${(theme.logoHideText && st.logo_image_url) ? 'hidden' : ''}>
                    <div id="brand-live-name" style="font-weight:700;letter-spacing:0.12em;">${esc(st.company_name || 'REDBOND')}</div>
                    <div style="font-size:0.65rem;letter-spacing:0.15em;text-transform:uppercase;opacity:0.7;">Engineers &amp; Construction</div>
                  </div>
                </div>
                <span style="font-size:0.72rem;color:rgba(244,242,236,0.6);">Dark Obsidian Header Preview</span>
              </div>

              <div class="field">
                <label for="st-logo-img">Company Logo URL / Uploaded File</label>
                <div class="image-field-row">
                  <input id="st-logo-img" name="logo_image_url" class="input" data-preview-source="true" value="${esc(st.logo_image_url)}" placeholder="Upload or pick a logo (leave empty for monogram)">
                  <input id="quick-logo-file" type="file" accept=".png,.jpg,.jpeg,.webp,.svg,image/*" hidden>
                  <button type="button" id="quick-logo-upload-btn" class="btn btn-primary" ${canSave ? '' : 'disabled'}>Upload Logo</button>
                  <button type="button" id="quick-logo-library-btn" class="btn btn-secondary" ${canSave ? '' : 'disabled'}>Library</button>
                  <button type="button" id="quick-logo-clear-btn" class="btn btn-danger" ${canSave && st.logo_image_url ? '' : 'disabled'}>Remove Logo</button>
                </div>
                <label class="checkbox-row" style="margin-top:0.35rem;">
                  <input type="checkbox" id="sync-logo-on-upload" checked>
                  <span>Also use uploaded logo automatically as Browser Tab / Search Bar Icon (Favicon)</span>
                </label>
              </div>

              <div class="form-grid-3" style="margin-top:0.25rem;">
                <div class="field">
                  <label for="st-logo-shape">Logo Frame Shape</label>
                  <select id="st-logo-shape" name="logo_shape" class="select">
                    <option value="rounded" ${theme.logoShape !== 'circle' && theme.logoShape !== 'square' ? 'selected' : ''}>Soft Rounded</option>
                    <option value="circle" ${theme.logoShape === 'circle' ? 'selected' : ''}>Circular Emblem (trims square corners)</option>
                    <option value="square" ${theme.logoShape === 'square' ? 'selected' : ''}>Sharp Square / Wide</option>
                  </select>
                </div>
                <div class="field">
                  <label for="st-logo-bg-mode">Logo Contrast Backing</label>
                  <select id="st-logo-bg-mode" name="logo_bg_mode" class="select">
                    <option value="none" ${theme.logoBgMode !== 'light-pill' ? 'selected' : ''}>Transparent / Native</option>
                    <option value="light-pill" ${theme.logoBgMode === 'light-pill' ? 'selected' : ''}>Light Badge (for dark-ink logos)</option>
                  </select>
                </div>
                <div class="field" style="justify-content:flex-end;">
                  <label class="checkbox-row">
                    <input type="checkbox" id="st-logo-hide-text" name="logo_hide_text" ${theme.logoHideText ? 'checked' : ''}>
                    <span>Hide adjacent name text</span>
                  </label>
                </div>
              </div>
            </div>

            <div class="field">
              <label for="st-cname">Brand Short Name</label>
              <input id="st-cname" name="company_name" class="input" value="${esc(st.company_name)}">
            </div>
            <div class="field">
              <label for="st-lname">Legal Company Name</label>
              <input id="st-lname" name="legal_name" class="input" value="${esc(st.legal_name)}">
            </div>
            <div class="field">
              <label for="st-ltext">Monogram Fallback Letter(s)</label>
              <input id="st-ltext" name="logo_text" class="input" value="${esc(st.logo_text)}">
            </div>
            <div class="field">
              <label for="st-tag">Brand Tagline</label>
              <input id="st-tag" name="tagline" class="input" value="${esc(st.tagline)}">
            </div>
            <div class="field col-span-full">
              <label for="st-fav">Browser Tab / Search Bar Icon (Favicon — PNG, SVG, ICO)</label>
              <div class="image-field-row">
                <img class="image-preview-thumb is-contain" data-preview-for="st-fav" src="${esc(toPreviewSrc(st.favicon_url))}" ${st.favicon_url ? '' : 'hidden'} alt="Favicon preview">
                <input id="st-fav" name="favicon_url" class="input" data-preview-source="true" value="${esc(st.favicon_url)}">
                <button type="button" class="btn btn-secondary" data-pick-image="st-fav" data-folder="branding" ${canSave ? '' : 'disabled'}>Library</button>
                <button type="button" id="sync-logo-to-favicon-btn" class="btn btn-dark" ${canSave && st.logo_image_url ? '' : 'disabled'}>Use Active Logo</button>
              </div>
              <span class="field-hint">Replaces the icon shown beside your URL in Chrome/Safari search bar and browser tabs.</span>
            </div>
            <div class="field">
              <label for="st-hcta-txt">Header CTA Text</label>
              <input id="st-hcta-txt" name="header_cta_text" class="input" value="${esc(st.header_cta_text)}">
            </div>
            <div class="field">
              <label for="st-hcta-url">Header CTA Link</label>
              <input id="st-hcta-url" name="header_cta_url" class="input" value="${esc(st.header_cta_url)}">
            </div>
            <div id="profile-pdf-studio" class="logo-studio col-span-full">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:0.75rem;flex-wrap:wrap;">
                <div>
                  <strong>Company Profile PDF Brochure Upload &amp; Live Sync</strong>
                  <div class="field-hint">Upload your Company Profile PDF (up to 25 MB) — immediately updates the Header, Hero Spec Card, Mobile Drawer, and Footer download buttons.</div>
                </div>
                <span id="pdf-save-state" class="badge ${(st.company_profile_pdf_url || '') !== DEFAULT_PROFILE_PDF_URL ? 'badge-success' : 'badge-neutral'}">
                  ${(st.company_profile_pdf_url || '') !== DEFAULT_PROFILE_PDF_URL ? 'Custom PDF Active' : 'Default Brochure Active'}
                </span>
              </div>

              <div class="pdf-stage">
                <div class="pdf-doc-pill">
                  <span class="pdf-doc-badge">PDF</span>
                  <div>
                    <div id="pdf-live-name" style="font-weight:700;">${esc((st.company_profile_pdf_url || DEFAULT_PROFILE_PDF_URL).split('/').pop())}</div>
                    <div id="pdf-live-path" class="field-hint" style="color:rgba(244,242,236,0.7);">${esc(st.company_profile_pdf_url || DEFAULT_PROFILE_PDF_URL)}</div>
                  </div>
                </div>
                <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
                  <a id="pdf-open-link" href="${esc(toPreviewSrc(st.company_profile_pdf_url || DEFAULT_PROFILE_PDF_URL))}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Open / Preview PDF</a>
                </div>
              </div>

              <div class="field">
                <label for="st-pdf">Active Company Profile PDF Path / URL</label>
                <div class="image-field-row">
                  <input id="st-pdf" name="company_profile_pdf_url" class="input" value="${esc(st.company_profile_pdf_url || DEFAULT_PROFILE_PDF_URL)}">
                  <input id="quick-pdf-file" type="file" accept=".pdf,application/pdf" hidden>
                  <button type="button" id="quick-pdf-upload-btn" class="btn btn-primary" ${canSave ? '' : 'disabled'}>Upload Profile PDF</button>
                  <button type="button" id="quick-pdf-library-btn" class="btn btn-secondary" ${canSave ? '' : 'disabled'}>Library</button>
                  <button type="button" id="quick-pdf-reset-btn" class="btn btn-secondary" ${canSave ? '' : 'disabled'}>Use Default PDF</button>
                </div>
              </div>
            </div>
            <div class="field col-span-full">
              <label for="st-ftag">Footer Company Summary</label>
              <textarea id="st-ftag" name="footer_tagline" class="textarea">${esc(st.footer_tagline)}</textarea>
            </div>
            <div class="field col-span-full">
              <label for="st-copy">Footer Copyright Text</label>
              <input id="st-copy" name="copyright_text" class="input" value="${esc(st.copyright_text)}">
            </div>
          </div>
        </section>

        <section class="panel">
          <div class="panel-header"><h2 class="panel-title">SEO, Google Search Snippet, Social Links &amp; Theme Palette</h2></div>
          <div class="panel-body form-grid">
            <div class="seo-serp-preview col-span-full" aria-label="Live Google Search Result Preview">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.25rem;">
                <span class="badge badge-info">Live Google Search Preview</span>
                <span id="seo-length-hint" class="field-hint mono">Title ${(st.website_title || '').length} chars &middot; Desc ${(st.meta_description || '').length} chars</span>
              </div>
              <div id="seo-serp-url" class="seo-serp-url">${esc(window.location.origin)}/</div>
              <div id="seo-serp-title" class="seo-serp-title">${esc(st.website_title || 'REDBOND Engineers & Construction')}</div>
              <div id="seo-serp-desc" class="seo-serp-desc">${esc(st.meta_description || '')}</div>
              <div class="seo-tools-bar">
                <span class="field-hint">SSR Schema (LocalBusiness + Services + FAQs) &amp; dynamic XML Sitemap active.</span>
                <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
                  <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Open sitemap.xml</a>
                  <a href="/robots.txt" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Open robots.txt</a>
                  <button type="button" id="copy-sitemap-btn" class="btn btn-dark btn-sm">Copy Sitemap URL</button>
                </div>
              </div>
            </div>

            <div class="field col-span-full">
              <label for="st-wtitle">Website Title (&lt;title&gt; — recommended 50–65 chars with Lucknow / Construction keywords)</label>
              <input id="st-wtitle" name="website_title" class="input" value="${esc(st.website_title)}">
            </div>
            <div class="field col-span-full">
              <label for="st-mdesc">Meta Description (recommended 140–160 chars summarizing services &amp; areas)</label>
              <textarea id="st-mdesc" name="meta_description" class="textarea">${esc(st.meta_description)}</textarea>
            </div>
            <div class="field col-span-full">
              <label for="st-kw">SEO Keywords (cities, localities, construction &amp; engineering services)</label>
              <input id="st-kw" name="seo_keywords" class="input" value="${esc(st.seo_keywords)}">
            </div>
            <div class="field">
              <label for="st-li">LinkedIn URL</label>
              <input id="st-li" name="linkedin" class="input" value="${esc(social.linkedin || '')}" placeholder="https://linkedin.com/company/...">
            </div>
            <div class="field">
              <label for="st-ig">Instagram URL</label>
              <input id="st-ig" name="instagram" class="input" value="${esc(social.instagram || '')}" placeholder="https://instagram.com/...">
            </div>
            <div class="field">
              <label for="st-fb">Facebook URL</label>
              <input id="st-fb" name="facebook" class="input" value="${esc(social.facebook || '')}" placeholder="https://facebook.com/...">
            </div>
            <div></div>
            <div class="field">
              <label for="st-col-primary">Primary Brand Accent (Copper)</label>
              <div class="input-color-row">
                <input id="st-col-primary" name="theme_primary" type="color" class="input-color" value="${esc(theme.primary || '#e05319')}">
                <span class="mono">${esc(theme.primary || '#e05319')}</span>
              </div>
            </div>
            <div class="field">
              <label for="st-col-dark">Structural Steel Dark</label>
              <div class="input-color-row">
                <input id="st-col-dark" name="theme_steel_dark" type="color" class="input-color" value="${esc(theme.steelDark || '#12161b')}">
                <span class="mono">${esc(theme.steelDark || '#12161b')}</span>
              </div>
            </div>
            <div class="field">
              <label for="st-col-bg">Limestone Light Surface</label>
              <div class="input-color-row">
                <input id="st-col-bg" name="theme_limestone_bg" type="color" class="input-color" value="${esc(theme.limestoneBg || '#f6f4ef')}">
                <span class="mono">${esc(theme.limestoneBg || '#f6f4ef')}</span>
              </div>
            </div>
          </div>
        </section>
      </form>
    `;

    bindImageFieldControls(mainEl);

    const logoInput = document.getElementById('st-logo-img');
    const logoImgPreview = document.getElementById('brand-live-img');
    const logoMarkPreview = document.getElementById('brand-live-mark');
    const logoTextPreview = document.getElementById('brand-live-text');
    const logoNamePreview = document.getElementById('brand-live-name');
    const logoSaveBadge = document.getElementById('logo-save-state');
    const logoClearBtn = document.getElementById('quick-logo-clear-btn');
    const logoBgSel = document.getElementById('st-logo-bg-mode');
    const logoShapeSel = document.getElementById('st-logo-shape');
    const logoHideChk = document.getElementById('st-logo-hide-text');

    const favInput = document.getElementById('st-fav');
    const favSyncBtn = document.getElementById('sync-logo-to-favicon-btn');

    function updateLogoLivePreview() {
      const url = logoInput.value.trim();
      const shortName = document.getElementById('st-cname').value.trim() || 'REDBOND';
      const mono = document.getElementById('st-ltext').value.trim() || 'R';
      const pill = logoBgSel.value === 'light-pill';
      const isCircle = logoShapeSel.value === 'circle';
      const hideTxt = logoHideChk.checked && Boolean(url);

      if (logoNamePreview) logoNamePreview.textContent = shortName;
      if (logoMarkPreview) logoMarkPreview.textContent = mono;

      if (url) {
        logoImgPreview.src = toPreviewSrc(url);
        logoImgPreview.classList.toggle('has-light-pill', pill);
        logoImgPreview.classList.toggle('is-circle', isCircle);
        logoImgPreview.hidden = false;
        logoMarkPreview.hidden = true;
        logoSaveBadge.textContent = 'Custom Logo Active';
        if (canSave) logoClearBtn.disabled = false;
        if (canSave && favSyncBtn) favSyncBtn.disabled = false;
      } else {
        logoImgPreview.hidden = true;
        logoMarkPreview.hidden = false;
        logoSaveBadge.textContent = 'Using Monogram';
        logoClearBtn.disabled = true;
        if (favSyncBtn) favSyncBtn.disabled = true;
      }
      logoTextPreview.hidden = hideTxt;
    }

    async function saveAllSettingsFromForm(customToastMsg) {
      if (!canSave) return;
      const form = document.getElementById('settings-form');
      const fd = new FormData(form);
      const payload = {
        ...Object.fromEntries(fd.entries()),
        whatsapp_enabled: fd.has('whatsapp_enabled'),
        logo_hide_text: fd.has('logo_hide_text'),
      };
      const saved = await api('/api/admin/settings', { method: 'PUT', body: payload });
      syncAdminBrandFromSettings(saved.settings);
      toast(customToastMsg || 'Website settings saved and synced live.');
    }

    ['input', 'change'].forEach((evt) => {
      logoInput.addEventListener(evt, updateLogoLivePreview);
      document.getElementById('st-cname').addEventListener(evt, updateLogoLivePreview);
      document.getElementById('st-ltext').addEventListener(evt, updateLogoLivePreview);
      logoBgSel.addEventListener(evt, updateLogoLivePreview);
      logoShapeSel.addEventListener(evt, updateLogoLivePreview);
      logoHideChk.addEventListener(evt, updateLogoLivePreview);
    });

    const quickLogoFile = document.getElementById('quick-logo-file');
    const quickLogoUploadBtn = document.getElementById('quick-logo-upload-btn');
    quickLogoUploadBtn?.addEventListener('click', () => quickLogoFile.click());

    quickLogoFile?.addEventListener('change', async () => {
      const file = quickLogoFile.files?.[0];
      if (!file || !canSave) return;
      quickLogoUploadBtn.disabled = true;
      quickLogoUploadBtn.textContent = 'Uploading...';
      try {
        const fd = new FormData();
        fd.append('folder', 'branding');
        fd.append('alt_text', `${document.getElementById('st-cname').value || 'Company'} Logo`);
        fd.append('files[]', file);
        const res = await api('/api/admin/media/upload', { method: 'POST', body: fd });
        const item = res.media?.[0];
        if (item) {
          logoInput.value = item.url_path;
          if (document.getElementById('sync-logo-on-upload')?.checked && favInput) {
            favInput.value = item.url_path;
            favInput.dispatchEvent(new Event('input', { bubbles: true }));
          }
          updateLogoLivePreview();
          await saveAllSettingsFromForm('Logo uploaded and published live on website & browser icon!');
        }
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        quickLogoUploadBtn.disabled = !canSave;
        quickLogoUploadBtn.textContent = 'Upload Logo';
        quickLogoFile.value = '';
      }
    });

    favSyncBtn?.addEventListener('click', async () => {
      const url = logoInput.value.trim();
      if (!url || !canSave || !favInput) return;
      favInput.value = url;
      favInput.dispatchEvent(new Event('input', { bubbles: true }));
      await saveAllSettingsFromForm('Browser tab icon synced to active company logo!');
    });

    document.getElementById('quick-logo-library-btn')?.addEventListener('click', () => {
      openMediaPicker({
        folder: 'branding',
        onSelect: async (mediaItem) => {
          logoInput.value = mediaItem.url_path;
          if (document.getElementById('sync-logo-on-upload')?.checked && favInput) {
            favInput.value = mediaItem.url_path;
            favInput.dispatchEvent(new Event('input', { bubbles: true }));
          }
          updateLogoLivePreview();
          if (canSave) await saveAllSettingsFromForm('Selected logo published live on website!');
        },
      });
    });

    logoClearBtn?.addEventListener('click', async () => {
      if (!canSave) return;
      logoInput.value = '';
      updateLogoLivePreview();
      await saveAllSettingsFromForm('Custom logo removed — reverted to monogram badge.');
    });

    const pdfInput = document.getElementById('st-pdf');
    const pdfLiveName = document.getElementById('pdf-live-name');
    const pdfLivePath = document.getElementById('pdf-live-path');
    const pdfSaveState = document.getElementById('pdf-save-state');
    const pdfOpenLink = document.getElementById('pdf-open-link');
    const quickPdfFile = document.getElementById('quick-pdf-file');
    const quickPdfUploadBtn = document.getElementById('quick-pdf-upload-btn');

    function updatePdfLivePreview() {
      if (!pdfInput) return;
      const val = pdfInput.value.trim() || DEFAULT_PROFILE_PDF_URL;
      const cleanName = val.split('?')[0].split('/').pop() || 'redbond-company-profile.pdf';
      const isCustom = val !== DEFAULT_PROFILE_PDF_URL;
      if (pdfLiveName) pdfLiveName.textContent = cleanName;
      if (pdfLivePath) pdfLivePath.textContent = val;
      if (pdfOpenLink) pdfOpenLink.href = toPreviewSrc(val);
      if (pdfSaveState) {
        pdfSaveState.textContent = isCustom ? 'Custom PDF Active' : 'Default Brochure Active';
        pdfSaveState.className = `badge ${isCustom ? 'badge-success' : 'badge-neutral'}`;
      }
    }

    pdfInput?.addEventListener('input', updatePdfLivePreview);
    quickPdfUploadBtn?.addEventListener('click', () => quickPdfFile?.click());
    quickPdfFile?.addEventListener('change', async () => {
      const file = quickPdfFile.files?.[0];
      if (!file || !canSave) return;
      quickPdfUploadBtn.disabled = true;
      quickPdfUploadBtn.textContent = 'Uploading PDF...';
      try {
        const fd = new FormData();
        fd.append('folder', 'documents');
        fd.append('alt_text', `${document.getElementById('st-cname')?.value || 'REDBOND'} Company Profile PDF`);
        fd.append('files[]', file);
        const res = await api('/api/admin/media/upload', { method: 'POST', body: fd });
        const item = res.media?.[0];
        if (item && pdfInput) {
          pdfInput.value = item.url_path;
          updatePdfLivePreview();
          await saveAllSettingsFromForm('Company Profile PDF uploaded and published live on website!');
        }
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        quickPdfUploadBtn.disabled = !canSave;
        quickPdfUploadBtn.textContent = 'Upload Profile PDF';
        quickPdfFile.value = '';
      }
    });

    document.getElementById('quick-pdf-library-btn')?.addEventListener('click', () => {
      openMediaPicker({
        folder: 'documents',
        mediaKind: 'pdf',
        onSelect: async (mediaItem) => {
          if (!pdfInput) return;
          pdfInput.value = mediaItem.url_path;
          updatePdfLivePreview();
          if (canSave) await saveAllSettingsFromForm('Selected Company Profile PDF published live on website!');
        },
      });
    });

    document.getElementById('quick-pdf-reset-btn')?.addEventListener('click', async () => {
      if (!canSave || !pdfInput) return;
      pdfInput.value = DEFAULT_PROFILE_PDF_URL;
      updatePdfLivePreview();
      await saveAllSettingsFromForm('Restored default REDBOND Company Profile PDF.');
    });

    const wTitleEl = document.getElementById('st-wtitle');
    const mDescEl = document.getElementById('st-mdesc');
    const serpTitle = document.getElementById('seo-serp-title');
    const serpDesc = document.getElementById('seo-serp-desc');
    const seoLenHint = document.getElementById('seo-length-hint');
    function updateSeoSerpPreview() {
      const tVal = (wTitleEl?.value || '').trim();
      const dVal = (mDescEl?.value || '').trim();
      if (serpTitle) serpTitle.textContent = tVal || 'REDBOND Engineers & Construction';
      if (serpDesc) serpDesc.textContent = dVal || 'Enter a clear meta description for Google search snippets.';
      if (seoLenHint) seoLenHint.textContent = `Title ${tVal.length} chars · Desc ${dVal.length} chars`;
    }
    wTitleEl?.addEventListener('input', updateSeoSerpPreview);
    mDescEl?.addEventListener('input', updateSeoSerpPreview);
    document.getElementById('copy-sitemap-btn')?.addEventListener('click', async () => {
      const url = `${window.location.origin}/sitemap.xml`;
      await navigator.clipboard?.writeText(url).catch(() => {});
      toast(`Copied Sitemap URL for Google Search Console: ${url}`);
    });

    document.getElementById('reset-theme-btn').addEventListener('click', () => {
      document.getElementById('st-col-primary').value = '#e05319';
      document.getElementById('st-col-dark').value = '#12161b';
      document.getElementById('st-col-bg').value = '#f6f4ef';
    });

    document.getElementById('settings-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      await saveAllSettingsFromForm();
    });
  }

  /* ==========================================================================
     View 11: Admin Users & Roles (Super Admin Only)
     ========================================================================== */

  async function renderUsers() {
    if (state.user.roleSlug !== 'super_admin') {
      mainEl.innerHTML =
        '<div class="alert alert-error"><strong>Access Restricted:</strong> Admin User &amp; Role Management requires Super Admin privileges.</div>';
      return;
    }

    const data = await api('/api/admin/users');
    const users = data.users || [];

    mainEl.innerHTML = `
      <div class="page-toolbar">
        <p class="page-toolbar-desc">Create and manage Super Admin and Editor administrator accounts with role-based permissions.</p>
        <div class="page-toolbar-actions">
          <button type="button" id="add-user-btn" class="btn btn-primary">+ Create Admin Account</button>
        </div>
      </div>

      <div class="table-wrap" tabindex="0">
        <table class="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Account Status</th>
              <th>Last Login</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${users
              .map(
                (u) => `
              <tr>
                <td><strong>${esc(u.name)}</strong> ${u.id === state.user.id ? '<span class="badge badge-neutral">You</span>' : ''}</td>
                <td class="mono">${esc(u.email)}</td>
                <td>${u.role_slug === 'super_admin' ? '<span class="badge badge-copper">Super Admin</span>' : '<span class="badge badge-info">Editor</span>'}</td>
                <td>${u.is_active ? '<span class="badge badge-success">Active</span>' : '<span class="badge badge-danger">Inactive</span>'}</td>
                <td class="field-hint">${esc(formatDate(u.last_login_at))}</td>
                <td>
                  <div class="table-actions">
                    <button type="button" class="btn btn-secondary btn-sm" data-edit-user="${u.id}">Edit / Reset PW</button>
                    ${
                      u.id !== state.user.id
                        ? `<button type="button" class="btn btn-danger btn-sm" data-del-user="${u.id}">Delete</button>`
                        : ''
                    }
                  </div>
                </td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('add-user-btn').addEventListener('click', () => openUserModal(null));
    mainEl.querySelectorAll('[data-edit-user]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-edit-user'));
        openUserModal(users.find((x) => x.id === id));
      });
    });
    mainEl.querySelectorAll('[data-del-user]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.getAttribute('data-del-user'));
        if (!(await confirmAction('Delete Admin Account', 'Permanently delete this administrator account?'))) return;
        await api(`/api/admin/users/${id}`, { method: 'DELETE' });
        toast('Admin user deleted.');
        renderUsers();
      });
    });
  }

  function openUserModal(user) {
    const isEdit = Boolean(user);
    const body = openFormModal(isEdit ? `Edit Admin: ${user.email}` : 'Create Admin Account');
    body.innerHTML = `
      <form id="user-modal-form" class="form-grid">
        <div class="field">
          <label for="us-name">Full Name *</label>
          <input id="us-name" name="name" class="input" required value="${esc(user?.name || '')}">
        </div>
        <div class="field">
          <label for="us-email">Email Address *</label>
          <input id="us-email" name="email" type="email" class="input" required ${isEdit ? 'disabled' : ''} value="${esc(user?.email || '')}">
        </div>
        <div class="field">
          <label for="us-role">Role</label>
          <select id="us-role" name="role_slug" class="select">
            <option value="editor" ${user?.role_slug === 'editor' ? 'selected' : ''}>Editor (Content, Media, Enquiries)</option>
            <option value="super_admin" ${user?.role_slug === 'super_admin' ? 'selected' : ''}>Super Admin (Full Control + Settings + Users)</option>
          </select>
        </div>
        <div class="field" style="justify-content:flex-end;">
          <label class="checkbox-row">
            <input type="checkbox" name="is_active" ${user?.is_active !== false ? 'checked' : ''}>
            <span>Account Active</span>
          </label>
        </div>
        <div class="field col-span-full">
          <label for="us-pw">${isEdit ? 'Reset Password (leave blank to keep unchanged)' : 'Initial Password (8+ characters) *'}</label>
          <input id="us-pw" name="${isEdit ? 'new_password' : 'password'}" type="password" class="input" autocomplete="new-password" minlength="8" ${isEdit ? '' : 'required'}>
        </div>
        <div class="dialog-foot col-span-full" style="margin:0 -1.25rem -1.25rem;">
          <button type="button" class="btn btn-secondary" data-close-form-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Update User' : 'Create User'}</button>
        </div>
      </form>
    `;
    body.querySelector('[data-close-form-modal]').addEventListener('click', closeFormModal);
    body.querySelector('#user-modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        ...Object.fromEntries(fd.entries()),
        is_active: fd.has('is_active'),
      };
      if (isEdit && !payload.new_password) delete payload.new_password;

      if (isEdit) await api(`/api/admin/users/${user.id}`, { method: 'PATCH', body: payload });
      else await api('/api/admin/users', { method: 'POST', body: payload });
      closeFormModal();
      toast(isEdit ? 'Admin user updated.' : 'Admin account created.');
      renderUsers();
    });
  }

  /* ==========================================================================
     View 12: Activity Logs
     ========================================================================== */

  async function renderLogs() {
    const lq = state.logsQuery;
    const params = new URLSearchParams({
      action: lq.action,
      q: lq.q,
      page: String(lq.page),
      limit: '25',
    });
    const data = await api(`/api/admin/activity-logs?${params.toString()}`);
    const totalPages = Math.max(1, Math.ceil((data.total || 0) / data.limit));

    mainEl.innerHTML = `
      <form id="logs-filter-form" class="filter-bar">
        <div class="field">
          <label for="lg-q">Search User / Entity / Summary</label>
          <input id="lg-q" type="search" class="input" value="${esc(lq.q)}" placeholder="Search audit logs...">
        </div>
        <div class="field">
          <label for="lg-action">Action</label>
          <select id="lg-action" class="select">
            ${['all', 'LOGIN', 'LOGOUT', 'CREATE', 'UPDATE', 'DELETE', 'EXPORT', 'PASSWORD_RESET', 'PASSWORD_RESET_REQUEST']
              .map((ac) => `<option value="${ac}" ${lq.action === ac ? 'selected' : ''}>${ac === 'all' ? 'All actions' : ac}</option>`)
              .join('')}
          </select>
        </div>
        <button type="submit" class="btn btn-primary">Filter</button>
      </form>

      <div class="table-wrap" tabindex="0">
        <table class="data-table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Admin</th>
              <th>Action</th>
              <th>Target</th>
              <th>Summary</th>
              <th>IP Address</th>
            </tr>
          </thead>
          <tbody>
            ${
              data.logs.length
                ? data.logs
                    .map(
                      (l) => `
                    <tr>
                      <td class="field-hint">${esc(formatDate(l.created_at))}</td>
                      <td class="mono">${esc(l.admin_email)}</td>
                      <td>${statusBadge(l.action)}</td>
                      <td class="mono">${esc(l.entity_type)}#${esc(l.entity_id)}</td>
                      <td>${esc(l.summary)}</td>
                      <td class="mono field-hint">${esc(l.ip_address || '—')}</td>
                    </tr>`
                    )
                    .join('')
                : '<tr><td colspan="6" class="empty-state">No activity logs found.</td></tr>'
            }
          </tbody>
        </table>
      </div>

      <div class="pagination">
        <span>Page ${data.page} of ${totalPages} (${data.total} log entry/entries)</span>
        <div class="pagination-controls">
          <button type="button" class="btn btn-secondary btn-sm" id="lg-prev" ${data.page <= 1 ? 'disabled' : ''}>&larr; Prev</button>
          <button type="button" class="btn btn-secondary btn-sm" id="lg-next" ${data.page >= totalPages ? 'disabled' : ''}>Next &rarr;</button>
        </div>
      </div>
    `;

    document.getElementById('logs-filter-form').addEventListener('submit', (e) => {
      e.preventDefault();
      state.logsQuery = {
        q: document.getElementById('lg-q').value.trim(),
        action: document.getElementById('lg-action').value,
        page: 1,
      };
      renderLogs();
    });
    document.getElementById('lg-prev').addEventListener('click', () => {
      state.logsQuery.page = Math.max(1, state.logsQuery.page - 1);
      renderLogs();
    });
    document.getElementById('lg-next').addEventListener('click', () => {
      state.logsQuery.page += 1;
      renderLogs();
    });
  }

  /* ==========================================================================
     Navigation, Sidebar Drawer, Logout, Change Password & Boot
     ========================================================================== */

  const VIEW_RENDERERS = {
    dashboard: renderDashboard,
    homepage: renderHomepage,
    about: renderAbout,
    team: renderTeam,
    services: renderServices,
    projects: renderProjects,
    testimonials: renderTestimonials,
    enquiries: renderEnquiries,
    media: renderMedia,
    navigation: renderNavigation,
    settings: renderSettings,
    users: renderUsers,
    logs: renderLogs,
  };

  function closeSidebarDrawer() {
    sidebarEl.classList.remove('is-open');
    sidebarBackdropEl.hidden = true;
    menuToggleBtn.setAttribute('aria-expanded', 'false');
  }

  function openSidebarDrawer() {
    sidebarEl.classList.add('is-open');
    sidebarBackdropEl.hidden = false;
    menuToggleBtn.setAttribute('aria-expanded', 'true');
  }

  function redirectToLogin() {
    const curPath = `${window.location.pathname || '/admin'}`.replace(/\/+$/, '');
    const loginUrl =
      curPath && curPath !== '/admin' && curPath !== '/admin/dashboard' && /^\/admin\/[a-z0-9-]+$/i.test(curPath)
        ? `/admin/login?redirect=${encodeURIComponent(curPath)}`
        : '/admin/login';
    window.location.replace(loginUrl);
  }

  function resolveRouteFromLocation() {
    const pathMatch = String(window.location.pathname || '').match(/^\/admin(?:\/([a-z0-9-]+))?\/?$/i);
    if (pathMatch && pathMatch[1]) {
      const seg = pathMatch[1].toLowerCase();
      return seg === 'index' ? 'dashboard' : seg;
    }
    const hashView = String(window.location.hash || '').replace(/^#/, '').trim().toLowerCase();
    if (hashView) return hashView;
    return 'dashboard';
  }

  async function navigateTo(requestedView, { historyMode = 'push', focusTarget = '' } = {}) {
    let view = String(requestedView || 'dashboard').toLowerCase();
    let correctedRoute = false;

    if (!VIEW_RENDERERS[view]) {
      toast(`Unknown admin route "/admin/${view}" — opened Dashboard.`, 'error');
      view = 'dashboard';
      correctedRoute = true;
    } else if (view === 'users' && state.user?.roleSlug !== 'super_admin') {
      toast('Super Admin role is required for Admin Users.', 'error');
      view = 'dashboard';
      correctedRoute = true;
    }

    state.currentView = view;
    state.pendingFocusId = focusTarget || '';
    const title = VIEW_TITLES[view] || 'Admin Dashboard';
    pageTitleEl.textContent = title;
    document.title = `${title} | REDBOND Engineers & Construction`;

    const targetPath = `/admin/${view}`;
    const currentNormalizedPath = String(window.location.pathname || '').replace(/\/+$/, '');
    if (correctedRoute || historyMode === 'replace') {
      if (currentNormalizedPath !== targetPath || window.location.hash) {
        window.history.replaceState({ view }, '', targetPath);
      }
    } else if (historyMode === 'push') {
      if (currentNormalizedPath !== targetPath || window.location.hash) {
        window.history.pushState({ view }, '', targetPath);
      }
    }

    document.querySelectorAll('.nav-item[data-view]').forEach((el) => {
      el.setAttribute('aria-current', el.getAttribute('data-view') === view ? 'page' : 'false');
    });

    closeSidebarDrawer();
    mainEl.innerHTML = '<div class="empty-state">Loading module...</div>';

    try {
      await VIEW_RENDERERS[view]();
      if (state.pendingFocusId) {
        const focusEl = document.getElementById(state.pendingFocusId);
        state.pendingFocusId = '';
        focusEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
    } catch (err) {
      state.pendingFocusId = '';
      mainEl.innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`;
      toast(err.message, 'error');
    }
  }

  async function boot() {
    try {
      const res = await fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store' });
      const data = await res.json();
      if (!data.authenticated || !data.user) {
        redirectToLogin();
        return;
      }
      state.user = data.user;
      state.csrfToken = data.csrfToken;

      document.getElementById('topbar-user-name').textContent = data.user.name;
      document.getElementById('topbar-user-role').textContent = data.user.roleName;
      if (data.user.roleSlug !== 'super_admin') {
        document.getElementById('nav-users-btn').hidden = true;
      }

      document.getElementById('sidebar-brand-link')?.addEventListener('click', (e) => {
        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
          e.preventDefault();
          navigateTo('dashboard');
        }
      });

      document.querySelector('.sidebar-nav')?.addEventListener('click', (e) => {
        const navEl = e.target.closest('.nav-item[data-view]');
        if (!navEl) return;
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        navigateTo(navEl.getAttribute('data-view'));
      });

      window.addEventListener('popstate', () => {
        navigateTo(resolveRouteFromLocation(), { historyMode: 'none' });
      });

      window.addEventListener('hashchange', () => {
        const hashView = String(window.location.hash || '').replace(/^#/, '').trim().toLowerCase();
        if (hashView && VIEW_RENDERERS[hashView]) {
          navigateTo(hashView, { historyMode: 'replace' });
        }
      });

      menuToggleBtn.addEventListener('click', openSidebarDrawer);
      sidebarCloseBtn.addEventListener('click', closeSidebarDrawer);
      sidebarBackdropEl.addEventListener('click', closeSidebarDrawer);

      document.getElementById('form-dialog-close').addEventListener('click', closeFormModal);
      document.getElementById('media-picker-close').addEventListener('click', () => mediaPickerDialog.close());

      // Logout button (#13)
      document.getElementById('nav-logout-btn').addEventListener('click', async () => {
        try {
          await api('/api/auth/logout', { method: 'POST' });
        } finally {
          window.location.replace('/admin/login');
        }
      });

      // Change password modal
      const pwAlert = document.getElementById('pw-dialog-alert');
      document.getElementById('open-change-pw-btn').addEventListener('click', () => {
        pwAlert.hidden = true;
        document.getElementById('change-password-form').reset();
        passwordDialog.showModal();
      });
      document.getElementById('password-dialog-close').addEventListener('click', () => passwordDialog.close());
      document.getElementById('pw-dialog-cancel').addEventListener('click', () => passwordDialog.close());

      document.getElementById('change-password-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        pwAlert.hidden = true;
        const currentPassword = document.getElementById('cp-current').value;
        const newPassword = document.getElementById('cp-new').value;
        const confirmPassword = document.getElementById('cp-confirm').value;

        if (newPassword !== confirmPassword) {
          pwAlert.textContent = 'New password and confirmation do not match.';
          pwAlert.hidden = false;
          return;
        }
        try {
          await api('/api/auth/change-password', {
            method: 'POST',
            body: { currentPassword, newPassword },
          });
          passwordDialog.close();
          toast('Password updated successfully.');
        } catch (err) {
          pwAlert.textContent = err.message;
          pwAlert.hidden = false;
        }
      });

      api('/api/admin/settings').then((s) => syncAdminBrandFromSettings(s.settings)).catch(() => {});
      await navigateTo(resolveRouteFromLocation(), { historyMode: 'replace' });
    } catch {
      redirectToLogin();
    }
  }

  boot();
})();
