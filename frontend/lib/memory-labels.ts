// Shared by the memory card, detail, editor and filter, so one memory never has two names.
export const MEMORY_CATEGORIES: Record<string, { label: string; color: string }> = {
  semantic: { label: 'Concetto', color: 'var(--brain-category-semantic)' },
  episodic: { label: 'Evento', color: 'var(--brain-category-episodic)' },
  procedural: { label: 'Procedura', color: 'var(--brain-category-procedural)' },
  preference: { label: 'Preferenza', color: 'var(--brain-category-preference)' },
  project: { label: 'Progetto', color: 'var(--brain-category-project)' },
};

export const memoryCategory = (category: string) =>
  MEMORY_CATEGORIES[category] ?? { label: category, color: 'var(--brand-text)' };

// SourceType in local_voice_ai/brain/models.py.
const SOURCES: Record<string, string> = {
  manual: 'scritta a mano',
  extracted: 'raccolta da Jarvis',
  conversation: 'da una conversazione',
  document: 'da un documento',
  deduction: 'dedotta da Jarvis',
  agent: 'da un agente',
};

export const memorySource = (sourceType: string) => SOURCES[sourceType] ?? sourceType;
