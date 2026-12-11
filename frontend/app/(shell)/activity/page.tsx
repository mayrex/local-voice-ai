'use client';

import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Brain, ChatCircle, Clock, Graph, Pulse, Warning } from '@phosphor-icons/react';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';

interface PulseEntry {
  id: string;
  action_type: string;
  description: string;
  created_at: string;
  metadata?: Record<string, unknown>;
}

const ACTION_ICONS: Record<string, React.ElementType> = {
  memory_created: Brain,
  memory_updated: Brain,
  memory_deleted: Brain,
  document_imported: BookOpen,
  document_indexed: BookOpen,
  search_performed: Pulse,
  conversation_saved: ChatCircle,
  brain_chat: ChatCircle,
  capability_used: Pulse,
  project_created: Graph,
  project_updated: Graph,
  graph_extracted: Graph,
  error: Warning,
};

const ACTION_TYPES = [
  { value: '', label: 'Tutti' },
  { value: 'memory_created', label: 'Memoria creata' },
  { value: 'memory_updated', label: 'Memoria aggiornata' },
  { value: 'document_imported', label: 'Documento importato' },
  { value: 'document_indexed', label: 'Documento indicizzato' },
  { value: 'search_performed', label: 'Ricerca' },
  { value: 'conversation_saved', label: 'Conversazione salvata' },
  { value: 'brain_chat', label: 'Brain chat' },
  { value: 'capability_used', label: 'Capacità usata' },
  { value: 'project_created', label: 'Progetto creato' },
  { value: 'graph_extracted', label: 'Grafo estratto' },
  { value: 'error', label: 'Errori' },
];

export default function PulsePage() {
  const [activity, setPulse] = useState<PulseEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [actionType, setActionType] = useState('');
  const [page, setPage] = useState(0);
  const limit = 50;

  const fetchPulse = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({
      limit: limit.toString(),
      offset: (page * limit).toString(),
    });
    if (actionType) params.set('action_type', actionType);
    fetch(`/api/brain/activity?${params}`)
      .then((r) => r.json())
      .then((d) => {
        setPulse(d.items || []);
        setTotal(d.total || 0);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [actionType, page]);

  useEffect(() => {
    setPage(0);
  }, [actionType]);
  useEffect(() => {
    fetchPulse();
  }, [fetchPulse]);

  const fmtTime = (iso: string) =>
    new Date(iso).toLocaleString('it-IT', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  return (
    <div className="p-6">
      <div className="max-w-3xl">
        <PageHeader title="Attività" description="Registro delle operazioni del Personal Brain" />

        <div className="mb-4 flex items-center gap-2">
          <select
            value={actionType}
            onChange={(e) => setActionType(e.target.value)}
            className="rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] focus-visible:outline-2"
          >
            {ACTION_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
          <span className="text-xs text-[var(--color-muted-foreground)]">
            {loading ? 'Carico…' : `${total} eventi`}
          </span>
        </div>

        {!loading && activity.length === 0 ? (
          <EmptyState
            icon={Pulse}
            title="Nessuna attività"
            description="Le operazioni del Brain appariranno qui."
          />
        ) : (
          <div className="divide-y divide-[var(--brain-border)] overflow-hidden rounded-xl border border-[var(--brain-border)]">
            {loading
              ? Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="h-14 animate-pulse bg-[var(--brain-surface)]" />
                ))
              : activity.map((a) => {
                  const Icon = ACTION_ICONS[a.action_type] || Pulse;
                  const isError = a.action_type === 'error';
                  return (
                    <div
                      key={a.id}
                      className="flex items-start gap-3 bg-[var(--brain-surface)] p-3"
                    >
                      <div
                        className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded"
                        style={{
                          background: isError
                            ? 'color-mix(in oklch, var(--brain-error) 15%, transparent)'
                            : 'color-mix(in oklch, var(--brain-accent) 10%, transparent)',
                        }}
                      >
                        <Icon
                          size={13}
                          style={{ color: isError ? 'var(--brain-error)' : 'var(--brain-accent)' }}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm text-[var(--color-foreground)]">
                          {a.description}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-[var(--color-muted-foreground)]">
                          <Clock size={9} />
                          {fmtTime(a.created_at)}
                          <span className="opacity-50">·</span>
                          <span>{a.action_type.replace(/_/g, ' ')}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
          </div>
        )}

        {/* Pagination */}
        {total > limit && (
          <div className="mt-4 flex items-center justify-between text-sm">
            <button
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
              className="rounded-lg border border-[var(--brain-border)] px-3 py-1.5 text-[var(--color-muted-foreground)] transition-colors hover:text-[var(--color-foreground)] focus-visible:outline-2 disabled:opacity-40"
            >
              Precedente
            </button>
            <span className="text-xs text-[var(--color-muted-foreground)]">
              {page * limit + 1}–{Math.min((page + 1) * limit, total)} di {total}
            </span>
            <button
              onClick={() => setPage((p) => p + 1)}
              disabled={(page + 1) * limit >= total}
              className="rounded-lg border border-[var(--brain-border)] px-3 py-1.5 text-[var(--color-muted-foreground)] transition-colors hover:text-[var(--color-foreground)] focus-visible:outline-2 disabled:opacity-40"
            >
              Successiva
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
