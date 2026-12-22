'use client';

import { Robot } from '@phosphor-icons/react';
import { agentRole } from '@/lib/run-status';

// Same field names as `AgentDef` in local_voice_ai/agents/models.py.
export interface Agent {
  id: string;
  name: string;
  role: string;
  description?: string;
  system_prompt?: string;
  provider?: string;
  model?: string;
  tool_names?: string[];
  enabled: boolean;
}

interface AgentCardProps {
  agent: Agent;
}

export function AgentCard({ agent }: AgentCardProps) {
  return (
    <div className="h-full rounded-xl border border-[var(--brain-border)] bg-[var(--brain-surface)] p-4 transition-colors hover:border-[var(--brain-accent)]">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--brain-accent)]/20">
            <Robot size={18} aria-hidden className="text-[var(--brand-text)]" />
          </div>
          <div>
            <p className="text-sm font-medium text-[var(--color-foreground)]">{agent.name}</p>
            <p className="text-xs text-[var(--color-muted-foreground)]">{agentRole(agent.role)}</p>
          </div>
        </div>
        {!agent.enabled && (
          <span className="shrink-0 rounded-full border border-[var(--brain-border)] px-2 py-0.5 text-xs text-[var(--color-muted-foreground)]">
            Disabilitato
          </span>
        )}
      </div>

      {agent.model && (
        <p className="mt-3 text-xs break-words text-[var(--color-muted-foreground)]">
          {agent.provider ? `${agent.provider} / ` : ''}
          {agent.model}
        </p>
      )}
    </div>
  );
}
