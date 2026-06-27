const API_BASE = 'http://localhost:3001';

export interface ClientRecord {
  id: string;
  name: string;
  slug: string;
  color: string;
  notes: string | null;
  created_at: string;
  total: string;
  success: string;
  failed: string;
  pending: string;
  last_active: string | null;
}

export interface LinkRecord {
  id: string;
  url: string;
  domain: string;
  status: 'pending' | 'fetching' | 'parsing' | 'auditing' | 'analyzing' | 'storing' | 'success' | 'failed';
  http_status: number | null;
  batch_id: string;
  client_slug: string | null;
  created_at: string;
  crawled_at: string | null;
  title: string | null;
  category?: string | null;
  quality_score?: number | null;
  word_count?: number | null;
  error_message?: string | null;
  error_solution?: string | null;
}

export interface StatsLive {
  total_today: string;
  success_today: string;
  failed_today: string;
  pending_now: string;
  total_all_time: string;
}

export interface BatchRecord {
  batch_id: string;
  client_slug: string | null;
  total: string;
  success: string;
  failed: string;
  pending: string;
  started_at: string;
}

export interface SearchResult {
  id: string;
  url: string;
  title: string | null;
  summary: string | null;
  category: string | null;
  quality_score: number | null;
  domain: string;
  client_slug: string | null;
  created_at: string;
  similarity?: number;
}

export interface AnalyticsData {
  domains: { domain: string; count: string; success: string }[];
  categories: { category: string; count: string }[];
  timeline: { day: string; total: string; success: string }[];
}

export interface SeoAuditRecord {
  link_id: string;
  ps_performance: number | null;
  ps_accessibility: number | null;
  ps_best_practices: number | null;
  ps_seo: number | null;
  lcp_ms: number | null;
  cls_score: number | null;
  title_length: number | null;
  meta_desc_length: number | null;
  h1_count: number | null;
  has_schema: boolean | null;
  internal_links: number | null;
  external_links: number | null;
  search_intent: string | null;
  eeat_score: number | null;
  ai_recommendations: string[] | null;
  audited_at: string;
}

const getHeaders = () => {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (typeof window !== 'undefined') {
    const pass = localStorage.getItem('admin_pass');
    if (pass) headers['x-admin-password'] = pass;
  }
  return headers;
};

const handleResponse = async (r: Response) => {
  if (r.status === 401) {
    if (typeof window !== 'undefined') {
      const pass = window.prompt('Admin Password Required:');
      if (pass) {
        localStorage.setItem('admin_pass', pass);
        window.location.reload();
      }
    }
    throw new Error('Unauthorized');
  }
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};

const get = (path: string) =>
  fetch(`${API_BASE}${path}`, { cache: 'no-store', headers: getHeaders() }).then(handleResponse);

const post = (path: string, body: unknown) =>
  fetch(`${API_BASE}${path}`, { method: 'POST', headers: getHeaders(), body: JSON.stringify(body) })
    .then(handleResponse);

// Clients
export const fetchClients = (): Promise<ClientRecord[]> => get('/api/clients');
export const createClient = (data: { name: string; slug: string; color: string; notes?: string }): Promise<ClientRecord> => post('/api/clients', data);
export const fetchClient = (slug: string): Promise<ClientRecord> => get(`/api/clients/${slug}`);
export const fetchClientLinks = (slug: string, params?: { status?: string; domain?: string; q?: string; limit?: number; offset?: number }): Promise<{ links: LinkRecord[]; total: number }> => {
  const qs = new URLSearchParams();
  if (params?.status) qs.set('status', params.status);
  if (params?.domain) qs.set('domain', params.domain);
  if (params?.q) qs.set('q', params.q);
  if (params?.limit) qs.set('limit', String(params.limit));
  if (params?.offset) qs.set('offset', String(params.offset));
  return get(`/api/clients/${slug}/links?${qs}`);
};
export const submitToClient = (slug: string, urls: string[], priority?: string) => post(`/api/clients/${slug}/links`, { urls, priority });
export const retryAllFailed = (slug: string) => post(`/api/clients/${slug}/retry-failed`, {});
export const fetchClientAnalytics = (slug: string): Promise<AnalyticsData> => get(`/api/clients/${slug}/analytics`);

export const exportClientData = async (slug: string): Promise<void> => {
  const res = await fetch(`${API_BASE}/api/clients/${slug}/export`, {
    headers: getHeaders(),
  });
  if (res.status === 401) {
    if (typeof window !== 'undefined') {
      const pass = window.prompt('Admin Password Required:');
      if (pass) {
        localStorage.setItem('admin_pass', pass);
        window.location.reload();
      }
    }
    throw new Error('Unauthorized');
  }
  if (!res.ok) throw new Error('Export failed');
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `client_${slug}_export.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
};

// Global
export const fetchLiveLinks = (params?: { client_slug?: string; status?: string }): Promise<LinkRecord[]> => {
  const qs = new URLSearchParams();
  if (params?.client_slug) qs.set('client_slug', params.client_slug);
  if (params?.status) qs.set('status', params.status);
  return get(`/api/links/live?${qs}`);
};
export const fetchLiveStats = (client_slug?: string): Promise<StatsLive> =>
  get(`/api/stats/live${client_slug ? `?client_slug=${client_slug}` : ''}`);
export const fetchBatches = (client_slug?: string): Promise<BatchRecord[]> =>
  get(`/api/links/batches${client_slug ? `?client_slug=${client_slug}` : ''}`);
export const fetchBatchLinks = (batchId: string): Promise<LinkRecord[]> => get(`/api/links/batch/${batchId}`);
export const submitUrls = (urls: string[], priority = 'normal', client_slug = 'global') =>
  post('/api/links', { urls, priority, client_slug });
export const retryLink = (link_id: string) => post('/api/links/retry', { link_id });
export const searchSemantic = (q: string, client_slug?: string): Promise<{ results: SearchResult[] }> =>
  get(`/api/search/semantic?q=${encodeURIComponent(q)}&limit=20${client_slug ? `&client_slug=${client_slug}` : ''}`);
export const searchText = (q: string, client_slug?: string): Promise<SearchResult[]> =>
  get(`/api/search/text?q=${encodeURIComponent(q)}${client_slug ? `&client_slug=${client_slug}` : ''}`);
export const fetchAnalytics = (params?: { client_slug?: string; days?: number }): Promise<AnalyticsData> => {
  const qs = new URLSearchParams();
  if (params?.client_slug) qs.set('client_slug', params.client_slug);
  if (params?.days) qs.set('days', String(params.days));
  return get(`/api/analytics?${qs}`);
};
export const fetchSeoAudit = (link_id: string): Promise<SeoAuditRecord> => get(`/api/links/${link_id}/seo`);
