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
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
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
  const [color, setColor] = useState(project?.color ?? '#4F7FFF');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      const url = project ? `/api/brain/projects/${project.id}` : '/api/brain/projects';
      const method = project ? 'PATCH' : 'POST';
      await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), description: description.trim(), color }),
      });
      onSave();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-xl border border-[var(--brain-border)] bg-[var(--color-card)] p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--color-foreground)]">
            {project ? 'Modifica progetto' : 'Nuovo progetto'}
          </h2>
          <button
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] focus-visible:outline-2"
          >
            <X size={14} />
          </button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-[var(--color-muted-foreground)]">
              Nome *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nome del progetto"
              className="w-full rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus:border-[var(--brain-accent)] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--color-muted-foreground)]">
              Descrizione
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descrizione opzionale"
              rows={3}
              className="w-full resize-none rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus:border-[var(--brain-accent)] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--color-muted-foreground)]">
              Colore
            </label>
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="h-8 w-16 cursor-pointer rounded border border-[var(--brain-border)] bg-transparent p-0.5"
            />
          </div>
        </div>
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
    </div>
  );
}

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [selected, setSelected] = useState<Project | null>(null);

  const fetchProjects = () => {
    setLoading(true);
    fetch('/api/brain/projects?limit=100')
      .then((r) => r.json())
      .then((d) => setProjects(d.items || []))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  const remove = async (id: string) => {
    if (!confirm('Eliminare questo progetto?')) return;
    await fetch(`/api/brain/projects/${id}`, { method: 'DELETE' });
    if (selected?.id === id) setSelected(null);
    fetchProjects();
  };

  const filtered = projects.filter(
    (p) => !search || p.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-6">
      <div className="max-w-5xl">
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

        <div className="mb-4 flex items-center gap-2 rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2">
          <MagnifyingGlass size={14} className="text-[var(--color-muted-foreground)]" />
          <input
            type="text"
            placeholder="Cerca progetti…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 bg-transparent text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus:outline-none"
          />
        </div>

        <div className="flex gap-4">
          <div className="min-w-0 flex-1">
            {loading ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">Carico…</p>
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
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((p) => (
                  <article
                    key={p.id}
                    onClick={() => setSelected(p)}
                    className={cn(
                      'group flex cursor-pointer flex-col gap-3 rounded-xl border p-4 transition-colors',
                      selected?.id === p.id
                        ? 'border-[var(--brain-accent)] bg-[var(--brain-surface-hover)]'
                        : 'border-[var(--brain-border)] bg-[var(--brain-surface)] hover:bg-[var(--brain-surface-hover)]'
                    )}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ background: p.color || 'var(--brain-accent)' }}
                        />
                        <h3 className="truncate text-sm font-medium text-[var(--color-foreground)]">
                          {p.name}
                        </h3>
                      </div>
                      <div
                        className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          onClick={() => setEditing(p)}
                          className="flex h-6 w-6 items-center justify-center rounded text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] focus-visible:outline-2"
                        >
                          <PencilSimple size={12} />
                        </button>
                        <button
                          onClick={() => remove(p.id)}
                          className="flex h-6 w-6 items-center justify-center rounded text-[var(--color-muted-foreground)] hover:text-[var(--brain-error)] focus-visible:outline-2"
                        >
                          <Trash size={12} />
                        </button>
                      </div>
                    </div>
                    {p.description && (
                      <p className="line-clamp-2 text-xs text-[var(--color-muted-foreground)]">
                        {p.description}
                      </p>
                    )}
                    <div className="flex items-center gap-3 text-[10px] text-[var(--color-muted-foreground)]">
                      <span className="flex items-center gap-1">
                        <Brain size={9} />
                        {p.memory_count ?? 0}
                      </span>
                      <span className="flex items-center gap-1">
                        <ChatCircle size={9} />
                        {p.conversation_count ?? 0}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          {selected && (
            <aside className="w-64 shrink-0 self-start rounded-xl border border-[var(--brain-border)] bg-[var(--brain-surface)] p-4">
              <div className="mb-3 flex items-start justify-between">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ background: selected.color || 'var(--brain-accent)' }}
                  />
                  <p className="truncate text-sm font-semibold text-[var(--color-foreground)]">
                    {selected.name}
                  </p>
                </div>
                <button
                  onClick={() => setSelected(null)}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] focus-visible:outline-2"
                >
                  <X size={12} />
                </button>
              </div>
              {selected.description && (
                <p className="mb-3 text-xs text-[var(--color-foreground)]">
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
            </aside>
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
      </div>
    </div>
  );
}
