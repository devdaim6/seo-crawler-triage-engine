import Fastify from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import crypto from 'crypto';
import { crawlQueue } from './queue';
import { pgPool, testDbConnection } from './db';
import { getEmbeddings } from './ai';
import { globalEvents } from './events';
import { batchSubmitToGoogle, getIndexingStats, submitUrlToGoogle } from './indexing';

const fastify = Fastify({ logger: true });

fastify.register(cors, {
  origin: process.env.FRONTEND_URL ? [process.env.FRONTEND_URL, 'http://localhost:3000', 'http://127.0.0.1:3000'] : ['http://localhost:3000', 'http://127.0.0.1:3000'],
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
});

// Rate limiting: 50 requests per minute per IP for sensitive endpoints
fastify.register(rateLimit, {
  max: 50,
  timeWindow: '1 minute'
});

fastify.addHook('preHandler', async (request, reply) => {
  const adminPass = process.env.ADMIN_PASSWORD;
  if (adminPass && adminPass.trim().length > 0) {
    // Protect all API routes except SSE stream which uses a different auth pattern if needed
    if (request.url.startsWith('/api') && !request.url.startsWith('/api/stream')) {
      const authHeader = request.headers['x-admin-password'];
      if (authHeader !== adminPass) {
        reply.status(401).send({ error: 'Unauthorized: Invalid Admin Password' });
        return;
      }
    }
  }
});

// ─── Helper ──────────────────────────────────────────────────────────────────

async function resolveClient(slugOrId: string) {
  const client = await pgPool.connect();
  try {
    const { rows } = await client.query(
      `SELECT id, name, slug, color FROM clients WHERE slug = $1 OR id::text = $1 LIMIT 1`,
      [slugOrId]
    );
    return rows[0] ?? null;
  } finally {
    client.release();
  }
}

// ─── Real-Time Events (SSE) ───────────────────────────────────────────────────

// GET /api/stream
fastify.get('/api/stream', (req, reply) => {
  reply.raw.setHeader('Content-Type', 'text/event-stream');
  reply.raw.setHeader('Cache-Control', 'no-cache');
  reply.raw.setHeader('Connection', 'keep-alive');
  reply.raw.setHeader('Access-Control-Allow-Origin', '*');
  // Send a comment to keep connection alive initially
  reply.raw.write(': connected\n\n');

  const listener = () => {
    reply.raw.write('data: update\n\n');
  };

  globalEvents.on('db_updated', listener);

  req.raw.on('close', () => {
    globalEvents.off('db_updated', listener);
  });
});

// ─── Client Routes ────────────────────────────────────────────────────────────

// GET /api/clients
fastify.get('/api/clients', async (req, reply) => {
  const client = await pgPool.connect();
  try {
    const { rows } = await client.query(`
      SELECT
        c.id, c.name, c.slug, c.color, c.notes, c.created_at,
        COALESCE(COUNT(l.id), 0)                                                         AS total,
        COALESCE(COUNT(l.id) FILTER (WHERE l.status = 'success'), 0)                    AS success,
        COALESCE(COUNT(l.id) FILTER (WHERE l.status = 'failed'), 0)                     AS failed,
        COALESCE(COUNT(l.id) FILTER (WHERE l.status = 'pending'), 0)                    AS pending,
        MAX(l.created_at)                                                                AS last_active
      FROM clients c
      LEFT JOIN links l ON l.client_id = c.id
      GROUP BY c.id
      ORDER BY c.created_at DESC
    `);
    return rows;
  } finally { client.release(); }
});

// POST /api/clients
fastify.post('/api/clients', async (req, reply) => {
  const { name, slug, color = '#c5c6ca', notes = '' } = req.body as any;
  if (!name || !slug) return reply.status(400).send({ error: 'name and slug are required' });
  const safeSlug = slug.toLowerCase().replace(/[^a-z0-9-]/g, '-');
  const client = await pgPool.connect();
  try {
    const { rows } = await client.query(
      `INSERT INTO clients (name, slug, color, notes) VALUES ($1,$2,$3,$4) RETURNING *`,
      [name, safeSlug, color, notes]
    );
    return rows[0];
  } catch (e: any) {
    if (e.code === '23505') return reply.status(409).send({ error: 'Slug already exists' });
    throw e;
  } finally { client.release(); }
});

// GET /api/clients/:slug
fastify.get('/api/clients/:slug', async (req, reply) => {
  const { slug } = req.params as any;
  const client = await pgPool.connect();
  try {
    const { rows } = await client.query(`
      SELECT
        c.id, c.name, c.slug, c.color, c.notes, c.created_at,
        COALESCE(COUNT(l.id), 0)                                                              AS total,
        COALESCE(COUNT(l.id) FILTER (WHERE l.status = 'success'), 0)                         AS success,
        COALESCE(COUNT(l.id) FILTER (WHERE l.status = 'failed'), 0)                          AS failed,
        COALESCE(COUNT(l.id) FILTER (WHERE l.status = 'pending'), 0)                         AS pending,
        COALESCE(COUNT(l.id) FILTER (WHERE l.created_at >= date_trunc('day', now())), 0)     AS today,
        MAX(l.created_at)                                                                     AS last_active
      FROM clients c
      LEFT JOIN links l ON l.client_id = c.id
      WHERE c.slug = $1
      GROUP BY c.id
    `, [slug]);
    if (!rows[0]) return reply.status(404).send({ error: 'Client not found' });
    return rows[0];
  } finally { client.release(); }
});

// GET /api/clients/:slug/links  - filterable
fastify.get('/api/clients/:slug/links', async (req, reply) => {
  const { slug } = req.params as any;
  const { status, domain, q, limit = 100, offset = 0 } = req.query as any;

  let where = `l.client_slug = $1`;
  const params: any[] = [slug];
  let idx = 2;

  if (status && status !== 'all') {
    where += ` AND l.status = $${idx++}`; params.push(status);
  }
  if (domain) {
    where += ` AND l.domain ILIKE $${idx++}`; params.push(`%${domain}%`);
  }
  if (q) {
    where += ` AND (l.url ILIKE $${idx} OR l.title ILIKE $${idx} OR l.domain ILIKE $${idx})`; params.push(`%${q}%`); idx++;
  }
  params.push(Number(limit), Number(offset));

  const client = await pgPool.connect();
  try {
    const { rows } = await client.query(`
      SELECT l.id, l.url, l.domain, l.title, l.status, l.http_status, l.error_message, l.error_solution,
             l.batch_id, l.category, l.quality_score, l.word_count,
             l.created_at, l.crawled_at
      FROM links l
      WHERE ${where}
      ORDER BY l.created_at DESC
      LIMIT $${idx} OFFSET $${idx+1}
    `, params);

    const count = await client.query(
      `SELECT COUNT(*) FROM links l WHERE ${where}`,
      params.slice(0, -2)
    );

    return { links: rows, total: Number(count.rows[0].count) };
  } finally { client.release(); }
});

// POST /api/clients/:slug/links  - submit URLs into client folder
fastify.post('/api/clients/:slug/links', {
  config: {
    rateLimit: {
      max: 50,
      timeWindow: '1 minute'
    }
  }
}, async (req, reply) => {
  const { slug } = req.params as any;
  const { urls, priority = 'normal' } = req.body as any;

  if (!urls || !Array.isArray(urls) || urls.length === 0)
    return reply.status(400).send({ error: 'Provide an array of urls' });

  const clientRow = await resolveClient(slug);
  if (!clientRow) return reply.status(404).send({ error: 'Client not found' });

  const batch_id = crypto.randomUUID();
  const db = await pgPool.connect();
  try {
    for (const url of urls) {
      const url_hash = crypto.createHash('md5').update(url).digest('hex');
      const domain = new URL(url).hostname;
      await db.query(`
        INSERT INTO links (url, url_hash, domain, batch_id, status, client_id, client_slug)
        VALUES ($1,$2,$3,$4,'pending',$5,$6)
        ON CONFLICT (url) DO NOTHING
      `, [url, url_hash, domain, batch_id, clientRow.id, clientRow.slug]);

      await (crawlQueue as any).add('crawl', { url, batch_id, priority, submitted_at: new Date().toISOString(), client_id: clientRow.id, client_slug: clientRow.slug });
    }
  } finally { db.release(); }

  return { batch_id, jobs: urls.length, client: clientRow.slug };
});

// POST /api/links/retry  - retry a single failed link
fastify.post('/api/links/retry', {
  config: {
    rateLimit: {
      max: 50,
      timeWindow: '1 minute'
    }
  }
}, async (req, reply) => {
  const { url, link_id } = req.body as any;
  const db = await pgPool.connect();
  try {
    let row;
    if (link_id) {
      const { rows } = await db.query(`SELECT * FROM links WHERE id = $1`, [link_id]);
      row = rows[0];
    } else if (url) {
      const { rows } = await db.query(`SELECT * FROM links WHERE url = $1`, [url]);
      row = rows[0];
    }
    if (!row) return reply.status(404).send({ error: 'Link not found' });

    await db.query(`UPDATE links SET status = 'pending', http_status = NULL WHERE id = $1`, [row.id]);
    await (crawlQueue as any).add('crawl', {
      url: row.url, batch_id: row.batch_id,
      priority: 'high', submitted_at: new Date().toISOString(),
      client_id: row.client_id, client_slug: row.client_slug
    });
    return { ok: true, url: row.url };
  } finally { db.release(); }
});

// POST /api/clients/:slug/retry-failed  - retry all failed links for a client
fastify.post('/api/clients/:slug/retry-failed', {
  config: {
    rateLimit: {
      max: 50,
      timeWindow: '1 minute'
    }
  }
}, async (req, reply) => {
  const { slug } = req.params as any;
  const db = await pgPool.connect();
  try {
    const { rows } = await db.query(
      `SELECT id, url, batch_id, client_id, client_slug FROM links WHERE client_slug=$1 AND status='failed'`,
      [slug]
    );
    await db.query(`UPDATE links SET status='pending', http_status=NULL WHERE client_slug=$1 AND status='failed'`, [slug]);
    for (const row of rows) {
      await (crawlQueue as any).add('crawl', { url: row.url, batch_id: row.batch_id, priority: 'normal', submitted_at: new Date().toISOString(), client_id: row.client_id, client_slug: row.client_slug });
    }
    return { retried: rows.length };
  } finally { db.release(); }
});

// GET /api/clients/:slug/analytics
fastify.get('/api/clients/:slug/analytics', async (req, reply) => {
  const { slug } = req.params as any;
  const db = await pgPool.connect();
  try {
    const [domains, categories, timeline] = await Promise.all([
      db.query(`SELECT domain, COUNT(*) as count, SUM(CASE WHEN status='success' THEN 1 ELSE 0 END) as success FROM links WHERE client_slug=$1 GROUP BY domain ORDER BY count DESC LIMIT 15`, [slug]),
      db.query(`SELECT COALESCE(category,'Unknown') as category, COUNT(*) as count FROM links WHERE client_slug=$1 AND status='success' GROUP BY category ORDER BY count DESC`, [slug]),
      db.query(`SELECT date_trunc('day', created_at) as day, COUNT(*) as total, SUM(CASE WHEN status='success' THEN 1 ELSE 0 END) as success FROM links WHERE client_slug=$1 AND created_at >= now() - interval '30 days' GROUP BY day ORDER BY day`, [slug]),
    ]);
    return { domains: domains.rows, categories: categories.rows, timeline: timeline.rows };
  } finally { db.release(); }
});

// GET /api/links/:id/seo
fastify.get('/api/links/:id/seo', async (req, reply) => {
  const { id } = req.params as any;
  const db = await pgPool.connect();
  try {
    const { rows } = await db.query(`SELECT * FROM seo_audits WHERE link_id = $1`, [id]);
    if (!rows[0]) return reply.status(404).send({ error: 'SEO Audit not found' });
    return rows[0];
  } finally { db.release(); }
});

// GET /api/clients/:slug/export
fastify.get('/api/clients/:slug/export', async (req, reply) => {
  const { slug } = req.params as any;
  const db = await pgPool.connect();
  try {
    const { rows } = await db.query(
      `SELECT url, domain, status, category, quality_score, search_intent, eeat_score, title FROM links WHERE client_slug = $1 ORDER BY created_at DESC`,
      [slug]
    );
    
    if (rows.length === 0) return reply.status(404).send({ error: 'No data found' });

    // Build CSV
    const headers = ['URL', 'Domain', 'Status', 'Category', 'Quality Score', 'Search Intent', 'E-E-A-T Score', 'Title'];
    let csv = headers.join(',') + '\\n';
    
    rows.forEach(r => {
      const row = [
        r.url,
        r.domain,
        r.status,
        r.category || '',
        r.quality_score || '',
        r.search_intent || '',
        r.eeat_score || '',
        `"${(r.title || '').replace(/"/g, '""')}"`
      ];
      csv += row.join(',') + '\\n';
    });

    reply.header('Content-Type', 'text/csv');
    reply.header('Content-Disposition', `attachment; filename="client_${slug}_export.csv"`);
    return reply.send(csv);
  } finally { db.release(); }
});

// ─── Existing Routes ──────────────────────────────────────────────────────────

fastify.post('/api/links', {
  config: {
    rateLimit: {
      max: 50,
      timeWindow: '1 minute'
    }
  }
}, async (req, reply) => {
  const { urls, priority = 'normal', client_slug = 'global' } = req.body as any;
  if (!urls || !Array.isArray(urls) || urls.length === 0)
    return reply.status(400).send({ error: 'Provide an array of urls' });

  const clientRow = await resolveClient(client_slug);
  const batch_id = crypto.randomUUID();
  const db = await pgPool.connect();
  try {
    for (const url of urls) {
      const url_hash = crypto.createHash('md5').update(url).digest('hex');
      const domain = new URL(url).hostname;
      await db.query(`
        INSERT INTO links (url, url_hash, domain, batch_id, status, client_id, client_slug)
        VALUES ($1,$2,$3,$4,'pending',$5,$6) ON CONFLICT (url) DO NOTHING
      `, [url, url_hash, domain, batch_id, clientRow?.id ?? null, clientRow?.slug ?? 'global']);
      await (crawlQueue as any).add('crawl', { url, batch_id, priority, submitted_at: new Date().toISOString(), client_slug: clientRow?.slug ?? 'global' });
    }
  } finally { db.release(); }
  return { batch_id, jobs: urls.length };
});

fastify.get('/api/links/live', async (req, reply) => {
  const { client_slug, status } = req.query as any;
  let where = '1=1';
  const params: any[] = [];
  let idx = 1;
  if (client_slug) { where += ` AND client_slug = $${idx++}`; params.push(client_slug); }
  if (status && status !== 'all') { where += ` AND status = $${idx++}`; params.push(status); }
  const db = await pgPool.connect();
  try {
    const { rows } = await db.query(
      `SELECT id, url, domain, status, http_status, error_message, error_solution, batch_id, client_slug, created_at, crawled_at, title FROM links WHERE ${where} ORDER BY created_at DESC LIMIT 100`,
      params
    );
    return rows;
  } finally { db.release(); }
});

fastify.get('/api/stats/live', async (req, reply) => {
  const { client_slug } = req.query as any;
  let where = client_slug ? `WHERE client_slug = $1` : '';
  const params = client_slug ? [client_slug] : [];
  const db = await pgPool.connect();
  try {
    const { rows } = await db.query(`
      SELECT
        COUNT(*) FILTER (WHERE created_at >= date_trunc('day', now())) AS total_today,
        COUNT(*) FILTER (WHERE status='success' AND created_at >= date_trunc('day', now())) AS success_today,
        COUNT(*) FILTER (WHERE status='failed' AND created_at >= date_trunc('day', now())) AS failed_today,
        COUNT(*) FILTER (WHERE status='pending') AS pending_now,
        COUNT(*) AS total_all_time
      FROM links ${where}
    `, params);
    return rows[0];
  } finally { db.release(); }
});

fastify.get('/api/links/batches', async (req, reply) => {
  const { client_slug } = req.query as any;
  let where = client_slug ? `WHERE client_slug = $1` : '';
  const params = client_slug ? [client_slug] : [];
  const db = await pgPool.connect();
  try {
    const { rows } = await db.query(`
      SELECT batch_id, client_slug,
        COUNT(*) as total,
        SUM(CASE WHEN status='success' THEN 1 ELSE 0 END) as success,
        SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) as failed,
        SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) as pending,
        MIN(created_at) as started_at
      FROM links ${where}
      GROUP BY batch_id, client_slug ORDER BY started_at DESC LIMIT 50
    `, params);
    return rows;
  } finally { db.release(); }
});

fastify.get('/api/links/batch/:batchId', async (req, reply) => {
  const { batchId } = req.params as any;
  const db = await pgPool.connect();
  try {
    const { rows } = await db.query(
      `SELECT id, url, domain, status, http_status, error_message, error_solution, batch_id, client_slug, created_at, crawled_at, title FROM links WHERE batch_id=$1 ORDER BY created_at DESC`,
      [batchId]
    );
    return rows;
  } finally { db.release(); }
});

fastify.get('/api/search/semantic', async (req, reply) => {
  const { q, limit = 20, client_slug } = req.query as any;
  if (!q) return reply.status(400).send({ error: 'q is required' });
  try {
    const embedding = await getEmbeddings(q);
    const db = await pgPool.connect();
    try {
      let where = `status = 'success' AND embedding IS NOT NULL`;
      const params: any[] = [`[${embedding.join(',')}]`, Number(limit)];
      if (client_slug) { where += ` AND client_slug = $3`; params.push(client_slug); }
      const { rows } = await db.query(
        `SELECT id, url, title, summary, category, quality_score, domain, client_slug, created_at, 1-(embedding<=>$1::vector) as similarity FROM links WHERE ${where} ORDER BY embedding<=>$1::vector LIMIT $2`,
        params
      );
      return { results: rows };
    } finally { db.release(); }
  } catch (e) { return reply.status(500).send({ error: 'Search failed' }); }
});

fastify.get('/api/search/text', async (req, reply) => {
  const { q, client_slug } = req.query as any;
  if (!q) return reply.status(400).send({ error: 'q is required' });
  const db = await pgPool.connect();
  try {
    const pattern = `%${q}%`;
    let where = `status='success' AND (title ILIKE $1 OR content ILIKE $1 OR domain ILIKE $1)`;
    const params: any[] = [pattern];
    if (client_slug) { where += ` AND client_slug = $2`; params.push(client_slug); }
    const { rows } = await db.query(
      `SELECT id, url, title, summary, category, quality_score, domain, client_slug, created_at FROM links WHERE ${where} LIMIT 20`,
      params
    );
    return rows;
  } finally { db.release(); }
});

fastify.get('/api/stats/today', async (req, reply) => {
  const db = await pgPool.connect();
  try {
    const { rows } = await db.query(
      `SELECT COUNT(*) as total_crawled, SUM(CASE WHEN status='success' THEN 1 ELSE 0 END) as successful, SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) as failed FROM links WHERE crawled_at >= date_trunc('day', now())`
    );
    return rows[0];
  } finally { db.release(); }
});

// ─── Analytics (global) ───────────────────────────────────────────────────────
fastify.get('/api/analytics', async (req, reply) => {
  const { client_slug, days = 30 } = req.query as any;
  let where = client_slug ? `AND client_slug = '${client_slug}'` : '';
  const db = await pgPool.connect();
  try {
    const [domains, categories, timeline] = await Promise.all([
      db.query(`SELECT domain, COUNT(*) as count, SUM(CASE WHEN status='success' THEN 1 ELSE 0 END) as success FROM links WHERE 1=1 ${where} GROUP BY domain ORDER BY count DESC LIMIT 15`),
      db.query(`SELECT COALESCE(category,'Unknown') as category, COUNT(*) as count FROM links WHERE status='success' ${where} GROUP BY category ORDER BY count DESC`),
      db.query(`SELECT date_trunc('day', created_at) as day, COUNT(*) as total, SUM(CASE WHEN status='success' THEN 1 ELSE 0 END) as success FROM links WHERE created_at >= now()-interval '${Number(days)} days' ${where} GROUP BY day ORDER BY day`),
    ]);
    return { domains: domains.rows, categories: categories.rows, timeline: timeline.rows };
  } finally { db.release(); }
});

// ─── Google Indexing API Routes ──────────────────────────────────────────────

// GET /api/indexing/status — get counts of submitted / eligible / errored
fastify.get('/api/indexing/status', async (req, reply) => {
  const { client_slug } = req.query as any;
  try {
    const stats = await getIndexingStats(client_slug);
    const configured = !!process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
    return { ...stats, configured };
  } catch (e: any) {
    return reply.status(500).send({ error: e.message });
  }
});

// POST /api/indexing/preview — dry-run to count how many URLs would be submitted
fastify.post('/api/indexing/preview', async (req, reply) => {
  const { mode = 'all_success', eeat_threshold = 70, client_slug } = req.body as any;
  try {
    const result = await batchSubmitToGoogle({ mode, eeat_threshold, client_slug, dry_run: true });
    return { total_eligible: result.total_eligible };
  } catch (e: any) {
    return reply.status(500).send({ error: e.message });
  }
});

// POST /api/indexing/submit — actually submit to Google
fastify.post('/api/indexing/submit', {
  config: { rateLimit: { max: 5, timeWindow: '1 minute' } }
}, async (req, reply) => {
  const { mode = 'all_success', eeat_threshold = 70, client_slug } = req.body as any;
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    return reply.status(400).send({ error: 'Google Service Account not configured. Set GOOGLE_SERVICE_ACCOUNT_JSON in your .env file.' });
  }
  try {
    const result = await batchSubmitToGoogle({ mode, eeat_threshold, client_slug, dry_run: false });
    globalEvents.emit('db_updated');
    return result;
  } catch (e: any) {
    return reply.status(500).send({ error: e.message });
  }
});

// ─── Start ────────────────────────────────────────────────────────────────────
const start = async () => {
  try {
    await testDbConnection();
    import('./worker');
    await fastify.listen({ port: 3001, host: '0.0.0.0' });
    console.log('Server listening on 3001');
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
