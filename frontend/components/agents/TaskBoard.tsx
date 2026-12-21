'use client';

import { useEffect, useState } from 'react';
import { Clock } from '@phosphor-icons/react';
import { fetchJson } from '@/lib/fetch-json';

export interface Run {
  id: string;
  title: string;
  status: 'PENDING' | 'RUNNING' | 'REVIEW' | 'COMPLETED' | 'FAILED';
  agent_id?: string;
  agent_name?: string;
  created_at: string;
  updated_at?: string;
  user_request?: string;
}

function statusColor(status: Run['status']): string {
  switch (status) {
    case 'PENDING':
      return 'text-yellow-500';
    case 'RUNNING':
      return 'text-violet-400 animate-pulse';
    case 'REVIEW':
      return 'text-blue-400';
    case 'COMPLETED':
      return 'text-green-500';
    case 'FAILED':
      return 'text-red-500';
    default:
      return 'text-gray-500';
  }
}

function columnBorderColor(status: Run['status']): string {
  switch (status) {
    case 'PENDING':
      return 'border-yellow-500/30';
    case 'RUNNING':
      return 'border-violet-400/30';
    case 'REVIEW':
      return 'border-blue-400/30';
    case 'COMPLETED':
      return 'border-green-500/30';
    case 'FAILED':
      return 'border-red-500/30';
    default:
      return 'border-[var(--brain-border)]';
  }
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

const COLUMNS: { status: Run['status']; label: string }[] = [
  { status: 'PENDING', label: 'In attesa' },
  { status: 'RUNNING', label: 'In esecuzione' },
  { status: 'REVIEW', label: 'Revisione' },
  { status: 'COMPLETED', label: 'Completati' },
  { status: 'FAILED', label: 'Falliti' },
];

interface TaskBoardProps {
  onSelectRun?: (run: Run) => void;
}

export function TaskBoard({ onSelectRun }: TaskBoardProps) {
  const [runs, setRuns] = useState<Run[]>([]);

  useEffect(() => {
    const fetchRuns = () => {
      fetchJson<Run[] | { items?: Run[] }>('/api/runs')
        .then((d) => setRuns(Array.isArray(d) ? d : (d.items ?? [])))
        .catch(console.error);
    };
    fetchRuns();
    const id = setInterval(fetchRuns, 5000);
    return () => clearInterval(id);
  }, []);

  const grouped = COLUMNS.map(({ status, label }) => ({
    status,
    label,
    items: runs.filter((r) => r.status === status),
  }));

  // Five empty columns read as noise: one sentence says the same thing.
  if (runs.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-[var(--brain-border)] px-4 py-6 text-center text-sm text-[var(--color-muted-foreground)]">
        Nessuna missione per ora. Avviane una con “Nuova missione”.
      </p>
    );
  }

  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {grouped.map(({ status, label, items }) => (
        <div
          key={status}
          className={`flex min-w-[180px] flex-1 flex-col gap-2 rounded-xl border ${columnBorderColor(status)} bg-[var(--brain-surface)] p-3`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-medium ${statusColor(status)}`}>{label}</span>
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
                {run.agent_name && (
                  <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                    {run.agent_name}
                  </p>
                )}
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
