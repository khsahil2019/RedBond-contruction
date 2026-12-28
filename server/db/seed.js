import fs from 'node:fs/promises';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import env, { PROJECT_ROOT } from '../config/env.js';
import { query, withTransaction } from '../config/db.js';
import { getImageDimensions, inferMimeFromFilename } from '../services/imageMeta.js';

async function seedRolesAndAdmins(client) {
  await client.query(`
    INSERT INTO roles (slug, name, permissions)
    VALUES
      ('super_admin', 'Super Admin', '["*"]'::jsonb),
      ('editor', 'Editor', '["dashboard:read","content:write","services:write","projects:write","testimonials:write","enquiries:write","media:write"]'::jsonb)
    ON CONFLICT (slug) DO UPDATE SET
      name = EXCLUDED.name,
      permissions = EXCLUDED.permissions;
  `);

  const { rows: countRows } = await client.query('SELECT COUNT(*)::int AS cnt FROM admin_users');
  if (countRows[0].cnt === 0) {
    const { rows: roleRows } = await client.query('SELECT id, slug FROM roles');
    const roleMap = Object.fromEntries(roleRows.map((r) => [r.slug, r.id]));

    const superHash = await bcrypt.hash(env.seed.superAdminPassword, 12);
    const editorHash = await bcrypt.hash(env.seed.editorPassword, 12);

    await client.query(
      `INSERT INTO admin_users (role_id, name, email, password_hash, is_active)
       VALUES
         ($1, 'REDBOND Super Admin', $2, $3, TRUE),
         ($4, 'REDBOND Content Editor', $5, $6, TRUE)`,
      [
        roleMap.super_admin,
        env.seed.superAdminEmail.toLowerCase(),
        superHash,
        roleMap.editor,
        env.seed.editorEmail.toLowerCase(),
        editorHash,
      ]
    );
  }
}

async function seedWebsiteSettings(client) {
  const { rows } = await client.query('SELECT COUNT(*)::int AS cnt FROM website_settings');
  if (rows[0].cnt > 0) return;

  await client.query(
    `INSERT INTO website_settings (
      id, company_name, legal_name, tagline, website_title, meta_description, seo_keywords,
      logo_text, logo_image_url, favicon_url, phone, whatsapp_number, whatsapp_enabled,
      email, office_address, city_label, google_maps_embed_url, google_maps_link_url,
      business_hours, company_profile_pdf_url, header_cta_text, header_cta_url,
      footer_tagline, copyright_text, social_links, theme_colors
    ) VALUES (
      1,
      'REDBOND',
      'REDBOND Engineers & Construction Pvt. Ltd.',
      'Building Trust. Engineering Excellence.',
      'REDBOND Engineers & Construction | Civil & Turnkey Engineering',
      'REDBOND Engineers & Construction Pvt. Ltd. delivers civil construction, structural repair, interiors, waterproofing, MEP, road work, and turnkey projects from Lucknow across India.',
      'REDBOND Engineers, civil construction Lucknow, turnkey construction, waterproofing, MEP services, interior construction, building repair Delhi NCR',
      'R',
      '',
      'assets/favicon.ico',
      '+91 81748 08074',
      '918174808074',
      TRUE,
      '',
      'Engineering Chauraha, Lucknow',
      'Lucknow, India',
      'https://maps.google.com/maps?q=Engineering%20Chauraha%2C%20Lucknow&output=embed',
      'https://www.google.com/maps/search/?api=1&query=Engineering+Chauraha%2C+Lucknow',
      'Mon – Sat · 9:30 AM – 6:30 PM',
      'assets/downloads/redbond-company-profile.pdf',
      'Request Quote',
      '#contact',
      'Building Trust. Engineering Excellence. Comprehensive civil engineering, construction, interiors, MEP, and turnkey execution.',
      '© 2026 REDBOND Engineers & Construction Pvt. Ltd.',
      $1::jsonb,
      $2::jsonb
    )`,
    [
      JSON.stringify({ linkedin: '', instagram: '', facebook: '' }),
      JSON.stringify({ primary: '#e05319', steelDark: '#12161b', limestoneBg: '#f6f4ef' }),
    ]
  );
}

async function seedHomepageContent(client) {
  const { rows } = await client.query('SELECT COUNT(*)::int AS cnt FROM homepage_content');
  if (rows[0].cnt === 0) {
    await client.query(`
      INSERT INTO homepage_content (
        id, hero_eyebrow, hero_title, hero_tagline_prefix, hero_tagline_highlight,
        hero_description, hero_image_url, hero_cta_primary_text, hero_cta_primary_url,
        hero_cta_secondary_text, hero_cta_secondary_url, spec_card_kicker,
        spec_card_location, banner_eyebrow, banner_title, banner_cta_text, banner_cta_url
      ) VALUES (
        1,
        'Engineers & Construction Pvt. Ltd.',
        'REDBOND',
        'Building Trust.',
        'Engineering Excellence.',
        'Thoughtful civil construction, structural repair, interiors, MEP, and turnkey execution—delivered with precision from the first site layout to final handover.',
        'assets/images/hero-construction-pro.jpg',
        'Get a free quote',
        '#contact',
        'Explore our work',
        '#projects',
        'Verified Profile',
        'Lucknow & Delhi NCR',
        'Let’s plan your project',
        'Tell us what you’re building.',
        'Talk to our engineers',
        '#contact-form-heading'
      )
    `);
  }

  const sections = [
    ['hero', 'Hero Banner', 'Engineers & Construction Pvt. Ltd.', 'REDBOND', 'Building Trust. Engineering Excellence.', true, 1],
    ['metrics', 'Achievements & Stats', '', 'Company Credentials', '', true, 2],
    ['about', 'About REDBOND', 'About REDBOND', 'Building with purpose, from concept to completion.', 'Every project begins with a close understanding of client requirements, site conditions, and structural frameworks. REDBOND brings engineering discipline, functional planning, sustainability, and economic viability into one coordinated site team.', true, 3],
    ['execution', 'On-Site Execution Workflow', 'On-Site Methodology', 'How real construction happens on our sites.', 'Drawn directly from REDBOND’s engineering workflow, every build advances through disciplined field stages with engineer sign-offs at each milestone.', true, 4],
    ['services', 'Services Showcase', 'What we do', 'Seven specialized divisions. One accountable team.', 'From ground-up RCC structures and highway surfaces to waterproofing, MEP engineering, and complete turnkey delivery.', true, 5],
    ['projects', 'Projects & Photo Archive', 'Selected projects', 'Completed works from our company profile.', 'Authentic client names, locations, work scopes, and site photographs drawn directly from the REDBOND company profile. Select any project to inspect it closer.', true, 6],
    ['testimonials', 'Client Testimonials', 'Client Feedback', 'What project partners say about REDBOND.', 'Verified client testimonials added via the REDBOND Admin Dashboard.', false, 7],
    ['why_redbond', 'Why Choose REDBOND & Leadership', 'Why choose REDBOND · Leadership', 'Experienced on site. Focused on the details.', '', true, 8],
    ['cta_banner', 'Planning CTA Banner', 'Let’s plan your project', 'Tell us what you’re building.', '', true, 9],
    ['contact', 'Contact & Quote Enquiry', 'Request a quote', 'Tell us a little about the work.', 'Share your project details below. Your enquiry goes directly to our engineering team for review and follow-up.', true, 10],
  ];

  for (const [key, label, eyebrow, heading, subheading, isVisible, sortOrder] of sections) {
    await client.query(
      `INSERT INTO homepage_sections (section_key, label, eyebrow, heading, subheading, is_visible, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (section_key) DO NOTHING`,
      [key, label, eyebrow, heading, subheading, isVisible, sortOrder]
    );
  }

  const { rows: statRows } = await client.query('SELECT COUNT(*)::int AS cnt FROM homepage_stats');
  if (statRows[0].cnt === 0) {
    const stats = [
      ['Year Established', '2023', 'Headquartered at Engineering Chauraha, Lucknow', 1],
      ['Completed Works', '10+', 'Residential & commercial builds led by founding engineers', 2],
      ['Site Leadership', '5+ Yrs', 'Hands-on B.Tech civil supervision & execution', 3],
      ['Engineering Divisions', '07', 'New builds, waterproofing, interiors, MEP, repairs, roads & turnkey', 4],
    ];
    for (const [label, value, note, sortOrder] of stats) {
      await client.query(
        'INSERT INTO homepage_stats (label, value, note, sort_order, is_visible) VALUES ($1, $2, $3, $4, TRUE)',
        [label, value, note, sortOrder]
      );
    }
  }
}

async function seedAboutAndTeam(client) {
  const { rows } = await client.query('SELECT COUNT(*)::int AS cnt FROM about_content');
  if (rows[0].cnt === 0) {
    const values = [
      { title: 'Quality construction', subtitle: 'Verified materials & curing discipline' },
      { title: 'Experienced civil engineers', subtitle: 'B.Tech site supervision at every pour' },
      { title: 'Safety-led site practice', subtitle: 'Strict PPE & scaffold safety checks' },
      { title: 'Transparent coordination', subtitle: 'Clear milestones & resource tracking' },
      { title: 'Timely project execution', subtitle: 'Structured sequencing from excavation to handover' },
    ];

    const phases = [
      {
        id: 'phase-1',
        tabLabel: 'Phase 01 · Structure',
        stages: [
          { num: 'STAGE 01', title: 'Excavation & Layout', desc: 'Precision site marking, footing trench excavation, soil bearing checks, and PCC leveling bed preparation.' },
          { num: 'STAGE 02', title: 'Shuttering Work', desc: 'Plumb-checked steel and plywood formwork braced to hold exact column, beam, and slab dimensions.' },
          { num: 'STAGE 03', title: 'Steel Fixing Work', desc: 'Bar-bending schedule compliance, lap-length verification, cover blocks, and stirrup spacing inspection.' },
          { num: 'STAGE 04', title: 'Concrete Pouring', desc: 'Grade-controlled mixing, mechanical vibrator compaction, and scheduled water curing for full structural strength.' },
        ],
      },
      {
        id: 'phase-2',
        tabLabel: 'Phase 02 · Envelope',
        stages: [
          { num: 'STAGE 05', title: 'Brickwork & Masonry', desc: 'Aligned wall courses, mortar ratio control, sill bands, and lintel reinforcement across partitions.' },
          { num: 'STAGE 06', title: 'Waterproofing Treatment', desc: 'Multi-coat protective membranes across wet areas, sunken slabs, terraces, and retaining walls.' },
          { num: 'STAGE 07', title: 'MEP First-Fix', desc: 'Concealed electrical conduits, plumbing pressure lines, HVAC sleeves, and drainage slope testing before plaster.' },
          { num: 'STAGE 08', title: 'Plaster Work', desc: 'Chicken-mesh joint reinforcement, level bull-marks, and smooth plumb internal/external cement plastering.' },
        ],
      },
      {
        id: 'phase-3',
        tabLabel: 'Phase 03 · Finishes',
        stages: [
          { num: 'STAGE 09', title: 'Tile & Stone Work', desc: 'Laser-leveled flooring installation, zero-hollow adhesive bedding, and clean grout line alignment.' },
          { num: 'STAGE 10', title: 'Interior Joinery & MS', desc: 'Custom woodwork, false ceilings, view-cutter mild-steel screens, glazing, and architectural hardware fitting.' },
          { num: 'STAGE 11', title: 'Painting & Surface Finish', desc: 'Putty sanding, primer sealing, and exterior weather-coat or interior emulsion finish coats.' },
          { num: 'STAGE 12', title: 'Testing & Final Handover', desc: 'Electrical load checks, water seepage ponding tests, snag resolution, and turnkey key handover.' },
        ],
      },
    ];

    await client.query(
      `INSERT INTO about_content (
        id, eyebrow, heading, introduction, history, established_year, founders_summary,
        image_url, vision_eyebrow, vision_title, vision_text, mission_eyebrow,
        mission_title, mission_text, values_json, execution_phases_json
      ) VALUES (
        1,
        'About REDBOND',
        'Building with purpose, from concept to completion.',
        'Every project begins with a close understanding of client requirements, site conditions, and structural frameworks. REDBOND brings engineering discipline, functional planning, sustainability, and economic viability into one coordinated site team.',
        'Established in 2023 by Sarim Khan and Shadan Khan, REDBOND Engineers & Construction Pvt. Ltd. brings comprehensive design and construction solutions together from concept through handover.',
        '2023',
        'Founded by Sarim Khan & Shadan Khan to unify structural precision with accountable delivery.',
        'assets/images/about-construction-team.jpg',
        'Our vision',
        'Shape modern cities and communities.',
        'REDBOND aims to grow as a trusted construction company, adopting global construction standards, innovative technologies and sustainable practices to create spaces that stand the test of time.',
        'Our mission',
        'Deliver comprehensive engineering solutions.',
        'We bring design and development together around creativity, functionality, sustainability and economic viability—guided by client needs and a commitment to precision from concept to completion.',
        $1::jsonb,
        $2::jsonb
      )`,
      [JSON.stringify(values), JSON.stringify(phases)]
    );
  }

  const { rows: teamCount } = await client.query('SELECT COUNT(*)::int AS cnt FROM team_members');
  if (teamCount[0].cnt === 0) {
    await client.query(
      `INSERT INTO team_members (name, role_title, qualification, bio, photo_url, is_founder, sort_order, is_visible)
       VALUES
       (
         'Shadan Khan',
         'Co-Founder & Civil Engineer',
         'Civil Engineer · B.Tech · Over 5 years’ practical experience',
         'Experienced in site supervision, planning and coordinating teams across residential and commercial construction, with a focus on structural quality, safety and timely delivery.',
         'assets/images/shadan-khan.jpg',
         TRUE,
         1,
         TRUE
       ),
       (
         'Salahuddin Mohd Sarim Khan',
         'Co-Founder & Civil Engineer',
         'Civil Engineer · B.Tech · Over 5 years’ hands-on experience',
         'Experienced in project planning, site supervision, coordination and resource management, with a focus on quality, safety, precision and durable execution.',
         'assets/images/salahuddin-sarim-khan.jpg',
         TRUE,
         2,
         TRUE
       )`
    );
  }
}

async function seedServices(client) {
  const { rows } = await client.query('SELECT COUNT(*)::int AS cnt FROM services');
  if (rows[0].cnt > 0) return;

  const list = [
    ['01', 'New construction', 'new-construction', 'From excavation and steel fixing to shuttering, concrete and finishing, every stage is coordinated with care.', 'Complete RCC residential and commercial structural execution covering excavation, shuttering, reinforcement steel fixing, concrete pouring, masonry, plastering, tiling, and painting.', 'building', 'assets/images/new-construction.jpg', true, 1],
    ['02', 'Waterproofing', 'waterproofing', 'Protection against leakage, seepage and long-term water damage with careful application and durable materials.', 'Terrace, basement, bathroom sunken-slab, and exterior wall elastomeric waterproofing treatments engineered for long-term structural protection.', 'droplets', 'assets/images/waterproofing.jpg', true, 2],
    ['03', 'Interior construction', 'interior-construction', 'Precisely finished interiors that balance everyday function, comfort and thoughtful detail.', 'End-to-end interior civil fit-outs, custom partitions, stone & porcelain flooring, false ceilings, architectural lighting, and bespoke cabinetry.', 'compass', 'assets/images/service-interior-pro.jpg', true, 3],
    ['04', 'MEP services', 'mep-services', 'Mechanical, electrical and plumbing work planned for safety, efficiency and dependable day-to-day use.', 'Integrated mechanical, HVAC, electrical switchgear/wiring, and plumbing supply-drainage installations executed to load and safety standards.', 'cpu', 'assets/images/mep-services.jpg', true, 4],
    ['05', 'Repair work', 'repair-work', 'Careful repair work that addresses structural wear, seepage and electrical or plumbing needs.', 'Targeted structural concrete spall repair, crack injection, facade restoration, and electrical/plumbing rehabilitation with minimal site disruption.', 'wrench', 'assets/images/repair-work.jpg', true, 5],
    ['06', 'Road construction', 'road-construction', 'Road repair and construction focused on a strong base, smooth surface and lasting performance.', 'Sub-base compaction, asphalt paving, surface resurfacing, and curb drainage engineered for heavy traffic durability.', 'route', 'assets/images/road-construction.jpg', true, 6],
    ['07', 'Turnkey projects', 'turnkey-projects', 'Planning, design, construction and handover managed together under one engineering team—eliminating multi-vendor coordination delays for a smooth, transparent build.', 'Single-point responsibility from initial conceptual design, BOQ estimation, structural engineering, site build, interiors, and final tested handover.', 'layers', 'assets/images/service-turnkey-pro.jpg', true, 7],
  ];

  for (const [num, title, slug, shortDesc, detailDesc, icon, img, featured, order] of list) {
    await client.query(
      `INSERT INTO services (service_number, title, slug, short_description, detailed_description, icon_name, image_url, is_featured, is_published, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,TRUE,$9)`,
      [num, title, slug, shortDesc, detailDesc, icon, img, featured, order]
    );
  }
}

async function seedProjectsAndGallery(client) {
  const { rows } = await client.query('SELECT COUNT(*)::int AS cnt FROM projects');
  if (rows[0].cnt > 0) return;

  const projectsData = [
    {
      title: 'Arun Goyel',
      slug: 'arun-goyel',
      location: 'Paonta Sahaib, Delhi',
      category: 'Interiors',
      scope_badge: 'Interior work',
      description: 'Comprehensive residential exterior finishing, landscaped grounds, glazing, and bespoke interior execution from the REDBOND company profile.',
      completion_date: '2025',
      status: 'Completed',
      cover_image_url: 'assets/images/arun-goyel-project.jpg',
      is_featured: true,
      sort_order: 1,
      images: [
        { url: 'assets/images/arun-goyel-project.jpg', caption: 'Arun Goyel project', tag: 'Projects', order: 1 },
        { url: 'assets/images/arun-goyel-interiors.jpg', caption: 'Arun Goyel project detail', tag: 'Interiors', order: 2 },
      ],
    },
    {
      title: 'The Surya Hotel',
      slug: 'the-surya-hotel',
      location: 'New Friends Colony, Delhi',
      category: 'Repair & services',
      scope_badge: 'Repair work',
      description: 'Structural concrete rehabilitation, facade cladding maintenance, and staircase/terrace repair work at The Surya Hotel.',
      completion_date: '2025',
      status: 'Completed',
      cover_image_url: 'assets/images/surya-hotel.jpg',
      is_featured: true,
      sort_order: 2,
      images: [
        { url: 'assets/images/surya-hotel-repair.jpg', caption: 'Surya Hotel repair', tag: 'Projects', order: 1 },
      ],
    },
    {
      title: 'The Lemon Tree Hotel',
      slug: 'the-lemon-tree-hotel',
      location: 'Aerocity, Delhi',
      category: 'Projects',
      scope_badge: 'Repair and view-cutter MS work',
      description: 'Rooftop mild-steel view-cutter louvered screen fabrication, installation, and structural/tile repair works at The Lemon Tree Hotel, Aerocity.',
      completion_date: '2025',
      status: 'Completed',
      cover_image_url: 'assets/images/lemon-tree-hotel.jpg',
      is_featured: true,
      sort_order: 3,
      images: [
        { url: 'assets/images/lemon-tree-hotel.jpg', caption: 'Lemon Tree Hotel', tag: 'Projects', order: 1 },
        { url: 'assets/images/lemon-tree-hotel-repair.jpg', caption: 'Lemon Tree MS work detail', tag: 'Projects', order: 2 },
      ],
    },
    {
      title: 'Residential Complex & Grounds',
      slug: 'residential-complex-grounds',
      location: 'Delhi NCR',
      category: 'Projects',
      scope_badge: 'Residential construction',
      description: 'Multi-level residential facade, veranda fabrication, and exterior landscaping documented in the REDBOND company profile.',
      completion_date: '2024',
      status: 'Completed',
      cover_image_url: 'assets/images/residential-project.jpg',
      is_featured: false,
      sort_order: 4,
      images: [
        { url: 'assets/images/residential-project.jpg', caption: 'Residential project', tag: 'Projects', order: 1 },
      ],
    },
  ];

  for (const p of projectsData) {
    const { rows: inserted } = await client.query(
      `INSERT INTO projects (title, slug, location, category, scope_badge, description, completion_date, status, cover_image_url, is_featured, is_published, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,TRUE,$11) RETURNING id`,
      [p.title, p.slug, p.location, p.category, p.scope_badge, p.description, p.completion_date, p.status, p.cover_image_url, p.is_featured, p.sort_order]
    );
    const projectId = inserted[0].id;
    for (const img of p.images) {
      await client.query(
        `INSERT INTO project_images (project_id, image_url, caption, category_tag, show_in_gallery, sort_order)
         VALUES ($1,$2,$3,$4,TRUE,$5)`,
        [projectId, img.url, img.caption, img.tag, img.order]
      );
    }
  }

  // Additional standalone profile gallery items (not bound to one single named client)
  const standaloneGallery = [
    ['assets/images/new-construction.jpg', 'Structural frame', 'Construction', 1],
    ['assets/images/waterproofing.jpg', 'Waterproofing detail', 'Repair & services', 2],
    ['assets/images/service-interior-pro.jpg', 'Interior finish', 'Interiors', 3],
    ['assets/images/mep-services.jpg', 'Mechanical services', 'Repair & services', 4],
    ['assets/images/road-construction.jpg', 'Road work', 'Construction', 5],
  ];
  for (const [url, caption, tag, order] of standaloneGallery) {
    await client.query(
      `INSERT INTO project_images (project_id, image_url, caption, category_tag, show_in_gallery, sort_order)
       VALUES (NULL, $1, $2, $3, TRUE, $4)`,
      [url, caption, tag, order]
    );
  }
}

async function seedNavigation(client) {
  const { rows } = await client.query('SELECT COUNT(*)::int AS cnt FROM navigation_items');
  if (rows[0].cnt > 0) return;

  const headerItems = [
    ['header', 'Home', '#home', 1],
    ['header', 'About', '#about', 2],
    ['header', 'Execution', '#execution', 3],
    ['header', 'Services', '#services', 4],
    ['header', 'Projects', '#projects', 5],
    ['header', 'Contact', '#contact', 6],
  ];
  const footerItems = [
    ['footer', 'Home', '#home', 1],
    ['footer', 'About', '#about', 2],
    ['footer', 'Execution Process', '#execution', 3],
    ['footer', 'Services', '#services', 4],
    ['footer', 'Projects', '#projects', 5],
    ['footer', 'Contact', '#contact', 6],
  ];

  for (const [loc, label, url, order] of [...headerItems, ...footerItems]) {
    await client.query(
      `INSERT INTO navigation_items (location, label, url, sort_order, is_enabled, open_in_new_tab)
       VALUES ($1,$2,$3,$4,TRUE,FALSE)`,
      [loc, label, url, order]
    );
  }
}

async function seedMediaLibrary(client) {
  const imgDir = path.join(PROJECT_ROOT, 'assets', 'images');
  const files = await fs.readdir(imgDir);

  const folderHint = (name) => {
    if (name.includes('hero')) return 'hero';
    if (name.includes('about')) return 'about';
    if (name.includes('khan')) return 'team';
    if (name.includes('arun') || name.includes('surya') || name.includes('lemon') || name.includes('residential')) return 'projects';
    return 'services';
  };

  for (const file of files) {
    if (!/\.(jpg|jpeg|png|webp|svg)$/i.test(file)) continue;
    const urlPath = `assets/images/${file}`;
    const fullPath = path.join(imgDir, file);
    const stat = await fs.stat(fullPath);
    const mime = inferMimeFromFilename(file);
    const dims = await getImageDimensions(fullPath, mime);
    const readable = file.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');

    await client.query(
      `INSERT INTO media_library (filename, original_name, url_path, storage_provider, folder, mime_type, file_size_bytes, width, height, alt_text)
       VALUES ($1,$2,$3,'local',$4,$5,$6,$7,$8,$9)
       ON CONFLICT (url_path) DO NOTHING`,
      [file, file, urlPath, folderHint(file), mime, stat.size, dims.width, dims.height, readable]
    );
  }
}

export async function initializeDatabase() {
  const schemaPath = path.join(PROJECT_ROOT, 'server', 'db', 'schema.sql');
  const schemaSql = await fs.readFile(schemaPath, 'utf8');
  await query(schemaSql);

  await withTransaction(async (client) => {
    await seedRolesAndAdmins(client);
    await seedWebsiteSettings(client);
    await seedHomepageContent(client);
    await seedAboutAndTeam(client);
    await seedServices(client);
    await seedProjectsAndGallery(client);
    await seedNavigation(client);
    await seedMediaLibrary(client);
  });
}
