'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Brain, ChatCircle, Clock, Graph, Pulse, Warning } from '@phosphor-icons/react';
import { EmptyState } from '@/components/shared/empty-state';
import { LoadError } from '@/components/shared/load-error';
import { PageHeader } from '@/components/shared/page-header';
import { fetchJson } from '@/lib/fetch-json';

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

// Only what the backend records (ActivityType in local_voice_ai/brain/models.py).
const ACTION_TYPES = [
  { value: '', label: 'Tutti' },
  { value: 'memory_created', label: 'Memoria creata' },
  { value: 'memory_updated', label: 'Memoria aggiornata' },
  { value: 'memory_deleted', label: 'Memoria eliminata' },
  { value: 'document_imported', label: 'Documento importato' },
  { value: 'document_indexed', label: 'Documento indicizzato' },
  { value: 'search_performed', label: 'Ricerca' },
  { value: 'conversation_saved', label: 'Conversazione salvata' },
  { value: 'brain_chat', label: 'Domande alla memoria' },
  { value: 'capability_used', label: 'Capacità usata' },
  { value: 'project_created', label: 'Progetto creato' },
];

// The backend writes English descriptions ("Memory created: …", "Memory deleted: <uuid>").
const DESCRIPTION_PREFIXES: [string, string][] = [
  ['Search: ', 'Ricerca: '],
  ['Memory created: ', 'Memoria creata: '],
  ['Memory updated: ', 'Memoria aggiornata: '],
  ['Memory deleted: ', 'Memoria eliminata: '],
  ['Project created: ', 'Progetto creato: '],
  ['Document imported: ', 'Documento importato: '],
  ['Document indexed: ', 'Documento indicizzato: '],
  ['Conversation saved: ', 'Conversazione salvata: '],
  ['Brain chat: ', 'Domanda alla memoria: '],
];
const UUID_ONLY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function describe(description: string): string {
  for (const [en, it] of DESCRIPTION_PREFIXES) {
    if (description.startsWith(en)) {
      const rest = description.slice(en.length);
      // A bare id means nothing to a reader: keep just the action.
      return UUID_ONLY.test(rest.trim()) ? it.replace(/: $/, '') : it + rest;
    }
  }
  return description;
}

const TYPE_LABELS: Record<string, string> = Object.fromEntries(
  ACTION_TYPES.filter((t) => t.value).map((t) => [t.value, t.label])
);

export default function PulsePage() {
  const [activity, setPulse] = useState<PulseEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [total, setTotal] = useState(0);
  const [actionType, setActionType] = useState('');
  const [page, setPage] = useState(0);
  const limit = 50;
  const requestId = useRef(0);

  const fetchPulse = useCallback(() => {
    const id = ++requestId.current;
    setLoading(true);
    const params = new URLSearchParams({
      limit: limit.toString(),
      offset: (page * limit).toString(),
    });
    if (actionType) params.set('action_type', actionType);
    setLoadError(false);
    fetchJson<{ items?: PulseEntry[]; total?: number }>(`/api/brain/activity?${params}`)
      .then((d) => {
        if (id !== requestId.current) return;
        setPulse(d.items || []);
        setTotal(d.total || 0);
      })
      .catch((e) => {
        console.error(e);
        if (id === requestId.current) setLoadError(true);
      })
      .finally(() => {
        if (id === requestId.current) setLoading(false);
      });
  }, [actionType, page]);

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
    <div className="p-6 pb-20">
      <div className="mx-auto max-w-3xl">
        <PageHeader
          title="Attività"
          description="Cosa ha fatto la memoria di Jarvis, dalla più recente"
        />

        <div className="mb-4 flex items-center gap-2">
          <select
            aria-label="Filtra per tipo di attività"
            value={actionType}
            onChange={(e) => {
              setActionType(e.target.value);
              setPage(0);
            }}
            className="rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] focus-visible:outline-2"
          >
            {ACTION_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
          <span role="status" className="text-xs text-[var(--color-muted-foreground)]">
            {loading ? 'Carico…' : loadError ? '' : `${total} ${total === 1 ? 'evento' : 'eventi'}`}
          </span>
        </div>

        {loadError ? (
          <LoadError what="l’attività" onRetry={fetchPulse} />
        ) : !loading && activity.length === 0 ? (
          <EmptyState
            icon={Pulse}
            title={actionType ? 'Nessuna attività di questo tipo' : 'Nessuna attività'}
            description={
              actionType
                ? 'Scegli “Tutti” per vedere il resto.'
                : 'Le operazioni della memoria di Jarvis appariranno qui.'
            }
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
                          style={{ color: isError ? 'var(--brain-error)' : 'var(--brand-text)' }}
                          aria-hidden
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-sm break-words text-[var(--color-foreground)]">
                          {describe(a.description)}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--color-muted-foreground)]">
                          <Clock size={11} aria-hidden />
                          {fmtTime(a.created_at)}
                          <span aria-hidden>·</span>
                          <span>
                            {TYPE_LABELS[a.action_type] ?? a.action_type.replace(/_/g, ' ')}
                          </span>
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
