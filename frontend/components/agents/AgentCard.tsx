'use client';

import { Robot } from '@phosphor-icons/react';

export interface Agent {
  id: string;
  name: string;
  role: string;
  status: 'IDLE' | 'WORKING' | 'COMPLETED' | 'ERROR';
  model?: string;
  provider?: string;
  description?: string;
  last_activity?: string;
  enabled: boolean;
}

function statusColor(status: Agent['status']): string {
  switch (status) {
    case 'IDLE':
      return 'text-gray-500';
    case 'WORKING':
      return 'text-violet-400 animate-pulse';
    case 'COMPLETED':
      return 'text-green-500';
    case 'ERROR':
      return 'text-red-500';
    default:
      return 'text-gray-500';
  }
}

export function statusLabel(status: string): string {
  switch (status) {
    case 'IDLE':
      return 'Inattivo';
    case 'WORKING':
      return 'In esecuzione';
    case 'COMPLETED':
      return 'Completato';
    case 'ERROR':
      return 'Errore';
    default:
      return status;
  }
}

interface AgentCardProps {
  agent: Agent;
  onClick?: () => void;
}

export function AgentCard({ agent, onClick }: AgentCardProps) {
  return (
    <div
      onClick={onClick}
      className="cursor-pointer rounded-xl border border-[var(--brain-border)] bg-[var(--brain-surface)] p-4 transition-all hover:border-[var(--brain-accent)] hover:shadow-lg"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--brain-accent)]/20">
            <Robot size={18} aria-hidden className="text-[var(--brand-text)]" />
          </div>
          <div>
            <p className="text-sm font-medium text-[var(--color-foreground)]">{agent.name}</p>
            <p className="text-xs text-[var(--color-muted-foreground)]">{agent.role}</p>
          </div>
        </div>
        <span className={`text-xs font-medium ${statusColor(agent.status)}`}>
          {statusLabel(agent.status)}
        </span>
      </div>

      {agent.model && (
        <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
          {agent.provider ? `${agent.provider} / ` : ''}
          {agent.model}
        </p>
      )}

      {agent.last_activity && (
        <p className="mt-1 truncate text-xs text-[var(--color-muted-foreground)]">
          {agent.last_activity}
        </p>
      )}

      {!agent.enabled && (
        <span className="mt-2 inline-block rounded-full bg-gray-700 px-2 py-0.5 text-xs text-gray-400">
          Disabilitato
        </span>
      )}
    </div>
  );
}
