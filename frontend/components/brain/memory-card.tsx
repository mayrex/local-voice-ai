'use client';

import { CheckCircle, Clock, PencilSimple, Tag, Trash } from '@phosphor-icons/react';
import { memoryCategory, memorySource } from '@/lib/memory-labels';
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
  updated_at?: string;
  source?: string;
  source_type: string;
  project_id?: string;
}

interface MemoryCardProps {
  memory: Memory;
  onEdit?: (m: Memory) => void;
  onDelete?: (id: string) => void;
  onSelect?: (m: Memory) => void;
  selected?: boolean;
}

export function MemoryCard({ memory, onEdit, onDelete, onSelect, selected }: MemoryCardProps) {
  const { label, color: accent } = memoryCategory(memory.category);
  const date = new Date(memory.created_at).toLocaleDateString('it-IT', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <article
      onClick={() => onSelect?.(memory)}
      className={cn(
        'group flex cursor-pointer flex-col gap-2.5 rounded-xl border p-4 transition-colors',
        selected
          ? 'border-[var(--brain-accent)] bg-[var(--brain-surface-hover)]'
          : 'border-[var(--brain-border)] bg-[var(--brain-surface)] hover:bg-[var(--brain-surface-hover)]'
      )}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="shrink-0 rounded px-1.5 py-0.5 text-xs font-medium"
            style={{ background: `color-mix(in oklch, ${accent} 15%, transparent)`, color: accent }}
          >
            {label}
          </span>
          {memory.verified && (
            <CheckCircle
              size={12}
              style={{ color: 'var(--brain-success)' }}
              weight="fill"
              className="shrink-0"
              aria-label="Verificata"
            />
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
          {onEdit && (
            <button
              onClick={() => onEdit(memory)}
              className="flex size-7 items-center justify-center rounded text-[var(--color-muted-foreground)] hover:bg-[var(--brain-surface)] hover:text-[var(--color-foreground)] focus-visible:outline-2 pointer-coarse:size-10"
              aria-label={`Modifica ${memory.title}`}
              title="Modifica"
            >
              <PencilSimple size={14} aria-hidden />
            </button>
          )}
          {onDelete && (
            <button
              onClick={() => onDelete(memory.id)}
              className="flex size-7 items-center justify-center rounded text-[var(--color-muted-foreground)] hover:bg-[var(--brain-error)]/10 hover:text-[var(--brain-error)] focus-visible:outline-2 pointer-coarse:size-10"
              aria-label={`Elimina ${memory.title}`}
              title="Elimina"
            >
              <Trash size={14} aria-hidden />
            </button>
          )}
        </div>
      </div>

      {/* Title */}
      <h2 className="text-sm font-medium text-[var(--color-foreground)]">
        {/* The whole card is clickable; this button is the same action for the keyboard. */}
        <button
          type="button"
          aria-pressed={selected}
          className="line-clamp-2 w-full cursor-pointer text-left break-words"
        >
          {memory.title}
        </button>
      </h2>

      {/* Content preview */}
      <p className="line-clamp-2 text-xs leading-relaxed break-words text-[var(--color-muted-foreground)]">
        {memory.content}
      </p>

      {/* Tags */}
      {memory.tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {memory.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="flex items-center gap-0.5 rounded bg-[var(--brain-surface)] px-1.5 py-0.5 text-xs text-[var(--color-muted-foreground)]"
            >
              <Tag size={8} aria-hidden />
              {tag}
            </span>
          ))}
          {memory.tags.length > 3 && (
            <span className="text-xs text-[var(--color-muted-foreground)]">
              +{memory.tags.length - 3}
            </span>
          )}
        </div>
      )}

      {/* Footer */}
      <div className="flex items-center gap-1.5 text-xs text-[var(--color-muted-foreground)]">
        <Clock size={11} aria-hidden />
        {date}
        {memory.source && (
          <>
            <span aria-hidden className="mx-1">
              ·
            </span>
            <span className="truncate">{memorySource(memory.source_type)}</span>
          </>
        )}
      </div>
    </article>
  );
}
