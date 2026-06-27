'use client';
import { useState, useEffect, useCallback } from 'react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

type Mode = 'all_success' | 'above_threshold';

interface IndexingStatus {
  configured: boolean;
  eligible: string;
  submitted: string;
  errored: string;
  last_submitted_at: string | null;
}

interface SubmitResult {
  total_eligible: number;
  submitted: number;
  failed: number;
  errors: { url: string; error: string }[];
}

export default function IndexingPage() {
  const [status, setStatus] = useState<IndexingStatus | null>(null);
  const [mode, setMode] = useState<Mode>('above_threshold');
  const [threshold, setThreshold] = useState(70);
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch(`${API}/api/indexing/status`);
      const data = await res.json();
      setStatus(data);
    } catch {}
  }, []);

  const runPreview = useCallback(async () => {
    setPreviewing(true);
    setPreviewCount(null);
    setError(null);
    try {
      const res = await fetch(`${API}/api/indexing/preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, eeat_threshold: threshold }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setPreviewCount(data.total_eligible);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setPreviewing(false);
    }
  }, [mode, threshold]);

  const handleSubmit = async () => {
    if (!confirmed) { setConfirmed(true); return; }
    setSubmitting(true);
    setResult(null);
    setError(null);
    setConfirmed(false);
    try {
      const res = await fetch(`${API}/api/indexing/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, eeat_threshold: threshold }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setResult(data);
      await loadStatus();
      setPreviewCount(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => { loadStatus(); }, [loadStatus]);

  // Auto-preview when settings change
  useEffect(() => {
    setPreviewCount(null);
    setConfirmed(false);
    setResult(null);
  }, [mode, threshold]);

  const DAILY_LIMIT = 200;
  const overLimit = (previewCount ?? 0) > DAILY_LIMIT;

  return (
    <div className="bg-surface flex-1 flex flex-col min-h-0 font-body-md text-body-md text-on-surface">

      {/* Header */}
      <div className="px-margin-md py-margin-sm border-b border-outline-variant bg-surface-container-lowest flex items-end justify-between">
        <div>
          <h1 className="font-display-lg text-display-lg text-on-surface">Google Indexing</h1>
          <p className="font-body-md text-body-md text-on-surface-variant mt-1">
            Submit crawled URLs directly to Google's Indexing API.
          </p>
        </div>
        <button
          onClick={loadStatus}
          className="font-label-caps text-label-caps uppercase px-4 h-8 border border-outline-variant text-on-surface-variant hover:border-outline transition-colors"
        >
          ↻ Refresh
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-margin-md custom-scrollbar flex flex-col gap-gutter">

        {/* Config Warning */}
        {status && !status.configured && (
          <div className="border border-error bg-surface p-4">
            <p className="font-label-caps text-label-caps text-error uppercase mb-2">⚠ Not Configured</p>
            <p className="font-body-md text-body-md text-on-surface-variant">
              Google Service Account not detected. Add <code className="font-data-mono-md text-data-mono-md text-primary">GOOGLE_SERVICE_ACCOUNT_JSON</code> to your <code className="font-data-mono-md text-data-mono-md text-primary">.env</code> file to enable submissions.
            </p>
            <div className="mt-3 border border-outline-variant bg-surface-container-lowest p-3">
              <p className="font-label-caps text-label-caps text-on-surface-variant uppercase mb-2">Setup Steps:</p>
              <ol className="list-decimal list-inside font-body-md text-body-md text-on-surface-variant space-y-1 text-[12px]">
                <li>Go to <span className="text-primary">console.cloud.google.com</span> → Create a project</li>
                <li>Enable the <strong className="text-on-surface">Indexing API</strong></li>
                <li>Create a <strong className="text-on-surface">Service Account</strong> → Download JSON key</li>
                <li>In <strong className="text-on-surface">Google Search Console</strong>, add the service account email as an <strong className="text-on-surface">Owner</strong></li>
                <li>Paste the entire JSON as <code className="text-primary">GOOGLE_SERVICE_ACCOUNT_JSON</code> in your .env</li>
              </ol>
            </div>
          </div>
        )}

        {/* Stats Bar */}
        {status && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-gutter">
            {[
              { label: 'Eligible (Success)', value: status.eligible, color: 'text-on-surface' },
              { label: 'Submitted', value: status.submitted, color: 'text-[#7ecfa0]' },
              { label: 'Errors', value: status.errored, color: 'text-error' },
              { label: 'Daily Limit', value: `${DAILY_LIMIT}`, color: 'text-outline' },
            ].map(s => (
              <div key={s.label} className="border border-outline-variant bg-surface p-4">
                <div className={`font-display-lg text-display-lg ${s.color}`}>{s.value ?? '0'}</div>
                <div className="font-label-caps text-label-caps text-on-surface-variant uppercase mt-1">{s.label}</div>
              </div>
            ))}
          </div>
        )}

        {/* Controls */}
        <div className="border border-outline-variant bg-surface p-4 flex flex-col gap-margin-md">
          <p className="font-label-caps text-label-caps text-on-surface-variant uppercase">Submission Mode</p>

          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-3 cursor-pointer group">
              <div
                onClick={() => setMode('all_success')}
                className={`w-4 h-4 border-2 flex items-center justify-center cursor-pointer transition-colors ${mode === 'all_success' ? 'border-primary bg-primary' : 'border-outline-variant'}`}
              >
                {mode === 'all_success' && <div className="w-1.5 h-1.5 bg-on-primary" />}
              </div>
              <div>
                <div className="font-label-caps text-label-caps uppercase text-on-surface">Submit All Successful URLs</div>
                <div className="font-body-md text-body-md text-on-surface-variant text-[11px]">Submit every URL that crawled without errors, regardless of E-E-A-T score.</div>
              </div>
            </label>

            <label className="flex items-center gap-3 cursor-pointer group">
              <div
                onClick={() => setMode('above_threshold')}
                className={`w-4 h-4 border-2 flex items-center justify-center cursor-pointer transition-colors ${mode === 'above_threshold' ? 'border-primary bg-primary' : 'border-outline-variant'}`}
              >
                {mode === 'above_threshold' && <div className="w-1.5 h-1.5 bg-on-primary" />}
              </div>
              <div>
                <div className="font-label-caps text-label-caps uppercase text-on-surface">Submit High-Quality URLs Only (Recommended)</div>
                <div className="font-body-md text-body-md text-on-surface-variant text-[11px]">Only submit URLs where the AI-scored E-E-A-T score is above the threshold below.</div>
              </div>
            </label>
          </div>

          {/* Threshold Slider */}
          {mode === 'above_threshold' && (
            <div className="mt-2">
              <div className="flex items-center justify-between mb-2">
                <span className="font-label-caps text-label-caps text-on-surface-variant uppercase">E-E-A-T Threshold</span>
                <span className="font-data-mono-md text-data-mono-md text-primary">{threshold}/100</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={threshold}
                onChange={e => setThreshold(Number(e.target.value))}
                className="w-full accent-primary h-1 cursor-pointer"
              />
              <div className="flex justify-between mt-1">
                <span className="font-label-caps text-label-caps text-outline text-[10px]">0 — Submit All</span>
                <span className="font-label-caps text-label-caps text-outline text-[10px]">100 — Strictest</span>
              </div>
            </div>
          )}

          {/* Preview + Submit */}
          <div className="flex gap-3 mt-2 flex-wrap items-center">
            <button
              onClick={runPreview}
              disabled={previewing}
              className="font-label-caps text-label-caps uppercase px-4 h-8 border border-outline-variant text-on-surface-variant hover:border-primary hover:text-primary transition-colors disabled:opacity-40"
            >
              {previewing ? 'Counting...' : '⟳ Preview Count'}
            </button>

            {previewCount !== null && (
              <span className="font-label-caps text-label-caps text-on-surface-variant">
                <span className={`font-data-mono-md text-data-mono-md ${overLimit ? 'text-error' : 'text-primary'}`}>{previewCount}</span> URL{previewCount !== 1 ? 's' : ''} will be submitted
                {overLimit && <span className="text-error ml-2">— exceeds 200/day limit. Only first 200 will be sent.</span>}
              </span>
            )}
          </div>

          {/* Confirm + Submit button */}
          {status?.configured && (
            <div className="flex gap-3 items-center flex-wrap">
              <button
                onClick={handleSubmit}
                disabled={submitting || !status.configured}
                className={`font-label-caps text-label-caps uppercase px-6 h-9 transition-colors disabled:opacity-40 ${
                  confirmed
                    ? 'bg-error text-on-error hover:opacity-90'
                    : 'bg-primary text-on-primary hover:opacity-90'
                }`}
              >
                {submitting ? 'Submitting to Google...' : confirmed ? '⚠ Confirm & Submit Now' : '↑ Submit to Google Indexing'}
              </button>
              {confirmed && (
                <button
                  onClick={() => setConfirmed(false)}
                  className="font-label-caps text-label-caps uppercase px-4 h-9 border border-outline-variant text-on-surface-variant hover:border-outline"
                >
                  Cancel
                </button>
              )}
              {confirmed && (
                <span className="font-label-caps text-label-caps text-error text-[11px]">
                  This will fire live requests to Google. Click confirm to proceed.
                </span>
              )}
            </div>
          )}
        </div>

        {/* Error */}
        {error && (
          <div className="border border-error bg-surface p-4">
            <p className="font-label-caps text-label-caps text-error uppercase">Error</p>
            <p className="font-body-md text-body-md text-on-surface-variant mt-1">{error}</p>
          </div>
        )}

        {/* Results */}
        {result && (
          <div className="border border-outline-variant bg-surface p-4 flex flex-col gap-margin-sm">
            <p className="font-label-caps text-label-caps text-on-surface-variant uppercase">Submission Complete</p>
            <div className="grid grid-cols-3 gap-gutter">
              <div className="text-center">
                <div className="font-display-lg text-display-lg text-[#7ecfa0]">{result.submitted}</div>
                <div className="font-label-caps text-label-caps text-on-surface-variant uppercase mt-1">Submitted</div>
              </div>
              <div className="text-center">
                <div className={`font-display-lg text-display-lg ${result.failed > 0 ? 'text-error' : 'text-on-surface'}`}>{result.failed}</div>
                <div className="font-label-caps text-label-caps text-on-surface-variant uppercase mt-1">Failed</div>
              </div>
              <div className="text-center">
                <div className="font-display-lg text-display-lg text-on-surface">{result.total_eligible}</div>
                <div className="font-label-caps text-label-caps text-on-surface-variant uppercase mt-1">Total</div>
              </div>
            </div>
            {result.errors.length > 0 && (
              <div className="mt-2 border border-outline-variant bg-surface-container-lowest p-3 max-h-48 overflow-y-auto custom-scrollbar">
                <p className="font-label-caps text-label-caps text-error uppercase mb-2">Failed URLs</p>
                {result.errors.map((e, i) => (
                  <div key={i} className="mb-2 pb-2 border-b border-outline-variant last:border-b-0">
                    <div className="font-data-mono-md text-data-mono-md text-on-surface text-[11px] truncate">{e.url}</div>
                    <div className="font-body-md text-body-md text-error text-[11px]">{e.error}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Last submitted */}
        {status?.last_submitted_at && (
          <p className="font-label-caps text-label-caps text-outline text-[10px]">
            Last submission: {new Date(status.last_submitted_at).toLocaleString()}
          </p>
        )}
      </div>
    </div>
  );
}
