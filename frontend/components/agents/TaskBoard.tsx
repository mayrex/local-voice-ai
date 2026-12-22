'use client';

import { Clock } from '@phosphor-icons/react';

// Same field names as GET /api/runs (local_voice_ai/api_agents.py).
export interface Run {
  id: string;
  title: string;
  description?: string;
  status: string;
  agent_ids?: string[];
  team_template?: string | null;
  created_at: string;
  final_output?: string | null;
}

function elapsedTime(createdAt: string): string {
  const diff = Date.now() - new Date(createdAt).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'ora';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}g`;
}

const COLUMNS: { label: string; color: string; statuses: string[] }[] = [
  {
    label: 'In attesa',
    color: 'var(--brain-warning)',
    statuses: ['PENDING', 'PLANNING', 'READY', 'BLOCKED', 'WAITING_APPROVAL'],
  },
  { label: 'In esecuzione', color: 'var(--brand-text)', statuses: ['RUNNING'] },
  { label: 'In revisione', color: 'var(--brand-text)', statuses: ['REVIEW'] },
  { label: 'Completate', color: 'var(--brain-success)', statuses: ['COMPLETED'] },
  { label: 'Fallite', color: 'var(--brain-error)', statuses: ['FAILED'] },
];

interface TaskBoardProps {
  runs: Run[];
  onSelectRun?: (run: Run) => void;
}

export function TaskBoard({ runs, onSelectRun }: TaskBoardProps) {
  const grouped = COLUMNS.map((column) => ({
    ...column,
    items: runs.filter((r) => column.statuses.includes(r.status)),
  }));

  // Five empty columns read as noise: one sentence says the same thing.
  if (grouped.every((column) => column.items.length === 0)) {
    return (
      <p className="rounded-xl border border-dashed border-[var(--brain-border)] px-4 py-6 text-center text-sm text-[var(--color-muted-foreground)]">
        Nessuna missione per ora. Avviane una con “Nuova missione”.
      </p>
    );
  }

  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {grouped.map(({ label, color, items }) => (
        <div
          key={label}
          className="flex min-w-[180px] flex-1 flex-col gap-2 rounded-xl border border-[var(--brain-border)] bg-[var(--brain-surface)] p-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-medium" style={{ color }}>
              {label}
            </h3>
            <span className="text-xs text-[var(--color-muted-foreground)]">{items.length}</span>
          </div>
          <div className="flex flex-col gap-2">
            {items.map((run) => (
              <button
                type="button"
                key={run.id}
                onClick={() => onSelectRun?.(run)}
                className="w-full cursor-pointer rounded-lg border border-[var(--brain-border)] bg-[var(--color-background)] p-2 text-left transition-colors hover:border-[var(--brain-accent)]"
              >
                <p className="line-clamp-2 text-xs font-medium text-[var(--color-foreground)]">
                  {run.title}
                </p>
                <div className="mt-1 flex items-center gap-1 text-xs text-[var(--color-muted-foreground)]">
                  <Clock size={10} aria-hidden />
                  <span>{elapsedTime(run.created_at)}</span>
                </div>
              </button>
            ))}
            {items.length === 0 && (
              <p className="py-2 text-center text-xs text-[var(--color-muted-foreground)]">Vuoto</p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
