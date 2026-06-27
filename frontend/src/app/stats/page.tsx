'use client';
import { useState, useEffect, useCallback } from 'react';
import { useRealtimeSync } from '@/hooks/useRealtimeSync';
import Link from 'next/link';
import { fetchLiveStats, fetchBatches, StatsLive, BatchRecord } from '@/lib/api';

function StatCard({ label, value, sub, accent }: { label: string; value: string | number; sub?: string; accent?: boolean }) {
  return (
    <div className="border border-outline-variant bg-surface p-4 flex flex-col gap-1">
      <span className="font-label-caps text-label-caps text-on-surface-variant uppercase">{label}</span>
      <div className="flex items-baseline gap-2">
        <span className={`font-display-lg text-display-lg ${accent ? 'text-primary' : 'text-on-surface'}`}>{value}</span>
        {sub && <span className="font-data-mono-md text-data-mono-md text-outline">{sub}</span>}
      </div>
    </div>
  );
}

function CssBar({ label, value, max, color = 'bg-primary-fixed' }: { label: string; value: number; max: number; color?: string }) {
  const pct = max > 0 ? Math.min(Math.round((value / max) * 100), 100) : 0;
  return (
    <div className="flex items-center gap-margin-sm py-2 border-b border-outline-variant last:border-b-0">
      <span className="font-label-caps text-label-caps text-on-surface-variant uppercase w-28 shrink-0">{label}</span>
      <div className="flex-1 h-2 bg-surface-container-high relative">
        <div className={`absolute top-0 left-0 h-full ${color} transition-all`} style={{ width: `${pct}%` }} />
      </div>
      <span className="font-data-mono-md text-data-mono-md text-on-surface w-16 text-right">{value.toLocaleString()}</span>
      <span className="font-label-caps text-label-caps text-outline w-10 text-right">{pct}%</span>
    </div>
  );
}

export default function StatsPage() {
  const [stats, setStats] = useState<StatsLive | null>(null);
  const [batches, setBatches] = useState<BatchRecord[]>([]);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());

  const load = useCallback(() => {
    fetchLiveStats().then(setStats).catch(console.error);
    fetchBatches().then(setBatches).catch(console.error);
    setLastRefresh(new Date());
  }, []);

  useRealtimeSync(load);

  const total = Number(stats?.total_all_time ?? 0);
  const todayTotal = Number(stats?.total_today ?? 0);
  const success = Number(stats?.success_today ?? 0);
  const failed = Number(stats?.failed_today ?? 0);
  const pending = Number(stats?.pending_now ?? 0);
  const successRate = todayTotal > 0 ? Math.round((success / todayTotal) * 100) : 0;

  return (
    <div className="bg-surface flex-1 flex flex-col min-h-0 font-body-md text-body-md text-on-surface">

      {/* Page Header */}
      <div className="px-margin-md py-margin-sm border-b border-outline-variant bg-surface-container-lowest flex items-center justify-between">
        <div>
          <h1 className="font-display-lg text-display-lg text-on-surface">System Stats</h1>
          <p className="font-body-md text-body-md text-on-surface-variant mt-1">Auto-refreshes every 10s.</p>
        </div>
        <div className="font-data-mono-md text-data-mono-md text-outline text-right">
          <div>Last update</div>
          <div>{lastRefresh.toLocaleTimeString()}</div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-margin-md py-margin-sm custom-scrollbar">

        {/* Stat Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-gutter mb-margin-md">
          <StatCard label="All-Time Indexed" value={total.toLocaleString()} accent />
          <StatCard label="Today Total" value={todayTotal.toLocaleString()} sub="URLs" />
          <StatCard label="Today Success" value={success.toLocaleString()} sub={`${successRate}%`} />
          <StatCard label="Pending Queue" value={pending.toLocaleString()} />
        </div>

        {/* Pipeline Breakdown */}
        <div className="border border-outline-variant bg-surface p-4 mb-margin-md">
          <h2 className="font-label-caps text-label-caps text-on-surface-variant uppercase mb-3">Today&apos;s Pipeline Breakdown</h2>
          <CssBar label="Submitted" value={todayTotal} max={todayTotal} color="bg-primary" />
          <CssBar label="Indexed" value={success} max={todayTotal} color="bg-primary-fixed" />
          <CssBar label="Failed" value={failed} max={todayTotal} color="bg-error" />
          <CssBar label="Pending" value={pending} max={todayTotal} color="bg-secondary" />
        </div>

        {/* Target Progress */}
        <div className="border border-outline-variant bg-surface p-4 mb-margin-md">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-label-caps text-label-caps text-on-surface-variant uppercase">Daily Target: 20,000 URLs</h2>
            <span className="font-data-mono-md text-data-mono-md text-primary">
              {todayTotal.toLocaleString()} / 20,000
            </span>
          </div>
          <div className="h-3 w-full bg-surface-container-high relative overflow-hidden">
            <div
              className="absolute top-0 left-0 h-full bg-primary-fixed transition-all"
              style={{ width: `${Math.min((todayTotal / 20000) * 100, 100)}%` }}
            />
          </div>
          <div className="flex justify-between mt-1">
            <span className="font-label-caps text-label-caps text-outline text-[10px]">0</span>
            <span className="font-label-caps text-label-caps text-outline text-[10px]">5k</span>
            <span className="font-label-caps text-label-caps text-outline text-[10px]">10k</span>
            <span className="font-label-caps text-label-caps text-outline text-[10px]">15k</span>
            <span className="font-label-caps text-label-caps text-outline text-[10px]">20k</span>
          </div>
        </div>

        {/* Recent Batches Table */}
        <div className="border border-outline-variant bg-surface p-4">
          <h2 className="font-label-caps text-label-caps text-on-surface-variant uppercase mb-3">Recent Batches</h2>
          {batches.length === 0 ? (
            <p className="font-body-md text-body-md text-on-surface-variant">No batches yet.</p>
          ) : (
            <div>
              <div className="grid grid-cols-12 gap-gutter pb-2 mb-2 border-b border-outline-variant">
                <div className="col-span-4 font-label-caps text-label-caps text-on-surface-variant uppercase">Batch ID</div>
                <div className="col-span-2 font-label-caps text-label-caps text-on-surface-variant uppercase">Total</div>
                <div className="col-span-2 font-label-caps text-label-caps text-on-surface-variant uppercase text-primary">OK</div>
                <div className="col-span-2 font-label-caps text-label-caps text-on-surface-variant uppercase text-error">Err</div>
                <div className="col-span-2 font-label-caps text-label-caps text-on-surface-variant uppercase text-right">Rate</div>
              </div>
              {batches.map(batch => {
                const t = Number(batch.total);
                const s = Number(batch.success);
                const rate = t > 0 ? Math.round((s / t) * 100) : 0;
                return (
                  <div key={batch.batch_id} className="grid grid-cols-12 gap-gutter py-2 border-b border-outline-variant last:border-b-0 hover:bg-surface-container-highest transition-colors">
                    <div className="col-span-4 font-data-mono-md text-data-mono-md text-on-surface text-[11px] truncate">
                      <Link href="/batch" className="hover:text-primary transition-colors">
                        {batch.batch_id.slice(0, 18).toUpperCase()}…
                      </Link>
                    </div>
                    <div className="col-span-2 font-data-mono-md text-data-mono-md text-on-surface">{t}</div>
                    <div className="col-span-2 font-data-mono-md text-data-mono-md text-primary">{s}</div>
                    <div className="col-span-2 font-data-mono-md text-data-mono-md text-error">{batch.failed}</div>
                    <div className="col-span-2 font-data-mono-md text-data-mono-md text-outline text-right">{rate}%</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
