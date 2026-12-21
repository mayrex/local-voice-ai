'use client';

import { CheckCircle, Clock, PencilSimple, Tag, Trash } from '@phosphor-icons/react';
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

const CATEGORY_COLORS: Record<string, string> = {
  episodic: 'var(--brain-category-episodic)',
  semantic: 'var(--brain-category-semantic)',
  procedural: 'var(--brain-category-procedural)',
  preference: 'var(--brain-category-preference)',
  project: 'var(--brain-category-project)',
};

const CATEGORY_LABELS: Record<string, string> = {
  episodic: 'Evento',
  semantic: 'Concetto',
  procedural: 'Procedura',
  preference: 'Preferenza',
  project: 'Progetto',
};

interface MemoryCardProps {
  memory: Memory;
  onEdit?: (m: Memory) => void;
  onDelete?: (id: string) => void;
  onSelect?: (m: Memory) => void;
  selected?: boolean;
}

export function MemoryCard({ memory, onEdit, onDelete, onSelect, selected }: MemoryCardProps) {
  const accent = CATEGORY_COLORS[memory.category] || 'var(--brain-accent)';
  const label = CATEGORY_LABELS[memory.category] || memory.category;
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
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-text)]',
        selected
          ? 'border-[var(--brain-accent)] bg-[var(--brain-surface-hover)]'
          : 'border-[var(--brain-border)] bg-[var(--brain-surface)] hover:bg-[var(--brain-surface-hover)]'
      )}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onSelect?.(memory);
      }}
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
            />
          )}
        </div>
        <div
          className="flex shrink-0 items-center gap-1 opacity-50 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
          onClick={(e) => e.stopPropagation()}
        >
          {onEdit && (
            <button
              onClick={() => onEdit(memory)}
              className="flex h-7 w-7 items-center justify-center rounded text-[var(--color-muted-foreground)] hover:bg-[var(--brain-surface)] hover:text-[var(--color-foreground)] focus-visible:outline-2"
              aria-label="Modifica"
            >
              <PencilSimple size={12} />
            </button>
          )}
          {onDelete && (
            <button
              onClick={() => onDelete(memory.id)}
              className="flex h-7 w-7 items-center justify-center rounded text-[var(--color-muted-foreground)] hover:bg-[var(--brain-error)]/10 hover:text-[var(--brain-error)] focus-visible:outline-2"
              aria-label="Elimina"
            >
              <Trash size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Title */}
      <h3 className="line-clamp-1 text-sm font-medium text-[var(--color-foreground)]">
        {memory.title}
      </h3>

      {/* Content preview */}
      <p className="line-clamp-2 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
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
              <Tag size={8} />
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
        <Clock size={11} />
        {date}
        {memory.source && (
          <>
            <span className="mx-1 opacity-30">·</span>
            <span className="truncate opacity-70">{memory.source_type}</span>
          </>
        )}
      </div>
    </article>
  );
}
