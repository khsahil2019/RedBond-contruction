# Hosting REDBOND Engineers & Construction (HTML + CSS + PHP + MySQL) on Hostinger

This project runs cleanly on **Hostinger Shared Hosting / Cloud Hosting / cPanel** using standard **HTML5 + CSS3 + Vanilla JS + PHP 8.x + MySQL** with **zero Node.js required**.

---

## Step 1: Prepare Your Database in Hostinger hPanel
1. Log in to **Hostinger hPanel** → **Databases → Management**.
2. Create a new MySQL database and user (e.g. `u123456789_redbond` / user `u123456789_admin`) and note down:
   - **MySQL Hostname** (usually `localhost` or `127.0.0.1`)
   - **Database Name**
   - **Database Username**
   - **Database Password**

---

## Step 2: Update `config.php`
Edit [config.php](config.php) (or copy from [config.example.php](config.example.php)):

```php
return [
    'db_driver' => 'mysql',

    'mysql' => [
        'host' => '127.0.0.1', // or 'localhost' from Hostinger hPanel
        'port' => 3306,
        'database' => 'YOUR_HOSTINGER_DB_NAME',
        'username' => 'YOUR_HOSTINGER_DB_USER',
        'password' => 'YOUR_HOSTINGER_DB_PASSWORD',
        'charset' => 'utf8mb4',
    ],

    'app_env' => 'production',
    'cookie_secure' => true, // Keep true once SSL (HTTPS) is enabled on your domain
    ...
];
```

*(Note: Locally on your Mac, `config.php` is pre-set to `'db_driver' => 'sqlite'` using `storage/redbond.sqlite` so you can preview immediately with PHP without running MySQL.)*

---

## Step 3: Upload Files to Hostinger `public_html/`
Upload all project files cleanly to `public_html/` via **Hostinger File Manager** or **FTP/SFTP**:
- `index.html`, `style.css`, `script.js`, `.htaccess`, `config.php`
- `admin/` (`index.php`, `login.php`, `admin.css`, `admin.js`, `login.js`)
- `api/` (`auth.php`, `public.php`, `admin.php`)
- `php/` (`bootstrap.php`, `db.php`, `auth.php`, `validate.php`, `image_meta.php`, `activity.php`)
- `assets/` (all images, uploads, and company profile PDF)
- `database/` (`schema_mysql.sql`, `seed_hostinger.sql`)
- `install.php` (temporary 1-click installer if you don't use phpMyAdmin)

Ensure folders `assets/uploads/`, `storage/`, and `logs/` are writable (`755` / `775`).

---

## Step 4: Initialize the MySQL Database (Choose Either Method)

### Option A: Import via Hostinger phpMyAdmin (Recommended)
1. Open **hPanel → Databases → phpMyAdmin → Enter phpMyAdmin** for your database.
2. Click the **Import** tab → choose `database/seed_hostinger.sql` → click **Import**.
3. Delete `install.php` from `public_html/`.

### Option B: 1-Click Browser Installer
1. Visit `https://yourdomain.com/install.php` after uploading `config.php`.
2. Click **Install Database & Seed Data**.
3. Delete `install.php` afterward via File Manager.

---

## Step 5: Open Your Live Website & Admin Panel
- **Public Website:** `https://yourdomain.com/`
- **Admin Dashboard:** `https://yourdomain.com/admin`
- **Default Admin Logins** *(change passwords immediately under Admin Users after signing in)*:
  - Super Admin: `admin@redbondengineers.local` / `Redbond@Admin2026!`
  - Editor: `editor@redbondengineers.local` / `Redbond@Editor2026!`

---

## Running Locally With PHP (No Node.js Needed)
```bash
php -S 127.0.0.1:8080 router.php
```
Then visit `http://127.0.0.1:8080/` and `http://127.0.0.1:8080/admin`.
