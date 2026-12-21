'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, CircleNotch, MagnifyingGlass, X } from '@phosphor-icons/react';
import { useStackStatus } from '@/hooks/useStackStatus';
import { useDevMode } from '@/lib/dev-mode';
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
  const [failed, setFailed] = useState(false);
  const debouncedQuery = useDebounce(query, 300);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!debouncedQuery.trim()) {
      setResults([]);
      setFailed(false);
      return;
    }
    setLoading(true);
    fetch(`/api/brain/search?q=${encodeURIComponent(debouncedQuery)}&limit=6`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => {
        setResults(Array.isArray(data) ? data : []);
        setFailed(false);
      })
      .catch(() => {
        setResults([]);
        setFailed(true);
      })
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
    // There is no per-conversation route in the static export.
    if (r.type === 'conversation') return '/conversations';
    return '/knowledge-graph';
  };

  const TYPE_LABEL: Record<string, string> = {
    memory: 'Memoria',
    document: 'Documento',
    conversation: 'Conversazione',
  };
  const showPanel = open && query.trim() !== '' && debouncedQuery === query && !loading;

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
          'focus-within:ring-2 focus-within:ring-[var(--brand-text)]'
        )}
      >
        <MagnifyingGlass
          size={14}
          aria-hidden
          className="shrink-0 text-[var(--color-muted-foreground)]"
        />
        <input
          type="search"
          role="combobox"
          aria-label="Cerca in memorie, documenti e conversazioni"
          aria-expanded={showPanel}
          aria-controls="global-search-results"
          aria-autocomplete="list"
          placeholder="Cerca nei ricordi di Jarvis…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
          }}
          className="flex-1 bg-transparent text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {loading && (
          <CircleNotch
            size={14}
            className="shrink-0 animate-spin text-[var(--color-muted-foreground)]"
          />
        )}
        {query && !loading && (
          <button
            type="button"
            aria-label="Cancella la ricerca"
            onClick={() => {
              setQuery('');
              setResults([]);
            }}
            className="-mr-1.5 flex size-6 shrink-0 items-center justify-center rounded text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] focus-visible:outline-2"
          >
            <X size={12} aria-hidden />
          </button>
        )}
      </div>

      {showPanel && (
        <div
          id="global-search-results"
          role="listbox"
          aria-label="Risultati della ricerca"
          className="absolute top-full left-0 z-50 mt-1.5 w-full overflow-hidden rounded-lg border border-[var(--brain-border)] shadow-xl"
          style={{ background: 'var(--color-popover)' }}
        >
          {results.length === 0 && (
            <p className="px-3 py-3 text-sm text-[var(--color-muted-foreground)]">
              {failed
                ? 'La ricerca non è disponibile in questo momento. Riprova tra poco.'
                : `Nessun risultato per “${query.trim()}”.`}
            </p>
          )}
          {results.map((r) => (
            <Link
              key={`${r.type}-${r.id}`}
              role="option"
              aria-selected={false}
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
                    'rounded px-1.5 py-0.5 text-xs font-medium',
                    typeBadgeClass[r.type] || 'bg-muted/15 text-muted-foreground'
                  )}
                >
                  {TYPE_LABEL[r.type] ?? r.type}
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

function StatusDot() {
  const { checked, ready, reachable } = useStackStatus();
  if (checked && !reachable) {
    return (
      <div className="flex items-center gap-2">
        <span className="h-1.5 w-1.5 rounded-full bg-[var(--brain-error)]" aria-hidden />
        <span className="text-xs text-[var(--color-muted-foreground)]">Non raggiungibile</span>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-1.5">
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full',
          ready ? 'bg-[var(--brain-success)]' : 'bg-[var(--brain-warning)]'
        )}
        aria-hidden
      />
      <span className="text-xs text-[var(--color-muted-foreground)]">
        {!checked ? 'Mi collego…' : ready ? 'Online' : 'Avvio…'}
      </span>
    </div>
  );
}

function usePendingCount(): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const fetchCount = () => {
      fetch('/api/brain/memories/pending/count')
        .then((r) => (r.ok ? r.json() : { count: 0 }))
        .then((d) => setCount(d.count ?? 0))
        .catch(() => {});
    };
    fetchCount();
    const id = setInterval(fetchCount, 30_000);
    return () => clearInterval(id);
  }, []);
  return count;
}

function PendingBell() {
  const pendingCount = usePendingCount();
  return (
    <Link
      href="/brain"
      className="relative flex size-8 items-center justify-center rounded-md text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--brain-surface-hover)] hover:text-[var(--color-foreground)]"
      aria-label={
        pendingCount > 0
          ? `${pendingCount} ${pendingCount === 1 ? 'memoria' : 'memorie'} da rivedere`
          : 'Nessuna memoria da rivedere'
      }
      title={pendingCount > 0 ? `${pendingCount} da rivedere` : 'Nessuna memoria da rivedere'}
    >
      <Bell size={16} aria-hidden />
      {pendingCount > 0 && (
        <span
          aria-hidden
          className="absolute top-1 right-1 size-2 rounded-full"
          style={{ background: 'var(--brain-warning)' }}
        />
      )}
    </Link>
  );
}

export function Topbar() {
  // Search and the review bell lead into the technical sections (the brain DB, not her
  // Universo): only in developer mode, like the sidebar's "Altre sezioni".
  const devMode = useDevMode();
  return (
    <header
      className="fixed inset-x-0 top-0 z-20 flex items-center gap-4 border-b border-[var(--brain-border)] px-4"
      style={{
        left: 'var(--sidebar-width)',
        height: 'var(--topbar-height)',
        background: 'var(--color-background)',
      }}
    >
      {devMode && <GlobalSearch />}
      <div className="ml-auto flex items-center gap-4">
        <StatusDot />
        {devMode && <PendingBell />}
      </div>
    </header>
  );
}
