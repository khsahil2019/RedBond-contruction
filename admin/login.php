<?php
require_once dirname(__DIR__) . '/php/auth.php';

send_security_headers(true);
if (current_admin()) {
    $rawNext = (string) ($_GET['redirect'] ?? '');
    $cleanNext = rtrim((string) parse_url($rawNext, PHP_URL_PATH), '/');
    $safeNext = (
        $cleanNext !== ''
        && $cleanNext !== '/admin/login'
        && preg_match('#^/admin(?:/[a-z0-9-]+)?$#i', $cleanNext)
    )
        ? $cleanNext
        : '/admin/dashboard';
    header('Location: ' . $safeNext, true, 302);
    exit;
}
$favicon = current_site_favicon();
?><!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="noindex, nofollow">
  <title>Admin Sign In | REDBOND Engineers &amp; Construction</title>
  <link id="admin-favicon" rel="icon" href="<?php echo htmlspecialchars($favicon['href'], ENT_QUOTES, 'UTF-8'); ?>" type="<?php echo htmlspecialchars($favicon['type'], ENT_QUOTES, 'UTF-8'); ?>">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&amp;family=Manrope:wght@400;500;600;700&amp;display=swap">
  <link rel="stylesheet" href="/admin/admin.css<?php echo htmlspecialchars(asset_version_suffix('admin/admin.css'), ENT_QUOTES, 'UTF-8'); ?>">
</head>
<body class="auth-body">
  <main class="auth-shell">
    <div class="auth-brand">
      <img id="auth-brand-img" class="auth-brand-img" src="" alt="REDBOND logo" hidden>
      <div class="auth-brand-mark" id="auth-brand-mark" aria-hidden="true">R</div>
      <div>
        <div class="auth-brand-title" id="auth-brand-title">REDBOND CMS</div>
        <div class="auth-brand-sub">Engineers &amp; Construction Admin Portal</div>
      </div>
    </div>

    <section class="auth-card" aria-labelledby="auth-heading">
      <h1 id="auth-heading">Administrator Sign In</h1>
      <p id="auth-lead" class="auth-lead">
        Sign in with your authorized REDBOND staff credentials to manage website content, projects, services, media, and enquiries.
      </p>

      <div id="auth-alert" class="alert" role="status" aria-live="polite" hidden></div>

      <!-- View 1: Sign In Form -->
      <form id="login-form" class="auth-form" method="post" novalidate>
        <div class="field">
          <label for="login-email">Email Address</label>
          <input
            id="login-email"
            class="input"
            name="email"
            type="email"
            autocomplete="username"
            autocorrect="off"
            autocapitalize="none"
            spellcheck="false"
            required
            placeholder="admin@redbondengineers.local"
          >
        </div>

        <div class="field">
          <label for="login-password">Password</label>
          <div class="password-wrap">
            <input
              id="login-password"
              class="input"
              name="password"
              type="password"
              autocomplete="current-password"
              required
              minlength="6"
              placeholder="Enter password"
            >
            <button
              type="button"
              class="password-toggle"
              data-toggle-password="login-password"
              aria-pressed="false"
              aria-label="Show password"
            >Show</button>
          </div>
        </div>

        <div class="auth-actions-row">
          <button type="button" id="show-forgot-btn" class="text-link-btn">Forgot password?</button>
        </div>

        <button type="submit" id="login-submit-btn" class="btn btn-primary btn-lg">
          Sign In to Dashboard
        </button>
      </form>

      <!-- View 2: Forgot Password Request -->
      <form id="forgot-form" class="auth-form" method="post" novalidate hidden>
        <div class="field">
          <label for="forgot-email">Administrator Email</label>
          <input
            id="forgot-email"
            class="input"
            name="email"
            type="email"
            autocomplete="email"
            autocorrect="off"
            autocapitalize="none"
            spellcheck="false"
            required
            placeholder="admin@redbondengineers.local"
          >
          <span class="field-hint">Generates a 1-hour secure reset token (saved in local logs/dev-reset-links.log when SMTP is not configured).</span>
        </div>

        <button type="submit" id="forgot-submit-btn" class="btn btn-primary btn-lg">
          Request Password Reset Link
        </button>

        <div class="auth-actions-row">
          <button type="button" id="back-to-login-1" class="text-link-btn">&larr; Back to Sign In</button>
        </div>
      </form>

      <!-- View 3: Complete Password Reset -->
      <form id="reset-form" class="auth-form" method="post" novalidate hidden>
        <div class="field">
          <label for="reset-token">Reset Token</label>
          <input
            id="reset-token"
            class="input mono"
            name="token"
            type="text"
            autocorrect="off"
            autocapitalize="none"
            spellcheck="false"
            required
            minlength="32"
          >
        </div>

        <div class="field">
          <label for="reset-new-password">New Password (8+ characters)</label>
          <div class="password-wrap">
            <input
              id="reset-new-password"
              class="input"
              name="newPassword"
              type="password"
              autocomplete="new-password"
              required
              minlength="8"
            >
            <button
              type="button"
              class="password-toggle"
              data-toggle-password="reset-new-password"
              aria-pressed="false"
              aria-label="Show new password"
            >Show</button>
          </div>
        </div>

        <div class="field">
          <label for="reset-confirm-password">Confirm New Password</label>
          <input
            id="reset-confirm-password"
            class="input"
            name="confirmPassword"
            type="password"
            autocomplete="new-password"
            required
            minlength="8"
          >
        </div>

        <button type="submit" id="reset-submit-btn" class="btn btn-primary btn-lg">
          Set New Password
        </button>

        <div class="auth-actions-row">
          <button type="button" id="back-to-login-2" class="text-link-btn">&larr; Back to Sign In</button>
        </div>
      </form>

      <div class="auth-footer">
        <span>Role-protected CMS &middot; PHP Session Auth</span>
        <a href="/">View Public Website &rarr;</a>
      </div>
    </section>
  </main>

  <script src="/admin/login.js<?php echo htmlspecialchars(asset_version_suffix('admin/login.js'), ENT_QUOTES, 'UTF-8'); ?>" defer></script>
</body>
</html>
