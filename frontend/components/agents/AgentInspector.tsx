'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, FloppyDisk } from '@phosphor-icons/react';
import { statusLabel } from '@/components/agents/AgentCard';
import type { Run } from '@/components/agents/TaskBoard';
import { PageHeader } from '@/components/shared/page-header';
import { IF_IT_PERSISTS } from '@/lib/copy';

interface AgentDetail {
  id: string;
  name: string;
  role: string;
  description?: string;
  system_prompt?: string;
  provider?: string;
  model?: string;
  tools?: string[];
  enabled: boolean;
  status: string;
  last_activity?: string;
}

function statusColor(status: string): string {
  switch (status) {
    case 'IDLE':
      return 'text-gray-500';
    case 'WORKING':
      return 'text-violet-400';
    case 'COMPLETED':
      return 'text-green-500';
    case 'ERROR':
      return 'text-red-500';
    default:
      return 'text-gray-500';
  }
}

export function AgentInspector() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const routeId = params?.id as string | undefined;
  // Exported links use /agents/_?id=<id>; a real /agents/<id> path still works under `next dev`.
  const agentId = routeId && routeId !== '_' ? routeId : (searchParams.get('id') ?? '');

  const [agent, setAgent] = useState<AgentDetail | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState('');

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    if (!agentId) {
      setLoading(false);
      return;
    }
    Promise.all([
      fetch(`/api/agents/${encodeURIComponent(agentId)}`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch('/api/runs')
        .then((r) => r.json())
        .catch(() => []),
    ]).then(([agentData, runData]) => {
      if (agentData) {
        setAgent(agentData);
        setName(agentData.name ?? '');
        setDescription(agentData.description ?? '');
        setSystemPrompt(agentData.system_prompt ?? '');
        setEnabled(agentData.enabled ?? true);
      }
      const allRuns: Run[] = Array.isArray(runData) ? runData : (runData.items ?? []);
      setRuns(allRuns.filter((r) => r.agent_id === agentId).slice(0, 20));
      setLoading(false);
    });
  }, [agentId]);

  const handleSave = async () => {
    if (!agentId) return;
    setSaving(true);
    setSaveError('');
    try {
      const res = await fetch(`/api/agents/${encodeURIComponent(agentId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, description, system_prompt: systemPrompt, enabled }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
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

  if (!agent) {
    return (
      <div className="p-6">
        <div className="max-w-md rounded-xl border border-[var(--brain-border)] bg-[var(--brain-surface)] p-6">
          <h1 className="text-base font-semibold text-[var(--color-foreground)]">
            Agente non trovato
          </h1>
          <p className="mt-2 text-sm text-[var(--color-muted-foreground)]">
            {agentId
              ? 'Questo agente non esiste più oppure Jarvis non è raggiungibile.'
              : 'Nessun agente selezionato.'}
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
    <div className="p-6">
      <div className="max-w-3xl">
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
          description={agent.role}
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
            <div>
              <p className="text-xs text-[var(--color-muted-foreground)]">Stato</p>
              <p className={`text-sm font-medium ${statusColor(agent.status)}`}>
                {statusLabel(agent.status)}
              </p>
            </div>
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
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="sr-only"
                />
                <span
                  className={`inline-block h-4 w-8 rounded-full transition-colors ${enabled ? 'bg-[var(--brain-accent)]' : 'bg-gray-600'}`}
                >
                  <span
                    className={`mt-0.5 ml-0.5 block h-3 w-3 rounded-full bg-white shadow transition-transform ${enabled ? 'translate-x-4' : 'translate-x-0'}`}
                  />
                </span>
                <span className={enabled ? 'text-green-500' : 'text-gray-500'}>
                  {enabled ? 'Sì' : 'No'}
                </span>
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
                System Prompt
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
          {agent.tools && agent.tools.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium text-[var(--color-muted-foreground)]">
                TOOLS ({agent.tools.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {agent.tools.map((tool) => (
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
              CRONOLOGIA ({runs.length})
            </p>
            {runs.length === 0 ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                Nessuna missione recente.
              </p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-[var(--brain-border)]">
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
                        <td className={`px-4 py-2 text-xs ${statusColor(run.status)}`}>
                          {run.status}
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
