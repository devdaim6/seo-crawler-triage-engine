'use client';
import { useState, useEffect, useCallback } from 'react';
import { useRealtimeSync } from '@/hooks/useRealtimeSync';
import Link from 'next/link';
import { fetchLiveLinks, fetchLiveStats, fetchClients, submitUrls, LinkRecord, StatsLive, ClientRecord } from '@/lib/api';

function timeAgo(dateStr: string): string {
  const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (diff < 60) return `${diff}s`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  return `${Math.floor(diff / 3600)}h`;
}

function shortId(id: string): string { return id.slice(0, 8).toUpperCase(); }

function PipelineBar({ status }: { status: string }) {
  const stages = ['Q', 'F', 'P', 'E', 'S'];
  let filled = 1; // 'pending' or 'queued'
  if (status === 'fetching') filled = 2;
  if (status === 'parsing' || status === 'auditing') filled = 3;
  if (status === 'analyzing') filled = 4;
  if (status === 'storing' || status === 'success') filled = 5;
  if (status === 'failed') filled = 5; // failures can happen anywhere, but we'll show full bar red for now

  return (
    <div className="flex items-center gap-0.5">
      {stages.map((s, i) => (
        <div key={s} className="flex flex-col items-center gap-0.5 flex-1">
          <div className={`h-2 w-full ${i < filled ? (status === 'failed' ? 'bg-error animate-pulse' : 'bg-primary-fixed opacity-90') : 'bg-surface-container-high border border-outline-variant'}`} />
          <span className="font-label-caps text-[9px] text-on-surface-variant opacity-60">{s}</span>
        </div>
      ))}
    </div>
  );
}

function StatusBadge({ status, httpStatus }: { status: string; httpStatus: number | null }) {
  if (status === 'success') return <span className="inline-flex items-center px-2 py-0.5 rounded-[2px] bg-status-success/20 border border-status-success/50 text-status-success font-label-caps text-[10px] uppercase">Stored</span>;
  if (status === 'failed') return <span className="inline-flex items-center px-2 py-0.5 rounded-[2px] bg-error-container text-error font-label-caps text-[10px] uppercase border border-error">{httpStatus ? `Err: ${httpStatus}` : 'Failed'}</span>;
  
  // Mid-progress statuses
  if (status === 'fetching') return <span className="inline-flex items-center px-2 py-0.5 rounded-[2px] bg-status-fetching/20 border border-status-fetching/50 text-status-fetching font-label-caps text-[10px] uppercase animate-pulse">Fetching...</span>;
  if (status === 'parsing' || status === 'auditing') return <span className="inline-flex items-center px-2 py-0.5 rounded-[2px] bg-status-parsing/20 border border-status-parsing/50 text-status-parsing font-label-caps text-[10px] uppercase animate-pulse">Analyzing DOM...</span>;
  if (status === 'analyzing') return <span className="inline-flex items-center px-2 py-0.5 rounded-[2px] bg-status-analyzing/20 border border-status-analyzing/50 text-status-analyzing font-label-caps text-[10px] uppercase animate-pulse">Running AI...</span>;
  if (status === 'storing') return <span className="inline-flex items-center px-2 py-0.5 rounded-[2px] bg-status-success/20 border border-status-success/50 text-status-success font-label-caps text-[10px] uppercase animate-pulse">Saving...</span>;

  return <span className="inline-flex items-center px-2 py-0.5 rounded-[2px] bg-[#14171a] border border-[#c5c6ca] text-[#c5c6ca] font-label-caps text-[10px] uppercase">Pending</span>;
}

function SubmitModal({ onClose, onSuccess, clients }: { onClose: () => void; onSuccess: (b: string, n: number) => void; clients: ClientRecord[] }) {
  const [urlInput, setUrlInput] = useState('');
  const [priority, setPriority] = useState<'high'|'normal'|'low'>('normal');
  const [clientSlug, setClientSlug] = useState('global');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handle = async () => {
    const urls = urlInput.split('\n').map(u => u.trim()).filter(u => u.startsWith('http'));
    if (!urls.length) { setError('Enter at least one valid URL'); return; }
    setSubmitting(true); setError(null);
    try {
      const res = await submitUrls(urls, priority, clientSlug);
      onSuccess(res.batch_id, res.jobs);
    } catch (e: any) { setError(e.message); }
    finally { setSubmitting(false); }
  };

  const count = urlInput.split('\n').filter(u => u.trim().startsWith('http')).length;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-surface-container-lowest opacity-80" />
      <div className="relative w-full max-w-2xl bg-surface border border-outline-variant" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-margin-md h-12 border-b border-outline-variant">
          <span className="font-label-caps text-label-caps uppercase">Submit URLs for Indexing</span>
          <button onClick={onClose} className="font-label-caps text-label-caps text-on-surface-variant">✕ Close</button>
        </div>
        <div className="p-margin-md flex flex-col gap-margin-sm">
          {/* Client selector */}
          <div>
            <label className="font-label-caps text-label-caps text-on-surface-variant uppercase block mb-1">Client Workspace</label>
            <select value={clientSlug} onChange={e => setClientSlug(e.target.value)} className="w-full bg-surface-container-lowest border border-outline-variant text-on-surface font-body-md text-body-md px-3 h-9 focus:outline-none focus:border-primary">
              {clients.map(c => <option key={c.slug} value={c.slug}>{c.name} /{c.slug}</option>)}
            </select>
          </div>
          <label className="font-label-caps text-label-caps text-on-surface-variant uppercase">URLs (one per line)</label>
          <textarea className="w-full h-36 bg-surface-container-lowest border border-outline-variant text-data-mono-md font-data-mono-md text-on-surface p-3 focus:outline-none focus:border-primary resize-none" placeholder={'https://example.com/page\nhttps://site.io/article'} value={urlInput} onChange={e => setUrlInput(e.target.value)} />
          <div className="flex items-center gap-margin-sm">
            <span className="font-label-caps text-label-caps text-on-surface-variant uppercase">Priority:</span>
            {(['high','normal','low'] as const).map(p => (
              <button key={p} onClick={() => setPriority(p)} className={`font-label-caps text-label-caps uppercase px-3 py-1 border transition-colors ${priority===p ? 'border-primary text-primary' : 'border-outline-variant text-on-surface-variant'}`}>{p}</button>
            ))}
            <span className="font-label-caps text-label-caps text-outline ml-auto text-[10px]">{count} URL(s)</span>
          </div>
          {error && <p className="font-label-caps text-label-caps text-error">{error}</p>}
          <button onClick={handle} disabled={submitting} className="h-10 bg-primary text-on-primary font-label-caps text-label-caps uppercase hover:opacity-90 disabled:opacity-40">
            {submitting ? 'Submitting…' : '→ Submit to Queue'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const [links, setLinks] = useState<LinkRecord[]>([]);
  const [stats, setStats] = useState<StatsLive | null>(null);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [filterClient, setFilterClient] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [showSubmit, setShowSubmit] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const load = useCallback(() => {
    fetchLiveLinks({ client_slug: filterClient || undefined, status: filterStatus || undefined }).then(setLinks).catch(console.error);
    fetchLiveStats(filterClient || undefined).then(setStats).catch(console.error);
  }, [filterClient, filterStatus]);

  useRealtimeSync(load);
  useEffect(() => { fetchClients().then(setClients).catch(console.error); }, []);

  const handleSuccess = (batchId: string, count: number) => {
    setShowSubmit(false);
    setBanner(`✓ Batch ${batchId.slice(0,8).toUpperCase()} queued — ${count} URL(s)`);
    setTimeout(() => setBanner(null), 6000);
    load();
  };

  const total = Number(stats?.total_today ?? 0);
  const success = Number(stats?.success_today ?? 0);
  const failed = Number(stats?.failed_today ?? 0);
  const pending = Number(stats?.pending_now ?? 0);
  const rate = total > 0 ? Math.round((success / total) * 100) : 0;

  return (
    <div className="bg-surface flex-1 flex flex-col min-h-0 font-body-md text-body-md text-on-surface">

      {banner && <div className="bg-surface-container border-b border-outline-variant px-margin-md py-2 font-label-caps text-label-caps text-primary uppercase">{banner}</div>}

      {/* Stats Strip */}
      <div className="h-[80px] w-full border-b border-outline-variant flex items-center px-margin-md gap-6 bg-surface-container-lowest shrink-0 flex-wrap">
        {[['Today Total', total, 'URLs'], ['Indexed', success, `/ ${total}`], ['Failed', failed, ''], ['Pending', pending, '']].map(([label, val, sub]) => (
          <div key={label as string} className="flex flex-col">
            <span className="font-label-caps text-label-caps text-on-surface-variant uppercase tracking-widest">{label}</span>
            <div className="flex items-baseline gap-1">
              <span className={`font-display-lg text-display-lg ${label === 'Failed' && Number(val) > 0 ? 'text-error' : 'text-on-surface'}`}>{Number(val).toLocaleString()}</span>
              {sub && <span className="font-data-mono-md text-data-mono-md text-outline">{sub}</span>}
            </div>
          </div>
        ))}
        <div className="h-8 w-[1px] bg-outline-variant mx-2" />
        <div className="flex flex-col flex-1 min-w-[120px]">
          <div className="flex justify-between mb-1">
            <span className="font-label-caps text-label-caps text-on-surface-variant uppercase">Success Rate</span>
            <span className="font-label-caps text-label-caps text-primary">{rate}%</span>
          </div>
          <div className="h-1 w-full bg-surface-container-high relative overflow-hidden">
            <div className="absolute top-0 left-0 h-full bg-primary-fixed transition-all" style={{ width: `${rate}%` }} />
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="flex items-center gap-margin-sm px-margin-md py-2 border-b border-outline-variant bg-surface-container flex-wrap">
        <span className="font-label-caps text-label-caps text-on-surface-variant uppercase">Filter:</span>
        <select value={filterClient} onChange={e => setFilterClient(e.target.value)} className="h-7 bg-surface-container-lowest border border-outline-variant text-on-surface font-label-caps text-label-caps px-2 focus:outline-none focus:border-primary text-[10px] uppercase">
          <option value="">All Clients</option>
          {clients.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </select>
        {(['', 'success', 'failed', 'pending'] as const).map(s => (
          <button key={s} onClick={() => setFilterStatus(s)} className={`font-label-caps text-label-caps uppercase px-3 h-7 border transition-colors ${filterStatus === s ? 'border-primary text-primary' : 'border-outline-variant text-on-surface-variant hover:border-outline'}`}>
            {s || 'All'}
          </button>
        ))}
        <span className="font-label-caps text-label-caps text-outline text-[10px] ml-auto mr-4">{links.length} jobs shown</span>
        <button onClick={() => setShowSubmit(true)} className="font-label-caps text-label-caps uppercase px-4 h-7 bg-primary text-on-primary hover:opacity-90 transition-opacity">
          + Submit URLs
        </button>
      </div>

      {/* Table */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden p-margin-md">
        <div className="grid grid-cols-12 gap-gutter border-b border-outline-variant pb-2 mb-2 items-center px-4 shrink-0">
          <div className="col-span-1 font-label-caps text-label-caps text-on-surface-variant uppercase">JOB</div>
          <div className="col-span-2 font-label-caps text-label-caps text-on-surface-variant uppercase">Client</div>
          <div className="col-span-3 font-label-caps text-label-caps text-on-surface-variant uppercase">Domain</div>
          <div className="col-span-3 font-label-caps text-label-caps text-on-surface-variant uppercase">Pipeline</div>
          <div className="col-span-2 font-label-caps text-label-caps text-on-surface-variant uppercase">Status</div>
          <div className="col-span-1 font-label-caps text-label-caps text-on-surface-variant uppercase text-right">Age</div>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar">
          {links.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 gap-4">
              <span className="font-display-lg text-display-lg text-on-surface-variant opacity-20">NO JOBS</span>
              <p className="font-body-md text-body-md text-on-surface-variant text-center">
                No URLs submitted yet.{' '}
                <button onClick={() => setShowSubmit(true)} className="text-primary underline">Submit URLs</button> to start.
              </p>
            </div>
          ) : links.map(link => {
            const clientObj = clients.find(c => c.slug === link.client_slug);
            return (
              <div key={link.id} className="flex flex-col mb-unit">
                <div className={`grid grid-cols-12 gap-gutter border hover:bg-surface-container-highest transition-colors items-center px-4 py-2 relative group ${link.status === 'failed' ? 'border-y border-r border-outline-variant border-l-2 border-l-error bg-[#1b1415]' : 'border-outline-variant bg-surface'}`}>
                <div className={`col-span-1 font-data-mono-md text-data-mono-md text-[10px] ${link.status === 'failed' ? 'text-error' : 'text-primary-fixed-dim'}`}>{shortId(link.id)}</div>
                <div className="col-span-2">
                  {clientObj ? (
                    <Link href={`/clients/${clientObj.slug}`} className="inline-flex items-center gap-1 hover:opacity-80 transition-opacity">
                      <div className="w-1.5 h-1.5" style={{ backgroundColor: clientObj.color }} />
                      <span className="font-label-caps text-label-caps text-[9px] uppercase text-on-surface-variant">{clientObj.name}</span>
                    </Link>
                  ) : <span className="font-label-caps text-label-caps text-[9px] uppercase text-outline">{link.client_slug || '—'}</span>}
                </div>
                <div className={`col-span-3 font-body-md text-body-md truncate pr-2 ${link.status === 'failed' ? 'text-on-error-container' : 'text-on-surface'}`}>{link.domain}</div>
                <div className="col-span-3 pr-2"><PipelineBar status={link.status} /></div>
                <div className="col-span-2"><StatusBadge status={link.status} httpStatus={link.http_status} /></div>
                <div className={`col-span-1 font-data-mono-md text-data-mono-md text-right ${link.status === 'failed' ? 'text-error' : 'text-outline'}`}>{timeAgo(link.created_at)}</div>
                <div className="absolute left-4 -bottom-6 z-10 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                  <span className="font-data-mono-md text-[10px] text-on-surface-variant bg-surface-container border border-outline-variant px-2 py-0.5 truncate max-w-xs block">{link.url}</span>
                </div>
              </div>
              {link.status === 'failed' && link.error_message && (
                <div className="px-4 py-2 bg-[#1b1415] border-x border-b border-outline-variant flex flex-col gap-1 -mt-[1px]">
                  <span className="font-label-caps text-[10px] uppercase text-error font-bold">Error: {link.error_message}</span>
                  {link.error_solution && <span className="font-body-md text-[11px] text-error-container opacity-90">💡 AI Suggestion: {link.error_solution}</span>}
                </div>
              )}
              </div>
            );
          })}
        </div>
      </div>

      {showSubmit && <SubmitModal onClose={() => setShowSubmit(false)} onSuccess={handleSuccess} clients={[{ id:'', name:'Global', slug:'global', color:'#8f9194', notes:null, created_at:'', total:'0', success:'0', failed:'0', pending:'0', last_active:null }, ...clients.filter(c=>c.slug!=='global')]} />}
    </div>
  );
}
