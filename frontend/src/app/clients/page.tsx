'use client';
import { useState, useEffect, useCallback } from 'react';
import { useRealtimeSync } from '@/hooks/useRealtimeSync';
import Link from 'next/link';
import { fetchClients, createClient, ClientRecord } from '@/lib/api';

const PALETTE = ['#c5c6ca','#7ecfa0','#7ab8f5','#f5a623','#e87c7c','#b39ddb','#80cbc4','#f06292'];

function ClientCard({ client }: { client: ClientRecord }) {
  const total = Number(client.total ?? 0) || 0;
  const success = Number(client.success ?? 0) || 0;
  const failed = Number(client.failed ?? 0) || 0;
  const pending = Number(client.pending ?? 0) || 0;
  const rate = total > 0 ? Math.round((success / total) * 100) : 0;

  return (
    <Link href={`/clients/${client.slug}`} className="block border border-outline-variant bg-surface hover:bg-surface-container-highest transition-colors group">
      {/* Color bar */}
      <div className="h-1 w-full" style={{ backgroundColor: client.color }} />
      <div className="p-4">
        {/* Name + slug */}
        <div className="flex items-center gap-2 mb-3">
          <div className="w-2 h-2 rounded-none shrink-0" style={{ backgroundColor: client.color }} />
          <span className="font-headline-md text-headline-md text-on-surface group-hover:text-primary transition-colors truncate">{client.name}</span>
        </div>
        <div className="font-data-mono-md text-data-mono-md text-outline text-[11px] mb-3">/{client.slug}</div>

        {/* Stats row */}
        <div className="grid grid-cols-3 gap-2 mb-3">
          <div className="text-center">
            <div className="font-display-lg text-display-lg text-on-surface leading-none">{total}</div>
            <div className="font-label-caps text-label-caps text-on-surface-variant uppercase mt-1">Total</div>
          </div>
          <div className="text-center">
            <div className="font-display-lg text-display-lg text-on-surface leading-none">{success}</div>
            <div className="font-label-caps text-label-caps text-on-surface-variant uppercase mt-1">Indexed</div>
          </div>
          <div className="text-center">
            <div className={`font-display-lg text-display-lg leading-none ${failed > 0 ? 'text-error' : 'text-on-surface'}`}>{failed}</div>
            <div className="font-label-caps text-label-caps text-on-surface-variant uppercase mt-1">Failed</div>
          </div>
        </div>

        {/* Progress bar */}
        <div className="h-1 w-full bg-surface-container-high relative overflow-hidden mb-1">
          <div className="absolute top-0 left-0 h-full transition-all" style={{ width: `${rate}%`, backgroundColor: client.color }} />
        </div>
        <div className="flex justify-between">
          <span className="font-label-caps text-label-caps text-on-surface-variant text-[10px]">
            {pending > 0 ? `${pending} pending` : 'Queue clear'}
          </span>
          <span className="font-label-caps text-label-caps text-[10px]" style={{ color: client.color }}>{rate}%</span>
        </div>
      </div>
    </Link>
  );
}

function NewClientModal({ onClose, onCreate }: { onClose: () => void; onCreate: (c: ClientRecord) => void }) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [color, setColor] = useState(PALETTE[1]);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleName = (v: string) => {
    setName(v);
    setSlug(v.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, ''));
  };

  const handleCreate = async () => {
    if (!name || !slug) { setError('Name and slug are required'); return; }
    setLoading(true); setError(null);
    try {
      const c = await createClient({ name, slug, color, notes });
      onCreate(c);
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-surface-container-lowest opacity-80" />
      <div className="relative w-full max-w-lg bg-surface border border-outline-variant" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-margin-md h-12 border-b border-outline-variant">
          <span className="font-label-caps text-label-caps uppercase">New Client Workspace</span>
          <button onClick={onClose} className="font-label-caps text-label-caps text-on-surface-variant hover:text-on-surface">✕</button>
        </div>
        <div className="p-margin-md flex flex-col gap-margin-sm">
          <div>
            <label className="font-label-caps text-label-caps text-on-surface-variant uppercase block mb-1">Client Name</label>
            <input value={name} onChange={e => handleName(e.target.value)} placeholder="e.g. NeuralNodes" className="w-full bg-surface-container-lowest border border-outline-variant text-on-surface font-body-md text-body-md px-3 h-9 focus:outline-none focus:border-primary" />
          </div>
          <div>
            <label className="font-label-caps text-label-caps text-on-surface-variant uppercase block mb-1">Slug (URL-friendly ID)</label>
            <div className="flex items-center gap-2">
              <span className="font-data-mono-md text-data-mono-md text-outline">/clients/</span>
              <input value={slug} onChange={e => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} className="flex-1 bg-surface-container-lowest border border-outline-variant text-on-surface font-data-mono-md text-data-mono-md px-3 h-9 focus:outline-none focus:border-primary" />
            </div>
          </div>
          <div>
            <label className="font-label-caps text-label-caps text-on-surface-variant uppercase block mb-2">Color Badge</label>
            <div className="flex gap-2 flex-wrap">
              {PALETTE.map(c => (
                <button key={c} onClick={() => setColor(c)} className={`w-7 h-7 border-2 transition-all ${color === c ? 'border-primary scale-110' : 'border-transparent'}`} style={{ backgroundColor: c }} />
              ))}
            </div>
          </div>
          <div>
            <label className="font-label-caps text-label-caps text-on-surface-variant uppercase block mb-1">Notes (optional)</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} className="w-full bg-surface-container-lowest border border-outline-variant text-on-surface font-body-md text-body-md px-3 py-2 focus:outline-none focus:border-primary resize-none" />
          </div>
          {error && <p className="font-label-caps text-label-caps text-error">{error}</p>}
          <div className="flex gap-2">
            <button onClick={handleCreate} disabled={loading} className="flex-1 h-9 bg-primary text-on-primary font-label-caps text-label-caps uppercase hover:opacity-90 disabled:opacity-40">
              {loading ? 'Creating…' : '+ Create Client'}
            </button>
            <button onClick={onClose} className="h-9 px-4 border border-outline-variant font-label-caps text-label-caps text-on-surface-variant uppercase hover:border-outline">Cancel</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ClientsPage() {
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);

  const load = useCallback(() => {
    fetchClients().then(setClients).catch(console.error).finally(() => setLoading(false));
  }, []);

  useRealtimeSync(load);

  return (
    <div className="bg-surface flex-1 flex flex-col min-h-0 font-body-md text-body-md text-on-surface">
      {/* Header */}
      <div className="px-margin-md py-margin-sm border-b border-outline-variant bg-surface-container-lowest flex items-end justify-between">
        <div>
          <h1 className="font-display-lg text-display-lg text-on-surface">Client Workspaces</h1>
          <p className="font-body-md text-body-md text-on-surface-variant mt-1">{clients.length} client{clients.length !== 1 ? 's' : ''} — each with an isolated URL folder, analytics, and retry management.</p>
        </div>
        <button onClick={() => setShowNew(true)} className="font-label-caps text-label-caps uppercase px-4 h-8 bg-primary text-on-primary hover:opacity-90 transition-opacity">
          + New Client
        </button>
      </div>

      {/* Grid */}
      <div className="flex-1 p-margin-md">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <span className="font-label-caps text-label-caps text-on-surface-variant uppercase animate-pulse">Loading clients…</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-gutter">
            {clients.map(c => <ClientCard key={c.id} client={c} />)}
            {/* Add new card */}
            <button onClick={() => setShowNew(true)} className="border border-dashed border-outline-variant hover:border-outline bg-surface hover:bg-surface-container transition-colors flex flex-col items-center justify-center p-8 gap-2 min-h-[180px]">
              <span className="font-display-lg text-display-lg text-on-surface-variant opacity-30">+</span>
              <span className="font-label-caps text-label-caps text-on-surface-variant uppercase">New Client</span>
            </button>
          </div>
        )}
      </div>

      {showNew && <NewClientModal onClose={() => setShowNew(false)} onCreate={c => { setClients(prev => [c, ...prev]); setShowNew(false); }} />}
    </div>
  );
}
