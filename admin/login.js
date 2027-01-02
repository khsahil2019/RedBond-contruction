/* REDBOND Admin Authentication (Sign In, Forgot Password, Password Reset) */
(function () {
  'use strict';

  const headingEl = document.getElementById('auth-heading');
  const leadEl = document.getElementById('auth-lead');
  const alertEl = document.getElementById('auth-alert');

  const loginForm = document.getElementById('login-form');
  const forgotForm = document.getElementById('forgot-form');
  const resetForm = document.getElementById('reset-form');

  const loginEmailInput = document.getElementById('login-email');
  const loginPassInput = document.getElementById('login-password');
  const resetTokenInput = document.getElementById('reset-token');

  function showAlert(kind, msg) {
    alertEl.hidden = false;
    alertEl.className = `alert alert-${kind}`;
    alertEl.textContent = msg;
  }

  function clearAlert() {
    alertEl.hidden = true;
    alertEl.textContent = '';
  }

  function switchView(viewName) {
    clearAlert();
    loginForm.hidden = viewName !== 'login';
    forgotForm.hidden = viewName !== 'forgot';
    resetForm.hidden = viewName !== 'reset';

    if (viewName === 'login') {
      headingEl.textContent = 'Administrator Sign In';
      leadEl.textContent =
        'Sign in with your authorized REDBOND staff credentials to manage website content, projects, services, media, and enquiries.';
      loginEmailInput.focus();
    } else if (viewName === 'forgot') {
      headingEl.textContent = 'Reset Admin Password';
      leadEl.textContent =
        'Enter your administrator email address to generate a temporary one-hour password reset token.';
      document.getElementById('forgot-email').focus();
    } else {
      headingEl.textContent = 'Create New Password';
      leadEl.textContent =
        'Enter a strong new password (minimum 8 characters) to complete your administrator password reset.';
      document.getElementById('reset-new-password').focus();
    }
  }

  // Accessible password visibility toggles
  document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.getAttribute('data-toggle-password'));
      if (!target) return;
      const showing = target.type === 'text';
      target.type = showing ? 'password' : 'text';
      btn.setAttribute('aria-pressed', showing ? 'false' : 'true');
      btn.textContent = showing ? 'Show' : 'Hide';
    });
  });

  document.getElementById('show-forgot-btn').addEventListener('click', () => switchView('forgot'));
  document.getElementById('back-to-login-1').addEventListener('click', () => switchView('login'));
  document.getElementById('back-to-login-2').addEventListener('click', () => {
    window.history.replaceState({}, '', '/admin/login');
    switchView('login');
  });

  const params = new URLSearchParams(window.location.search);

  function safeAdminRedirect(raw) {
    const clean = String(raw || '').trim().replace(/\/+$/, '');
    if (/^\/admin(\/[a-z0-9-]+)?$/i.test(clean) && !/^\/admin\/login$/i.test(clean)) {
      return clean === '/admin' ? '/admin/dashboard' : clean;
    }
    return '/admin/dashboard';
  }

  // Redirect if already authenticated
  async function checkExistingSession() {
    try {
      const res = await fetch('/api/auth/me', { credentials: 'same-origin' });
      if (!res.ok) return;
      const data = await res.json();
      if (data.authenticated) {
        window.location.replace(safeAdminRedirect(params.get('redirect')));
      }
    } catch {
      // Ignore network check error
    }
  }

  async function loadBranding() {
    try {
      const res = await fetch('/api/public/site', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const s = data.settings || {};
      const imgEl = document.getElementById('auth-brand-img');
      const markEl = document.getElementById('auth-brand-mark');
      const titleEl = document.getElementById('auth-brand-title');
      if (titleEl && s.company_name) titleEl.textContent = `${s.company_name} CMS`;
      const logoUrl = String(s.logo_image_url || '').trim();
      if (logoUrl && imgEl && markEl) {
        const src = /^https?:\/\//i.test(logoUrl) || logoUrl.startsWith('/') ? logoUrl : `/${logoUrl.replace(/^\.\//, '')}`;
        imgEl.src = src;
        imgEl.classList.toggle('has-light-pill', s.theme_colors?.logoBgMode === 'light-pill');
        imgEl.classList.toggle('is-circle', s.theme_colors?.logoShape === 'circle');
        imgEl.hidden = false;
        markEl.hidden = true;
      } else if (markEl && s.logo_text) {
        markEl.textContent = s.logo_text;
      }
    } catch {
      // Optional branding sync
    }
  }

  // Support direct ?resetToken=... deep links
  loadBranding();
  const urlToken = (params.get('resetToken') || '').trim();
  if (urlToken) {
    resetTokenInput.value = urlToken;
    switchView('reset');
  } else {
    checkExistingSession();
  }

  // Handle Sign In
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert();

    const email = loginEmailInput.value.trim();
    const password = loginPassInput.value;
    if (!email || !password) {
      showAlert('error', 'Please enter both your email address and password.');
      return;
    }

    const submitBtn = document.getElementById('login-submit-btn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Signing in...';

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showAlert('error', data.error || 'Authentication failed. Check your credentials.');
        return;
      }
      window.location.replace(safeAdminRedirect(params.get('redirect')));
    } catch {
      showAlert('error', 'Unable to reach authentication server. Please verify the backend is running.');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Sign In to Dashboard';
    }
  });

  // Handle Forgot Password
  forgotForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert();
    const emailInput = document.getElementById('forgot-email');
    const email = emailInput.value.trim();
    if (!email) {
      showAlert('error', 'Please enter your administrator email address.');
      return;
    }

    const submitBtn = document.getElementById('forgot-submit-btn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Generating token...';

    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showAlert('error', data.error || 'Could not process reset request.');
        return;
      }
      showAlert('info', data.message);
    } catch {
      showAlert('error', 'Server communication error.');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Request Password Reset Link';
    }
  });

  // Handle Complete Password Reset
  resetForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert();

    const token = resetTokenInput.value.trim();
    const newPassword = document.getElementById('reset-new-password').value;
    const confirmPassword = document.getElementById('reset-confirm-password').value;

    if (token.length < 32) {
      showAlert('error', 'Reset token appears incomplete or invalid.');
      return;
    }
    if (newPassword.length < 8) {
      showAlert('error', 'New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showAlert('error', 'New password and confirmation do not match.');
      return;
    }

    const submitBtn = document.getElementById('reset-submit-btn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Updating password...';

    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showAlert('error', data.error || 'Password reset failed.');
        return;
      }
      window.history.replaceState({}, '', '/admin/login');
      switchView('login');
      showAlert('success', data.message || 'Password updated. Please sign in.');
    } catch {
      showAlert('error', 'Server communication error.');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Set New Password';
    }
  });
})();
