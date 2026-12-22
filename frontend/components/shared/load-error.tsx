import { WarningCircle } from '@phosphor-icons/react';
import { IF_IT_PERSISTS } from '@/lib/copy';

interface LoadErrorProps {
  /** What failed to load, e.g. "le memorie". */
  what: string;
  onRetry?: () => void;
}

/** Inline notice for a list or panel whose data could not be loaded. */
export function LoadError({ what, onRetry }: LoadErrorProps) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--brain-error)]/40 bg-[var(--brain-error)]/10 px-4 py-3 text-sm text-[var(--color-foreground)]"
    >
      <WarningCircle size={16} aria-hidden className="shrink-0 text-[var(--brain-error)]" />
      <p className="min-w-0 flex-1 basis-48">
        Non riesco a caricare {what}. {IF_IT_PERSISTS}
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-lg border border-[var(--brain-border)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--brain-surface-hover)]"
        >
          Riprova
        </button>
      )}
    </div>
  );
}

/** One-line result of a failed (or finished) action, shown where the action lives. */
export function ActionNotice({ tone = 'error', text }: { tone?: 'ok' | 'error'; text: string }) {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className="text-sm"
      style={{ color: tone === 'error' ? 'var(--brain-error)' : 'var(--brain-success)' }}
    >
      {text}
    </p>
  );
}
