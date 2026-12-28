import express from 'express';
import rateLimit from 'express-rate-limit';
import { query } from '../config/db.js';
import { cleanStr, isValidEmail, isValidPhone } from '../middleware/validate.js';

const router = express.Router();

const enquiryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many enquiry submissions from this IP. Please try again later.' },
});

router.get('/site', async (_req, res, next) => {
  try {
    const [
      settingsRes,
      homepageRes,
      sectionsRes,
      statsRes,
      aboutRes,
      teamRes,
      servicesRes,
      projectsRes,
      projectImagesRes,
      testimonialsRes,
      navRes,
    ] = await Promise.all([
      query('SELECT * FROM website_settings WHERE id = 1'),
      query('SELECT * FROM homepage_content WHERE id = 1'),
      query('SELECT * FROM homepage_sections ORDER BY sort_order ASC, id ASC'),
      query('SELECT * FROM homepage_stats WHERE is_visible = TRUE ORDER BY sort_order ASC, id ASC'),
      query('SELECT * FROM about_content WHERE id = 1'),
      query('SELECT * FROM team_members WHERE is_visible = TRUE ORDER BY sort_order ASC, id ASC'),
      query('SELECT * FROM services WHERE is_published = TRUE ORDER BY sort_order ASC, id ASC'),
      query('SELECT * FROM projects WHERE is_published = TRUE ORDER BY sort_order ASC, id ASC'),
      query(`
        SELECT pi.*, p.title AS project_title, p.location AS project_location, p.scope_badge AS project_scope, p.is_published AS project_published
        FROM project_images pi
        LEFT JOIN projects p ON p.id = pi.project_id
        WHERE pi.project_id IS NULL OR p.is_published = TRUE
        ORDER BY pi.sort_order ASC, pi.id ASC
      `),
      query('SELECT * FROM testimonials WHERE is_enabled = TRUE ORDER BY sort_order ASC, id ASC'),
      query('SELECT * FROM navigation_items WHERE is_enabled = TRUE ORDER BY sort_order ASC, id ASC'),
    ]);

    const imagesByProject = new Map();
    const galleryImages = [];

    for (const img of projectImagesRes.rows) {
      if (img.project_id) {
        if (!imagesByProject.has(img.project_id)) imagesByProject.set(img.project_id, []);
        imagesByProject.get(img.project_id).push({
          id: img.id,
          imageUrl: img.image_url,
          caption: img.caption,
          categoryTag: img.category_tag,
          sortOrder: img.sort_order,
        });
      }
      if (img.show_in_gallery) {
        galleryImages.push({
          id: img.id,
          projectId: img.project_id,
          projectTitle: img.project_title || '',
          projectLocation: img.project_location || '',
          imageUrl: img.image_url,
          caption: img.caption || img.project_title || 'Site work',
          categoryTag: img.category_tag || 'Projects',
          sortOrder: img.sort_order,
        });
      }
    }

    const projects = projectsRes.rows.map((p) => ({
      ...p,
      images: imagesByProject.get(p.id) || [
        { id: 0, imageUrl: p.cover_image_url, caption: p.title, categoryTag: p.category, sortOrder: 1 },
      ],
    }));

    const headerNav = navRes.rows.filter((n) => n.location === 'header');
    const footerNav = navRes.rows.filter((n) => n.location === 'footer');

    res.set('Cache-Control', 'no-store');
    res.json({
      settings: settingsRes.rows[0] || {},
      homepage: homepageRes.rows[0] || {},
      sections: sectionsRes.rows,
      stats: statsRes.rows,
      about: aboutRes.rows[0] || {},
      team: teamRes.rows,
      services: servicesRes.rows,
      projects,
      galleryImages,
      testimonials: testimonialsRes.rows,
      navigation: {
        header: headerNav,
        footer: footerNav,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/visit', async (req, res, next) => {
  try {
    const pagePath = cleanStr(req.body?.path || '/', 160) || '/';
    const ua = String(req.get('user-agent') || '').toLowerCase();
    let deviceType = 'desktop';
    if (/mobile|iphone|android.*mobile/.test(ua)) deviceType = 'mobile';
    else if (/ipad|tablet/.test(ua)) deviceType = 'tablet';

    let refDomain = '';
    const rawRef = cleanStr(req.body?.referrer || req.get('referer') || '', 300);
    if (rawRef) {
      try {
        refDomain = new URL(rawRef).hostname.slice(0, 140);
      } catch {
        refDomain = '';
      }
    }

    await query(
      `INSERT INTO site_visits (path, referrer_domain, user_agent_type, visited_on)
       VALUES ($1, $2, $3, CURRENT_DATE)`,
      [pagePath, refDomain, deviceType]
    );

    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/enquiries', enquiryLimiter, async (req, res, next) => {
  try {
    const name = cleanStr(req.body?.name, 120);
    const phone = cleanStr(req.body?.phone, 40);
    const email = cleanStr(req.body?.email, 160).toLowerCase();
    const service = cleanStr(req.body?.service || 'General enquiry', 140) || 'General enquiry';
    const message = cleanStr(req.body?.project || req.body?.message, 1200);

    if (name.length < 2) {
      return res.status(400).json({ error: 'Please enter your name (at least 2 characters).' });
    }
    if (!isValidPhone(phone)) {
      return res.status(400).json({ error: 'Please enter a valid 8 to 15 digit phone number.' });
    }
    if (email && !isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (message.length < 10) {
      return res.status(400).json({ error: 'Please provide at least 10 characters of project details.' });
    }

    const { rows } = await query(
      `INSERT INTO enquiries (customer_name, phone, email, service_requested, message, status, source)
       VALUES ($1, $2, $3, $4, $5, 'new', 'website_form')
       RETURNING id, created_at`,
      [name, phone, email, service, message]
    );

    res.status(201).json({
      ok: true,
      enquiryId: rows[0].id,
      createdAt: rows[0].created_at,
      message: 'Your project enquiry has been saved to the REDBOND engineering desk.',
    });
  } catch (err) {
    next(err);
  }
});

export default router;
