<?php
/**
 * REDBOND CMS One-Click Hostinger MySQL Database Installer
 *
 * 1. Configure your MySQL credentials in config.php (with 'db_driver' => 'mysql').
 * 2. Visit https://yourdomain.com/install.php once to create tables & seed data.
 * 3. Delete install.php afterwards for extra production hygiene (it also locks itself once installed).
 */

declare(strict_types=1);

require_once __DIR__ . '/php/db.php';

header('Content-Type: text/html; charset=utf-8');

$cfg = app_config();
$errorMsg = '';
$successMsg = '';
$alreadyInstalled = false;

try {
    $pdo = db();
    $tables = $pdo->query("SHOW TABLES LIKE 'admin_users'")->fetchAll();
    if ($tables) {
        $cnt = (int) ($pdo->query('SELECT COUNT(*) FROM admin_users')->fetchColumn() ?: 0);
        if ($cnt > 0) {
            $alreadyInstalled = true;
        }
    }
} catch (Throwable $e) {
    $errorMsg = 'Database connection failed: ' . htmlspecialchars($e->getMessage(), ENT_QUOTES, 'UTF-8');
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && !$alreadyInstalled && $errorMsg === '') {
    try {
        if (db_driver() !== 'mysql') {
            $sql = file_get_contents(__DIR__ . '/database/schema_sqlite.sql');
            db()->exec($sql);
            $successMsg = 'SQLite database schema initialized cleanly.';
        } else {
            $sqlFile = __DIR__ . '/database/seed_hostinger.sql';
            if (!is_file($sqlFile)) {
                throw new RuntimeException('Missing database/seed_hostinger.sql file.');
            }
            $rawSql = (string) file_get_contents($sqlFile);
            $pdo = db();
            // Execute SQL statements cleanly one by one
            $lines = explode("\n", $rawSql);
            $buffer = '';
            foreach ($lines as $line) {
                $trimmed = trim($line);
                if ($trimmed === '' || str_starts_with($trimmed, '--')) {
                    continue;
                }
                $buffer .= $line . "\n";
                if (str_ends_with(rtrim($trimmed), ';')) {
                    $pdo->exec($buffer);
                    $buffer = '';
                }
            }
            if (trim($buffer) !== '') {
                $pdo->exec($buffer);
            }
            $alreadyInstalled = true;
            $successMsg = 'MySQL tables and REDBOND data installed successfully! Delete install.php for security and open /admin/login.';
        }
    } catch (Throwable $e) {
        $errorMsg = 'Installation error: ' . htmlspecialchars($e->getMessage(), ENT_QUOTES, 'UTF-8');
    }
}
?><!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>REDBOND CMS Installer</title>
  <link rel="stylesheet" href="/admin/admin.css">
</head>
<body class="auth-body">
  <main class="auth-shell">
    <section class="auth-card">
      <h1>REDBOND CMS Setup</h1>
      <p class="auth-lead">
        Driver: <strong><?php echo htmlspecialchars(strtoupper(db_driver()), ENT_QUOTES, 'UTF-8'); ?></strong>
      </p>

      <?php if ($errorMsg !== ''): ?>
        <div class="alert alert-error"><?php echo $errorMsg; ?></div>
      <?php endif; ?>

      <?php if ($successMsg !== ''): ?>
        <div class="alert alert-success"><?php echo htmlspecialchars($successMsg, ENT_QUOTES, 'UTF-8'); ?></div>
      <?php endif; ?>

      <?php if ($alreadyInstalled): ?>
        <div class="alert alert-info">
          REDBOND CMS is already installed and locked. For maximum security on Hostinger, delete <code>install.php</code> via File Manager.
        </div>
        <div class="auth-footer">
          <a href="/">Open Public Website</a>
          <a href="/admin/login">Open Admin Login &rarr;</a>
        </div>
      <?php elseif ($errorMsg === ''): ?>
        <form method="post">
          <p class="auth-lead">Click below to create all 18 CMS tables and import verified REDBOND content, projects, services, directors, and admin accounts.</p>
          <button type="submit" class="btn btn-primary btn-lg">Install Database &amp; Seed Data</button>
        </form>
      <?php endif; ?>
    </section>
  </main>
</body>
</html>
