-- REDBOND Engineers & Construction CMS Database Schema (SQLite 3 Portable)
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  permissions TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS admin_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role_id INTEGER NOT NULL REFERENCES roles(id) ON UPDATE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_user_id INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS website_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  company_name TEXT NOT NULL,
  legal_name TEXT NOT NULL,
  tagline TEXT NOT NULL,
  website_title TEXT NOT NULL,
  meta_description TEXT NOT NULL,
  seo_keywords TEXT NOT NULL DEFAULT '',
  logo_text TEXT NOT NULL DEFAULT 'R',
  logo_image_url TEXT NOT NULL DEFAULT '',
  favicon_url TEXT NOT NULL DEFAULT 'assets/images/redbond-favicon.png',
  phone TEXT NOT NULL DEFAULT '',
  whatsapp_number TEXT NOT NULL DEFAULT '',
  whatsapp_enabled INTEGER NOT NULL DEFAULT 1,
  email TEXT NOT NULL DEFAULT '',
  office_address TEXT NOT NULL DEFAULT '',
  city_label TEXT NOT NULL DEFAULT '',
  google_maps_embed_url TEXT NOT NULL DEFAULT '',
  google_maps_link_url TEXT NOT NULL DEFAULT '',
  business_hours TEXT NOT NULL DEFAULT '',
  company_profile_pdf_url TEXT NOT NULL DEFAULT '',
  header_cta_text TEXT NOT NULL DEFAULT 'Request Quote',
  header_cta_url TEXT NOT NULL DEFAULT '#contact',
  footer_tagline TEXT NOT NULL DEFAULT '',
  copyright_text TEXT NOT NULL DEFAULT '',
  social_links TEXT NOT NULL DEFAULT '{}',
  theme_colors TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS homepage_content (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  hero_eyebrow TEXT NOT NULL,
  hero_title TEXT NOT NULL,
  hero_tagline_prefix TEXT NOT NULL,
  hero_tagline_highlight TEXT NOT NULL,
  hero_description TEXT NOT NULL,
  hero_image_url TEXT NOT NULL,
  hero_cta_primary_text TEXT NOT NULL,
  hero_cta_primary_url TEXT NOT NULL,
  hero_cta_secondary_text TEXT NOT NULL,
  hero_cta_secondary_url TEXT NOT NULL,
  spec_card_kicker TEXT NOT NULL DEFAULT 'Verified Profile',
  spec_card_location TEXT NOT NULL DEFAULT 'Lucknow & Delhi NCR',
  banner_eyebrow TEXT NOT NULL,
  banner_title TEXT NOT NULL,
  banner_cta_text TEXT NOT NULL,
  banner_cta_url TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS homepage_sections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  section_key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  eyebrow TEXT NOT NULL DEFAULT '',
  heading TEXT NOT NULL DEFAULT '',
  subheading TEXT NOT NULL DEFAULT '',
  is_visible INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS homepage_stats (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  label TEXT NOT NULL,
  value TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_visible INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS about_content (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  eyebrow TEXT NOT NULL,
  heading TEXT NOT NULL,
  introduction TEXT NOT NULL,
  history TEXT NOT NULL,
  established_year TEXT NOT NULL DEFAULT '2023',
  founders_summary TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL,
  vision_eyebrow TEXT NOT NULL,
  vision_title TEXT NOT NULL,
  vision_text TEXT NOT NULL,
  mission_eyebrow TEXT NOT NULL,
  mission_title TEXT NOT NULL,
  mission_text TEXT NOT NULL,
  values_json TEXT NOT NULL DEFAULT '[]',
  execution_phases_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS team_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  role_title TEXT NOT NULL,
  qualification TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL,
  photo_url TEXT NOT NULL,
  is_founder INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_visible INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS services (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  service_number TEXT NOT NULL DEFAULT '01',
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  short_description TEXT NOT NULL,
  detailed_description TEXT NOT NULL DEFAULT '',
  icon_name TEXT NOT NULL DEFAULT 'layers',
  image_url TEXT NOT NULL,
  is_featured INTEGER NOT NULL DEFAULT 1,
  is_published INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  location TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Projects',
  scope_badge TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  completion_date TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Completed',
  cover_image_url TEXT NOT NULL,
  is_featured INTEGER NOT NULL DEFAULT 0,
  is_published INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS project_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NULL REFERENCES projects(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  category_tag TEXT NOT NULL DEFAULT 'Projects',
  show_in_gallery INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_project_images_project ON project_images (project_id);

CREATE TABLE IF NOT EXISTS testimonials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_name TEXT NOT NULL,
  designation TEXT NOT NULL DEFAULT '',
  company_or_project TEXT NOT NULL DEFAULT '',
  photo_url TEXT NOT NULL DEFAULT '',
  review_text TEXT NOT NULL,
  rating INTEGER NOT NULL DEFAULT 5,
  is_enabled INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS enquiries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  service_requested TEXT NOT NULL DEFAULT 'General enquiry',
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  internal_notes TEXT NOT NULL DEFAULT '',
  assigned_to_user_id INTEGER NULL REFERENCES admin_users(id) ON DELETE SET NULL,
  source TEXT NOT NULL DEFAULT 'website_form',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_enquiries_status_created ON enquiries (status, created_at);

CREATE TABLE IF NOT EXISTS media_library (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  filename TEXT NOT NULL,
  original_name TEXT NOT NULL,
  url_path TEXT NOT NULL UNIQUE,
  storage_provider TEXT NOT NULL DEFAULT 'local',
  folder TEXT NOT NULL DEFAULT 'general',
  mime_type TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL DEFAULT 0,
  width INTEGER NULL,
  height INTEGER NULL,
  alt_text TEXT NOT NULL DEFAULT '',
  uploaded_by INTEGER NULL REFERENCES admin_users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS navigation_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  location TEXT NOT NULL,
  label TEXT NOT NULL,
  url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_enabled INTEGER NOT NULL DEFAULT 1,
  open_in_new_tab INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS site_visits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  path TEXT NOT NULL DEFAULT '/',
  referrer_domain TEXT NOT NULL DEFAULT '',
  user_agent_type TEXT NOT NULL DEFAULT 'desktop',
  visited_on TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_site_visits_date ON site_visits (visited_on);

CREATE TABLE IF NOT EXISTS activity_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_user_id INTEGER NULL REFERENCES admin_users(id) ON DELETE SET NULL,
  admin_email TEXT NOT NULL DEFAULT 'system',
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL,
  ip_address TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON activity_logs (created_at);
