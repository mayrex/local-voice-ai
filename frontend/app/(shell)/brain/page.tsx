'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Brain, List, MagnifyingGlass, Plus, SquaresFour, Warning } from '@phosphor-icons/react';
import { MemoryCard } from '@/components/brain/memory-card';
import { MemoryDetail } from '@/components/brain/memory-detail';
import { MemoryEditor } from '@/components/brain/memory-editor';
import { useConfirm } from '@/components/shared/confirm-dialog';
import { DetailPanel } from '@/components/shared/detail-panel';
import { EmptyState } from '@/components/shared/empty-state';
import { ActionNotice, LoadError } from '@/components/shared/load-error';
import { PageHeader } from '@/components/shared/page-header';
import { useDebounce } from '@/hooks/useDebounce';
import { useHighlight } from '@/hooks/useHighlight';
import { fetchJson, sendOk } from '@/lib/fetch-json';
import { cn } from '@/lib/utils';

interface Memory {
  id: string;
  title: string;
  content: string;
  category: string;
  tags: string[];
  status: string;
  verified: boolean;
  reliability: number;
  created_at: string;
  updated_at: string;
  source?: string;
  source_type: string;
  project_id?: string;
}

const CATEGORIES = [
  { value: '', label: 'Tutte' },
  { value: 'episodic', label: 'Eventi' },
  { value: 'semantic', label: 'Concetti' },
  { value: 'procedural', label: 'Procedure' },
  { value: 'preference', label: 'Preferenze' },
  { value: 'project', label: 'Progetti' },
];

const PAGE_SIZE = 50;

function BrainPage() {
  const [memories, setMemories] = useState<Memory[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('active');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [selected, setSelected] = useState<Memory | null>(null);
  const [editing, setEditing] = useState<Memory | null>(null);
  const [creating, setCreating] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [tab, setTab] = useState<'memories' | 'review'>('memories');

  const { confirm, confirmDialog } = useConfirm();
  const query = useDebounce(search.trim(), 250);
  const requestId = useRef(0);

  const fetchMemories = useCallback(
    (offset = 0) => {
      // Only the latest request may fill the list: an older one can answer after it.
      const id = ++requestId.current;
      setLoading(true);
      const params = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(offset),
        status: status || 'active',
      });
      if (category) params.set('category', category);
      if (query) params.set('search', query);
      setLoadError(false);
      fetchJson<{ items?: Memory[]; total?: number }>(`/api/brain/memories?${params}`)
        .then((d) => {
          if (id !== requestId.current) return;
          const items = d.items || [];
          setMemories((prev) => (offset > 0 ? [...prev, ...items] : items));
          setTotal(d.total || 0);
        })
        .catch((e) => {
          console.error(e);
          if (id !== requestId.current) return;
          if (offset > 0)
            setNotice({ tone: 'error', text: 'Altre memorie non caricate. Riprova.' });
          else setLoadError(true);
        })
        .finally(() => {
          if (id === requestId.current) setLoading(false);
        });
    },
    [query, category, status]
  );

  useHighlight((id) => {
    fetchJson<Memory>(`/api/brain/memories/${encodeURIComponent(id)}`)
      .then(setSelected)
      .catch((e) => {
        console.error(e);
        setNotice({ tone: 'error', text: 'Questa memoria non si apre. Riprova tra poco.' });
      });
  });

  const switchTab = (next: 'memories' | 'review') => {
    if (next === tab) return;
    setTab(next);
    setStatus(next === 'review' ? 'pending_review' : 'active');
    setMemories([]);
    setSelected(null);
  };

  useEffect(() => {
    fetchMemories();
  }, [fetchMemories]);

  useEffect(() => {
    fetchJson<{ total?: number }>('/api/brain/memories?limit=1&status=pending_review')
      .then((d) => setPendingCount(d.total || 0))
      .catch(() => {});
  }, [memories]);

  const handleDelete = async (id: string) => {
    const title = [...memories, selected].find((m) => m?.id === id)?.title;
    if (!(await confirm({ title: title ? `Eliminare «${title}»?` : 'Eliminare la memoria?' })))
      return;
    setNotice(null);
    try {
      await sendOk(`/api/brain/memories/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch (e) {
      console.error(e);
      setNotice({ tone: 'error', text: 'Memoria non eliminata. Riprova.' });
      return;
    }
    if (selected?.id === id) setSelected(null);
    fetchMemories();
  };

  const handleSave = async (data: {
    title: string;
    content: string;
    category: string;
    tags: string[];
  }) => {
    if (editing) {
      await sendOk(`/api/brain/memories/${encodeURIComponent(editing.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
    } else {
      await sendOk('/api/brain/memories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
    }
    if (editing && selected?.id === editing.id) setSelected({ ...selected, ...data });
    setCreating(false);
    setEditing(null);
    fetchMemories();
  };

  return (
    <div className="p-6 pb-20">
      <div className="mx-auto max-w-6xl">
        <PageHeader
          title="Memoria di Jarvis"
          description="Esplora e gestisci la memoria persistente di Jarvis"
          action={
            <button
              onClick={() => setCreating(true)}
              disabled={loadError}
              className="flex items-center gap-2 rounded-lg bg-[var(--brain-accent)] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--brain-accent-hover)] focus-visible:outline-2 focus-visible:outline-[var(--brand-text)] disabled:opacity-50"
            >
              <Plus size={14} weight="bold" />
              Nuova memoria
            </button>
          }
        />

        {notice && (
          <div className="mb-4">
            <ActionNotice tone={notice.tone} text={notice.text} />
          </div>
        )}

        {/* Tabs */}
        <div className="mb-4 flex gap-1 border-b border-[var(--brain-border)]">
          <button
            type="button"
            aria-pressed={tab === 'memories'}
            onClick={() => switchTab('memories')}
            className={cn(
              'px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2',
              tab === 'memories'
                ? 'border-b-2 border-[var(--brain-accent)] text-[var(--brand-text)]'
                : 'text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]'
            )}
          >
            Memorie
          </button>
          <button
            type="button"
            aria-pressed={tab === 'review'}
            onClick={() => switchTab('review')}
            className={cn(
              'flex items-center gap-2 px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2',
              tab === 'review'
                ? 'border-b-2 border-[var(--brain-accent)] text-[var(--brand-text)]'
                : 'text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]'
            )}
          >
            Da rivedere
            {pendingCount > 0 && (
              <span className="rounded-full bg-[var(--brain-warning)] px-1.5 py-0.5 text-xs font-medium text-black">
                {pendingCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex gap-6">
          {/* Main column */}
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex min-w-48 flex-1 items-center gap-2 rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 focus-within:ring-2 focus-within:ring-[var(--brand-text)]">
                <MagnifyingGlass
                  size={14}
                  className="shrink-0 text-[var(--color-muted-foreground)]"
                />
                <input
                  aria-label="Cerca nelle memorie"
                  type="search"
                  placeholder="Cerca nelle memorie…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="min-w-0 flex-1 bg-transparent text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus:outline-none"
                />
              </div>
              <select
                aria-label="Filtra per categoria"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] focus-visible:outline-2"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
              <div className="flex overflow-hidden rounded-lg border border-[var(--brain-border)]">
                <button
                  type="button"
                  aria-pressed={view === 'grid'}
                  onClick={() => setView('grid')}
                  className={cn(
                    'flex h-9 w-9 items-center justify-center transition-colors focus-visible:outline-2',
                    view === 'grid'
                      ? 'bg-[var(--brain-accent)] text-white'
                      : 'bg-[var(--brain-surface)] text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]'
                  )}
                  aria-label="Vista a griglia"
                >
                  <SquaresFour size={14} />
                </button>
                <button
                  type="button"
                  aria-pressed={view === 'list'}
                  onClick={() => setView('list')}
                  className={cn(
                    'flex h-9 w-9 items-center justify-center transition-colors focus-visible:outline-2',
                    view === 'list'
                      ? 'bg-[var(--brain-accent)] text-white'
                      : 'bg-[var(--brain-surface)] text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]'
                  )}
                  aria-label="Vista a lista"
                >
                  <List size={14} />
                </button>
              </div>
            </div>

            {/* Count */}
            <p role="status" className="text-xs text-[var(--color-muted-foreground)]">
              {loading
                ? 'Carico…'
                : loadError
                  ? ''
                  : `${total} ${total === 1 ? 'memoria' : 'memorie'}`}
            </p>

            {/* Content */}
            {loadError ? (
              <LoadError what="le memorie" onRetry={() => fetchMemories()} />
            ) : loading && memories.length === 0 ? null : memories.length === 0 &&
              (query || category) ? (
              <EmptyState
                icon={MagnifyingGlass}
                title={query ? `Nessun risultato per “${query}”` : 'Nessuna memoria di questo tipo'}
                description="Prova con altre parole o scegli “Tutte”."
              />
            ) : memories.length === 0 ? (
              tab === 'review' ? (
                <EmptyState
                  icon={Warning}
                  title="Nessuna memoria in revisione"
                  description="Jarvis proporrà qui le informazioni da verificare."
                />
              ) : (
                <EmptyState
                  icon={Brain}
                  title="Nessuna memoria"
                  description="Crea la prima memoria o parla con Jarvis."
                  action={
                    <button
                      onClick={() => setCreating(true)}
                      className="flex items-center gap-2 rounded-lg bg-[var(--brain-accent)] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--brain-accent-hover)]"
                    >
                      <Plus size={14} />
                      Nuova memoria
                    </button>
                  }
                />
              )
            ) : (
              <div
                className={cn(
                  view === 'grid'
                    ? cn('grid grid-cols-1 gap-3 sm:grid-cols-2', !selected && 'lg:grid-cols-3')
                    : 'flex flex-col gap-2'
                )}
              >
                {memories.map((m) => (
                  <MemoryCard
                    key={m.id}
                    memory={m}
                    selected={selected?.id === m.id}
                    onSelect={(m) => setSelected(m as Memory)}
                    onEdit={(m) => setEditing(m as Memory)}
                    onDelete={handleDelete}
                  />
                ))}
              </div>
            )}
            {!loadError && memories.length > 0 && memories.length < total && (
              <button
                type="button"
                disabled={loading}
                onClick={() => fetchMemories(memories.length)}
                className="self-center rounded-lg border border-[var(--brain-border)] px-4 py-2 text-sm text-[var(--color-foreground)] transition-colors hover:bg-[var(--brain-surface-hover)] disabled:opacity-50"
              >
                {loading ? 'Carico…' : `Mostra altre (${total - memories.length})`}
              </button>
            )}
          </div>

          {/* Detail panel */}
          {selected && (
            <DetailPanel label="Dettaglio della memoria" className="p-0 lg:w-80">
              <MemoryDetail
                memory={selected}
                onClose={() => setSelected(null)}
                onEdit={() => setEditing(selected)}
                onDelete={() => handleDelete(selected.id)}
                onApprove={
                  tab === 'review'
                    ? async () => {
                        setNotice(null);
                        try {
                          await sendOk(`/api/brain/memories/${encodeURIComponent(selected.id)}`, {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ status: 'active', verified: true }),
                          });
                        } catch (e) {
                          console.error(e);
                          setNotice({ tone: 'error', text: 'Memoria non approvata. Riprova.' });
                          return;
                        }
                        setSelected(null);
                        fetchMemories();
                      }
                    : undefined
                }
              />
            </DetailPanel>
          )}
        </div>

        {/* Editor modal */}
        {(creating || editing) && (
          <MemoryEditor
            initial={
              editing
                ? {
                    title: editing.title,
                    content: editing.content,
                    category: editing.category,
                    tags: editing.tags,
                  }
                : undefined
            }
            mode={editing ? 'edit' : 'create'}
            onSave={handleSave}
            onClose={() => {
              setCreating(false);
              setEditing(null);
            }}
          />
        )}
        {confirmDialog}
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense>
      <BrainPage />
    </Suspense>
  );
}
