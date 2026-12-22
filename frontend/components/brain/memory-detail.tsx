'use client';

import { CheckCircle, Clock, PencilSimple, Tag, Trash, X } from '@phosphor-icons/react';
import { memoryCategory, memorySource } from '@/lib/memory-labels';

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

interface MemoryDetailProps {
  memory: Memory;
  onEdit?: () => void;
  onDelete?: () => void;
  onClose: () => void;
  onApprove?: () => void;
}

export function MemoryDetail({ memory, onEdit, onDelete, onClose, onApprove }: MemoryDetailProps) {
  const { label: catLabel, color: accent } = memoryCategory(memory.category);

  const fmt = (iso: string) =>
    new Date(iso).toLocaleString('it-IT', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  return (
    <div className="flex flex-col">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-[var(--brain-border)] p-4">
        <div className="min-w-0">
          <span
            className="mb-1.5 inline-block rounded px-1.5 py-0.5 text-xs font-medium"
            style={{ background: `color-mix(in oklch, ${accent} 15%, transparent)`, color: accent }}
          >
            {catLabel}
          </span>
          <h2 className="text-sm leading-tight font-semibold break-words text-[var(--color-foreground)]">
            {memory.title}
          </h2>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              aria-label="Modifica la memoria"
              title="Modifica"
              className="flex size-7 items-center justify-center rounded text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--brain-surface-hover)] hover:text-[var(--color-foreground)] focus-visible:outline-2 pointer-coarse:size-10"
            >
              <PencilSimple size={14} aria-hidden />
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              aria-label="Elimina la memoria"
              title="Elimina"
              className="flex size-7 items-center justify-center rounded text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--brain-error)]/10 hover:text-[var(--brain-error)] focus-visible:outline-2 pointer-coarse:size-10"
            >
              <Trash size={14} aria-hidden />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi dettagli"
            title="Chiudi"
            className="flex size-7 items-center justify-center rounded text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--brain-surface-hover)] focus-visible:outline-2 pointer-coarse:size-10"
          >
            <X size={14} aria-hidden />
          </button>
        </div>
      </div>

      {/* Approve action */}
      {onApprove && (
        <div className="border-b border-[var(--brain-border)] p-3">
          <button
            onClick={onApprove}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--brain-success)] px-3 py-2 text-sm font-medium text-black transition-opacity hover:opacity-90 focus-visible:outline-2"
          >
            <CheckCircle size={14} weight="fill" />
            Approva e salva
          </button>
        </div>
      )}

      {/* Content */}
      <div className="p-4">
        <div className="mb-4 rounded-lg bg-[var(--brain-surface)] p-3">
          <p className="text-sm leading-relaxed break-words whitespace-pre-wrap text-[var(--color-foreground)]">
            {memory.content}
          </p>
        </div>

        {/* Tags */}
        {memory.tags.length > 0 && (
          <div className="mb-4">
            <p className="mb-1.5 text-xs font-medium text-[var(--color-muted-foreground)]">Tag</p>
            <div className="flex flex-wrap gap-1.5">
              {memory.tags.map((tag) => (
                <span
                  key={tag}
                  className="flex items-center gap-1 rounded bg-[var(--brain-surface)] px-2 py-1 text-xs text-[var(--color-muted-foreground)]"
                >
                  <Tag size={11} />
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
              <span className="font-medium">Fonte:</span> {memory.source} (
              {memorySource(memory.source_type)})
            </div>
          )}
          <div className="text-xs text-[var(--color-muted-foreground)]">
            <span className="font-medium">Affidabilità:</span>{' '}
            {Math.round(memory.reliability * 100)}%
          </div>
        </div>
      </div>
    </div>
  );
}
