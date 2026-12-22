'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, FloppyDisk } from '@phosphor-icons/react';
import type { Agent } from '@/components/agents/AgentCard';
import type { Run } from '@/components/agents/TaskBoard';
import { LoadError } from '@/components/shared/load-error';
import { PageHeader } from '@/components/shared/page-header';
import { IF_IT_PERSISTS } from '@/lib/copy';
import { fetchJson, sendOk } from '@/lib/fetch-json';
import { agentRole, runStatus } from '@/lib/run-status';

export function AgentInspector() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const routeId = params?.id as string | undefined;
  // Exported links use /agents/_?id=<id>; a real /agents/<id> path still works under `next dev`.
  const agentId = routeId && routeId !== '_' ? routeId : (searchParams.get('id') ?? '');

  const [agent, setAgent] = useState<Agent | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState('');

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [enabled, setEnabled] = useState(true);

  const fetchAgent = useCallback(() => {
    if (!agentId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(false);
    Promise.all([
      // A 404 means the agent does not exist; anything else means Jarvis did not answer.
      fetch(`/api/agents/${encodeURIComponent(agentId)}`).then((r) => {
        if (r.status === 404) return null;
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<Agent>;
      }),
      fetchJson<Run[]>('/api/runs'),
    ])
      .then(([agentData, allRuns]) => {
        setAgent(agentData);
        if (agentData) {
          setName(agentData.name);
          setDescription(agentData.description ?? '');
          setSystemPrompt(agentData.system_prompt ?? '');
          setEnabled(agentData.enabled);
        }
        setRuns(allRuns.filter((r) => r.agent_ids?.includes(agentId)).slice(0, 20));
      })
      .catch((e) => {
        console.error(e);
        setLoadError(true);
      })
      .finally(() => setLoading(false));
  }, [agentId]);

  useEffect(() => {
    fetchAgent();
  }, [fetchAgent]);

  const handleSave = async () => {
    if (!agentId) return;
    setSaving(true);
    setSaveError('');
    try {
      await sendOk(`/api/agents/${encodeURIComponent(agentId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, description, system_prompt: systemPrompt, enabled }),
      });
      setAgent((a) => a && { ...a, name, description, system_prompt: systemPrompt, enabled });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      console.error(err);
      setSaveError('Modifiche non salvate. Riprova tra poco. ' + IF_IT_PERSISTS);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <p className="text-sm text-[var(--color-muted-foreground)]">Carico…</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-xl p-6">
        <h1 className="mb-4 text-xl font-semibold text-[var(--color-foreground)]">Agente</h1>
        <LoadError what="l’agente" onRetry={fetchAgent} />
      </div>
    );
  }

  if (!agent) {
    return (
      <div className="p-6">
        <div className="max-w-md rounded-xl border border-[var(--brain-border)] bg-[var(--brain-surface)] p-6">
          <h1 className="text-base font-semibold text-[var(--color-foreground)]">
            Agente non trovato
          </h1>
          <p className="mt-2 text-sm text-[var(--color-muted-foreground)]">
            {agentId ? 'Questo agente non esiste più.' : 'Nessun agente selezionato.'}
          </p>
          <Link
            href="/agents"
            className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-[var(--brand-text)] hover:underline"
          >
            <ArrowLeft size={14} aria-hidden />
            Torna agli agenti
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 pb-20">
      <div className="mx-auto max-w-3xl">
        <button
          type="button"
          onClick={() => router.back()}
          className="mb-4 flex items-center gap-2 text-sm text-[var(--color-muted-foreground)] transition-colors hover:text-[var(--color-foreground)]"
        >
          <ArrowLeft size={14} aria-hidden />
          Indietro
        </button>

        <PageHeader
          title={agent.name}
          description={agentRole(agent.role)}
          action={
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-2 rounded-lg bg-[var(--brain-accent)] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--brain-accent-hover)] disabled:opacity-50"
            >
              <FloppyDisk size={14} aria-hidden />
              {saved ? 'Salvato!' : saving ? 'Salvo…' : 'Salva'}
            </button>
          }
        />

        {saveError && (
          <p role="alert" className="mb-4 text-sm text-[var(--brain-error)]">
            {saveError}
          </p>
        )}

        <div className="flex flex-col gap-6">
          {/* Status + meta */}
          <div className="flex flex-wrap gap-4 rounded-xl border border-[var(--brain-border)] bg-[var(--brain-surface)] p-4">
            {agent.provider && (
              <div>
                <p className="text-xs text-[var(--color-muted-foreground)]">Fornitore</p>
                <p className="text-sm text-[var(--color-foreground)]">{agent.provider}</p>
              </div>
            )}
            {agent.model && (
              <div>
                <p className="text-xs text-[var(--color-muted-foreground)]">Modello</p>
                <p className="text-sm text-[var(--color-foreground)]">{agent.model}</p>
              </div>
            )}
            <div>
              <p className="text-xs text-[var(--color-muted-foreground)]">Abilitato</p>
              <label className="relative inline-flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  aria-label="Agente abilitato"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden
                  className={`inline-block h-4 w-8 rounded-full outline-offset-2 outline-[var(--ring)] transition-colors peer-focus-visible:outline-2 ${enabled ? 'bg-[var(--brain-accent)]' : 'bg-white/20'}`}
                >
                  <span
                    className={`mt-0.5 ml-0.5 block h-3 w-3 rounded-full bg-white shadow transition-transform ${enabled ? 'translate-x-4' : 'translate-x-0'}`}
                  />
                </span>
                <span className="text-[var(--color-foreground)]">{enabled ? 'Sì' : 'No'}</span>
              </label>
            </div>
          </div>

          {/* Editable fields */}
          <div className="flex flex-col gap-4">
            <div>
              <label
                htmlFor="agent-field-1"
                className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
              >
                Nome
              </label>
              <input
                id="agent-field-1"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] focus:border-[var(--brand-text)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="agent-field-2"
                className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
              >
                Descrizione
              </label>
              <input
                id="agent-field-2"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] focus:border-[var(--brand-text)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="agent-field-3"
                className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
              >
                Istruzioni di sistema
              </label>
              <textarea
                id="agent-field-3"
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                rows={8}
                className="w-full rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 font-mono text-xs text-[var(--color-foreground)] focus:border-[var(--brand-text)] focus:outline-none"
              />
            </div>
          </div>

          {/* Tools */}
          {agent.tool_names && agent.tool_names.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium text-[var(--color-muted-foreground)]">
                Strumenti ({agent.tool_names.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {agent.tool_names.map((tool) => (
                  <span
                    key={tool}
                    className="rounded-full border border-[var(--brain-border)] bg-[var(--brain-surface)] px-2 py-0.5 text-xs text-[var(--color-foreground)]"
                  >
                    {tool}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Run history */}
          <div>
            <p className="mb-2 text-xs font-medium text-[var(--color-muted-foreground)]">
              Missioni recenti ({runs.length})
            </p>
            {runs.length === 0 ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                Nessuna missione recente.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[var(--brain-border)]">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[var(--brain-border)] bg-[var(--brain-surface)]">
                      <th className="px-4 py-2 text-left text-xs font-medium text-[var(--color-muted-foreground)]">
                        Titolo
                      </th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-[var(--color-muted-foreground)]">
                        Stato
                      </th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-[var(--color-muted-foreground)]">
                        Data
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {runs.map((run) => (
                      <tr
                        key={run.id}
                        className="border-b border-[var(--brain-border)] last:border-0"
                      >
                        <td className="px-4 py-2 text-[var(--color-foreground)]">{run.title}</td>
                        <td
                          className="px-4 py-2 text-xs"
                          style={{ color: runStatus(run.status).color }}
                        >
                          {runStatus(run.status).label}
                        </td>
                        <td className="px-4 py-2 text-xs text-[var(--color-muted-foreground)]">
                          {new Date(run.created_at).toLocaleDateString('it-IT')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
