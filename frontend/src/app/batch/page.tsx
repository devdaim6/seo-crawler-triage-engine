'use client';
import { useState, useEffect, useCallback } from 'react';
import { useRealtimeSync } from '@/hooks/useRealtimeSync';
import Link from 'next/link';
import { fetchBatches, fetchBatchLinks, BatchRecord, LinkRecord } from '@/lib/api';

function timeAgo(dateStr: string): string {
  const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function BatchRow({ batch }: { batch: BatchRecord }) {
  const [expanded, setExpanded] = useState(false);
  const [links, setLinks] = useState<LinkRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const total = Number(batch.total);
  const success = Number(batch.success);
  const failed = Number(batch.failed);
  const pending = Number(batch.pending);
  const pct = total > 0 ? Math.round((success / total) * 100) : 0;

  const handleExpand = async () => {
    if (!expanded && links.length === 0) {
      setLoading(true);
      try {
        const data = await fetchBatchLinks(batch.batch_id);
        setLinks(data);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    setExpanded(v => !v);
  };

  return (
    <div className="border border-outline-variant mb-unit">
      {/* Batch Header Row */}
      <button
        onClick={handleExpand}
        className="w-full grid grid-cols-12 gap-gutter items-center px-4 py-3 hover:bg-surface-container-highest transition-colors text-left"
      >
        <div className="col-span-3 font-data-mono-md text-data-mono-md text-primary-fixed-dim truncate">
          {batch.batch_id.slice(0, 16).toUpperCase()}…
        </div>
        <div className="col-span-2 font-data-mono-md text-data-mono-md text-on-surface">
          {total} <span className="text-outline">URLs</span>
        </div>
        <div className="col-span-3 flex items-center gap-2">
          <span className="font-label-caps text-label-caps text-[10px] text-primary">{success} ok</span>
          {failed > 0 && <span className="font-label-caps text-label-caps text-[10px] text-error">{failed} err</span>}
          {pending > 0 && <span className="font-label-caps text-label-caps text-[10px] text-on-surface-variant">{pending} pending</span>}
        </div>
        <div className="col-span-3 flex items-center gap-2">
          <div className="flex-1 h-1 bg-surface-container-high relative overflow-hidden">
            <div className="absolute top-0 left-0 h-full bg-primary-fixed" style={{ width: `${pct}%` }} />
          </div>
          <span className="font-label-caps text-label-caps text-[10px] text-outline w-8 text-right">{pct}%</span>
        </div>
        <div className="col-span-1 font-data-mono-md text-data-mono-md text-outline text-right text-[11px]">
          {timeAgo(batch.started_at)}
        </div>
      </button>

      {/* Expanded Links */}
      {expanded && (
        <div className="border-t border-outline-variant bg-surface-container-lowest">
          {loading ? (
            <div className="px-4 py-4 font-label-caps text-label-caps text-on-surface-variant uppercase animate-pulse">
              Loading…
            </div>
          ) : links.length === 0 ? (
            <div className="px-4 py-4 font-label-caps text-label-caps text-on-surface-variant uppercase">No records</div>
          ) : (
            links.map(link => (
              <div key={link.id} className="grid grid-cols-12 gap-gutter items-center px-4 py-2 border-b border-outline-variant last:border-b-0 hover:bg-surface-container transition-colors">
                <div className="col-span-1 font-data-mono-md text-data-mono-md text-on-surface-variant text-[10px]">
                  {link.id.slice(0, 6).toUpperCase()}
                </div>
                <div className="col-span-5 font-data-mono-md text-data-mono-md text-on-surface text-[11px] truncate">
                  <a href={link.url} target="_blank" rel="noopener noreferrer" className="hover:text-primary transition-colors">
                    {link.url}
                  </a>
                </div>
                <div className="col-span-3 font-body-md text-body-md text-on-surface-variant text-[11px] truncate">
                  {link.title || link.domain}
                </div>
                <div className="col-span-2">
                  {link.status === 'success' ? (
                    <span className="font-label-caps text-[9px] text-primary uppercase">✓ Indexed</span>
                  ) : link.status === 'failed' ? (
                    <span className="font-label-caps text-[9px] text-error uppercase">✗ {link.http_status || 'ERR'}</span>
                  ) : (
                    <span className="font-label-caps text-[9px] text-on-surface-variant uppercase">● Pending</span>
                  )}
                </div>
                <div className="col-span-1 font-data-mono-md text-data-mono-md text-outline text-right text-[10px]">
                  {timeAgo(link.created_at)}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export default function BatchPage() {
  const [batches, setBatches] = useState<BatchRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    fetchBatches()
      .then(setBatches)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  useRealtimeSync(load);

  return (
    <div className="bg-surface flex-1 flex flex-col min-h-0 font-body-md text-body-md text-on-surface">

      {/* Header */}
      <div className="px-margin-md py-margin-sm border-b border-outline-variant bg-surface-container-lowest">
        <h1 className="font-display-lg text-display-lg text-on-surface">Batch History</h1>
        <p className="font-body-md text-body-md text-on-surface-variant mt-1">
          Click a batch to expand and inspect individual links. Auto-refreshes every 10s.
        </p>
      </div>

      {/* Table Header */}
      <div className="grid grid-cols-12 gap-gutter px-margin-md py-2 border-b border-outline-variant bg-surface-container">
        <div className="col-span-3 font-label-caps text-label-caps text-on-surface-variant uppercase">Batch ID</div>
        <div className="col-span-2 font-label-caps text-label-caps text-on-surface-variant uppercase">Volume</div>
        <div className="col-span-3 font-label-caps text-label-caps text-on-surface-variant uppercase">Results</div>
        <div className="col-span-3 font-label-caps text-label-caps text-on-surface-variant uppercase">Progress</div>
        <div className="col-span-1 font-label-caps text-label-caps text-on-surface-variant uppercase text-right">Age</div>
      </div>

      {/* Batch List */}
      <div className="flex-1 overflow-y-auto px-margin-md py-margin-sm custom-scrollbar">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <span className="font-label-caps text-label-caps text-on-surface-variant uppercase animate-pulse">Loading batches…</span>
          </div>
        ) : batches.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 gap-4">
            <span className="font-display-lg text-display-lg text-on-surface-variant opacity-20">NO BATCHES</span>
            <p className="font-body-md text-body-md text-on-surface-variant text-center">
              No URL batches submitted yet.{' '}
              <Link href="/" className="text-primary underline">Go to Live Ops</Link> to submit your first batch.
            </p>
          </div>
        ) : (
          batches.map(batch => <BatchRow key={batch.batch_id} batch={batch} />)
        )}
      </div>
    </div>
  );
}
