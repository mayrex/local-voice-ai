'use client';

import { CheckCircle, Clock, PencilSimple, Tag, Trash, X } from '@phosphor-icons/react';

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

const CATEGORY_COLORS: Record<string, string> = {
  episodic: 'var(--brain-category-episodic)',
  semantic: 'var(--brain-category-semantic)',
  procedural: 'var(--brain-category-procedural)',
  preference: 'var(--brain-category-preference)',
  project: 'var(--brain-category-project)',
};

const CATEGORY_LABELS: Record<string, string> = {
  episodic: 'Evento episodico',
  semantic: 'Conoscenza semantica',
  procedural: 'Procedura',
  preference: 'Preferenza',
  project: 'Memoria di progetto',
};

interface MemoryDetailProps {
  memory: Memory;
  onEdit?: () => void;
  onDelete?: () => void;
  onClose: () => void;
  onApprove?: () => void;
}

export function MemoryDetail({ memory, onEdit, onDelete, onClose, onApprove }: MemoryDetailProps) {
  const accent = CATEGORY_COLORS[memory.category] || 'var(--brain-accent)';
  const catLabel = CATEGORY_LABELS[memory.category] || memory.category;

  const fmt = (iso: string) =>
    new Date(iso).toLocaleString('it-IT', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  return (
    <aside className="flex flex-col" style={{ background: 'var(--color-card)' }}>
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-[var(--brain-border)] p-4">
        <div className="min-w-0">
          <span
            className="mb-1.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-medium"
            style={{ background: `color-mix(in oklch, ${accent} 15%, transparent)`, color: accent }}
          >
            {catLabel}
          </span>
          <h2 className="text-sm leading-tight font-semibold text-[var(--color-foreground)]">
            {memory.title}
          </h2>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {onEdit && (
            <button
              onClick={onEdit}
              className="flex h-7 w-7 items-center justify-center rounded text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--brain-surface-hover)] hover:text-[var(--color-foreground)] focus-visible:outline-2"
            >
              <PencilSimple size={14} />
            </button>
          )}
          {onDelete && (
            <button
              onClick={onDelete}
              className="flex h-7 w-7 items-center justify-center rounded text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--brain-error)]/10 hover:text-[var(--brain-error)] focus-visible:outline-2"
            >
              <Trash size={14} />
            </button>
          )}
          <button
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--brain-surface-hover)] focus-visible:outline-2"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Approve action */}
      {onApprove && (
        <div className="border-b border-[var(--brain-border)] p-3">
          <button
            onClick={onApprove}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--brain-success)] px-3 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 focus-visible:outline-2"
          >
            <CheckCircle size={14} weight="fill" />
            Approva e salva
          </button>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="mb-4 rounded-lg bg-[var(--brain-surface)] p-3">
          <p className="text-sm leading-relaxed whitespace-pre-wrap text-[var(--color-foreground)]">
            {memory.content}
          </p>
        </div>

        {/* Tags */}
        {memory.tags.length > 0 && (
          <div className="mb-4">
            <p className="mb-1.5 text-[11px] font-medium tracking-wide text-[var(--color-muted-foreground)] uppercase">
              Tag
            </p>
            <div className="flex flex-wrap gap-1.5">
              {memory.tags.map((tag) => (
                <span
                  key={tag}
                  className="flex items-center gap-1 rounded bg-[var(--brain-surface)] px-2 py-1 text-xs text-[var(--color-muted-foreground)]"
                >
                  <Tag size={9} />
                  {tag}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Metadata */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
            <Clock size={12} className="shrink-0" />
            <span>Creata: {fmt(memory.created_at)}</span>
          </div>
          {memory.updated_at !== memory.created_at && (
            <div className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
              <Clock size={12} className="shrink-0" />
              <span>Aggiornata: {fmt(memory.updated_at)}</span>
            </div>
          )}
          {memory.verified && (
            <div
              className="flex items-center gap-2 text-xs"
              style={{ color: 'var(--brain-success)' }}
            >
              <CheckCircle size={12} weight="fill" className="shrink-0" />
              <span>Verificata</span>
            </div>
          )}
          {memory.source && (
            <div className="text-xs text-[var(--color-muted-foreground)]">
              <span className="font-medium">Fonte:</span> {memory.source}
              <span className="ml-2 opacity-60">({memory.source_type})</span>
            </div>
          )}
          <div className="text-xs text-[var(--color-muted-foreground)]">
            <span className="font-medium">Affidabilità:</span>{' '}
            {Math.round(memory.reliability * 100)}%
          </div>
        </div>
      </div>
    </aside>
  );
}
