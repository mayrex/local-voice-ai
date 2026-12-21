'use client';

import { useEffect, useState } from 'react';
import { Trash, X } from '@phosphor-icons/react';
import { ActionNotice } from '@/components/shared/load-error';
import { Modal } from '@/components/shared/modal';
import { fetchJson, sendOk } from '@/lib/fetch-json';
import type { Run } from './TaskBoard';

interface RunDetail extends Run {
  output?: string;
  error?: string;
  steps?: { agent: string; action: string; result?: string; timestamp: string }[];
  team_template?: string;
}

function statusColor(status: string): string {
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

interface RunInspectorProps {
  runId: string;
  onClose: () => void;
  onDeleted?: () => void;
}

export function RunInspector({ runId, onClose, onDeleted }: RunInspectorProps) {
  const [run, setRun] = useState<RunDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    const fetchRun = () => {
      fetchJson<RunDetail>(`/api/runs/${encodeURIComponent(runId)}`)
        .then(setRun)
        .catch(console.error)
        .finally(() => setLoading(false));
    };
    fetchRun();
    const id = setInterval(fetchRun, 3000);
    return () => clearInterval(id);
  }, [runId]);

  const handleDelete = async () => {
    if (!confirm('Eliminare questa missione?')) return;
    setDeleteError('');
    try {
      await sendOk(`/api/runs/${encodeURIComponent(runId)}`, { method: 'DELETE' });
    } catch (e) {
      console.error(e);
      setDeleteError('Missione non eliminata. Riprova.');
      return;
    }
    onDeleted?.();
    onClose();
  };

  return (
    <Modal
      onClose={onClose}
      labelledBy="run-inspector-title"
      dismissOnBackdrop
      className="max-w-2xl"
    >
      <div className="relative w-full rounded-2xl border border-[var(--brain-border)] bg-[var(--color-background)] p-6 shadow-2xl">
        <button
          onClick={onClose}
          aria-label="Chiudi"
          className="absolute top-4 right-4 rounded-lg p-1 text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
        >
          <X size={18} aria-hidden />
        </button>

        {loading ? (
          <p id="run-inspector-title" className="text-sm text-[var(--color-muted-foreground)]">
            Carico…
          </p>
        ) : !run ? (
          <p id="run-inspector-title" className="text-sm text-[var(--brain-error)]">
            Missione non trovata.
          </p>
        ) : (
          <>
            <h2
              id="run-inspector-title"
              className="pr-8 text-base font-semibold text-[var(--color-foreground)]"
            >
              {run.title}
            </h2>
            <div className="mt-1 flex items-center gap-3">
              <span className={`text-xs font-medium ${statusColor(run.status)}`}>{run.status}</span>
              {run.agent_name && (
                <span className="text-xs text-[var(--color-muted-foreground)]">
                  {run.agent_name}
                </span>
              )}
              {run.team_template && (
                <span className="rounded-full bg-[var(--brain-accent)]/20 px-2 py-0.5 text-xs text-[var(--brand-text)]">
                  {run.team_template}
                </span>
              )}
            </div>

            {run.user_request && (
              <div className="mt-4">
                <p className="mb-1 text-xs font-medium text-[var(--color-muted-foreground)]">
                  Richiesta
                </p>
                <p className="rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] p-3 text-sm text-[var(--color-foreground)]">
                  {run.user_request}
                </p>
              </div>
            )}

            {run.output && (
              <div className="mt-4">
                <p className="mb-1 text-xs font-medium text-[var(--color-muted-foreground)]">
                  Output
                </p>
                <pre className="max-h-40 overflow-y-auto rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] p-3 text-xs whitespace-pre-wrap text-[var(--color-foreground)]">
                  {run.output}
                </pre>
              </div>
            )}

            {run.error && (
              <div className="mt-4">
                <p className="mb-1 text-xs font-medium text-red-400">Errore</p>
                <pre className="max-h-32 overflow-y-auto rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs whitespace-pre-wrap text-red-400">
                  {run.error}
                </pre>
              </div>
            )}

            {run.steps && run.steps.length > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-xs font-medium text-[var(--color-muted-foreground)]">
                  Passi ({run.steps.length})
                </p>
                <div className="flex max-h-48 flex-col gap-2 overflow-y-auto">
                  {run.steps.map((step, i) => (
                    <div
                      key={i}
                      className="rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] p-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-violet-400">{step.agent}</span>
                        <span className="text-xs text-[var(--color-muted-foreground)]">
                          {new Date(step.timestamp).toLocaleTimeString('it-IT')}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--color-foreground)]">{step.action}</p>
                      {step.result && (
                        <p className="mt-0.5 text-xs text-[var(--color-muted-foreground)]">
                          {step.result}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-3">
              {deleteError && <ActionNotice text={deleteError} />}
              <button
                onClick={handleDelete}
                className="flex items-center gap-2 rounded-lg border border-[var(--brain-error)]/40 px-3 py-2 text-xs text-[var(--brain-error)] transition-colors hover:bg-[var(--brain-error)]/10"
              >
                <Trash size={14} />
                Elimina missione
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
