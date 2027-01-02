<?php
require_once dirname(__DIR__) . '/php/auth.php';

send_security_headers(true);
if (!current_admin()) {
    $reqPath = (string) parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/admin'), PHP_URL_PATH);
    $cleanPath = rtrim($reqPath, '/');
    $target = (
        $cleanPath !== ''
        && $cleanPath !== '/admin'
        && $cleanPath !== '/admin/login'
        && preg_match('#^/admin/[a-z0-9-]+$#i', $cleanPath)
    )
        ? '/admin/login?redirect=' . rawurlencode($cleanPath)
        : '/admin/login';
    header('Location: ' . $target, true, 302);
    exit;
}
$favicon = current_site_favicon();
?><!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="noindex, nofollow">
  <title>Admin Dashboard | REDBOND Engineers &amp; Construction</title>
  <link id="admin-favicon" rel="icon" href="<?php echo htmlspecialchars($favicon['href'], ENT_QUOTES, 'UTF-8'); ?>" type="<?php echo htmlspecialchars($favicon['type'], ENT_QUOTES, 'UTF-8'); ?>">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&amp;family=Manrope:wght@400;500;600;700&amp;display=swap">
  <link rel="stylesheet" href="/admin/admin.css<?php echo htmlspecialchars(asset_version_suffix('admin/admin.css'), ENT_QUOTES, 'UTF-8'); ?>">
</head>
<body>
  <div class="admin-layout">
    <div id="sidebar-backdrop" class="sidebar-backdrop" hidden></div>

    <!-- Fixed / Drawer Sidebar Navigation (13 Items) -->
    <aside id="admin-sidebar" class="admin-sidebar" aria-label="Admin Navigation">
      <div class="sidebar-header">
        <a href="/admin/dashboard" class="sidebar-brand" id="sidebar-brand-link">
          <img id="sidebar-brand-img" class="sidebar-brand-img" src="" alt="Company logo" hidden>
          <span class="sidebar-mark" id="sidebar-brand-mark" aria-hidden="true">R</span>
          <span id="sidebar-brand-text">
            <div class="sidebar-name" id="sidebar-brand-name">REDBOND</div>
            <div class="sidebar-sub">Engineering CMS</div>
          </span>
        </a>
        <button type="button" id="sidebar-close-btn" class="sidebar-close-btn" aria-label="Close navigation menu">
          &times;
        </button>
      </div>

      <nav class="sidebar-nav">
        <a href="/admin/dashboard" class="nav-item" data-view="dashboard" aria-current="page">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="7" height="9"/><rect x="14" y="3" width="7" height="5"/><rect x="14" y="12" width="7" height="9"/><rect x="3" y="16" width="7" height="5"/></svg>
          <span>Dashboard</span>
        </a>

        <div class="sidebar-section-label">Site Content</div>
        <a href="/admin/homepage" class="nav-item" data-view="homepage">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/></svg>
          <span>Homepage</span>
        </a>
        <a href="/admin/about" class="nav-item" data-view="about">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>
          <span>About Us</span>
        </a>
        <a href="/admin/team" class="nav-item" data-view="team">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          <span>Team Members</span>
        </a>
        <a href="/admin/services" class="nav-item" data-view="services">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 2 2 7l10 5 10-5-10-5z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/></svg>
          <span>Services</span>
        </a>
        <a href="/admin/projects" class="nav-item" data-view="projects">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 9h6v4H9z"/></svg>
          <span>Projects</span>
        </a>
        <a href="/admin/testimonials" class="nav-item" data-view="testimonials">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          <span>Testimonials</span>
        </a>

        <div class="sidebar-section-label">CRM &amp; Assets</div>
        <a href="/admin/enquiries" class="nav-item" data-view="enquiries">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>
          <span>Enquiries</span>
          <span id="sidebar-new-enquiries-badge" class="nav-item-badge" hidden>0</span>
        </a>
        <a href="/admin/media" class="nav-item" data-view="media">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>
          <span>Media Library</span>
        </a>
        <a href="/admin/navigation" class="nav-item" data-view="navigation">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10"/></svg>
          <span>Navigation</span>
        </a>

        <div class="sidebar-section-label">System</div>
        <a href="/admin/settings" class="nav-item" data-view="settings">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
          <span>Website Settings</span>
        </a>
        <a href="/admin/users" class="nav-item" data-view="users" id="nav-users-btn">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          <span>Admin Users</span>
        </a>
        <a href="/admin/logs" class="nav-item" data-view="logs">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M16 13H8M16 17H8M10 9H8"/></svg>
          <span>Activity Logs</span>
        </a>
        <button type="button" class="nav-item nav-item-logout" id="nav-logout-btn">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
          <span>Logout</span>
        </button>
      </nav>

      <div class="sidebar-footer">
        REDBOND CMS &middot; PHP &amp; <?php echo db_driver() === 'mysql' ? 'MySQL' : 'SQLite'; ?>
      </div>
    </aside>

    <!-- Workspace Area -->
    <div class="admin-workspace">
      <header class="admin-topbar">
        <div class="topbar-left">
          <button
            type="button"
            id="menu-toggle-btn"
            class="menu-toggle-btn"
            aria-label="Open navigation menu"
            aria-expanded="false"
            aria-controls="admin-sidebar"
          >
            &#9776;
          </button>
          <div class="topbar-title-group">
            <div class="topbar-kicker">REDBOND Engineers &amp; Construction</div>
            <h1 id="page-title" class="topbar-title">Dashboard</h1>
          </div>
        </div>

        <div class="topbar-right">
          <div class="user-pill" id="topbar-user-pill">
            <span id="topbar-user-name" class="user-pill-name">Loading...</span>
            <span id="topbar-user-role" class="badge badge-copper">...</span>
          </div>
          <button type="button" id="open-change-pw-btn" class="btn btn-secondary btn-sm">
            Password
          </button>
          <a href="/" target="_blank" rel="noreferrer" class="btn btn-dark btn-sm">
            Live Site &#8599;
          </a>
        </div>
      </header>

      <main id="admin-main" class="admin-main" tabindex="-1">
        <div class="empty-state">Loading dashboard workspace...</div>
      </main>
    </div>
  </div>

  <!-- Generic Form / Detail Dialog -->
  <dialog id="form-dialog" class="admin-dialog" aria-labelledby="form-dialog-title">
    <div class="dialog-head">
      <h1 id="form-dialog-title" class="dialog-title">Edit Item</h1>
      <button type="button" id="form-dialog-close" class="btn btn-ghost btn-icon" aria-label="Close modal">&times;</button>
    </div>
    <div id="form-dialog-body" class="dialog-body"></div>
  </dialog>

  <!-- Reusable Media Library Picker Dialog -->
  <dialog id="media-picker-dialog" class="admin-dialog is-wide" aria-labelledby="media-picker-title">
    <div class="dialog-head">
      <h1 id="media-picker-title" class="dialog-title">Select or Upload Media</h1>
      <button type="button" id="media-picker-close" class="btn btn-ghost btn-icon" aria-label="Close media picker">&times;</button>
    </div>
    <div id="media-picker-body" class="dialog-body"></div>
  </dialog>

  <!-- Destructive Confirmation Dialog -->
  <dialog id="confirm-dialog" class="admin-dialog is-narrow" aria-labelledby="confirm-dialog-title">
    <div class="dialog-head">
      <h1 id="confirm-dialog-title" class="dialog-title">Confirm Action</h1>
    </div>
    <div class="dialog-body">
      <p id="confirm-dialog-message">Are you sure you want to proceed?</p>
    </div>
    <div class="dialog-foot">
      <form method="dialog">
        <button value="cancel" class="btn btn-secondary" autofocus>Cancel</button>
        <button id="confirm-dialog-ok" value="confirm" class="btn btn-danger">Confirm</button>
      </form>
    </div>
  </dialog>

  <!-- Change Password Dialog -->
  <dialog id="password-dialog" class="admin-dialog is-narrow" aria-labelledby="password-dialog-title">
    <div class="dialog-head">
      <h1 id="password-dialog-title" class="dialog-title">Change Password</h1>
      <button type="button" id="password-dialog-close" class="btn btn-ghost btn-icon" aria-label="Close">&times;</button>
    </div>
    <form id="change-password-form" method="post">
      <div class="dialog-body">
        <div id="pw-dialog-alert" class="alert alert-error" hidden></div>
        <div class="auth-form">
          <div class="field">
            <label for="cp-current">Current Password</label>
            <input id="cp-current" type="password" class="input" autocomplete="current-password" required>
          </div>
          <div class="field">
            <label for="cp-new">New Password (8+ chars)</label>
            <input id="cp-new" type="password" class="input" autocomplete="new-password" minlength="8" required>
          </div>
          <div class="field">
            <label for="cp-confirm">Confirm New Password</label>
            <input id="cp-confirm" type="password" class="input" autocomplete="new-password" minlength="8" required>
          </div>
        </div>
      </div>
      <div class="dialog-foot">
        <button type="button" id="pw-dialog-cancel" class="btn btn-secondary">Cancel</button>
        <button type="submit" id="pw-dialog-submit" class="btn btn-primary">Update Password</button>
      </div>
    </form>
  </dialog>

  <!-- Accessible Live Toast Notifications -->
  <div id="toast-stack" class="toast-stack" role="status" aria-live="polite" aria-atomic="true"></div>

  <script src="/admin/admin.js<?php echo htmlspecialchars(asset_version_suffix('admin/admin.js'), ENT_QUOTES, 'UTF-8'); ?>" defer></script>
</body>
</html>
