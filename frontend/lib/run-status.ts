// Labels and colours for the statuses of a mission or task (TaskStatus in agents/models.py).
const STATUS: Record<string, { label: string; color: string }> = {
  PENDING: { label: 'In attesa', color: 'var(--brain-warning)' },
  PLANNING: { label: 'In preparazione', color: 'var(--brain-warning)' },
  READY: { label: 'Pronta', color: 'var(--brain-warning)' },
  RUNNING: { label: 'In esecuzione', color: 'var(--brand-text)' },
  BLOCKED: { label: 'Bloccata', color: 'var(--brain-warning)' },
  WAITING_APPROVAL: { label: 'Aspetta un’approvazione', color: 'var(--brain-warning)' },
  REVIEW: { label: 'In revisione', color: 'var(--brand-text)' },
  COMPLETED: { label: 'Completata', color: 'var(--brain-success)' },
  FAILED: { label: 'Fallita', color: 'var(--brain-error)' },
  CANCELLED: { label: 'Annullata', color: 'var(--color-muted-foreground)' },
};

export const runStatus = (status: string) =>
  STATUS[status] ?? { label: status, color: 'var(--color-muted-foreground)' };

export const isActiveRun = (status: string) =>
  !['COMPLETED', 'FAILED', 'CANCELLED'].includes(status);

// Built-in agents declare their role in English (agents/workers/*.py).
const ROLES: Record<string, string> = {
  research: 'Ricerca',
  development: 'Sviluppo',
  review: 'Revisione',
  analysis: 'Analisi',
  documentation: 'Documenti',
  monitoring: 'Monitoraggio',
};

export const agentRole = (role: string) => ROLES[role] ?? role;

export const TEAM_LABELS: Record<string, string> = {
  research_team: 'Team Ricerca',
  development_team: 'Team Sviluppo',
  document_team: 'Team Documenti',
};
