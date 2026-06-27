import { pgPool } from './db';
import https from 'https';
import crypto from 'crypto';

// ─── JWT Service Account Auth ─────────────────────────────────────────────────

function base64url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input) : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

async function getGoogleAccessToken(): Promise<string> {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON is not set in environment variables.');

  let sa: any;
  try {
    sa = JSON.parse(raw);
  } catch {
    throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON is not valid JSON.');
  }

  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64url(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/indexing',
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now,
  }));

  const signingInput = `${header}.${claim}`;

  // Sign with the private key using Node crypto
  const sign = crypto.createSign('RSA-SHA256');
  sign.update(signingInput);
  const signature = base64url(sign.sign(sa.private_key));

  const jwt = `${signingInput}.${signature}`;

  // Exchange JWT for access token
  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });

  if (!tokenResponse.ok) {
    const err = await tokenResponse.text();
    throw new Error(`Google token exchange failed: ${err}`);
  }

  const data: any = await tokenResponse.json();
  return data.access_token;
}

// ─── Submit a single URL to Google Indexing API ──────────────────────────────

export async function submitUrlToGoogle(url: string, token: string): Promise<{ success: boolean; error?: string }> {
  try {
    const response = await fetch('https://indexing.googleapis.com/v3/urlNotifications:publish', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ url, type: 'URL_UPDATED' }),
    });

    if (response.ok) {
      return { success: true };
    }

    const errBody: any = await response.json();
    const errorMsg = errBody?.error?.message || `HTTP ${response.status}`;
    return { success: false, error: errorMsg };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

// ─── Batch Submit (with per-URL DB tracking) ─────────────────────────────────

export interface SubmitOptions {
  mode: 'all_success' | 'above_threshold';
  eeat_threshold?: number; // 0-100, used when mode is 'above_threshold'
  client_slug?: string;    // optional: filter by client
  dry_run?: boolean;       // if true, return count without submitting
}

export interface SubmitResult {
  total_eligible: number;
  submitted: number;
  failed: number;
  skipped_already_submitted: number;
  errors: { url: string; error: string }[];
}

export async function batchSubmitToGoogle(options: SubmitOptions): Promise<SubmitResult> {
  const { mode, eeat_threshold = 70, client_slug, dry_run = false } = options;

  const db = await pgPool.connect();
  try {
    // Build query to find eligible URLs
    let where = `l.status = 'success' AND l.indexing_status = 'not_submitted'`;
    const params: any[] = [];
    let idx = 1;

    if (mode === 'above_threshold') {
      where += ` AND sa.eeat_score >= $${idx++}`;
      params.push(eeat_threshold);
    }

    if (client_slug) {
      where += ` AND l.client_slug = $${idx++}`;
      params.push(client_slug);
    }

    const { rows: eligibleRows } = await db.query(`
      SELECT l.id, l.url, sa.eeat_score
      FROM links l
      LEFT JOIN seo_audits sa ON sa.link_id = l.id
      WHERE ${where}
      ORDER BY sa.eeat_score DESC NULLS LAST
      LIMIT 200
    `, params);

    if (dry_run) {
      return {
        total_eligible: eligibleRows.length,
        submitted: 0,
        failed: 0,
        skipped_already_submitted: 0,
        errors: [],
      };
    }

    if (eligibleRows.length === 0) {
      return { total_eligible: 0, submitted: 0, failed: 0, skipped_already_submitted: 0, errors: [] };
    }

    // Get Google access token once for the whole batch
    const token = await getGoogleAccessToken();

    let submitted = 0;
    let failed = 0;
    const errors: { url: string; error: string }[] = [];

    // Submit in batches of 10 with slight delay to respect rate limits
    const BATCH_SIZE = 10;
    for (let i = 0; i < eligibleRows.length; i += BATCH_SIZE) {
      const batch = eligibleRows.slice(i, i + BATCH_SIZE);

      await Promise.allSettled(
        batch.map(async (row) => {
          const result = await submitUrlToGoogle(row.url, token);

          if (result.success) {
            submitted++;
            await db.query(
              `UPDATE links SET indexing_status = 'submitted', indexed_at = now(), indexing_error = NULL WHERE id = $1`,
              [row.id]
            );
          } else {
            failed++;
            errors.push({ url: row.url, error: result.error || 'Unknown error' });
            await db.query(
              `UPDATE links SET indexing_status = 'error', indexing_error = $1 WHERE id = $2`,
              [result.error, row.id]
            );
          }
        })
      );

      // Polite delay between batches
      if (i + BATCH_SIZE < eligibleRows.length) {
        await new Promise(r => setTimeout(r, 500));
      }
    }

    return {
      total_eligible: eligibleRows.length,
      submitted,
      failed,
      skipped_already_submitted: 0,
      errors,
    };
  } finally {
    db.release();
  }
}

// ─── Get Indexing Stats ───────────────────────────────────────────────────────

export async function getIndexingStats(client_slug?: string) {
  const db = await pgPool.connect();
  try {
    let where = client_slug ? `WHERE client_slug = $1` : '';
    const params = client_slug ? [client_slug] : [];

    const { rows } = await db.query(`
      SELECT
        COUNT(*) FILTER (WHERE indexing_status = 'not_submitted' AND status = 'success') AS eligible,
        COUNT(*) FILTER (WHERE indexing_status = 'submitted')                            AS submitted,
        COUNT(*) FILTER (WHERE indexing_status = 'error')                               AS errored,
        MAX(indexed_at)                                                                  AS last_submitted_at
      FROM links
      ${where}
    `, params);

    return rows[0];
  } finally {
    db.release();
  }
}
