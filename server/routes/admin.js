import express from 'express';
import bcrypt from 'bcryptjs';
import { query, withTransaction } from '../config/db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { verifyCsrf } from '../middleware/csrf.js';
import { processAndStoreUploadedFile, uploadMiddleware } from '../middleware/upload.js';
import {
  cleanBool,
  cleanInt,
  cleanStr,
  getClientIp,
  isValidEmail,
  sanitizeHexColor,
  sanitizeUrl,
  toSlug,
} from '../middleware/validate.js';
import { logActivity } from '../services/activity.js';
import { storageProvider } from '../services/storage.js';

const router = express.Router();

// Protect every /api/admin/* route with active session + CSRF on mutations
router.use(requireAuth);
router.use(verifyCsrf);

const ALLOWED_FOLDERS = new Set([
  'general',
  'hero',
  'about',
  'services',
  'projects',
  'testimonials',
  'team',
  'branding',
]);

/* ==========================================================================
   1. Dashboard Overview & Analytics
   ========================================================================== */
router.get('/dashboard', async (_req, res, next) => {
  try {
    const [
      visitorsTotal,
      visitors7d,
      enquiriesCounts,
      projectsCounts,
      servicesCounts,
      testimonialsCounts,
      mediaCounts,
      recentEnquiries,
      recentActivities,
    ] = await Promise.all([
      query('SELECT COUNT(*)::int AS total FROM site_visits'),
      query(`
        SELECT d::date AS day, COALESCE(COUNT(v.id), 0)::int AS visits
        FROM generate_series(CURRENT_DATE - INTERVAL '6 days', CURRENT_DATE, '1 day') AS d
        LEFT JOIN site_visits v ON v.visited_on = d::date
        GROUP BY d::date
        ORDER BY d::date ASC
      `),
      query(`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE status = 'new')::int AS new_count,
          COUNT(*) FILTER (WHERE status = 'contacted')::int AS contacted_count,
          COUNT(*) FILTER (WHERE status = 'in_progress')::int AS in_progress_count,
          COUNT(*) FILTER (WHERE status = 'converted')::int AS converted_count,
          COUNT(*) FILTER (WHERE status = 'rejected')::int AS rejected_count
        FROM enquiries
      `),
      query(`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE is_published = TRUE)::int AS published
        FROM projects
      `),
      query(`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE is_published = TRUE)::int AS published
        FROM services
      `),
      query(`
        SELECT COUNT(*)::int AS total,
               COUNT(*) FILTER (WHERE is_enabled = TRUE)::int AS enabled
        FROM testimonials
      `),
      query('SELECT COUNT(*)::int AS total FROM media_library'),
      query(`
        SELECT e.id, e.customer_name, e.phone, e.email, e.service_requested, e.status, e.created_at
        FROM enquiries e
        ORDER BY e.created_at DESC
        LIMIT 6
      `),
      query(`
        SELECT id, admin_email, action, entity_type, entity_id, summary, created_at
        FROM activity_logs
        ORDER BY created_at DESC
        LIMIT 10
      `),
    ]);

    res.json({
      stats: {
        totalVisitors: visitorsTotal.rows[0].total,
        totalEnquiries: enquiriesCounts.rows[0].total,
        newEnquiries: enquiriesCounts.rows[0].new_count,
        enquiryBreakdown: enquiriesCounts.rows[0],
        totalProjects: projectsCounts.rows[0].total,
        publishedProjects: projectsCounts.rows[0].published,
        totalServices: servicesCounts.rows[0].total,
        publishedServices: servicesCounts.rows[0].published,
        totalTestimonials: testimonialsCounts.rows[0].total,
        enabledTestimonials: testimonialsCounts.rows[0].enabled,
        totalMedia: mediaCounts.rows[0].total,
      },
      visitorsChart: visitors7d.rows,
      recentEnquiries: recentEnquiries.rows,
      recentActivities: recentActivities.rows,
    });
  } catch (err) {
    next(err);
  }
});

/* ==========================================================================
   2. Homepage Management (Content, Sections, Stats)
   ========================================================================== */
router.get('/homepage', async (_req, res, next) => {
  try {
    const [contentRes, sectionsRes, statsRes] = await Promise.all([
      query('SELECT * FROM homepage_content WHERE id = 1'),
      query('SELECT * FROM homepage_sections ORDER BY sort_order ASC, id ASC'),
      query('SELECT * FROM homepage_stats ORDER BY sort_order ASC, id ASC'),
    ]);
    res.json({
      content: contentRes.rows[0] || {},
      sections: sectionsRes.rows,
      stats: statsRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/homepage', async (req, res, next) => {
  try {
    const b = req.body || {};
    const { rows } = await query(
      `UPDATE homepage_content SET
        hero_eyebrow = $1,
        hero_title = $2,
        hero_tagline_prefix = $3,
        hero_tagline_highlight = $4,
        hero_description = $5,
        hero_image_url = $6,
        hero_cta_primary_text = $7,
        hero_cta_primary_url = $8,
        hero_cta_secondary_text = $9,
        hero_cta_secondary_url = $10,
        spec_card_kicker = $11,
        spec_card_location = $12,
        banner_eyebrow = $13,
        banner_title = $14,
        banner_cta_text = $15,
        banner_cta_url = $16,
        updated_at = NOW()
       WHERE id = 1
       RETURNING *`,
      [
        cleanStr(b.hero_eyebrow, 160),
        cleanStr(b.hero_title, 120),
        cleanStr(b.hero_tagline_prefix, 140),
        cleanStr(b.hero_tagline_highlight, 140),
        cleanStr(b.hero_description, 1000),
        sanitizeUrl(b.hero_image_url, 'assets/images/hero-construction-pro.jpg'),
        cleanStr(b.hero_cta_primary_text, 80),
        sanitizeUrl(b.hero_cta_primary_url, '#contact'),
        cleanStr(b.hero_cta_secondary_text, 80),
        sanitizeUrl(b.hero_cta_secondary_url, '#projects'),
        cleanStr(b.spec_card_kicker, 100),
        cleanStr(b.spec_card_location, 120),
        cleanStr(b.banner_eyebrow, 140),
        cleanStr(b.banner_title, 180),
        cleanStr(b.banner_cta_text, 80),
        sanitizeUrl(b.banner_cta_url, '#contact-form-heading'),
      ]
    );

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'UPDATE',
      entityType: 'homepage_content',
      entityId: '1',
      summary: 'Updated hero content and planning CTA banner',
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, content: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.put('/sections', async (req, res, next) => {
  try {
    const sections = Array.isArray(req.body?.sections) ? req.body.sections : [];
    if (!sections.length) {
      return res.status(400).json({ error: 'Sections array is required.' });
    }

    await withTransaction(async (client) => {
      for (const sec of sections) {
        await client.query(
          `UPDATE homepage_sections SET
            eyebrow = $1,
            heading = $2,
            subheading = $3,
            is_visible = $4,
            sort_order = $5,
            updated_at = NOW()
           WHERE id = $6`,
          [
            cleanStr(sec.eyebrow, 140),
            cleanStr(sec.heading, 200),
            cleanStr(sec.subheading, 1000),
            cleanBool(sec.is_visible, true),
            cleanInt(sec.sort_order, 1, 0, 1000),
            cleanInt(sec.id, 0, 1, 100000),
          ]
        );
      }
    });

    const { rows } = await query('SELECT * FROM homepage_sections ORDER BY sort_order ASC, id ASC');
    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'UPDATE',
      entityType: 'homepage_sections',
      entityId: 'bulk',
      summary: 'Updated homepage section visibility, headings, and display order',
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, sections: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/stats', async (req, res, next) => {
  try {
    const label = cleanStr(req.body?.label, 100);
    const value = cleanStr(req.body?.value, 40);
    const note = cleanStr(req.body?.note, 220);
    const sortOrder = cleanInt(req.body?.sort_order, 10, 0, 1000);
    const isVisible = cleanBool(req.body?.is_visible, true);

    if (!label || !value) {
      return res.status(400).json({ error: 'Stat label and value are required.' });
    }

    const { rows } = await query(
      `INSERT INTO homepage_stats (label, value, note, sort_order, is_visible)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [label, value, note, sortOrder, isVisible]
    );

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'CREATE',
      entityType: 'homepage_stat',
      entityId: String(rows[0].id),
      summary: `Added statistic "${label}: ${value}"`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ ok: true, stat: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.put('/stats/:id', async (req, res, next) => {
  try {
    const id = cleanInt(req.params.id, 0, 1, 1000000);
    const label = cleanStr(req.body?.label, 100);
    const value = cleanStr(req.body?.value, 40);
    const note = cleanStr(req.body?.note, 220);
    const sortOrder = cleanInt(req.body?.sort_order, 1, 0, 1000);
    const isVisible = cleanBool(req.body?.is_visible, true);

    if (!label || !value) {
      return res.status(400).json({ error: 'Stat label and value are required.' });
    }

    const { rows } = await query(
      `UPDATE homepage_stats SET label=$1, value=$2, note=$3, sort_order=$4, is_visible=$5, updated_at=NOW()
       WHERE id=$6 RETURNING *`,
      [label, value, note, sortOrder, isVisible, id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Statistic not found.' });

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'UPDATE',
      entityType: 'homepage_stat',
      entityId: String(id),
      summary: `Updated statistic "${label}: ${value}"`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, stat: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/stats/:id', async (req, res, next) => {
  try {
    const id = cleanInt(req.params.id, 0, 1, 1000000);
    const { rows } = await query('DELETE FROM homepage_stats WHERE id = $1 RETURNING label', [id]);
    if (!rows[0]) return res.status(404).json({ error: 'Statistic not found.' });

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'DELETE',
      entityType: 'homepage_stat',
      entityId: String(id),
      summary: `Deleted statistic "${rows[0].label}"`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/* ==========================================================================
   3. About Us & Team Members
   ========================================================================== */
router.get('/about', async (_req, res, next) => {
  try {
    const [aboutRes, teamRes] = await Promise.all([
      query('SELECT * FROM about_content WHERE id = 1'),
      query('SELECT * FROM team_members ORDER BY sort_order ASC, id ASC'),
    ]);
    res.json({ about: aboutRes.rows[0] || {}, team: teamRes.rows });
  } catch (err) {
    next(err);
  }
});

router.put('/about', async (req, res, next) => {
  try {
    const b = req.body || {};
    const values = Array.isArray(b.values_json)
      ? b.values_json
          .map((v) => ({
            title: cleanStr(v?.title, 120),
            subtitle: cleanStr(v?.subtitle, 200),
          }))
          .filter((v) => v.title)
      : [];

    const phases = Array.isArray(b.execution_phases_json)
      ? b.execution_phases_json.map((p, idx) => ({
          id: cleanStr(p?.id || `phase-${idx + 1}`, 40),
          tabLabel: cleanStr(p?.tabLabel, 80),
          stages: Array.isArray(p?.stages)
            ? p.stages.map((s) => ({
                num: cleanStr(s?.num, 30),
                title: cleanStr(s?.title, 100),
                desc: cleanStr(s?.desc, 400),
              }))
            : [],
        }))
      : null;

    const { rows } = await query(
      `UPDATE about_content SET
        eyebrow = $1,
        heading = $2,
        introduction = $3,
        history = $4,
        established_year = $5,
        founders_summary = $6,
        image_url = $7,
        vision_eyebrow = $8,
        vision_title = $9,
        vision_text = $10,
        mission_eyebrow = $11,
        mission_title = $12,
        mission_text = $13,
        values_json = $14::jsonb,
        execution_phases_json = COALESCE($15::jsonb, execution_phases_json),
        updated_at = NOW()
       WHERE id = 1
       RETURNING *`,
      [
        cleanStr(b.eyebrow, 120),
        cleanStr(b.heading, 200),
        cleanStr(b.introduction, 2000),
        cleanStr(b.history, 2000),
        cleanStr(b.established_year, 20),
        cleanStr(b.founders_summary, 400),
        sanitizeUrl(b.image_url, 'assets/images/about-construction-team.jpg'),
        cleanStr(b.vision_eyebrow, 100),
        cleanStr(b.vision_title, 180),
        cleanStr(b.vision_text, 1500),
        cleanStr(b.mission_eyebrow, 100),
        cleanStr(b.mission_title, 180),
        cleanStr(b.mission_text, 1500),
        JSON.stringify(values),
        phases ? JSON.stringify(phases) : null,
      ]
    );

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'UPDATE',
      entityType: 'about_content',
      entityId: '1',
      summary: 'Updated About Us, Vision, Mission, Values, or Execution Workflow',
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, about: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.post('/team', async (req, res, next) => {
  try {
    const b = req.body || {};
    const name = cleanStr(b.name, 140);
    const roleTitle = cleanStr(b.role_title, 180);
    if (!name || !roleTitle) {
      return res.status(400).json({ error: 'Member name and role title are required.' });
    }
    const { rows } = await query(
      `INSERT INTO team_members (name, role_title, qualification, bio, photo_url, is_founder, sort_order, is_visible)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [
        name,
        roleTitle,
        cleanStr(b.qualification, 140),
        cleanStr(b.bio, 1200),
        sanitizeUrl(b.photo_url, 'assets/images/shadan-khan.jpg'),
        cleanBool(b.is_founder, false),
        cleanInt(b.sort_order, 10, 0, 1000),
        cleanBool(b.is_visible, true),
      ]
    );

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'CREATE',
      entityType: 'team_member',
      entityId: String(rows[0].id),
      summary: `Added team member "${name}"`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ ok: true, member: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.put('/team/:id', async (req, res, next) => {
  try {
    const id = cleanInt(req.params.id, 0, 1, 1000000);
    const b = req.body || {};
    const name = cleanStr(b.name, 140);
    const roleTitle = cleanStr(b.role_title, 180);
    if (!name || !roleTitle) {
      return res.status(400).json({ error: 'Member name and role title are required.' });
    }
    const { rows } = await query(
      `UPDATE team_members SET
        name=$1, role_title=$2, qualification=$3, bio=$4, photo_url=$5,
        is_founder=$6, sort_order=$7, is_visible=$8, updated_at=NOW()
       WHERE id=$9 RETURNING *`,
      [
        name,
        roleTitle,
        cleanStr(b.qualification, 140),
        cleanStr(b.bio, 1200),
        sanitizeUrl(b.photo_url, 'assets/images/shadan-khan.jpg'),
        cleanBool(b.is_founder, false),
        cleanInt(b.sort_order, 1, 0, 1000),
        cleanBool(b.is_visible, true),
        id,
      ]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Team member not found.' });

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'UPDATE',
      entityType: 'team_member',
      entityId: String(id),
      summary: `Updated team member "${name}"`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, member: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/team/:id', async (req, res, next) => {
  try {
    const id = cleanInt(req.params.id, 0, 1, 1000000);
    const { rows } = await query('DELETE FROM team_members WHERE id=$1 RETURNING name', [id]);
    if (!rows[0]) return res.status(404).json({ error: 'Team member not found.' });

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'DELETE',
      entityType: 'team_member',
      entityId: String(id),
      summary: `Removed team member "${rows[0].name}"`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/* ==========================================================================
   4. Services Management (Complete CRUD)
   ========================================================================== */
router.get('/services', async (_req, res, next) => {
  try {
    const { rows } = await query('SELECT * FROM services ORDER BY sort_order ASC, id ASC');
    res.json({ services: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/services', async (req, res, next) => {
  try {
    const b = req.body || {};
    const title = cleanStr(b.title, 140);
    const shortDesc = cleanStr(b.short_description, 600);
    if (!title || !shortDesc) {
      return res.status(400).json({ error: 'Service title and short description are required.' });
    }
    const slug = `${toSlug(b.slug || title, 'service')}-${Math.floor(Math.random() * 900 + 100)}`;

    const { rows } = await query(
      `INSERT INTO services (
        service_number, title, slug, short_description, detailed_description,
        icon_name, image_url, is_featured, is_published, sort_order
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [
        cleanStr(b.service_number || '08', 24),
        title,
        slug,
        shortDesc,
        cleanStr(b.detailed_description, 2500),
        cleanStr(b.icon_name || 'layers', 60),
        sanitizeUrl(b.image_url, 'assets/images/new-construction.jpg'),
        cleanBool(b.is_featured, true),
        cleanBool(b.is_published, true),
        cleanInt(b.sort_order, 10, 0, 1000),
      ]
    );

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'CREATE',
      entityType: 'service',
      entityId: String(rows[0].id),
      summary: `Created service "${title}"`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ ok: true, service: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.put('/services/:id', async (req, res, next) => {
  try {
    const id = cleanInt(req.params.id, 0, 1, 1000000);
    const b = req.body || {};
    const title = cleanStr(b.title, 140);
    const shortDesc = cleanStr(b.short_description, 600);
    if (!title || !shortDesc) {
      return res.status(400).json({ error: 'Service title and short description are required.' });
    }

    const { rows } = await query(
      `UPDATE services SET
        service_number=$1, title=$2, short_description=$3, detailed_description=$4,
        icon_name=$5, image_url=$6, is_featured=$7, is_published=$8, sort_order=$9, updated_at=NOW()
       WHERE id=$10 RETURNING *`,
      [
        cleanStr(b.service_number || '01', 24),
        title,
        shortDesc,
        cleanStr(b.detailed_description, 2500),
        cleanStr(b.icon_name || 'layers', 60),
        sanitizeUrl(b.image_url, 'assets/images/new-construction.jpg'),
        cleanBool(b.is_featured, true),
        cleanBool(b.is_published, true),
        cleanInt(b.sort_order, 1, 0, 1000),
        id,
      ]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Service not found.' });

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'UPDATE',
      entityType: 'service',
      entityId: String(id),
      summary: `Updated service "${title}"`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, service: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/services/:id', async (req, res, next) => {
  try {
    const id = cleanInt(req.params.id, 0, 1, 1000000);
    const { rows } = await query('DELETE FROM services WHERE id=$1 RETURNING title', [id]);
    if (!rows[0]) return res.status(404).json({ error: 'Service not found.' });

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'DELETE',
      entityType: 'service',
      entityId: String(id),
      summary: `Deleted service "${rows[0].title}"`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/* ==========================================================================
   5. Projects & Multi-Image Portfolio Gallery
   ========================================================================== */
router.get('/projects', async (_req, res, next) => {
  try {
    const [projRes, imgRes] = await Promise.all([
      query('SELECT * FROM projects ORDER BY sort_order ASC, id ASC'),
      query('SELECT * FROM project_images ORDER BY sort_order ASC, id ASC'),
    ]);

    const imgsByProject = new Map();
    const standaloneGallery = [];
    for (const img of imgRes.rows) {
      if (img.project_id) {
        if (!imgsByProject.has(img.project_id)) imgsByProject.set(img.project_id, []);
        imgsByProject.get(img.project_id).push(img);
      } else {
        standaloneGallery.push(img);
      }
    }

    const projects = projRes.rows.map((p) => ({
      ...p,
      images: imgsByProject.get(p.id) || [],
    }));

    res.json({ projects, standaloneGallery });
  } catch (err) {
    next(err);
  }
});

router.post('/projects', async (req, res, next) => {
  try {
    const b = req.body || {};
    const title = cleanStr(b.title, 160);
    if (!title) return res.status(400).json({ error: 'Project title is required.' });

    const coverUrl = sanitizeUrl(b.cover_image_url, 'assets/images/arun-goyel-project.jpg');
    const slug = `${toSlug(title, 'project')}-${Math.floor(Math.random() * 900 + 100)}`;

    const created = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO projects (
          title, slug, location, category, scope_badge, description,
          completion_date, status, cover_image_url, is_featured, is_published, sort_order
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
        [
          title,
          slug,
          cleanStr(b.location, 160),
          cleanStr(b.category || 'Projects', 80),
          cleanStr(b.scope_badge, 120),
          cleanStr(b.description, 2500),
          cleanStr(b.completion_date, 40),
          cleanStr(b.status || 'Completed', 40),
          coverUrl,
          cleanBool(b.is_featured, false),
          cleanBool(b.is_published, true),
          cleanInt(b.sort_order, 10, 0, 1000),
        ]
      );
      const proj = rows[0];

      const galleryList = Array.isArray(b.images) && b.images.length > 0
        ? b.images
        : [{ image_url: coverUrl, caption: title, category_tag: cleanStr(b.category || 'Projects', 80), show_in_gallery: true }];

      const insertedImgs = [];
      let order = 1;
      for (const img of galleryList) {
        const imgUrl = sanitizeUrl(img?.image_url || img, '');
        if (!imgUrl) continue;
        const { rows: imgRows } = await client.query(
          `INSERT INTO project_images (project_id, image_url, caption, category_tag, show_in_gallery, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
          [
            proj.id,
            imgUrl,
            cleanStr(img?.caption || title, 200),
            cleanStr(img?.category_tag || b.category || 'Projects', 80),
            cleanBool(img?.show_in_gallery, true),
            order++,
          ]
        );
        insertedImgs.push(imgRows[0]);
      }

      return { ...proj, images: insertedImgs };
    });

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'CREATE',
      entityType: 'project',
      entityId: String(created.id),
      summary: `Created project "${title}" (${created.images.length} gallery image(s))`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ ok: true, project: created });
  } catch (err) {
    next(err);
  }
});

router.put('/projects/:id', async (req, res, next) => {
  try {
    const id = cleanInt(req.params.id, 0, 1, 1000000);
    const b = req.body || {};
    const title = cleanStr(b.title, 160);
    if (!title) return res.status(400).json({ error: 'Project title is required.' });

    const coverUrl = sanitizeUrl(b.cover_image_url, 'assets/images/arun-goyel-project.jpg');

    const updated = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `UPDATE projects SET
          title=$1, location=$2, category=$3, scope_badge=$4, description=$5,
          completion_date=$6, status=$7, cover_image_url=$8,
          is_featured=$9, is_published=$10, sort_order=$11, updated_at=NOW()
         WHERE id=$12 RETURNING *`,
        [
          title,
          cleanStr(b.location, 160),
          cleanStr(b.category || 'Projects', 80),
          cleanStr(b.scope_badge, 120),
          cleanStr(b.description, 2500),
          cleanStr(b.completion_date, 40),
          cleanStr(b.status || 'Completed', 40),
          coverUrl,
          cleanBool(b.is_featured, false),
          cleanBool(b.is_published, true),
          cleanInt(b.sort_order, 1, 0, 1000),
          id,
        ]
      );
      if (!rows[0]) return null;

      if (Array.isArray(b.images)) {
        await client.query('DELETE FROM project_images WHERE project_id = $1', [id]);
        let order = 1;
        for (const img of b.images) {
          const imgUrl = sanitizeUrl(img?.image_url || img, '');
          if (!imgUrl) continue;
          await client.query(
            `INSERT INTO project_images (project_id, image_url, caption, category_tag, show_in_gallery, sort_order)
             VALUES ($1,$2,$3,$4,$5,$6)`,
            [
              id,
              imgUrl,
              cleanStr(img?.caption || title, 200),
              cleanStr(img?.category_tag || b.category || 'Projects', 80),
              cleanBool(img?.show_in_gallery, true),
              order++,
            ]
          );
        }
      }

      const { rows: imgs } = await client.query(
        'SELECT * FROM project_images WHERE project_id = $1 ORDER BY sort_order ASC, id ASC',
        [id]
      );
      return { ...rows[0], images: imgs };
    });

    if (!updated) return res.status(404).json({ error: 'Project not found.' });

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'UPDATE',
      entityType: 'project',
      entityId: String(id),
      summary: `Updated project "${title}"`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, project: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/projects/:id', async (req, res, next) => {
  try {
    const id = cleanInt(req.params.id, 0, 1, 1000000);
    const { rows } = await query('DELETE FROM projects WHERE id=$1 RETURNING title', [id]);
    if (!rows[0]) return res.status(404).json({ error: 'Project not found.' });

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'DELETE',
      entityType: 'project',
      entityId: String(id),
      summary: `Deleted project "${rows[0].title}"`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/gallery-images', async (req, res, next) => {
  try {
    const b = req.body || {};
    const imageUrl = sanitizeUrl(b.image_url, '');
    const caption = cleanStr(b.caption, 200);
    if (!imageUrl || !caption) {
      return res.status(400).json({ error: 'Image URL and caption are required.' });
    }
    const projectId = b.project_id ? cleanInt(b.project_id, null, 1, 1000000) : null;

    const { rows } = await query(
      `INSERT INTO project_images (project_id, image_url, caption, category_tag, show_in_gallery, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [
        projectId,
        imageUrl,
        caption,
        cleanStr(b.category_tag || 'Projects', 80),
        cleanBool(b.show_in_gallery, true),
        cleanInt(b.sort_order, 10, 0, 1000),
      ]
    );

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'CREATE',
      entityType: 'gallery_image',
      entityId: String(rows[0].id),
      summary: `Added gallery photo "${caption}"`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ ok: true, image: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/project-images/:id', async (req, res, next) => {
  try {
    const id = cleanInt(req.params.id, 0, 1, 1000000);
    const { rows } = await query('DELETE FROM project_images WHERE id=$1 RETURNING caption', [id]);
    if (!rows[0]) return res.status(404).json({ error: 'Gallery image not found.' });

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'DELETE',
      entityType: 'gallery_image',
      entityId: String(id),
      summary: `Removed gallery image "${rows[0].caption}"`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/* ==========================================================================
   6. Testimonials Management
   ========================================================================== */
router.get('/testimonials', async (_req, res, next) => {
  try {
    const { rows } = await query('SELECT * FROM testimonials ORDER BY sort_order ASC, id ASC');
    res.json({ testimonials: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/testimonials', async (req, res, next) => {
  try {
    const b = req.body || {};
    const customerName = cleanStr(b.customer_name, 120);
    const reviewText = cleanStr(b.review_text, 1500);
    if (!customerName || !reviewText) {
      return res.status(400).json({ error: 'Customer name and review text are required.' });
    }

    const { rows } = await query(
      `INSERT INTO testimonials (
        customer_name, designation, company_or_project, photo_url, review_text, rating, is_enabled, sort_order
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [
        customerName,
        cleanStr(b.designation, 140),
        cleanStr(b.company_or_project, 140),
        sanitizeUrl(b.photo_url, ''),
        reviewText,
        cleanInt(b.rating, 5, 1, 5),
        cleanBool(b.is_enabled, true),
        cleanInt(b.sort_order, 10, 0, 1000),
      ]
    );

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'CREATE',
      entityType: 'testimonial',
      entityId: String(rows[0].id),
      summary: `Added testimonial from "${customerName}"`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ ok: true, testimonial: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.put('/testimonials/:id', async (req, res, next) => {
  try {
    const id = cleanInt(req.params.id, 0, 1, 1000000);
    const b = req.body || {};
    const customerName = cleanStr(b.customer_name, 120);
    const reviewText = cleanStr(b.review_text, 1500);
    if (!customerName || !reviewText) {
      return res.status(400).json({ error: 'Customer name and review text are required.' });
    }

    const { rows } = await query(
      `UPDATE testimonials SET
        customer_name=$1, designation=$2, company_or_project=$3, photo_url=$4,
        review_text=$5, rating=$6, is_enabled=$7, sort_order=$8, updated_at=NOW()
       WHERE id=$9 RETURNING *`,
      [
        customerName,
        cleanStr(b.designation, 140),
        cleanStr(b.company_or_project, 140),
        sanitizeUrl(b.photo_url, ''),
        reviewText,
        cleanInt(b.rating, 5, 1, 5),
        cleanBool(b.is_enabled, true),
        cleanInt(b.sort_order, 1, 0, 1000),
        id,
      ]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Testimonial not found.' });

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'UPDATE',
      entityType: 'testimonial',
      entityId: String(id),
      summary: `Updated testimonial from "${customerName}"`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, testimonial: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/testimonials/:id', async (req, res, next) => {
  try {
    const id = cleanInt(req.params.id, 0, 1, 1000000);
    const { rows } = await query('DELETE FROM testimonials WHERE id=$1 RETURNING customer_name', [id]);
    if (!rows[0]) return res.status(404).json({ error: 'Testimonial not found.' });

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'DELETE',
      entityType: 'testimonial',
      entityId: String(id),
      summary: `Deleted testimonial from "${rows[0].customer_name}"`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/* ==========================================================================
   7. Enquiries CRM & CSV Export
   ========================================================================== */
function buildEnquiryWhere(qParams) {
  const clauses = [];
  const vals = [];
  let idx = 1;

  const search = cleanStr(qParams.q, 120);
  if (search) {
    clauses.push(`(e.customer_name ILIKE $${idx} OR e.phone ILIKE $${idx} OR e.email ILIKE $${idx} OR e.message ILIKE $${idx})`);
    vals.push(`%${search}%`);
    idx++;
  }
  const status = cleanStr(qParams.status, 32);
  if (status && status !== 'all') {
    clauses.push(`e.status = $${idx}`);
    vals.push(status);
    idx++;
  }
  const service = cleanStr(qParams.service, 140);
  if (service && service !== 'all') {
    clauses.push(`e.service_requested = $${idx}`);
    vals.push(service);
    idx++;
  }
  const dateFrom = cleanStr(qParams.dateFrom, 20);
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
    clauses.push(`e.created_at::date >= $${idx}::date`);
    vals.push(dateFrom);
    idx++;
  }
  const dateTo = cleanStr(qParams.dateTo, 20);
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
    clauses.push(`e.created_at::date <= $${idx}::date`);
    vals.push(dateTo);
    idx++;
  }

  return {
    whereSql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '',
    vals,
    nextIdx: idx,
  };
}

router.get('/enquiries', async (req, res, next) => {
  try {
    const page = cleanInt(req.query.page, 1, 1, 10000);
    const limit = cleanInt(req.query.limit, 15, 1, 100);
    const offset = (page - 1) * limit;

    const { whereSql, vals, nextIdx } = buildEnquiryWhere(req.query);

    const [countRes, rowsRes, assigneesRes] = await Promise.all([
      query(`SELECT COUNT(*)::int AS total FROM enquiries e ${whereSql}`, vals),
      query(
        `SELECT e.*, u.name AS assigned_to_name
         FROM enquiries e
         LEFT JOIN admin_users u ON u.id = e.assigned_to_user_id
         ${whereSql}
         ORDER BY e.created_at DESC
         LIMIT $${nextIdx} OFFSET $${nextIdx + 1}`,
        [...vals, limit, offset]
      ),
      query('SELECT id, name, email FROM admin_users WHERE is_active = TRUE ORDER BY name ASC'),
    ]);

    res.json({
      enquiries: rowsRes.rows,
      total: countRes.rows[0].total,
      page,
      limit,
      assignees: assigneesRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

function csvSafeCell(val) {
  let str = val === null || val === undefined ? '' : String(val);
  // Neutralize Excel/Sheets CSV formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

router.get('/enquiries/export.csv', async (req, res, next) => {
  try {
    const { whereSql, vals } = buildEnquiryWhere(req.query);
    const { rows } = await query(
      `SELECT e.id, e.customer_name, e.phone, e.email, e.service_requested,
              e.message, e.status, e.internal_notes, u.name AS assigned_to_name, e.created_at
       FROM enquiries e
       LEFT JOIN admin_users u ON u.id = e.assigned_to_user_id
       ${whereSql}
       ORDER BY e.created_at DESC`,
      vals
    );

    const headers = [
      'ID',
      'Customer Name',
      'Phone',
      'Email',
      'Service Requested',
      'Message',
      'Status',
      'Assigned To',
      'Internal Notes',
      'Submitted At',
    ];
    const csvLines = [
      headers.map(csvSafeCell).join(','),
      ...rows.map((r) =>
        [
          r.id,
          r.customer_name,
          r.phone,
          r.email,
          r.service_requested,
          r.message,
          r.status,
          r.assigned_to_name || '',
          r.internal_notes,
          new Date(r.created_at).toISOString(),
        ]
          .map(csvSafeCell)
          .join(',')
      ),
    ];

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'EXPORT',
      entityType: 'enquiries_csv',
      entityId: String(rows.length),
      summary: `Exported ${rows.length} enquiry record(s) to CSV`,
      ipAddress: getClientIp(req),
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="redbond-enquiries.csv"');
    res.send(csvLines.join('\r\n'));
  } catch (err) {
    next(err);
  }
});

router.patch('/enquiries/:id', async (req, res, next) => {
  try {
    const id = cleanInt(req.params.id, 0, 1, 1000000);
    const status = cleanStr(req.body?.status, 32);
    const allowedStatuses = ['new', 'contacted', 'in_progress', 'converted', 'rejected'];
    if (status && !allowedStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid enquiry status.' });
    }

    const assignedId = req.body?.assigned_to_user_id
      ? cleanInt(req.body.assigned_to_user_id, null, 1, 1000000)
      : null;
    const notes = cleanStr(req.body?.internal_notes, 2000);

    const { rows } = await query(
      `UPDATE enquiries SET
        status = COALESCE(NULLIF($1, ''), status),
        internal_notes = $2,
        assigned_to_user_id = $3,
        updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [status, notes, assignedId, id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Enquiry not found.' });

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'UPDATE',
      entityType: 'enquiry',
      entityId: String(id),
      summary: `Updated enquiry #${id} (${rows[0].customer_name}) -> status: ${rows[0].status}`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, enquiry: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/enquiries/:id', requireRole('super_admin'), async (req, res, next) => {
  try {
    const id = cleanInt(req.params.id, 0, 1, 1000000);
    const { rows } = await query('DELETE FROM enquiries WHERE id=$1 RETURNING customer_name', [id]);
    if (!rows[0]) return res.status(404).json({ error: 'Enquiry not found.' });

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'DELETE',
      entityType: 'enquiry',
      entityId: String(id),
      summary: `Deleted enquiry #${id} (${rows[0].customer_name})`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/* ==========================================================================
   8. Media Library (Upload, Search, Folders, Delete)
   ========================================================================== */
router.get('/media', async (req, res, next) => {
  try {
    const folder = cleanStr(req.query.folder, 60);
    const search = cleanStr(req.query.q, 120);
    const page = cleanInt(req.query.page, 1, 1, 10000);
    const limit = cleanInt(req.query.limit, 24, 1, 100);
    const offset = (page - 1) * limit;

    const clauses = [];
    const vals = [];
    let idx = 1;

    if (folder && folder !== 'all') {
      clauses.push(`folder = $${idx}`);
      vals.push(folder);
      idx++;
    }
    if (search) {
      clauses.push(`(original_name ILIKE $${idx} OR alt_text ILIKE $${idx} OR url_path ILIKE $${idx})`);
      vals.push(`%${search}%`);
      idx++;
    }

    const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

    const [countRes, listRes, folderCounts] = await Promise.all([
      query(`SELECT COUNT(*)::int AS total FROM media_library ${whereSql}`, vals),
      query(
        `SELECT * FROM media_library ${whereSql} ORDER BY created_at DESC, id DESC LIMIT $${idx} OFFSET $${idx + 1}`,
        [...vals, limit, offset]
      ),
      query('SELECT folder, COUNT(*)::int AS cnt FROM media_library GROUP BY folder ORDER BY folder ASC'),
    ]);

    res.json({
      media: listRes.rows,
      total: countRes.rows[0].total,
      page,
      limit,
      folders: folderCounts.rows,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/media/upload', uploadMiddleware.array('files', 12), async (req, res, next) => {
  try {
    const files = req.files || [];
    if (!files.length) {
      return res.status(400).json({ error: 'Please select at least one image file to upload.' });
    }

    const requestedFolder = cleanStr(req.body?.folder || 'general', 60);
    const folder = ALLOWED_FOLDERS.has(requestedFolder) ? requestedFolder : 'general';
    const customAlt = cleanStr(req.body?.alt_text, 240);

    const savedItems = [];
    for (const file of files) {
      const meta = await processAndStoreUploadedFile(file);
      const altText =
        customAlt ||
        meta.originalName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 200);

      const { rows } = await query(
        `INSERT INTO media_library (
          filename, original_name, url_path, storage_provider, folder,
          mime_type, file_size_bytes, width, height, alt_text, uploaded_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
        [
          meta.filename,
          meta.originalName,
          meta.urlPath,
          meta.storageProvider,
          folder,
          meta.mimeType,
          meta.fileSizeBytes,
          meta.width,
          meta.height,
          altText,
          req.admin.id,
        ]
      );
      savedItems.push(rows[0]);
    }

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'CREATE',
      entityType: 'media_library',
      entityId: savedItems.map((m) => m.id).join(','),
      summary: `Uploaded ${savedItems.length} image(s) to folder "${folder}"`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ ok: true, media: savedItems });
  } catch (err) {
    next(err);
  }
});

router.patch('/media/:id', async (req, res, next) => {
  try {
    const id = cleanInt(req.params.id, 0, 1, 1000000);
    const folder = cleanStr(req.body?.folder, 60);
    const safeFolder = ALLOWED_FOLDERS.has(folder) ? folder : 'general';
    const altText = cleanStr(req.body?.alt_text, 240);

    const { rows } = await query(
      'UPDATE media_library SET folder=$1, alt_text=$2 WHERE id=$3 RETURNING *',
      [safeFolder, altText, id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Media item not found.' });

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'UPDATE',
      entityType: 'media_library',
      entityId: String(id),
      summary: `Updated media metadata for "${rows[0].original_name}"`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, media: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/media/:id', async (req, res, next) => {
  try {
    const id = cleanInt(req.params.id, 0, 1, 1000000);
    const { rows } = await query('DELETE FROM media_library WHERE id=$1 RETURNING *', [id]);
    if (!rows[0]) return res.status(404).json({ error: 'Media item not found.' });

    await storageProvider.deleteByUrlPath(rows[0].url_path);

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'DELETE',
      entityType: 'media_library',
      entityId: String(id),
      summary: `Deleted media "${rows[0].original_name}" (${rows[0].url_path})`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/* ==========================================================================
   9. Navigation Management
   ========================================================================== */
router.get('/navigation', async (_req, res, next) => {
  try {
    const { rows } = await query('SELECT * FROM navigation_items ORDER BY location ASC, sort_order ASC, id ASC');
    res.json({ items: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/navigation', async (req, res, next) => {
  try {
    const b = req.body || {};
    const location = b.location === 'footer' ? 'footer' : 'header';
    const label = cleanStr(b.label, 80);
    const url = sanitizeUrl(b.url, '');
    if (!label || !url) {
      return res.status(400).json({ error: 'Navigation label and valid URL are required.' });
    }

    const { rows } = await query(
      `INSERT INTO navigation_items (location, label, url, sort_order, is_enabled, open_in_new_tab)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [
        location,
        label,
        url,
        cleanInt(b.sort_order, 10, 0, 1000),
        cleanBool(b.is_enabled, true),
        cleanBool(b.open_in_new_tab, false),
      ]
    );

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'CREATE',
      entityType: 'navigation_item',
      entityId: String(rows[0].id),
      summary: `Added ${location} navigation link "${label}" -> ${url}`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ ok: true, item: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.put('/navigation/:id', async (req, res, next) => {
  try {
    const id = cleanInt(req.params.id, 0, 1, 1000000);
    const b = req.body || {};
    const location = b.location === 'footer' ? 'footer' : 'header';
    const label = cleanStr(b.label, 80);
    const url = sanitizeUrl(b.url, '');
    if (!label || !url) {
      return res.status(400).json({ error: 'Navigation label and valid URL are required.' });
    }

    const { rows } = await query(
      `UPDATE navigation_items SET
        location=$1, label=$2, url=$3, sort_order=$4, is_enabled=$5, open_in_new_tab=$6, updated_at=NOW()
       WHERE id=$7 RETURNING *`,
      [
        location,
        label,
        url,
        cleanInt(b.sort_order, 1, 0, 1000),
        cleanBool(b.is_enabled, true),
        cleanBool(b.open_in_new_tab, false),
        id,
      ]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Navigation item not found.' });

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'UPDATE',
      entityType: 'navigation_item',
      entityId: String(id),
      summary: `Updated ${location} link "${label}"`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, item: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/navigation/:id', async (req, res, next) => {
  try {
    const id = cleanInt(req.params.id, 0, 1, 1000000);
    const { rows } = await query('DELETE FROM navigation_items WHERE id=$1 RETURNING label', [id]);
    if (!rows[0]) return res.status(404).json({ error: 'Navigation item not found.' });

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'DELETE',
      entityType: 'navigation_item',
      entityId: String(id),
      summary: `Removed navigation link "${rows[0].label}"`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/* ==========================================================================
   10. Website Global Settings & Contact Information
   ========================================================================== */
router.get('/settings', async (_req, res, next) => {
  try {
    const { rows } = await query('SELECT * FROM website_settings WHERE id = 1');
    res.json({ settings: rows[0] || {} });
  } catch (err) {
    next(err);
  }
});

router.put('/settings', requireRole('super_admin'), async (req, res, next) => {
  try {
    const b = req.body || {};
    const social = {
      linkedin: sanitizeUrl(b.linkedin ?? b.social_links?.linkedin, ''),
      instagram: sanitizeUrl(b.instagram ?? b.social_links?.instagram, ''),
      facebook: sanitizeUrl(b.facebook ?? b.social_links?.facebook, ''),
    };
    const theme = {
      primary: sanitizeHexColor(b.theme_primary ?? b.theme_colors?.primary, '#e05319'),
      steelDark: sanitizeHexColor(b.theme_steel_dark ?? b.theme_colors?.steelDark, '#12161b'),
      limestoneBg: sanitizeHexColor(b.theme_limestone_bg ?? b.theme_colors?.limestoneBg, '#f6f4ef'),
      logoBgMode: (b.logo_bg_mode ?? b.theme_colors?.logoBgMode) === 'light-pill' ? 'light-pill' : 'none',
      logoShape: ['circle', 'square'].includes(b.logo_shape ?? b.theme_colors?.logoShape)
        ? (b.logo_shape ?? b.theme_colors?.logoShape)
        : 'rounded',
      logoHideText: cleanBool(b.logo_hide_text ?? b.theme_colors?.logoHideText, false),
    };

    const emailVal = cleanStr(b.email, 160).toLowerCase();
    if (emailVal && !isValidEmail(emailVal)) {
      return res.status(400).json({ error: 'Please provide a valid email address or leave it empty.' });
    }

    const { rows } = await query(
      `UPDATE website_settings SET
        company_name=$1, legal_name=$2, tagline=$3, website_title=$4,
        meta_description=$5, seo_keywords=$6, logo_text=$7, logo_image_url=$8, favicon_url=$9,
        phone=$10, whatsapp_number=$11, whatsapp_enabled=$12, email=$13,
        office_address=$14, city_label=$15, google_maps_embed_url=$16, google_maps_link_url=$17,
        business_hours=$18, company_profile_pdf_url=$19, header_cta_text=$20, header_cta_url=$21,
        footer_tagline=$22, copyright_text=$23, social_links=$24::jsonb, theme_colors=$25::jsonb,
        updated_at=NOW()
       WHERE id = 1 RETURNING *`,
      [
        cleanStr(b.company_name || 'REDBOND', 140),
        cleanStr(b.legal_name || 'REDBOND Engineers & Construction Pvt. Ltd.', 180),
        cleanStr(b.tagline, 220),
        cleanStr(b.website_title, 180),
        cleanStr(b.meta_description, 500),
        cleanStr(b.seo_keywords, 500),
        cleanStr(b.logo_text || 'R', 16),
        sanitizeUrl(b.logo_image_url, ''),
        sanitizeUrl(b.favicon_url, 'assets/favicon.ico'),
        cleanStr(b.phone, 40),
        cleanStr(b.whatsapp_number, 30).replace(/\D/g, ''),
        cleanBool(b.whatsapp_enabled, true),
        emailVal,
        cleanStr(b.office_address, 255),
        cleanStr(b.city_label, 120),
        sanitizeUrl(b.google_maps_embed_url, ''),
        sanitizeUrl(b.google_maps_link_url, ''),
        cleanStr(b.business_hours, 180),
        sanitizeUrl(b.company_profile_pdf_url, 'assets/downloads/redbond-company-profile.pdf'),
        cleanStr(b.header_cta_text || 'Request Quote', 80),
        sanitizeUrl(b.header_cta_url, '#contact'),
        cleanStr(b.footer_tagline, 500),
        cleanStr(b.copyright_text, 200),
        JSON.stringify(social),
        JSON.stringify(theme),
      ]
    );

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'UPDATE',
      entityType: 'website_settings',
      entityId: '1',
      summary: 'Updated global website settings, contact details, SEO, and theme',
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, settings: rows[0] });
  } catch (err) {
    next(err);
  }
});

/* ==========================================================================
   11. Admin Users & Roles Management (Super Admin Only)
   ========================================================================== */
router.get('/users', requireRole('super_admin'), async (_req, res, next) => {
  try {
    const [usersRes, rolesRes] = await Promise.all([
      query(`
        SELECT u.id, u.name, u.email, u.is_active, u.last_login_at, u.created_at,
               r.id AS role_id, r.slug AS role_slug, r.name AS role_name
        FROM admin_users u
        JOIN roles r ON r.id = u.role_id
        ORDER BY u.created_at ASC
      `),
      query('SELECT id, slug, name, permissions FROM roles ORDER BY id ASC'),
    ]);
    res.json({ users: usersRes.rows, roles: rolesRes.rows });
  } catch (err) {
    next(err);
  }
});

router.post('/users', requireRole('super_admin'), async (req, res, next) => {
  try {
    const b = req.body || {};
    const name = cleanStr(b.name, 100);
    const email = cleanStr(b.email, 160).toLowerCase();
    const password = String(b.password || '');
    const roleSlug = b.role_slug === 'super_admin' ? 'super_admin' : 'editor';

    if (!name || !isValidEmail(email)) {
      return res.status(400).json({ error: 'Valid name and email address are required.' });
    }
    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be 8 to 128 characters long.' });
    }

    const { rows: existing } = await query('SELECT id FROM admin_users WHERE email = $1', [email]);
    if (existing.length > 0) {
      return res.status(409).json({ error: 'An admin account with this email already exists.' });
    }

    const { rows: roleRows } = await query('SELECT id FROM roles WHERE slug = $1', [roleSlug]);
    const passwordHash = await bcrypt.hash(password, 12);

    const { rows } = await query(
      `INSERT INTO admin_users (role_id, name, email, password_hash, is_active)
       VALUES ($1,$2,$3,$4,$5)
       RETURNING id, name, email, is_active, created_at`,
      [roleRows[0].id, name, email, passwordHash, cleanBool(b.is_active, true)]
    );

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'CREATE',
      entityType: 'admin_user',
      entityId: String(rows[0].id),
      summary: `Created ${roleSlug} account for ${email}`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ ok: true, user: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.patch('/users/:id', requireRole('super_admin'), async (req, res, next) => {
  try {
    const id = cleanInt(req.params.id, 0, 1, 1000000);
    const b = req.body || {};

    if (id === req.admin.id && (b.is_active === false || b.role_slug === 'editor')) {
      return res.status(400).json({ error: 'You cannot deactivate or demote your own active Super Admin session.' });
    }

    const name = cleanStr(b.name, 100);
    const roleSlug = b.role_slug === 'super_admin' ? 'super_admin' : 'editor';
    const isActive = cleanBool(b.is_active, true);
    const { rows: roleRows } = await query('SELECT id FROM roles WHERE slug = $1', [roleSlug]);

    let passwordSql = '';
    const params = [name, roleRows[0].id, isActive, id];
    if (b.new_password) {
      const pw = String(b.new_password);
      if (pw.length < 8 || pw.length > 128) {
        return res.status(400).json({ error: 'New password must be 8 to 128 characters.' });
      }
      const pwHash = await bcrypt.hash(pw, 12);
      passwordSql = ', password_hash = $5';
      params.push(pwHash);
    }

    const { rows } = await query(
      `UPDATE admin_users SET name=$1, role_id=$2, is_active=$3, updated_at=NOW() ${passwordSql}
       WHERE id=$4 RETURNING id, name, email, is_active`,
      params
    );
    if (!rows[0]) return res.status(404).json({ error: 'Admin user not found.' });

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'UPDATE',
      entityType: 'admin_user',
      entityId: String(id),
      summary: `Updated admin user ${rows[0].email} (role: ${roleSlug}, active: ${isActive})`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, user: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/users/:id', requireRole('super_admin'), async (req, res, next) => {
  try {
    const id = cleanInt(req.params.id, 0, 1, 1000000);
    if (id === req.admin.id) {
      return res.status(400).json({ error: 'You cannot delete your own account.' });
    }
    const { rows } = await query('DELETE FROM admin_users WHERE id=$1 RETURNING email', [id]);
    if (!rows[0]) return res.status(404).json({ error: 'Admin user not found.' });

    await logActivity({
      adminUserId: req.admin.id,
      adminEmail: req.admin.email,
      action: 'DELETE',
      entityType: 'admin_user',
      entityId: String(id),
      summary: `Deleted admin user ${rows[0].email}`,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/* ==========================================================================
   12. Activity Logs
   ========================================================================== */
router.get('/activity-logs', async (req, res, next) => {
  try {
    const page = cleanInt(req.query.page, 1, 1, 10000);
    const limit = cleanInt(req.query.limit, 25, 1, 100);
    const offset = (page - 1) * limit;
    const actionFilter = cleanStr(req.query.action, 40);
    const search = cleanStr(req.query.q, 120);

    const clauses = [];
    const vals = [];
    let idx = 1;

    if (actionFilter && actionFilter !== 'all') {
      clauses.push(`action = $${idx}`);
      vals.push(actionFilter);
      idx++;
    }
    if (search) {
      clauses.push(`(admin_email ILIKE $${idx} OR entity_type ILIKE $${idx} OR summary ILIKE $${idx})`);
      vals.push(`%${search}%`);
      idx++;
    }

    const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const [countRes, rowsRes] = await Promise.all([
      query(`SELECT COUNT(*)::int AS total FROM activity_logs ${whereSql}`, vals),
      query(
        `SELECT * FROM activity_logs ${whereSql} ORDER BY created_at DESC LIMIT $${idx} OFFSET $${idx + 1}`,
        [...vals, limit, offset]
      ),
    ]);

    res.json({
      logs: rowsRes.rows,
      total: countRes.rows[0].total,
      page,
      limit,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
