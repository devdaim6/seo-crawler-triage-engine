import { Worker, Job } from 'bullmq';
import axios from 'axios';
import crypto from 'crypto';
import { redisConnection, pgPool } from './db';
import { CRAWL_QUEUE_NAME, CrawlJobPayload } from './queue';
import { parseHtml } from './parser';
import { getEmbeddings, categorizeAndSummarize, explainError } from './ai';
import { runTechnicalAudit, getPageSpeed } from './seo';
import { globalEvents } from './events';

const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:123.0) Gecko/20100101 Firefox/123.0'
];

function getRandomUserAgent() {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

export const crawlWorker = new Worker<CrawlJobPayload>(
  CRAWL_QUEUE_NAME,
  async (job: Job<CrawlJobPayload>) => {
    const { url, batch_id } = job.data;
    console.log(`[Worker] Starting job ${job.id} for URL: ${url}`);
    
    const url_hash = crypto.createHash('md5').update(url).digest('hex');
    const domain = new URL(url).hostname;

    const updateProgress = async (status: string) => {
      await pgPool.query('UPDATE links SET status = $1 WHERE url = $2', [status, url]);
      globalEvents.emit('db_updated');
    };

    try {
      // Polite Crawling: Domain Throttling (Max 1 request per 2 seconds per domain)
      const domainKey = `last_access:${domain}`;
      const lastAccess = await redisConnection.get(domainKey);
      if (lastAccess) {
        const timeSince = Date.now() - parseInt(lastAccess);
        if (timeSince < 2000) {
          console.log(`[Worker] Throttling ${domain} to prevent IP ban. Sleeping for ${2000 - timeSince}ms...`);
          await new Promise(r => setTimeout(r, 2000 - timeSince));
        }
      }
      await redisConnection.set(domainKey, Date.now().toString(), 'PX', 2000);

      // 1. Fetch HTML
      await updateProgress('fetching');
      const response = await axios.get(url, {
        headers: { 'User-Agent': getRandomUserAgent() },
        timeout: 10000,
      });

      const html = response.data;
      const http_status = response.status;

      // 2. Parse Text
      await updateProgress('parsing');
      const parsed = parseHtml(html, url);
      if (parsed.word_count < 50) {
        throw new Error('Content too short');
      }

      // 3. Technical DOM Audit
      const techData = runTechnicalAudit(html, url);

      // 4. PageSpeed Insights API (async wait)
      await updateProgress('auditing');
      const psData = await getPageSpeed(url);

      // 5. AI Embed & E-E-A-T Summary
      await updateProgress('analyzing');
      let embedding: number[] | null = null;
      let aiData = { 
        category: 'Other', summary: '', quality_score: 0.5, 
        search_intent: 'Unknown', eeat_score: 50, ai_recommendations: [] as string[]
      };
      
      try {
        embedding = await getEmbeddings(parsed.content);
      } catch (embErr: any) {
        console.warn(`[Worker] Embeddings unavailable for ${url}:`, embErr.message);
      }

      try {
        aiData = await categorizeAndSummarize(parsed.content);
      } catch (aiErr: any) {
        console.warn(`[Worker] AI categorization unavailable for ${url}:`, aiErr.message);
      }

      // 6. Store in Postgres (Transactions)
      const client = await pgPool.connect();
      try {
        await client.query('BEGIN');

        // Upsert Link
        const linkRes = await client.query(`
          INSERT INTO links (
            url, url_hash, domain, title, description, content, summary, 
            category, quality_score, language, word_count, embedding, status, 
            http_status, crawled_at, batch_id, client_id, client_slug
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, now(), $15, $16, $17
          ) ON CONFLICT (url) DO UPDATE SET
            title = EXCLUDED.title,
            content = EXCLUDED.content,
            summary = EXCLUDED.summary,
            category = EXCLUDED.category,
            quality_score = EXCLUDED.quality_score,
            embedding = EXCLUDED.embedding,
            status = EXCLUDED.status,
            http_status = EXCLUDED.http_status,
            crawled_at = now()
          RETURNING id
        `, [
          url, url_hash, domain, parsed.title, parsed.description, parsed.content,
          aiData.summary, aiData.category, aiData.quality_score, parsed.language,
          parsed.word_count, embedding ? `[${embedding.join(',')}]` : null, 'success', http_status, 
          batch_id, job.data.client_id || null, job.data.client_slug || 'global'
        ]);

        const link_id = linkRes.rows[0].id;

        // Upsert SEO Audits
        await client.query(`
          INSERT INTO seo_audits (
            link_id, ps_performance, ps_accessibility, ps_best_practices, ps_seo, lcp_ms, cls_score,
            title_length, meta_desc_length, h1_count, has_schema, internal_links, external_links,
            search_intent, eeat_score, ai_recommendations, audited_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, now()
          ) ON CONFLICT (link_id) DO UPDATE SET
            ps_performance = EXCLUDED.ps_performance,
            ps_accessibility = EXCLUDED.ps_accessibility,
            ps_best_practices = EXCLUDED.ps_best_practices,
            ps_seo = EXCLUDED.ps_seo,
            lcp_ms = EXCLUDED.lcp_ms,
            cls_score = EXCLUDED.cls_score,
            title_length = EXCLUDED.title_length,
            meta_desc_length = EXCLUDED.meta_desc_length,
            h1_count = EXCLUDED.h1_count,
            has_schema = EXCLUDED.has_schema,
            internal_links = EXCLUDED.internal_links,
            external_links = EXCLUDED.external_links,
            search_intent = EXCLUDED.search_intent,
            eeat_score = EXCLUDED.eeat_score,
            ai_recommendations = EXCLUDED.ai_recommendations,
            audited_at = now()
        `, [
          link_id, psData.ps_performance, psData.ps_accessibility, psData.ps_best_practices, psData.ps_seo, psData.lcp_ms, psData.cls_score,
          techData.title_length, techData.meta_desc_length, techData.h1_count, techData.has_schema, techData.internal_links, techData.external_links,
          aiData.search_intent, aiData.eeat_score, JSON.stringify(aiData.ai_recommendations)
        ]);

        await client.query('COMMIT');
      } catch (e) {
        await client.query('ROLLBACK');
        throw e;
      } finally {
        client.release();
      }

      console.log(`[Worker] Successfully processed and audited ${url}`);
      globalEvents.emit('db_updated');
      return { success: true, url_hash };

    } catch (error: any) {
      console.error(`[Worker] Failed ${url}:`, error.message);
      
      const client = await pgPool.connect();
      try {
        const aiExplanation = await explainError(url, error.message || 'Unknown error');
        await client.query(
          `UPDATE links SET status = 'failed', http_status = $1, error_message = $2, error_solution = $3 WHERE url = $4`, 
          [error.response?.status || 500, aiExplanation.friendly_name, aiExplanation.suggested_solution, url]
        );
      } catch (e) {
      } finally {
        client.release();
      }
      globalEvents.emit('db_updated');
      
      throw error;
    }
  },
  {
    connection: redisConnection,
    concurrency: 5, // lowered concurrency so PageSpeed limits don't break quickly
    limiter: {
      max: 30, // max 30 jobs
      duration: 60000, // per 1 minute (to stay under Groq 30 RPM limit)
    }
  }
);

crawlWorker.on('failed', (job, err) => {
  console.log(`Job ${job?.id} failed with error ${err.message}`);
});
