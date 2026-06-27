'use client';
import { useState, useEffect, useCallback } from 'react';
import { useRealtimeSync } from '@/hooks/useRealtimeSync';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  fetchClient, fetchClientLinks, fetchClientAnalytics, submitToClient, retryAllFailed, retryLink, fetchSeoAudit, exportClientData,
  ClientRecord, LinkRecord, AnalyticsData, SeoAuditRecord
} from '@/lib/api';

// ── Helpers ───────────────────────────────────────────────────────────────────

function timeAgo(d: string) {
  const s = Math.floor((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

// ── Analytics Panel ───────────────────────────────────────────────────────────

function AnalyticsPanel({ slug }: { slug: string }) {
  const [data, setData] = useState<AnalyticsData | null>(null);

  useEffect(() => {
    fetchClientAnalytics(slug).then(setData).catch(console.error);
  }, [slug]);

  if (!data) return <div className="h-32 flex items-center justify-center font-label-caps text-label-caps text-on-surface-variant uppercase animate-pulse">Loading analytics…</div>;

  const maxDomain = Math.max(...data.domains.map(d => Number(d.count)), 1);
  const maxCat = Math.max(...data.categories.map(c => Number(c.count)), 1);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter mb-margin-md">
      {/* Domain Breakdown */}
      <div className="border border-outline-variant bg-surface p-4">
        <h3 className="font-label-caps text-label-caps text-on-surface-variant uppercase mb-3">Top Domains</h3>
        {data.domains.length === 0 ? <p className="font-body-md text-body-md text-on-surface-variant">No data yet</p> : data.domains.slice(0, 8).map(d => (
          <div key={d.domain} className="flex items-center gap-2 mb-2">
            <span className="font-data-mono-md text-data-mono-md text-on-surface-variant w-32 truncate text-[11px]">{d.domain}</span>
            <div className="flex-1 h-2 bg-surface-container-high relative">
              <div className="absolute top-0 left-0 h-full bg-primary-fixed" style={{ width: `${(Number(d.count) / maxDomain) * 100}%` }} />
            </div>
            <span className="font-data-mono-md text-data-mono-md text-outline w-8 text-right text-[11px]">{d.count}</span>
          </div>
        ))}
      </div>

      {/* Category Breakdown */}
      <div className="border border-outline-variant bg-surface p-4">
        <h3 className="font-label-caps text-label-caps text-on-surface-variant uppercase mb-3">Categories (AI)</h3>
        {data.categories.length === 0 ? <p className="font-body-md text-body-md text-on-surface-variant">Index some URLs first to see categories</p> : data.categories.map(c => (
          <div key={c.category} className="flex items-center gap-2 mb-2">
            <span className="font-label-caps text-label-caps text-on-surface-variant w-24 truncate text-[10px] uppercase">{c.category}</span>
            <div className="flex-1 h-2 bg-surface-container-high relative">
              <div className="absolute top-0 left-0 h-full bg-secondary" style={{ width: `${(Number(c.count) / maxCat) * 100}%` }} />
            </div>
            <span className="font-data-mono-md text-data-mono-md text-outline w-8 text-right text-[11px]">{c.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── SEO Audit Panel ───────────────────────────────────────────────────────────

function SeoPanel({ link_id }: { link_id: string }) {
  const [data, setData] = useState<SeoAuditRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetchSeoAudit(link_id)
      .then(d => { setData(d); setLoading(false); })
      .catch(() => { setError(true); setLoading(false); });
  }, [link_id]);

  if (loading) return <div className="p-4 flex items-center justify-center font-label-caps text-label-caps text-outline uppercase animate-pulse">Loading SEO Audit…</div>;
  if (error || !data) return <div className="p-4 font-label-caps text-label-caps text-error uppercase">Audit not available</div>;

  const Dial = ({ label, score }: { label: string; score: number | null }) => {
    const val = score ?? 0;
    const color = val >= 90 ? '#7ecfa0' : val >= 50 ? '#f5a623' : '#e87c7c';
    return (
      <div className="flex flex-col items-center gap-2">
        <div className="relative w-16 h-16 flex items-center justify-center rounded-full border-4" style={{ borderColor: score === null ? '#333' : color }}>
          <span className="font-display-lg text-display-lg" style={{ color: score === null ? '#555' : '#fff', fontSize: '18px' }}>{score ?? '—'}</span>
        </div>
        <span className="font-label-caps text-label-caps text-on-surface-variant uppercase text-center text-[10px] w-20 leading-tight">{label}</span>
      </div>
    );
  };

  return (
    <div className="p-4 bg-surface-container-lowest border border-outline-variant mt-2 flex flex-col gap-4">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Dial label="Performance" score={data.ps_performance} />
        <Dial label="Accessibility" score={data.ps_accessibility} />
        <Dial label="Best Practices" score={data.ps_best_practices} />
        <Dial label="SEO" score={data.ps_seo} />
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Technical */}
        <div className="border border-outline-variant p-3 bg-surface">
          <h4 className="font-label-caps text-label-caps text-on-surface-variant uppercase mb-2">Technical Stats</h4>
          <div className="grid grid-cols-2 gap-2 font-data-mono-md text-data-mono-md text-[11px]">
            <div className="flex justify-between border-b border-outline-variant pb-1"><span>H1 Tags</span><span className={data.h1_count === 0 ? 'text-error' : 'text-primary'}>{data.h1_count}</span></div>
            <div className="flex justify-between border-b border-outline-variant pb-1"><span>Schema</span><span className={!data.has_schema ? 'text-error' : 'text-primary'}>{data.has_schema ? 'Yes' : 'No'}</span></div>
            <div className="flex justify-between border-b border-outline-variant pb-1"><span>Title Len</span><span className={data.title_length && data.title_length > 60 ? 'text-error' : ''}>{data.title_length}</span></div>
            <div className="flex justify-between border-b border-outline-variant pb-1"><span>Desc Len</span><span className={data.meta_desc_length && data.meta_desc_length > 160 ? 'text-error' : ''}>{data.meta_desc_length}</span></div>
            <div className="flex justify-between"><span>Int. Links</span><span>{data.internal_links}</span></div>
            <div className="flex justify-between"><span>Ext. Links</span><span>{data.external_links}</span></div>
          </div>
        </div>

        {/* AI Analysis */}
        <div className="border border-outline-variant p-3 bg-surface">
          <h4 className="font-label-caps text-label-caps text-on-surface-variant uppercase mb-2">AI E-E-A-T & Intent</h4>
          <div className="flex gap-4 mb-2">
            <div><span className="font-label-caps text-label-caps text-outline text-[10px] uppercase block">Intent</span><span className="font-data-mono-md text-data-mono-md text-[12px]">{data.search_intent || 'Unknown'}</span></div>
            <div><span className="font-label-caps text-label-caps text-outline text-[10px] uppercase block">E-E-A-T Score</span><span className="font-display-lg text-display-lg text-[16px] text-primary">{data.eeat_score || '—'}/100</span></div>
          </div>
          <span className="font-label-caps text-label-caps text-outline text-[10px] uppercase block mb-1">AI Action Plan:</span>
          <ul className="list-disc pl-4 font-body-md text-body-md text-on-surface-variant text-[12px] space-y-1">
            {data.ai_recommendations?.map((r, i) => <li key={i}>{r}</li>)}
          </ul>
        </div>
      </div>
    </div>
  );
}

// ── URL Table ────────────────────────────────────────────────────────────────

function UrlTable({ slug, client }: { slug: string; client: ClientRecord }) {
  const [links, setLinks] = useState<LinkRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState('all');
  const [domain, setDomain] = useState('');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState<Set<string>>(new Set());
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    fetchClientLinks(slug, { status, domain, q, limit: 100 })
      .then(d => { setLinks(d.links); setTotal(d.total); })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [slug, status, domain, q]);

  useRealtimeSync(load);

  const handleRetry = async (link: LinkRecord) => {
    setRetrying(prev => new Set(prev).add(link.id));
    try { await retryLink(link.id); load(); }
    catch (e) { console.error(e); }
    finally { setRetrying(prev => { const n = new Set(prev); n.delete(link.id); return n; }); }
  };

  const handleRetryAll = async () => {
    await retryAllFailed(slug);
    load();
  };

  const failedCount = links.filter(l => l.status === 'failed').length;

  return (
    <div className="border border-outline-variant bg-surface flex-1 flex flex-col min-h-0">
      {/* Table Controls */}
      <div className="flex flex-wrap items-center gap-margin-sm px-4 py-3 border-b border-outline-variant bg-surface-container-lowest">
        <span className="font-label-caps text-label-caps text-on-surface-variant uppercase">Filter:</span>
        {(['all','success','failed','pending'] as const).map(s => (
          <button key={s} onClick={() => setStatus(s)} className={`font-label-caps text-label-caps uppercase px-3 h-7 border transition-colors ${status === s ? 'border-primary text-primary' : 'border-outline-variant text-on-surface-variant hover:border-outline'}`}>{s}</button>
        ))}
        <input value={domain} onChange={e => setDomain(e.target.value)} placeholder="filter by domain…" className="h-7 bg-surface-container-lowest border border-outline-variant px-3 font-data-mono-md text-data-mono-md text-on-surface focus:outline-none focus:border-primary text-[11px]" />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="search URL/title…" className="h-7 bg-surface-container-lowest border border-outline-variant px-3 font-data-mono-md text-data-mono-md text-on-surface focus:outline-none focus:border-primary text-[11px]" />
        <span className="font-label-caps text-label-caps text-outline text-[10px] ml-auto">{total} total</span>
        {failedCount > 0 && (
          <button onClick={handleRetryAll} className="h-7 px-3 border border-error text-error font-label-caps text-label-caps uppercase hover:bg-error-container transition-colors">
            ↺ Retry all failed ({failedCount})
          </button>
        )}
        <button onClick={() => exportClientData(slug).catch(console.error)} className="h-7 px-3 border border-outline text-on-surface font-label-caps text-label-caps uppercase hover:bg-surface-container transition-colors ml-2">
          📥 Export CSV
        </button>
      </div>

      {/* Table Header */}
      <div className="grid grid-cols-12 gap-gutter px-4 py-2 border-b border-outline-variant bg-surface-container">
        <div className="col-span-5 font-label-caps text-label-caps text-on-surface-variant uppercase">URL</div>
        <div className="col-span-2 font-label-caps text-label-caps text-on-surface-variant uppercase">Status</div>
        <div className="col-span-2 font-label-caps text-label-caps text-on-surface-variant uppercase">Category</div>
        <div className="col-span-1 font-label-caps text-label-caps text-on-surface-variant uppercase">Score</div>
        <div className="col-span-1 font-label-caps text-label-caps text-on-surface-variant uppercase text-right">Age</div>
        <div className="col-span-1" />
      </div>

      {/* Table Body */}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
        {loading && links.length === 0 ? (
          <div className="flex items-center justify-center h-32"><span className="font-label-caps text-label-caps text-on-surface-variant uppercase animate-pulse">Loading…</span></div>
        ) : links.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-32 gap-2">
            <span className="font-label-caps text-label-caps text-on-surface-variant uppercase opacity-50">No URLs match filters</span>
          </div>
        ) : links.map(link => (
          <div key={link.id} className="border-b border-outline-variant last:border-b-0">
            <div className={`grid grid-cols-12 gap-gutter items-center px-4 py-2 transition-colors hover:bg-surface-container-highest ${link.status === 'failed' ? 'bg-[#1b1415]' : ''}`}>
              <div className="col-span-5 min-w-0">
              <a href={link.url} target="_blank" rel="noopener noreferrer" className="font-data-mono-md text-data-mono-md text-on-surface hover:text-primary transition-colors block truncate text-[11px]">{link.url}</a>
              {link.title && <span className="font-body-md text-body-md text-on-surface-variant text-[11px] truncate block">{link.title}</span>}
            </div>
            <div className="col-span-2">
              {link.status === 'success' ? (
                <span className="font-label-caps text-label-caps text-[9px] uppercase text-primary">✓ Indexed</span>
              ) : link.status === 'failed' ? (
                <span className="font-label-caps text-label-caps text-[9px] uppercase text-error">✗ {link.http_status || 'ERR'}</span>
              ) : link.status === 'fetching' ? (
                <span className="font-label-caps text-label-caps text-[9px] uppercase text-primary animate-pulse">● Fetching</span>
              ) : link.status === 'parsing' || link.status === 'auditing' ? (
                <span className="font-label-caps text-label-caps text-[9px] uppercase text-secondary animate-pulse">● DOM Audit</span>
              ) : link.status === 'analyzing' ? (
                <span className="font-label-caps text-label-caps text-[9px] uppercase text-tertiary animate-pulse">● AI Scan</span>
              ) : link.status === 'storing' ? (
                <span className="font-label-caps text-label-caps text-[9px] uppercase text-primary animate-pulse">● Saving</span>
              ) : (
                <span className="font-label-caps text-label-caps text-[9px] uppercase text-on-surface-variant">● Pending</span>
              )}
            </div>
            <div className="col-span-2">
              {link.category ? (
                <span className="font-label-caps text-label-caps text-[9px] uppercase px-1.5 py-0.5 border border-outline-variant text-on-surface-variant">{link.category}</span>
              ) : <span className="text-outline text-[10px]">—</span>}
            </div>
            <div className="col-span-1 font-data-mono-md text-data-mono-md text-outline text-[10px]">
              {link.quality_score != null ? Math.round(link.quality_score * 100) : '—'}
            </div>
            <div className="col-span-1 font-data-mono-md text-data-mono-md text-outline text-right text-[10px]">
              {timeAgo(link.created_at)}
            </div>
            <div className="col-span-1 flex justify-end gap-2">
              {link.status === 'success' && (
                <button onClick={() => setExpandedId(expandedId === link.id ? null : link.id)} className="font-label-caps text-label-caps text-[9px] uppercase border border-outline-variant px-1 hover:border-primary hover:text-primary transition-colors">
                  SEO
                </button>
              )}
              {link.status === 'failed' && (
                <button onClick={() => handleRetry(link)} disabled={retrying.has(link.id)} className="font-label-caps text-label-caps text-[9px] uppercase text-error hover:text-on-surface transition-colors disabled:opacity-40">
                  {retrying.has(link.id) ? '…' : '↺'}
                </button>
              )}
            </div>
            </div>
            {link.status === 'failed' && link.error_message && (
              <div className="px-4 py-2 bg-[#1b1415] border-t border-error/20 flex flex-col gap-1">
                <span className="font-label-caps text-[10px] uppercase text-error font-bold">Error: {link.error_message}</span>
                {link.error_solution && <span className="font-body-md text-[11px] text-error-container opacity-90">💡 AI Suggestion: {link.error_solution}</span>}
              </div>
            )}
            {expandedId === link.id && (
            <div className="px-4 pb-4 bg-surface-container-lowest border-t border-outline-variant">
              <SeoPanel link_id={link.id} />
            </div>
          )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Submit URLs Panel ─────────────────────────────────────────────────────────

function SubmitPanel({ slug, onSubmit }: { slug: string; onSubmit: () => void }) {
  const [open, setOpen] = useState(false);
  const [urls, setUrls] = useState('');
  const [priority, setPriority] = useState<'high'|'normal'|'low'>('normal');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handle = async () => {
    const list = urls.split('\n').map(u => u.trim()).filter(u => u.startsWith('http'));
    if (!list.length) { setError('Enter at least one valid URL'); return; }
    setLoading(true); setError(null);
    try {
      const r = await submitToClient(slug, list, priority);
      setResult(`✓ Batch ${r.batch_id.slice(0,8).toUpperCase()} — ${r.jobs} URLs queued`);
      setUrls('');
      onSubmit();
      setTimeout(() => setResult(null), 5000);
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  };

  const count = urls.split('\n').filter(u => u.trim().startsWith('http')).length;

  return (
    <div className="border border-outline-variant bg-surface mb-margin-md">
      <button onClick={() => setOpen(v => !v)} className="w-full flex items-center justify-between px-4 h-10 hover:bg-surface-container-highest transition-colors">
        <span className="font-label-caps text-label-caps uppercase">+ Submit URLs to this Client</span>
        <span className="font-data-mono-md text-data-mono-md text-outline">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="border-t border-outline-variant p-4 flex flex-col gap-margin-sm">
          {result && <p className="font-label-caps text-label-caps text-primary">{result}</p>}
          <textarea rows={5} value={urls} onChange={e => setUrls(e.target.value)} placeholder="https://neuralnodes.space/blog&#10;https://neuralnodes.space/docs&#10;…" className="w-full bg-surface-container-lowest border border-outline-variant font-data-mono-md text-data-mono-md text-on-surface p-3 text-[11px] focus:outline-none focus:border-primary resize-none" />
          <div className="flex items-center gap-margin-sm flex-wrap">
            <span className="font-label-caps text-label-caps text-on-surface-variant uppercase">Priority:</span>
            {(['high','normal','low'] as const).map(p => (
              <button key={p} onClick={() => setPriority(p)} className={`font-label-caps text-label-caps uppercase px-3 h-7 border transition-colors ${priority===p ? 'border-primary text-primary' : 'border-outline-variant text-on-surface-variant'}`}>{p}</button>
            ))}
            <span className="font-label-caps text-label-caps text-outline text-[10px] ml-auto">{count} URL{count!==1?'s':''}</span>
          </div>
          {error && <p className="font-label-caps text-label-caps text-error">{error}</p>}
          <button onClick={handle} disabled={loading} className="h-9 bg-primary text-on-primary font-label-caps text-label-caps uppercase hover:opacity-90 disabled:opacity-40">
            {loading ? 'Submitting…' : `→ Queue ${count || ''} URL${count!==1?'s':''}`}
          </button>
        </div>
      )}
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function ClientWorkspacePage() {
  const params = useParams();
  const slug = params.slug as string;
  const [client, setClient] = useState<ClientRecord | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [tab, setTab] = useState<'urls' | 'analytics'>('urls');

  const loadClient = useCallback(() => {
    fetchClient(slug).then(setClient).catch(() => setNotFound(true));
  }, [slug]);

  useRealtimeSync(loadClient);

  if (notFound) return (
    <div className="min-h-screen bg-surface flex flex-col items-center justify-center">
      <span className="font-display-lg text-display-lg text-on-surface-variant opacity-30">NOT FOUND</span>
      <Link href="/clients" className="mt-4 font-label-caps text-label-caps text-primary uppercase">← Back to Clients</Link>
    </div>
  );

  if (!client) return (
    <div className="min-h-screen bg-surface flex items-center justify-center">
      <span className="font-label-caps text-label-caps text-on-surface-variant uppercase animate-pulse">Loading workspace…</span>
    </div>
  );

  const total = Number(client.total);
  const success = Number(client.success);
  const failed = Number(client.failed);
  const pending = Number(client.pending);
  const rate = total > 0 ? Math.round((success / total) * 100) : 0;

  return (
    <div className="bg-surface flex-1 flex flex-col min-h-0 font-body-md text-body-md text-on-surface min-w-0">

      {/* Client Header */}
      <div style={{ borderLeftColor: client.color, borderLeftWidth: 4 }} className="px-margin-md py-margin-sm border-b border-outline-variant bg-surface-container-lowest flex items-end justify-between">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="w-3 h-3" style={{ backgroundColor: client.color }} />
            <h1 className="font-display-lg text-display-lg text-on-surface">{client.name}</h1>
            <span className="font-data-mono-md text-data-mono-md text-outline">/{client.slug}</span>
          </div>
          {client.notes && <p className="font-body-md text-body-md text-on-surface-variant">{client.notes}</p>}
        </div>
        {/* Stats row */}
        <div className="flex items-center gap-6">
          {[['Total', total, ''], ['Indexed', success, ''], ['Failed', failed, 'text-error'], ['Pending', pending, '']].map(([label, val, cls]) => (
            <div key={label as string} className="text-center">
              <div className={`font-display-lg text-display-lg leading-none ${cls || 'text-on-surface'}`}>{val}</div>
              <div className="font-label-caps text-label-caps text-on-surface-variant uppercase">{label}</div>
            </div>
          ))}
          <div className="flex flex-col items-end gap-1 w-24">
            <div className="flex justify-between w-full">
              <span className="font-label-caps text-label-caps text-on-surface-variant text-[10px] uppercase">Rate</span>
              <span className="font-label-caps text-label-caps text-[10px]" style={{ color: client.color }}>{rate}%</span>
            </div>
            <div className="h-1 w-full bg-surface-container-high relative overflow-hidden">
              <div className="absolute top-0 left-0 h-full" style={{ width: `${rate}%`, backgroundColor: client.color }} />
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-outline-variant bg-surface-container-lowest px-margin-md">
        {(['urls', 'analytics'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} className={`font-label-caps text-label-caps uppercase px-4 h-10 border-b-2 transition-colors ${tab === t ? 'border-primary text-primary' : 'border-transparent text-on-surface-variant hover:text-on-surface'}`}>
            {t === 'urls' ? 'URLs & Management' : 'Analytics'}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 p-margin-md flex flex-col gap-4">
        {tab === 'urls' ? (
          <>
            <SubmitPanel slug={slug} onSubmit={loadClient} />
            <UrlTable slug={slug} client={client} />
          </>
        ) : (
          <AnalyticsPanel slug={slug} />
        )}
      </div>
    </div>
  );
}
