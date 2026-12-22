'use client';

import { useState } from 'react';
import { X } from '@phosphor-icons/react';
import { Modal } from '@/components/shared/modal';
import { IF_IT_PERSISTS } from '@/lib/copy';

interface MemoryEditorProps {
  initial?: {
    title?: string;
    content?: string;
    category?: string;
    tags?: string[];
    project_id?: string;
  };
  onSave: (data: {
    title: string;
    content: string;
    category: string;
    tags: string[];
  }) => Promise<void>;
  onClose: () => void;
  saving?: boolean;
  mode?: 'create' | 'edit';
}

const CATEGORIES = [
  { value: 'semantic', label: 'Concetto' },
  { value: 'episodic', label: 'Evento' },
  { value: 'procedural', label: 'Procedura' },
  { value: 'preference', label: 'Preferenza' },
  { value: 'project', label: 'Progetto' },
];

export function MemoryEditor({
  initial,
  onSave,
  onClose,
  saving,
  mode = 'create',
}: MemoryEditorProps) {
  const [title, setTitle] = useState(initial?.title || '');
  const [content, setContent] = useState(initial?.content || '');
  const [category, setCategory] = useState(initial?.category || 'semantic');
  const [tags, setTags] = useState((initial?.tags || []).join(', '));
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      setError('Titolo e contenuto sono obbligatori.');
      return;
    }
    setError('');
    const tagList = tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    try {
      await onSave({ title: title.trim(), content: content.trim(), category, tags: tagList });
    } catch (e) {
      console.error(e);
      setError('Memoria non salvata. Riprova tra poco. ' + IF_IT_PERSISTS);
    }
  }

  return (
    <Modal onClose={onClose} labelledBy="memory-editor-title">
      <div
        className="relative w-full rounded-2xl border border-[var(--brain-border)] p-6 shadow-2xl"
        style={{ background: 'var(--color-card)' }}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 flex h-7 w-7 items-center justify-center rounded-md text-[var(--color-muted-foreground)] hover:bg-[var(--brain-surface-hover)] focus-visible:outline-2"
          aria-label="Chiudi"
        >
          <X size={16} />
        </button>

        <h2
          id="memory-editor-title"
          className="mb-5 text-base font-semibold text-[var(--color-foreground)]"
        >
          {mode === 'create' ? 'Nuova memoria' : 'Modifica memoria'}
        </h2>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="me-title"
              className="text-xs font-medium text-[var(--color-muted-foreground)]"
            >
              Titolo
            </label>
            <input
              id="me-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
              placeholder="Titolo breve della memoria"
              className="rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus-visible:outline-2 focus-visible:outline-[var(--brand-text)]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="me-content"
              className="text-xs font-medium text-[var(--color-muted-foreground)]"
            >
              Contenuto
            </label>
            <textarea
              id="me-content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={5}
              placeholder="Contenuto completo della memoria…"
              className="resize-none rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus-visible:outline-2 focus-visible:outline-[var(--brand-text)]"
            />
          </div>

          <div className="flex gap-3">
            <div className="flex flex-1 flex-col gap-1.5">
              <label
                htmlFor="me-category"
                className="text-xs font-medium text-[var(--color-muted-foreground)]"
              >
                Categoria
              </label>
              <select
                id="me-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] focus-visible:outline-2 focus-visible:outline-[var(--brand-text)]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-1 flex-col gap-1.5">
              <label
                htmlFor="me-tags"
                className="text-xs font-medium text-[var(--color-muted-foreground)]"
              >
                Tag
              </label>
              <input
                id="me-tags"
                type="text"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="tag1, tag2, tag3"
                className="rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus-visible:outline-2 focus-visible:outline-[var(--brand-text)]"
              />
            </div>
          </div>

          {error && <p className="text-xs text-[var(--brain-error)]">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--brain-border)] px-4 py-2 text-sm font-medium text-[var(--color-foreground)] transition-colors hover:bg-[var(--brain-surface-hover)] focus-visible:outline-2"
            >
              Annulla
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[var(--brain-accent)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--brain-accent-hover)] focus-visible:outline-2 disabled:opacity-50"
            >
              {saving ? 'Salvo…' : mode === 'create' ? 'Crea memoria' : 'Salva modifiche'}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
