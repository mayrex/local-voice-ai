'use client';

import { useEffect, useState } from 'react';
import { Trash, X } from '@phosphor-icons/react';
import { useConfirm } from '@/components/shared/confirm-dialog';
import { ActionNotice, LoadError } from '@/components/shared/load-error';
import { Modal } from '@/components/shared/modal';
import { fetchJson, sendOk } from '@/lib/fetch-json';
import { TEAM_LABELS, runStatus } from '@/lib/run-status';
import type { Run } from './TaskBoard';

// Same field names as GET /api/runs/{id} (local_voice_ai/api_agents.py).
interface RunTask {
  id: string;
  title: string;
  agent_id: string;
  status: string;
  output?: string | null;
  error?: string | null;
}

interface RunDetail extends Run {
  tasks?: RunTask[];
}

interface RunInspectorProps {
  runId: string;
  onClose: () => void;
  onDeleted?: () => void;
}

export function RunInspector({ runId, onClose, onDeleted }: RunInspectorProps) {
  const [run, setRun] = useState<RunDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const { confirm, confirmDialog } = useConfirm();
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    const fetchRun = () => {
      fetchJson<RunDetail>(`/api/runs/${encodeURIComponent(runId)}`)
        .then((d) => {
          setRun(d);
          setLoadError(false);
        })
        .catch((e) => {
          console.error(e);
          setLoadError(true);
        })
        .finally(() => setLoading(false));
    };
    fetchRun();
    const id = setInterval(fetchRun, 3000);
    return () => clearInterval(id);
  }, [runId]);

  const handleDelete = async () => {
    if (!(await confirm({ title: 'Eliminare questa missione?' }))) return;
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
          <div className="pr-8">
            <h2 id="run-inspector-title" className="sr-only">
              Missione
            </h2>
            <LoadError what="la missione" />
          </div>
        ) : (
          <>
            <h2
              id="run-inspector-title"
              className="pr-8 text-base font-semibold text-[var(--color-foreground)]"
            >
              {run.title}
            </h2>
            <div className="mt-1 flex items-center gap-3">
              <span className="text-xs font-medium" style={{ color: runStatus(run.status).color }}>
                {runStatus(run.status).label}
              </span>
              {loadError && (
                <span role="status" className="text-xs text-[var(--color-muted-foreground)]">
                  Aggiornamento in pausa: Jarvis non risponde.
                </span>
              )}
              {run.team_template && (
                <span className="rounded-full bg-[var(--brain-accent)]/20 px-2 py-0.5 text-xs text-[var(--brand-text)]">
                  {TEAM_LABELS[run.team_template] ?? run.team_template}
                </span>
              )}
            </div>

            {run.description && (
              <div className="mt-4">
                <p className="mb-1 text-xs font-medium text-[var(--color-muted-foreground)]">
                  Richiesta
                </p>
                <p className="rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] p-3 text-sm break-words whitespace-pre-wrap text-[var(--color-foreground)]">
                  {run.description}
                </p>
              </div>
            )}

            {run.final_output ? (
              <div className="mt-4">
                <p className="mb-1 text-xs font-medium text-[var(--color-muted-foreground)]">
                  Risultato
                </p>
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Risultato"
                  className="max-h-[40dvh] overflow-y-auto rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] p-3 text-sm leading-relaxed break-words whitespace-pre-wrap text-[var(--color-foreground)]"
                >
                  {run.final_output}
                </div>
              </div>
            ) : (
              run.status === 'COMPLETED' && (
                <p className="mt-4 text-sm text-[var(--color-muted-foreground)]">
                  La missione è finita senza un risultato scritto.
                </p>
              )
            )}

            {run.tasks && run.tasks.length > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-xs font-medium text-[var(--color-muted-foreground)]">
                  Attività ({run.tasks.length})
                </p>
                <ul className="divide-y divide-[var(--brain-border)] rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)]">
                  {run.tasks.map((task) => (
                    <li key={task.id} className="p-3 text-xs">
                      <div className="flex items-start justify-between gap-3">
                        <span className="min-w-0 font-medium break-words text-[var(--color-foreground)]">
                          {task.title}
                        </span>
                        <span className="shrink-0" style={{ color: runStatus(task.status).color }}>
                          {runStatus(task.status).label}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[var(--color-muted-foreground)]">{task.agent_id}</p>
                      {task.error && (
                        <p className="mt-1 break-words text-[var(--brain-error)]">{task.error}</p>
                      )}
                      {task.output && (
                        <details className="mt-1">
                          <summary className="cursor-pointer text-[var(--brand-text)]">
                            Mostra il testo prodotto
                          </summary>
                          <p className="mt-1 break-words whitespace-pre-wrap text-[var(--color-foreground)]">
                            {task.output}
                          </p>
                        </details>
                      )}
                    </li>
                  ))}
                </ul>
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
      {confirmDialog}
    </Modal>
  );
}
