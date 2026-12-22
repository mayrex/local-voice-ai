'use client';

import { useEffect, useState } from 'react';
import {
  Brain,
  ChatCircle,
  FolderOpen,
  FolderPlus,
  MagnifyingGlass,
  PencilSimple,
  Trash,
  X,
} from '@phosphor-icons/react';
import { useConfirm } from '@/components/shared/confirm-dialog';
import { DetailPanel } from '@/components/shared/detail-panel';
import { EmptyState } from '@/components/shared/empty-state';
import { ActionNotice, LoadError } from '@/components/shared/load-error';
import { Modal } from '@/components/shared/modal';
import { PageHeader } from '@/components/shared/page-header';
import { fetchJson, sendOk } from '@/lib/fetch-json';
import { cn } from '@/lib/utils';

interface Project {
  id: string;
  name: string;
  description?: string;
  color?: string;
  created_at: string;
  memory_count?: number;
  document_count?: number;
  conversation_count?: number;
}

interface ProjectFormProps {
  project?: Project;
  onSave: () => void;
  onClose: () => void;
}

function ProjectForm({ project, onSave, onClose }: ProjectFormProps) {
  const [name, setName] = useState(project?.name ?? '');
  const [description, setDescription] = useState(project?.description ?? '');
  const [color, setColor] = useState(project?.color ?? '#7c3aed');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const save = async () => {
    if (!name.trim()) return;
    setSaving(true);
    setSaveError('');
    try {
      const url = project
        ? `/api/brain/projects/${encodeURIComponent(project.id)}`
        : '/api/brain/projects';
      const method = project ? 'PATCH' : 'POST';
      await sendOk(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), description: description.trim(), color }),
      });
      onSave();
    } catch (e) {
      console.error(e);
      setSaveError('Progetto non salvato. Riprova.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal onClose={onClose} labelledBy="project-modal-title" className="max-w-md">
      <div className="w-full rounded-xl border border-[var(--brain-border)] bg-[var(--color-card)] p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2
            id="project-modal-title"
            className="text-sm font-semibold text-[var(--color-foreground)]"
          >
            {project ? 'Modifica progetto' : 'Nuovo progetto'}
          </h2>
          <button
            onClick={onClose}
            aria-label="Chiudi"
            className="flex h-7 w-7 items-center justify-center rounded text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] focus-visible:outline-2"
          >
            <X size={14} aria-hidden />
          </button>
        </div>
        <div className="space-y-3">
          <div>
            <label
              htmlFor="project-1"
              className="mb-1 block text-xs text-[var(--color-muted-foreground)]"
            >
              Nome *
            </label>
            <input
              id="project-1"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nome del progetto"
              className="w-full rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus:border-[var(--brand-text)] focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="project-2"
              className="mb-1 block text-xs text-[var(--color-muted-foreground)]"
            >
              Descrizione
            </label>
            <textarea
              id="project-2"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descrizione opzionale"
              rows={3}
              className="w-full resize-none rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus:border-[var(--brand-text)] focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="project-3"
              className="mb-1 block text-xs text-[var(--color-muted-foreground)]"
            >
              Colore
            </label>
            <input
              id="project-3"
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="h-8 w-16 cursor-pointer rounded border border-[var(--brain-border)] bg-transparent p-0.5"
            />
          </div>
        </div>
        {saveError && (
          <div className="mt-4">
            <ActionNotice text={saveError} />
          </div>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="rounded-lg border border-[var(--brain-border)] px-3 py-2 text-sm text-[var(--color-muted-foreground)] transition-colors hover:text-[var(--color-foreground)] focus-visible:outline-2"
          >
            Annulla
          </button>
          <button
            onClick={save}
            disabled={!name.trim() || saving}
            className="rounded-lg bg-[var(--brain-accent)] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--brain-accent-hover)] focus-visible:outline-2 disabled:opacity-50"
          >
            {saving ? 'Salvo…' : 'Salva'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [selected, setSelected] = useState<Project | null>(null);

  const { confirm, confirmDialog } = useConfirm();

  const fetchProjects = () => {
    setLoading(true);
    setLoadError(false);
    fetchJson<{ items?: Project[] }>('/api/brain/projects?limit=100')
      .then((d) => setProjects(d.items || []))
      .catch((e) => {
        console.error(e);
        setLoadError(true);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  const remove = async ({ id, name }: Project) => {
    if (!(await confirm({ title: `Eliminare «${name}»?` }))) return;
    setNotice(null);
    try {
      await sendOk(`/api/brain/projects/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch (e) {
      console.error(e);
      setNotice({ tone: 'error', text: 'Progetto non eliminato. Riprova.' });
      return;
    }
    if (selected?.id === id) setSelected(null);
    fetchProjects();
  };

  const filtered = projects.filter(
    (p) => !search || p.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-6 pb-20">
      <div className="mx-auto max-w-6xl">
        <PageHeader
          title="Progetti"
          description="Organizza le conoscenze per progetto"
          action={
            <button
              onClick={() => setCreating(true)}
              className="flex items-center gap-2 rounded-lg bg-[var(--brain-accent)] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--brain-accent-hover)] focus-visible:outline-2"
            >
              <FolderPlus size={14} />
              Nuovo progetto
            </button>
          }
        />

        {notice && (
          <div className="mb-4">
            <ActionNotice tone={notice.tone} text={notice.text} />
          </div>
        )}

        <div className="mb-4 flex items-center gap-2 rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 focus-within:ring-2 focus-within:ring-[var(--brand-text)]">
          <MagnifyingGlass size={14} aria-hidden className="text-[var(--color-muted-foreground)]" />
          <input
            aria-label="Cerca progetti"
            type="search"
            placeholder="Cerca progetti…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 bg-transparent text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus:outline-none"
          />
        </div>

        <div className="flex gap-4">
          <div className="min-w-0 flex-1">
            {loadError ? (
              <LoadError what="i progetti" onRetry={fetchProjects} />
            ) : loading ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">Carico…</p>
            ) : filtered.length === 0 && projects.length > 0 ? (
              <EmptyState
                icon={MagnifyingGlass}
                title={`Nessun progetto corrisponde a “${search}”`}
              />
            ) : filtered.length === 0 ? (
              <EmptyState
                icon={FolderOpen}
                title="Nessun progetto"
                description="Crea un progetto per organizzare le conoscenze."
                action={
                  <button
                    onClick={() => setCreating(true)}
                    className="flex items-center gap-2 rounded-lg bg-[var(--brain-accent)] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--brain-accent-hover)]"
                  >
                    <FolderPlus size={14} />
                    Nuovo progetto
                  </button>
                }
              />
            ) : (
              <div
                className={cn(
                  'grid grid-cols-1 gap-3 sm:grid-cols-2',
                  !selected && 'lg:grid-cols-3'
                )}
              >
                {filtered.map((p) => (
                  <article
                    key={p.id}
                    onClick={() => setSelected(p)}
                    className={cn(
                      'flex min-w-0 cursor-pointer flex-col gap-3 rounded-xl border p-4 transition-colors',
                      selected?.id === p.id
                        ? 'border-[var(--brain-accent)] bg-[var(--brain-surface-hover)]'
                        : 'border-[var(--brain-border)] bg-[var(--brain-surface)] hover:bg-[var(--brain-surface-hover)]'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ background: p.color || 'var(--brain-accent)' }}
                        />
                        <h2 className="min-w-0 text-sm font-medium text-[var(--color-foreground)]">
                          {/* The whole card is clickable; this button is the same action for the keyboard. */}
                          <button
                            type="button"
                            aria-pressed={selected?.id === p.id}
                            className="line-clamp-2 w-full cursor-pointer text-left break-words"
                          >
                            {p.name}
                          </button>
                        </h2>
                      </div>
                      <div
                        className="flex shrink-0 items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          onClick={() => setEditing(p)}
                          aria-label={`Modifica ${p.name}`}
                          className="flex size-7 items-center justify-center rounded text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] focus-visible:outline-2 pointer-coarse:size-10"
                        >
                          <PencilSimple size={14} aria-hidden />
                        </button>
                        <button
                          onClick={() => remove(p)}
                          aria-label={`Elimina ${p.name}`}
                          className="flex size-7 items-center justify-center rounded text-[var(--color-muted-foreground)] hover:text-[var(--brain-error)] focus-visible:outline-2 pointer-coarse:size-10"
                        >
                          <Trash size={14} aria-hidden />
                        </button>
                      </div>
                    </div>
                    {p.description && (
                      <p className="line-clamp-2 text-xs break-words text-[var(--color-muted-foreground)]">
                        {p.description}
                      </p>
                    )}
                    {/* The API may leave the counts out: say nothing rather than a false 0. */}
                    {(p.memory_count !== undefined || p.conversation_count !== undefined) && (
                      <div className="flex items-center gap-3 text-xs text-[var(--color-muted-foreground)]">
                        {p.memory_count !== undefined && (
                          <span className="flex items-center gap-1" title="Memorie">
                            <Brain size={11} aria-label="Memorie" />
                            {p.memory_count}
                          </span>
                        )}
                        {p.conversation_count !== undefined && (
                          <span className="flex items-center gap-1" title="Conversazioni">
                            <ChatCircle size={11} aria-label="Conversazioni" />
                            {p.conversation_count}
                          </span>
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>

          {selected && (
            <DetailPanel label="Dettaglio del progetto">
              <div className="mb-3 flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ background: selected.color || 'var(--brain-accent)' }}
                  />
                  <h2 className="min-w-0 text-sm font-semibold break-words text-[var(--color-foreground)]">
                    {selected.name}
                  </h2>
                </div>
                <button
                  type="button"
                  aria-label="Chiudi dettagli"
                  onClick={() => setSelected(null)}
                  className="flex size-7 shrink-0 items-center justify-center rounded text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] focus-visible:outline-2"
                >
                  <X size={14} aria-hidden />
                </button>
              </div>
              {selected.description && (
                <p className="mb-3 text-xs break-words text-[var(--color-foreground)]">
                  {selected.description}
                </p>
              )}
              <dl className="space-y-2 text-xs">
                <div>
                  <dt className="text-[var(--color-muted-foreground)]">Creato</dt>
                  <dd className="text-[var(--color-foreground)]">
                    {new Date(selected.created_at).toLocaleDateString('it-IT')}
                  </dd>
                </div>
              </dl>
            </DetailPanel>
          )}
        </div>

        {(creating || editing) && (
          <ProjectForm
            project={editing ?? undefined}
            onSave={() => {
              setCreating(false);
              setEditing(null);
              fetchProjects();
            }}
            onClose={() => {
              setCreating(false);
              setEditing(null);
            }}
          />
        )}
        {confirmDialog}
      </div>
    </div>
  );
}
