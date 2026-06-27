'use client';
import { useState, useRef } from 'react';
import Link from 'next/link';
import { searchSemantic, searchText, SearchResult } from '@/lib/api';

function QualityBar({ score }: { score: number | null }) {
  const pct = score != null ? Math.round(Math.min(Math.max(score * 100, 0), 100)) : 0;
  return (
    <div className="flex items-center gap-2">
      <div className="h-1 flex-1 bg-surface-container-high relative">
        <div
          className="absolute top-0 left-0 h-full bg-primary-fixed transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="font-data-mono-md text-data-mono-md text-outline w-8 text-right">{pct}</span>
    </div>
  );
}

function ResultCard({ result, showSimilarity }: { result: SearchResult; showSimilarity: boolean }) {
  return (
    <div className="border border-outline-variant bg-surface hover:bg-surface-container-highest transition-colors p-4 mb-unit">
      <div className="flex items-start justify-between gap-4 mb-2">
        <div className="flex-1 min-w-0">
          <a
            href={result.url}
            target="_blank"
            rel="noopener noreferrer"
            className="font-body-md text-body-md text-primary hover:underline block truncate"
          >
            {result.title || result.url}
          </a>
          <span className="font-data-mono-md text-data-mono-md text-outline text-[12px]">{result.domain}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {result.category && (
            <span className="font-label-caps text-label-caps uppercase px-2 py-0.5 border border-outline-variant text-on-surface-variant">
              {result.category}
            </span>
          )}
          {showSimilarity && result.similarity != null && (
            <span className="font-label-caps text-label-caps uppercase px-2 py-0.5 border border-primary text-primary">
              {(result.similarity * 100).toFixed(0)}% match
            </span>
          )}
        </div>
      </div>
      {result.summary && (
        <p className="font-body-md text-body-md text-on-surface-variant mb-2 line-clamp-2">{result.summary}</p>
      )}
      <div className="flex items-center gap-4">
        <span className="font-label-caps text-label-caps text-on-surface-variant uppercase">Quality</span>
        <div className="flex-1 max-w-[160px]">
          <QualityBar score={result.quality_score} />
        </div>
      </div>
    </div>
  );
}

export default function SearchPage() {
  const [mode, setMode] = useState<'SEMANTIC' | 'KEYWORD'>('SEMANTIC');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSearch = async () => {
    if (!query.trim()) return;
    setLoading(true);
    setError(null);
    setSearched(true);
    try {
      if (mode === 'SEMANTIC') {
        const data = await searchSemantic(query);
        setResults(data.results);
      } else {
        const data = await searchText(query);
        setResults(data);
      }
    } catch (e) {
      setError(String(e));
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSearch();
  };

  return (
    <div className="bg-surface flex-1 flex flex-col min-h-0 font-body-md text-body-md text-on-surface">

      {/* Page Header + Search Bar */}
      <div className="px-margin-md py-margin-sm border-b border-outline-variant bg-surface-container-lowest">
        <h1 className="font-display-lg text-display-lg text-on-surface mb-3">Data Inspector</h1>
        {/* Mode Toggle */}
        <div className="flex items-center gap-margin-sm mb-3">
          <span className="font-label-caps text-label-caps text-on-surface-variant uppercase">Mode:</span>
          {(['SEMANTIC', 'KEYWORD'] as const).map((m) => (
            <button
              key={m}
              onClick={() => { setMode(m); setResults([]); setSearched(false); }}
              className={`font-label-caps text-label-caps uppercase px-4 py-1.5 border transition-colors ${
                mode === m
                  ? 'border-primary text-primary bg-surface-container'
                  : 'border-outline-variant text-on-surface-variant hover:border-outline'
              }`}
            >
              {m}
            </button>
          ))}
          {mode === 'SEMANTIC' && (
            <span className="font-label-caps text-label-caps text-on-surface-variant ml-2">
              — uses vector similarity search
            </span>
          )}
          {mode === 'KEYWORD' && (
            <span className="font-label-caps text-label-caps text-on-surface-variant ml-2">
              — searches title, content, domain
            </span>
          )}
        </div>
        {/* Search Input */}
        <div className="flex items-center gap-margin-sm">
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKey}
            placeholder={
              mode === 'SEMANTIC'
                ? 'Describe what you are looking for…'
                : 'Search by keyword, domain, or title…'
            }
            className="flex-1 bg-surface-container-lowest border border-outline-variant text-data-mono-md font-data-mono-md text-on-surface px-4 py-2 focus:outline-none focus:border-primary h-10"
          />
          <button
            onClick={handleSearch}
            disabled={loading}
            className="font-label-caps text-label-caps uppercase px-6 h-10 bg-primary text-on-primary hover:opacity-90 disabled:opacity-40 transition-opacity"
          >
            {loading ? 'Searching…' : 'Search'}
          </button>
        </div>
      </div>

      {/* Results */}
      <main className="flex-1 px-margin-md py-margin-sm bg-surface-container-lowest overflow-auto">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <span className="font-label-caps text-label-caps text-on-surface-variant uppercase animate-pulse">
              Searching…
            </span>
          </div>
        ) : error ? (
          <div className="flex items-center justify-center h-64">
            <span className="font-label-caps text-label-caps text-error uppercase">{error}</span>
          </div>
        ) : results.length > 0 ? (
          <>
            <div className="font-label-caps text-label-caps text-on-surface-variant uppercase mb-3">
              {results.length} result{results.length !== 1 ? 's' : ''} — {mode} search
            </div>
            {results.map((r) => (
              <ResultCard key={r.id} result={r} showSimilarity={mode === 'SEMANTIC'} />
            ))}
          </>
        ) : searched ? (
          <div className="flex flex-col items-center justify-center h-64 gap-4">
            <span className="font-display-lg text-display-lg text-on-surface-variant opacity-30">NO RESULTS</span>
            <p className="font-body-md text-body-md text-on-surface-variant text-center">
              No indexed content matched your query. Try a different search term or mode.
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-64 gap-4">
            <span className="font-display-lg text-display-lg text-on-surface-variant opacity-30">SEARCH</span>
            <p className="font-body-md text-body-md text-on-surface-variant text-center max-w-md">
              Enter a search query above. Use{' '}
              <strong className="text-primary">SEMANTIC</strong> for AI-powered similarity search, or{' '}
              <strong className="text-primary">KEYWORD</strong> for exact text matching.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
