<?php
/**
 * REDBOND Engineers & Construction — Application Configuration Template
 *
 * Copy this file to config.php on Hostinger / shared hosting and fill in your
 * MySQL database credentials from hPanel -> Databases -> Management.
 */

return [
    // Set to 'mysql' for Hostinger / cPanel shared hosting, or 'sqlite' for local file DB
    'db_driver' => 'mysql',

    // MySQL settings (used when db_driver === 'mysql')
    'mysql' => [
        'host' => '127.0.0.1',
        'port' => 3306,
        'database' => 'u000000000_redbond',
        'username' => 'u000000000_admin',
        'password' => 'CHANGE_ME_STRONG_DB_PASSWORD',
        'charset' => 'utf8mb4',
    ],

    // SQLite file path (used when db_driver === 'sqlite')
    'sqlite_path' => __DIR__ . '/storage/redbond.sqlite',

    // Application environment & security
    'app_env' => 'production', // 'development' or 'production'
    'cookie_secure' => false,  // Set true when HTTPS SSL is enabled on your Hostinger domain
    'session_name' => 'REDBOND_SID',
    'session_lifetime_seconds' => 28800, // 8 hours

    // Default admin accounts created only during fresh install (if admin_users table is empty)
    'seed_super_admin_email' => 'admin@redbondengineers.local',
    'seed_super_admin_password' => 'Redbond@Admin2026!',
    'seed_editor_email' => 'editor@redbondengineers.local',
    'seed_editor_password' => 'Redbond@Editor2026!',
];
