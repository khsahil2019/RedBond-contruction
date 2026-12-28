-- REDBOND Engineers & Construction CMS Database Schema (PostgreSQL 14+)

-- 1. Roles & Permissions
CREATE TABLE IF NOT EXISTS roles (
  id SERIAL PRIMARY KEY,
  slug VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(80) NOT NULL,
  permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Admin Users
CREATE TABLE IF NOT EXISTS admin_users (
  id SERIAL PRIMARY KEY,
  role_id INT NOT NULL REFERENCES roles(id) ON UPDATE CASCADE,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Password Reset Tokens
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id SERIAL PRIMARY KEY,
  admin_user_id INT NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. PostgreSQL Session Store (connect-pg-simple)
CREATE TABLE IF NOT EXISTS user_sessions (
  sid VARCHAR NOT NULL COLLATE "default",
  sess JSON NOT NULL,
  expire TIMESTAMP(6) NOT NULL,
  PRIMARY KEY (sid)
);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expire ON user_sessions (expire);

-- 5. Website Global Settings (single row id = 1)
CREATE TABLE IF NOT EXISTS website_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  company_name VARCHAR(140) NOT NULL,
  legal_name VARCHAR(180) NOT NULL,
  tagline VARCHAR(220) NOT NULL,
  website_title VARCHAR(180) NOT NULL,
  meta_description TEXT NOT NULL,
  seo_keywords TEXT NOT NULL DEFAULT '',
  logo_text VARCHAR(16) NOT NULL DEFAULT 'R',
  logo_image_url TEXT NOT NULL DEFAULT '',
  favicon_url TEXT NOT NULL DEFAULT 'assets/favicon.ico',
  phone VARCHAR(40) NOT NULL DEFAULT '',
  whatsapp_number VARCHAR(30) NOT NULL DEFAULT '',
  whatsapp_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  email VARCHAR(160) NOT NULL DEFAULT '',
  office_address VARCHAR(255) NOT NULL DEFAULT '',
  city_label VARCHAR(120) NOT NULL DEFAULT '',
  google_maps_embed_url TEXT NOT NULL DEFAULT '',
  google_maps_link_url TEXT NOT NULL DEFAULT '',
  business_hours VARCHAR(180) NOT NULL DEFAULT '',
  company_profile_pdf_url TEXT NOT NULL DEFAULT '',
  header_cta_text VARCHAR(80) NOT NULL DEFAULT 'Request Quote',
  header_cta_url VARCHAR(180) NOT NULL DEFAULT '#contact',
  footer_tagline TEXT NOT NULL DEFAULT '',
  copyright_text VARCHAR(200) NOT NULL DEFAULT '',
  social_links JSONB NOT NULL DEFAULT '{}'::jsonb,
  theme_colors JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Homepage Hero & Banner Content (single row id = 1)
CREATE TABLE IF NOT EXISTS homepage_content (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  hero_eyebrow VARCHAR(160) NOT NULL,
  hero_title VARCHAR(120) NOT NULL,
  hero_tagline_prefix VARCHAR(140) NOT NULL,
  hero_tagline_highlight VARCHAR(140) NOT NULL,
  hero_description TEXT NOT NULL,
  hero_image_url TEXT NOT NULL,
  hero_cta_primary_text VARCHAR(80) NOT NULL,
  hero_cta_primary_url VARCHAR(180) NOT NULL,
  hero_cta_secondary_text VARCHAR(80) NOT NULL,
  hero_cta_secondary_url VARCHAR(180) NOT NULL,
  spec_card_kicker VARCHAR(100) NOT NULL DEFAULT 'Verified Profile',
  spec_card_location VARCHAR(120) NOT NULL DEFAULT 'Lucknow & Delhi NCR',
  banner_eyebrow VARCHAR(140) NOT NULL,
  banner_title VARCHAR(180) NOT NULL,
  banner_cta_text VARCHAR(80) NOT NULL,
  banner_cta_url VARCHAR(180) NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Homepage Section Visibility, Ordering & Headings
CREATE TABLE IF NOT EXISTS homepage_sections (
  id SERIAL PRIMARY KEY,
  section_key VARCHAR(50) NOT NULL UNIQUE,
  label VARCHAR(100) NOT NULL,
  eyebrow VARCHAR(140) NOT NULL DEFAULT '',
  heading VARCHAR(200) NOT NULL DEFAULT '',
  subheading TEXT NOT NULL DEFAULT '',
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Homepage Statistics
CREATE TABLE IF NOT EXISTS homepage_stats (
  id SERIAL PRIMARY KEY,
  label VARCHAR(100) NOT NULL,
  value VARCHAR(40) NOT NULL,
  note VARCHAR(220) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. About Us Content (single row id = 1)
CREATE TABLE IF NOT EXISTS about_content (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  eyebrow VARCHAR(120) NOT NULL,
  heading VARCHAR(200) NOT NULL,
  introduction TEXT NOT NULL,
  history TEXT NOT NULL,
  established_year VARCHAR(20) NOT NULL DEFAULT '2023',
  founders_summary TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL,
  vision_eyebrow VARCHAR(100) NOT NULL,
  vision_title VARCHAR(180) NOT NULL,
  vision_text TEXT NOT NULL,
  mission_eyebrow VARCHAR(100) NOT NULL,
  mission_title VARCHAR(180) NOT NULL,
  mission_text TEXT NOT NULL,
  values_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  execution_phases_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Team Members & Founders
CREATE TABLE IF NOT EXISTS team_members (
  id SERIAL PRIMARY KEY,
  name VARCHAR(140) NOT NULL,
  role_title VARCHAR(180) NOT NULL,
  qualification VARCHAR(140) NOT NULL DEFAULT '',
  bio TEXT NOT NULL,
  photo_url TEXT NOT NULL,
  is_founder BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 0,
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Services
CREATE TABLE IF NOT EXISTS services (
  id SERIAL PRIMARY KEY,
  service_number VARCHAR(24) NOT NULL DEFAULT '01',
  title VARCHAR(140) NOT NULL,
  slug VARCHAR(160) NOT NULL UNIQUE,
  short_description TEXT NOT NULL,
  detailed_description TEXT NOT NULL DEFAULT '',
  icon_name VARCHAR(60) NOT NULL DEFAULT 'layers',
  image_url TEXT NOT NULL,
  is_featured BOOLEAN NOT NULL DEFAULT TRUE,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Projects
CREATE TABLE IF NOT EXISTS projects (
  id SERIAL PRIMARY KEY,
  title VARCHAR(160) NOT NULL,
  slug VARCHAR(180) NOT NULL UNIQUE,
  location VARCHAR(160) NOT NULL DEFAULT '',
  category VARCHAR(80) NOT NULL DEFAULT 'Projects',
  scope_badge VARCHAR(120) NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  completion_date VARCHAR(40) NOT NULL DEFAULT '',
  status VARCHAR(40) NOT NULL DEFAULT 'Completed',
  cover_image_url TEXT NOT NULL,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Project Images (multiple per project + gallery feed)
CREATE TABLE IF NOT EXISTS project_images (
  id SERIAL PRIMARY KEY,
  project_id INT REFERENCES projects(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  caption VARCHAR(200) NOT NULL DEFAULT '',
  category_tag VARCHAR(80) NOT NULL DEFAULT 'Projects',
  show_in_gallery BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_project_images_project ON project_images (project_id);

-- 14. Testimonials
CREATE TABLE IF NOT EXISTS testimonials (
  id SERIAL PRIMARY KEY,
  customer_name VARCHAR(120) NOT NULL,
  designation VARCHAR(140) NOT NULL DEFAULT '',
  company_or_project VARCHAR(140) NOT NULL DEFAULT '',
  photo_url TEXT NOT NULL DEFAULT '',
  review_text TEXT NOT NULL,
  rating SMALLINT NOT NULL DEFAULT 5 CHECK (rating BETWEEN 1 AND 5),
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. Enquiries CRM
CREATE TABLE IF NOT EXISTS enquiries (
  id SERIAL PRIMARY KEY,
  customer_name VARCHAR(120) NOT NULL,
  phone VARCHAR(40) NOT NULL,
  email VARCHAR(160) NOT NULL DEFAULT '',
  service_requested VARCHAR(140) NOT NULL DEFAULT 'General enquiry',
  message TEXT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'contacted', 'in_progress', 'converted', 'rejected')),
  internal_notes TEXT NOT NULL DEFAULT '',
  assigned_to_user_id INT REFERENCES admin_users(id) ON DELETE SET NULL,
  source VARCHAR(40) NOT NULL DEFAULT 'website_form',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_enquiries_status_created ON enquiries (status, created_at DESC);

-- 16. Media Library
CREATE TABLE IF NOT EXISTS media_library (
  id SERIAL PRIMARY KEY,
  filename VARCHAR(220) NOT NULL,
  original_name VARCHAR(220) NOT NULL,
  url_path TEXT NOT NULL UNIQUE,
  storage_provider VARCHAR(40) NOT NULL DEFAULT 'local',
  folder VARCHAR(60) NOT NULL DEFAULT 'general',
  mime_type VARCHAR(80) NOT NULL,
  file_size_bytes INT NOT NULL DEFAULT 0,
  width INT,
  height INT,
  alt_text VARCHAR(240) NOT NULL DEFAULT '',
  uploaded_by INT REFERENCES admin_users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. Navigation Items (Header & Footer)
CREATE TABLE IF NOT EXISTS navigation_items (
  id SERIAL PRIMARY KEY,
  location VARCHAR(24) NOT NULL CHECK (location IN ('header', 'footer')),
  label VARCHAR(80) NOT NULL,
  url VARCHAR(220) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  open_in_new_tab BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 18. Site Visits (Privacy-conscious visitor analytics)
CREATE TABLE IF NOT EXISTS site_visits (
  id SERIAL PRIMARY KEY,
  path VARCHAR(160) NOT NULL DEFAULT '/',
  referrer_domain VARCHAR(140) NOT NULL DEFAULT '',
  user_agent_type VARCHAR(32) NOT NULL DEFAULT 'desktop',
  visited_on DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_site_visits_date ON site_visits (visited_on DESC);

-- 19. Admin Activity Logs
CREATE TABLE IF NOT EXISTS activity_logs (
  id SERIAL PRIMARY KEY,
  admin_user_id INT REFERENCES admin_users(id) ON DELETE SET NULL,
  admin_email VARCHAR(160) NOT NULL DEFAULT 'system',
  action VARCHAR(40) NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id VARCHAR(60) NOT NULL DEFAULT '',
  summary TEXT NOT NULL,
  ip_address VARCHAR(64) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON activity_logs (created_at DESC);
