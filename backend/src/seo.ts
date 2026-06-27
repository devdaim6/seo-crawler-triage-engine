import axios from 'axios';
import * as cheerio from 'cheerio';
import dotenv from 'dotenv';

dotenv.config();

export interface TechAudit {
  title_length: number;
  meta_desc_length: number;
  h1_count: number;
  has_schema: boolean;
  internal_links: number;
  external_links: number;
}

export interface PageSpeedData {
  ps_performance: number | null;
  ps_accessibility: number | null;
  ps_best_practices: number | null;
  ps_seo: number | null;
  lcp_ms: number | null;
  cls_score: number | null;
}

/**
 * 1. Technical DOM Audit using Cheerio
 */
export function runTechnicalAudit(html: string, baseUrl: string): TechAudit {
  const $ = cheerio.load(html);
  
  const title = $('title').text() || '';
  const metaDesc = $('meta[name="description"]').attr('content') || '';
  const h1s = $('h1').length;
  
  // Check for schema.org JSON-LD
  let hasSchema = false;
  $('script[type="application/ld+json"]').each((i, el) => {
    if ($(el).html()) hasSchema = true;
  });

  // Link analysis
  let internal_links = 0;
  let external_links = 0;
  
  let baseDomain = '';
  try { baseDomain = new URL(baseUrl).hostname; } catch(e){}

  $('a[href]').each((i, el) => {
    const href = $(el).attr('href');
    if (!href) return;
    
    if (href.startsWith('/') || href.startsWith('#')) {
      internal_links++;
    } else if (href.startsWith('http')) {
      try {
        const targetDomain = new URL(href).hostname;
        if (targetDomain === baseDomain || targetDomain.endsWith(`.${baseDomain}`)) {
          internal_links++;
        } else {
          external_links++;
        }
      } catch(e) {}
    }
  });

  return {
    title_length: title.length,
    meta_desc_length: metaDesc.length,
    h1_count: h1s,
    has_schema: hasSchema,
    internal_links,
    external_links
  };
}

/**
 * 2. Google PageSpeed Insights Audit (with robust retry)
 */
export async function getPageSpeed(url: string): Promise<PageSpeedData> {
  const apiKey = process.env.PAGESPEED_API_KEY;
  if (!apiKey) {
    console.warn(`[SEO] PAGESPEED_API_KEY not set. Skipping Lighthouse audit for ${url}`);
    return { ps_performance: null, ps_accessibility: null, ps_best_practices: null, ps_seo: null, lcp_ms: null, cls_score: null };
  }

  const endpoint = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed`;
  let attempts = 0;
  const maxAttempts = 3;

  while (attempts < maxAttempts) {
    try {
      attempts++;
      const res = await axios.get(endpoint, {
        params: {
          url: url,
          key: apiKey,
          strategy: 'mobile',
        },
        // Custom serializer to prevent axios from adding [] to array params
        paramsSerializer: (params) => {
          let qs = `url=${encodeURIComponent(params.url)}&key=${params.key}&strategy=${params.strategy}`;
          qs += '&category=performance&category=accessibility&category=best-practices&category=seo';
          return qs;
        },
        timeout: 25000 // PageSpeed can be slow
      });

      const categories = res.data?.lighthouseResult?.categories || {};
      const audits = res.data?.lighthouseResult?.audits || {};

      return {
        ps_performance: categories.performance?.score ? Math.round(categories.performance.score * 100) : null,
        ps_accessibility: categories.accessibility?.score ? Math.round(categories.accessibility.score * 100) : null,
        ps_best_practices: categories['best-practices']?.score ? Math.round(categories['best-practices'].score * 100) : null,
        ps_seo: categories.seo?.score ? Math.round(categories.seo.score * 100) : null,
        lcp_ms: audits['largest-contentful-paint']?.numericValue ? Math.round(audits['largest-contentful-paint'].numericValue) : null,
        cls_score: audits['cumulative-layout-shift']?.numericValue ? parseFloat((audits['cumulative-layout-shift'].numericValue).toFixed(3)) : null,
      };

    } catch (error: any) {
      if (error.response?.status === 429) {
        // Rate limited (240 requests/min limit). Wait 5 seconds and retry.
        const delay = 5000 * attempts;
        console.warn(`[SEO] PageSpeed rate limit hit for ${url}. Waiting ${delay}ms... (Attempt ${attempts}/${maxAttempts})`);
        await new Promise(r => setTimeout(r, delay));
      } else {
        console.error(`[SEO] PageSpeed failed for ${url}:`, error.message);
        break;
      }
    }
  }

  return { ps_performance: null, ps_accessibility: null, ps_best_practices: null, ps_seo: null, lcp_ms: null, cls_score: null };
}
