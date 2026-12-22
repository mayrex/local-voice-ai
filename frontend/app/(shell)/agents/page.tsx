'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, X } from '@phosphor-icons/react';
import { ActivityFeed } from '@/components/agents/ActivityFeed';
import { AgentCard } from '@/components/agents/AgentCard';
import type { Agent } from '@/components/agents/AgentCard';
import { RunInspector } from '@/components/agents/RunInspector';
import { TaskBoard } from '@/components/agents/TaskBoard';
import type { Run } from '@/components/agents/TaskBoard';
import { ActionNotice, LoadError } from '@/components/shared/load-error';
import { Modal } from '@/components/shared/modal';
import { PageHeader } from '@/components/shared/page-header';
import { IF_IT_PERSISTS } from '@/lib/copy';
import { fetchJson, sendOk } from '@/lib/fetch-json';
import { TEAM_LABELS, isActiveRun, runStatus } from '@/lib/run-status';

const TEAM_TEMPLATES = [
  ...Object.entries(TEAM_LABELS).map(([value, label]) => ({ value, label })),
  { value: '', label: 'Personalizzato' },
];

export default function AgentsPage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRun, setSelectedRun] = useState<string | null>(null);
  const [showMissionModal, setShowMissionModal] = useState(false);
  const [userRequest, setUserRequest] = useState('');
  const [teamTemplate, setTeamTemplate] = useState('research_team');
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [missionError, setMissionError] = useState('');

  const fetchData = useCallback(() => {
    setLoadError(false);
    const failed = () => {
      setLoadError(true);
      return [];
    };
    Promise.all([
      fetchJson<Agent[] | { items?: Agent[] }>('/api/agents').catch(failed),
      fetchJson<Run[] | { items?: Run[] }>('/api/runs').catch(failed),
    ]).then(([agentData, runData]) => {
      setAgents(Array.isArray(agentData) ? agentData : (agentData.items ?? []));
      setRuns(Array.isArray(runData) ? runData : (runData.items ?? []));
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    fetchData();
    // Missions advance on their own; one poll feeds both "Missioni attive" and the board.
    const id = setInterval(() => {
      fetchJson<Run[]>('/api/runs').then(setRuns).catch(console.error);
    }, 5000);
    return () => clearInterval(id);
  }, [fetchData]);

  const activeRuns = runs.filter((r) => isActiveRun(r.status));

  const handleStartMission = async () => {
    if (!userRequest.trim()) return;
    setSubmitting(true);
    setMissionError('');
    try {
      await sendOk('/api/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: userRequest.slice(0, 60),
          user_request: userRequest,
          team_template: teamTemplate || null,
        }),
      });
      setShowMissionModal(false);
      setUserRequest('');
      fetchData();
    } catch (err) {
      console.error(err);
      setMissionError('Missione non avviata. Riprova tra poco. ' + IF_IT_PERSISTS);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-6 pb-20">
      <div className="mx-auto max-w-6xl">
        <PageHeader
          title="Agenti"
          description="Monitora e gestisci gli agenti AI e le missioni attive"
          action={
            <button
              onClick={() => setShowMissionModal(true)}
              disabled={loadError}
              className="flex items-center gap-2 rounded-lg bg-[var(--brain-accent)] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--brain-accent-hover)] disabled:opacity-50"
            >
              <Plus size={14} weight="bold" />
              Nuova missione
            </button>
          }
        />

        {loadError ? (
          <LoadError what="gli agenti" onRetry={fetchData} />
        ) : loading ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">Carico…</p>
        ) : (
          <div className="flex flex-col gap-6">
            {/* Agent grid + active runs */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Agents */}
              <div className="lg:col-span-2">
                <h2 className="mb-3 text-sm font-medium text-[var(--color-muted-foreground)]">
                  Agenti ({agents.length})
                </h2>
                {agents.length === 0 ? (
                  <p className="text-sm text-[var(--color-muted-foreground)]">
                    Nessun agente registrato.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {agents.map((agent) => (
                      <Link
                        key={agent.id}
                        href={`/agents/_?id=${encodeURIComponent(agent.id)}`}
                        className="block min-w-0 rounded-xl"
                      >
                        <AgentCard agent={agent} />
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* Active runs */}
              <div>
                <h2 className="mb-3 text-sm font-medium text-[var(--color-muted-foreground)]">
                  Missioni attive ({activeRuns.length})
                </h2>
                <div className="flex flex-col gap-2">
                  {activeRuns.length === 0 ? (
                    <p className="text-sm text-[var(--color-muted-foreground)]">
                      Nessuna missione attiva.
                    </p>
                  ) : (
                    activeRuns.map((run) => (
                      <button
                        key={run.id}
                        onClick={() => setSelectedRun(run.id)}
                        className="flex w-full items-start gap-2 rounded-xl border border-[var(--brain-border)] bg-[var(--brain-surface)] p-3 text-left transition-colors hover:border-[var(--brain-accent)]"
                      >
                        <span
                          aria-hidden
                          className="mt-1.5 size-2 shrink-0 rounded-full"
                          style={{ background: runStatus(run.status).color }}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium break-words text-[var(--color-foreground)]">
                            {run.title}
                          </p>
                          <p className="text-xs text-[var(--color-muted-foreground)]">
                            {runStatus(run.status).label}
                          </p>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Task Board */}
            <div>
              <h2 className="mb-3 text-sm font-medium text-[var(--color-muted-foreground)]">
                Bacheca delle missioni
              </h2>
              <TaskBoard runs={runs} onSelectRun={(run) => setSelectedRun(run.id)} />
            </div>

            {/* Activity Feed */}
            <div>
              <h2 className="mb-3 text-sm font-medium text-[var(--color-muted-foreground)]">
                Registro
              </h2>
              <ActivityFeed />
            </div>
          </div>
        )}
      </div>

      {/* Run Inspector */}
      {selectedRun && (
        <RunInspector
          runId={selectedRun}
          onClose={() => setSelectedRun(null)}
          onDeleted={() => {
            setSelectedRun(null);
            fetchData();
          }}
        />
      )}

      {/* New Mission Modal */}
      {showMissionModal && (
        <Modal onClose={() => setShowMissionModal(false)} labelledBy="mission-modal-title">
          <div className="relative w-full rounded-2xl border border-[var(--brain-border)] bg-[var(--color-background)] p-6 shadow-2xl">
            <button
              onClick={() => setShowMissionModal(false)}
              aria-label="Chiudi"
              className="absolute top-4 right-4 rounded-lg p-1 text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
            >
              <X size={18} aria-hidden />
            </button>

            <h2
              id="mission-modal-title"
              className="mb-4 text-base font-semibold text-[var(--color-foreground)]"
            >
              Nuova missione
            </h2>

            <div className="flex flex-col gap-4">
              <div>
                <label
                  htmlFor="mission-1"
                  className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                >
                  Richiesta
                </label>
                <textarea
                  id="mission-1"
                  value={userRequest}
                  onChange={(e) => setUserRequest(e.target.value)}
                  rows={4}
                  placeholder="Descrivi la missione per gli agenti…"
                  className="w-full rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus:border-[var(--brand-text)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="mission-2"
                  className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                >
                  Squadra di agenti
                </label>
                <select
                  id="mission-2"
                  value={teamTemplate}
                  onChange={(e) => setTeamTemplate(e.target.value)}
                  className="w-full rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] focus:border-[var(--brand-text)] focus:outline-none"
                >
                  {TEAM_TEMPLATES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              {missionError && <ActionNotice text={missionError} />}

              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setShowMissionModal(false)}
                  className="rounded-lg border border-[var(--brain-border)] px-4 py-2 text-sm text-[var(--color-muted-foreground)] transition-colors hover:text-[var(--color-foreground)]"
                >
                  Annulla
                </button>
                <button
                  onClick={handleStartMission}
                  disabled={submitting || !userRequest.trim()}
                  className="rounded-lg bg-[var(--brain-accent)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--brain-accent-hover)] disabled:opacity-50"
                >
                  {submitting ? 'Avvio…' : 'Avvia'}
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
