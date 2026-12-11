'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, CircleNotch, MagnifyingGlass, X } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';

interface SearchResult {
  type: string;
  id: string;
  title: string;
  content: string;
  score: number;
}

function useDebounce<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

function GlobalSearch() {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const debouncedQuery = useDebounce(query, 300);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!debouncedQuery.trim()) {
      setResults([]);
      return;
    }
    setLoading(true);
    fetch(`/api/brain/search?q=${encodeURIComponent(debouncedQuery)}&limit=6`)
      .then((r) => r.json())
      .then((data) => {
        setResults(Array.isArray(data) ? data : []);
      })
      .catch(() => setResults([]))
      .finally(() => setLoading(false));
  }, [debouncedQuery]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const typeHref = (r: SearchResult) => {
    if (r.type === 'memory') return `/brain?highlight=${r.id}`;
    if (r.type === 'document') return `/documents?highlight=${r.id}`;
    if (r.type === 'conversation') return `/conversations/${r.id}`;
    return '/overview';
  };

  const typeBadgeClass: Record<string, string> = {
    memory: 'bg-[var(--brain-category-semantic)]/15 text-[var(--brain-category-semantic)]',
    document: 'bg-[var(--brain-category-procedural)]/15 text-[var(--brain-category-procedural)]',
    conversation:
      'bg-[var(--brain-category-preference)]/15 text-[var(--brain-category-preference)]',
  };

  return (
    <div ref={ref} className="relative w-full max-w-sm">
      <div
        className={cn(
          'flex items-center gap-2 rounded-md border px-3 py-1.5 transition-colors',
          'border-[var(--brain-border)] bg-[var(--brain-surface)]',
          open && 'ring-1 ring-[var(--brain-accent)]'
        )}
      >
        <MagnifyingGlass size={14} className="shrink-0 text-[var(--color-muted-foreground)]" />
        <input
          type="text"
          placeholder="Cerca nel Brain…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          className="flex-1 bg-transparent text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus:outline-none"
        />
        {loading && (
          <CircleNotch
            size={14}
            className="shrink-0 animate-spin text-[var(--color-muted-foreground)]"
          />
        )}
        {query && !loading && (
          <button
            onClick={() => {
              setQuery('');
              setResults([]);
            }}
            className="shrink-0 text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] focus-visible:outline-2"
          >
            <X size={12} />
          </button>
        )}
      </div>

      {open && results.length > 0 && (
        <div
          className="absolute top-full left-0 z-50 mt-1.5 w-full overflow-hidden rounded-lg border border-[var(--brain-border)] shadow-xl"
          style={{ background: 'var(--color-popover)' }}
        >
          {results.map((r) => (
            <Link
              key={`${r.type}-${r.id}`}
              href={typeHref(r)}
              onClick={() => {
                setOpen(false);
                setQuery('');
              }}
              className="flex flex-col gap-0.5 px-3 py-2.5 text-sm hover:bg-[var(--brain-surface-hover)] focus-visible:outline-2"
            >
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'rounded px-1.5 py-0.5 text-[10px] font-medium',
                    typeBadgeClass[r.type] || 'bg-muted/15 text-muted-foreground'
                  )}
                >
                  {r.type}
                </span>
                <span className="truncate font-medium text-[var(--color-foreground)]">
                  {r.title}
                </span>
              </div>
              <p className="line-clamp-1 text-[var(--color-muted-foreground)]">{r.content}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function StatusDot({ ready }: { ready: boolean }) {
  return (
    <div className="flex items-center gap-1.5">
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full',
          ready ? 'bg-[var(--brain-success)]' : 'animate-pulse bg-[var(--brain-warning)]'
        )}
      />
      <span className="text-xs text-[var(--color-muted-foreground)]">
        {ready ? 'Online' : 'Avvio…'}
      </span>
    </div>
  );
}

export function Topbar() {
  const [jarvisReady, setJarvisReady] = useState<boolean | null>(null);

  useEffect(() => {
    fetch('/api/status')
      .then((r) => r.json())
      .then((d) => setJarvisReady(d.ready))
      .catch(() => setJarvisReady(false));

    const interval = setInterval(() => {
      fetch('/api/status')
        .then((r) => r.json())
        .then((d) => setJarvisReady(d.ready))
        .catch(() => setJarvisReady(false));
    }, 10000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header
      className="fixed inset-x-0 top-0 z-20 flex items-center gap-4 border-b border-[var(--brain-border)] px-4"
      style={{
        left: 'var(--sidebar-width)',
        height: 'var(--topbar-height)',
        background: 'var(--color-background)',
      }}
    >
      <GlobalSearch />
      <div className="ml-auto flex items-center gap-4">
        {jarvisReady !== null && <StatusDot ready={jarvisReady} />}
        <button
          className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--brain-surface-hover)] hover:text-[var(--color-foreground)] focus-visible:outline-2"
          aria-label="Notifiche"
        >
          <Bell size={16} />
        </button>
      </div>
    </header>
  );
}
