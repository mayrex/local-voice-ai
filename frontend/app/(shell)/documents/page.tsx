'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowClockwise,
  File as FileIcon,
  FilePdf,
  MagnifyingGlass,
  Trash,
  UploadSimple,
  Warning,
} from '@phosphor-icons/react';
import { EmptyState } from '@/components/shared/empty-state';
import { ActionNotice, LoadError } from '@/components/shared/load-error';
import { PageHeader } from '@/components/shared/page-header';
import { fetchJson, sendOk } from '@/lib/fetch-json';
import { cn } from '@/lib/utils';

interface Document {
  id: string;
  filename: string;
  file_path: string;
  file_type: string;
  file_size: number;
  status: string;
  chunk_count: number;
  error_message?: string;
  created_at: string;
  project_id?: string;
}

const STATUS_STYLES: Record<string, { label: string; color: string }> = {
  pending: { label: 'In attesa', color: 'var(--color-muted-foreground)' },
  processing: { label: 'Indicizzazione…', color: 'var(--brain-warning)' },
  indexed: { label: 'Indicizzato', color: 'var(--brain-success)' },
  error: { label: 'Errore', color: 'var(--brain-error)' },
};

const EXT_ICONS: Record<string, React.ElementType> = {
  pdf: FilePdf,
};

function fmtSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Document | null>(null);
  const [importing, setImporting] = useState(false);
  const [reindexing, setReindexing] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchDocs = useCallback(() => {
    setLoading(true);
    setLoadError(false);
    fetchJson<{ items?: Document[] }>('/api/brain/documents?limit=100')
      .then((d) => setDocuments(d.items || []))
      .catch((e) => {
        console.error(e);
        setLoadError(true);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchDocs();
  }, [fetchDocs]);

  const importOne = async (f: globalThis.File) => {
    setImporting(true);
    const form = new FormData();
    form.append('file', f);
    try {
      await sendOk('/api/brain/documents/import', { method: 'POST', body: form });
      fetchDocs();
    } catch (e) {
      console.error(e);
      setNotice({ tone: 'error', text: `Importazione di “${f.name}” non riuscita.` });
    } finally {
      setImporting(false);
    }
  };

  const handleFiles = (files: FileList | null) => {
    if (!files) return;
    Array.from(files).forEach((f) => importOne(f));
  };

  const reindex = async (id: string) => {
    setReindexing(id);
    setNotice(null);
    try {
      await sendOk(`/api/brain/documents/${encodeURIComponent(id)}/reindex`, { method: 'POST' });
      fetchDocs();
    } catch (e) {
      console.error(e);
      setNotice({ tone: 'error', text: 'Reindicizzazione non riuscita. Riprova.' });
    } finally {
      setReindexing(null);
    }
  };

  const remove = async (id: string) => {
    if (!confirm('Rimuovere questo documento dalla memoria di Jarvis?')) return;
    setNotice(null);
    try {
      await sendOk(`/api/brain/documents/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch (e) {
      console.error(e);
      setNotice({ tone: 'error', text: 'Documento non rimosso. Riprova.' });
      return;
    }
    if (selected?.id === id) setSelected(null);
    fetchDocs();
  };

  const filtered = documents.filter(
    (d) => !search || d.filename.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-6">
      <div className="mx-auto max-w-6xl">
        <PageHeader
          title="Documenti"
          description="Documenti che Jarvis può leggere e citare"
          action={
            <>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                accept=".pdf,.docx,.doc,.xlsx,.xls,.pptx,.csv,.txt,.md,.html,.json,.py,.ts,.tsx,.js,.jsx"
                onChange={(e) => handleFiles(e.target.files)}
              />

              {notice && (
                <div className="mb-4">
                  <ActionNotice tone={notice.tone} text={notice.text} />
                </div>
              )}
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={importing}
                className="flex items-center gap-2 rounded-lg bg-[var(--brain-accent)] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--brain-accent-hover)] focus-visible:outline-2 focus-visible:outline-[var(--brand-text)] disabled:opacity-50"
              >
                <UploadSimple size={14} />
                {importing ? 'Importo…' : 'Importa'}
              </button>
            </>
          }
        />

        {/* Drop zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={cn(
            'mb-6 flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-colors',
            dragOver
              ? 'border-[var(--brain-accent)] bg-[var(--brain-accent)]/5'
              : 'border-[var(--brain-border)] hover:border-[var(--brain-accent)]/50'
          )}
        >
          <UploadSimple size={24} className="mb-2 text-[var(--color-muted-foreground)]" />
          <p className="text-sm text-[var(--color-muted-foreground)]">
            Trascina file qui o{' '}
            <button
              onClick={() => fileInputRef.current?.click()}
              className="text-[var(--brand-text)] hover:underline focus-visible:outline-2"
            >
              selezionali
            </button>
          </p>
          <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
            PDF, DOCX, XLSX, PPTX, CSV, TXT, MD, HTML, JSON, codice
          </p>
        </div>

        {/* Search */}
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 focus-within:ring-2 focus-within:ring-[var(--brand-text)]">
          <MagnifyingGlass size={14} aria-hidden className="text-[var(--color-muted-foreground)]" />
          <input
            aria-label="Cerca documenti"
            type="search"
            placeholder="Cerca documenti…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 bg-transparent text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus:outline-none"
          />
        </div>

        <div className="flex gap-4">
          {/* Document list */}
          <div className="min-w-0 flex-1">
            {loadError ? (
              <LoadError what="i documenti" onRetry={fetchDocs} />
            ) : loading ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">Carico…</p>
            ) : filtered.length === 0 ? (
              <EmptyState
                icon={FileIcon}
                title="Nessun documento"
                description="Importa documenti per renderli ricercabili."
              />
            ) : (
              <div className="divide-y divide-[var(--brain-border)] overflow-hidden rounded-xl border border-[var(--brain-border)]">
                {filtered.map((doc) => {
                  const st = STATUS_STYLES[doc.status] || STATUS_STYLES.pending;
                  const Icon = EXT_ICONS[doc.file_type] || FileIcon;
                  return (
                    <div
                      key={doc.id}
                      onClick={() => setSelected(doc)}
                      className={cn(
                        'flex cursor-pointer items-center gap-3 bg-[var(--brain-surface)] p-3 transition-colors hover:bg-[var(--brain-surface-hover)]',
                        selected?.id === doc.id && 'bg-[var(--brain-surface-hover)]'
                      )}
                    >
                      <Icon size={20} className="shrink-0 text-[var(--color-muted-foreground)]" />
                      <div className="min-w-0 flex-1">
                        {/* The row stays clickable for the mouse; this button is the keyboard path. */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelected(doc);
                          }}
                          aria-current={selected?.id === doc.id ? 'true' : undefined}
                          className="block max-w-full truncate text-left text-sm font-medium text-[var(--color-foreground)]"
                        >
                          {doc.filename}
                        </button>
                        <p className="text-xs text-[var(--color-muted-foreground)]">
                          {fmtSize(doc.file_size)} · {doc.chunk_count} chunk
                          {doc.error_message && (
                            <span style={{ color: 'var(--brain-error)' }}>
                              {' '}
                              · {doc.error_message}
                            </span>
                          )}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs" style={{ color: st.color }}>
                        {st.label}
                      </span>
                      <div
                        className="flex shrink-0 items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          onClick={() => reindex(doc.id)}
                          disabled={reindexing === doc.id}
                          className="flex h-7 w-7 items-center justify-center rounded text-[var(--color-muted-foreground)] hover:bg-[var(--brain-surface)] hover:text-[var(--color-foreground)] focus-visible:outline-2 disabled:opacity-40"
                          aria-label="Reindicizza"
                        >
                          <ArrowClockwise
                            size={12}
                            className={reindexing === doc.id ? 'animate-spin' : ''}
                          />
                        </button>
                        <button
                          onClick={() => remove(doc.id)}
                          className="flex h-7 w-7 items-center justify-center rounded text-[var(--color-muted-foreground)] hover:bg-[var(--brain-error)]/10 hover:text-[var(--brain-error)] focus-visible:outline-2"
                          aria-label="Rimuovi"
                        >
                          <Trash size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Detail panel */}
          {selected && (
            <aside className="w-64 shrink-0 self-start rounded-xl border border-[var(--brain-border)] bg-[var(--brain-surface)] p-4">
              <p className="mb-1 truncate text-sm font-semibold text-[var(--color-foreground)]">
                {selected.filename}
              </p>
              <p className="mb-3 text-xs text-[var(--color-muted-foreground)]">
                {selected.file_type.toUpperCase()}
              </p>
              <dl className="space-y-2 text-xs">
                {[
                  ['Dimensione', fmtSize(selected.file_size)],
                  ['Chunk', selected.chunk_count.toString()],
                  ['Stato', STATUS_STYLES[selected.status]?.label || selected.status],
                  ['Importato', new Date(selected.created_at).toLocaleDateString('it-IT')],
                  ['Percorso', selected.file_path],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-[var(--color-muted-foreground)]">{k}</dt>
                    <dd className="break-all text-[var(--color-foreground)]">{v}</dd>
                  </div>
                ))}
              </dl>
              {selected.error_message && (
                <p className="mt-3 text-xs" style={{ color: 'var(--brain-error)' }}>
                  <Warning size={12} className="mr-1 inline" />
                  {selected.error_message}
                </p>
              )}
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
