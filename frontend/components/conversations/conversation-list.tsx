'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChatCircle, MagnifyingGlass } from '@phosphor-icons/react';
import { EmptyState } from '@/components/shared/empty-state';
import { LoadError } from '@/components/shared/load-error';
import { fetchJson } from '@/lib/fetch-json';
import { cn } from '@/lib/utils';

interface Conversation {
  id: string;
  title?: string;
  summary?: string;
  started_at: string;
  ended_at?: string;
  message_count: number;
  project_id?: string;
}

interface ConversationListProps {
  onSelect?: (c: Conversation) => void;
  selectedId?: string;
}

export function ConversationList({ onSelect, selectedId }: ConversationListProps) {
  const [showEmpty, setShowEmpty] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState('');

  const fetchConversations = useCallback(() => {
    setLoading(true);
    setLoadError(false);
    fetchJson<{ items?: Conversation[] }>('/api/brain/conversations?limit=50')
      .then((d) => {
        setConversations(d.items || []);
      })
      .catch((e) => {
        console.error(e);
        setLoadError(true);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  const filtered = conversations.filter((c) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (c.title || '').toLowerCase().includes(q) || (c.summary || '').toLowerCase().includes(q);
  });

  // Sessions where nobody spoke are noise in the list: collapsed by default, one click away.
  const emptyCount = filtered.filter((c) => c.message_count === 0).length;
  const visible = showEmpty ? filtered : filtered.filter((c) => c.message_count > 0);

  const fmt = (iso: string) =>
    new Date(iso).toLocaleDateString('it-IT', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

  return (
    <div className="flex h-full flex-col">
      {/* Search */}
      <div className="border-b border-[var(--brain-border)] p-3">
        <div className="flex items-center gap-2 rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 focus-within:ring-2 focus-within:ring-[var(--brand-text)]">
          <MagnifyingGlass size={14} aria-hidden className="text-[var(--color-muted-foreground)]" />
          <input
            aria-label="Cerca conversazioni"
            type="search"
            placeholder="Cerca conversazioni…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 bg-transparent text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus:outline-none"
          />
        </div>
      </div>

      {/* Count */}
      <div className="border-b border-[var(--brain-border)] px-3 py-2">
        <p className="text-xs text-[var(--color-muted-foreground)]">
          {loading
            ? 'Carico…'
            : loadError
              ? 'Conversazioni non disponibili'
              : `${visible.length} ${visible.length === 1 ? 'conversazione' : 'conversazioni'}`}
        </p>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto">
        {loadError && (
          <div className="p-3">
            <LoadError what="le conversazioni" onRetry={fetchConversations} />
          </div>
        )}
        {!loading && !loadError && visible.length === 0 && emptyCount === 0 && (
          <EmptyState
            icon={ChatCircle}
            title={search ? `Nessun risultato per “${search}”` : 'Nessuna conversazione'}
            description={search ? undefined : 'Le conversazioni salvate appariranno qui.'}
          />
        )}
        {visible.map((c) => (
          <button
            key={c.id}
            onClick={() => onSelect?.(c)}
            className={cn(
              'flex w-full flex-col gap-1 border-b border-[var(--brain-border)] px-3 py-3 text-left',
              'transition-colors hover:bg-[var(--brain-surface-hover)] focus-visible:outline-2',
              selectedId === c.id && 'bg-[var(--brain-accent)]/10'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-medium text-[var(--color-foreground)]">
                {c.title || 'Conversazione'}
              </p>
              <span className="shrink-0 text-xs text-[var(--color-muted-foreground)]">
                {fmt(c.started_at)}
              </span>
            </div>
            {c.summary && (
              <p className="line-clamp-2 text-xs text-[var(--color-muted-foreground)]">
                {c.summary}
              </p>
            )}
            <div className="flex items-center gap-1 text-xs text-[var(--color-muted-foreground)]">
              <ChatCircle size={11} aria-hidden />
              {c.message_count} {c.message_count === 1 ? 'messaggio' : 'messaggi'}
            </div>
          </button>
        ))}
        {emptyCount > 0 && (
          <button
            type="button"
            onClick={() => setShowEmpty((v) => !v)}
            className="w-full px-3 py-3 text-left text-xs text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
          >
            {showEmpty
              ? 'Nascondi le conversazioni senza messaggi'
              : `Mostra ${emptyCount} ${emptyCount === 1 ? 'conversazione senza messaggi' : 'conversazioni senza messaggi'}`}
          </button>
        )}
      </div>
    </div>
  );
}
