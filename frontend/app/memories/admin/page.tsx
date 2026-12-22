'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useConfirm } from '@/components/shared/confirm-dialog';
import { IF_IT_PERSISTS } from '@/lib/copy';

interface MemoryEntry {
  id: string;
  title: string;
  body: string;
  date: string | null;
  weight: number;
  has_photo: boolean;
  created_at: string;
}

export default function AdminPage() {
  const [adminKey, setAdminKey] = useState('');
  const [inputKey, setInputKey] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [memories, setMemories] = useState<MemoryEntry[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState('');

  // Add form state
  const [formTitle, setFormTitle] = useState('');
  const [formBody, setFormBody] = useState('');
  const [formDate, setFormDate] = useState('');
  const [formWeight, setFormWeight] = useState(3);
  const [formPhoto, setFormPhoto] = useState<File | null>(null);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const { confirm, confirmDialog } = useConfirm();
  const photoInputRef = useRef<HTMLInputElement>(null);

  // Outside the app shell, which names the window for the other pages.
  useEffect(() => {
    document.title = 'Gestione ricordi · Jarvis';
  }, []);

  const fetchMemories = async () => {
    setListLoading(true);
    setListError('');
    try {
      const r = await fetch('/api/scrapbook');
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json();
      setMemories(Array.isArray(data) ? data : (data.items ?? []));
    } catch {
      setListError(`Non riesco a caricare i ricordi. ${IF_IT_PERSISTS}`);
    } finally {
      setListLoading(false);
    }
  };

  useEffect(() => {
    if (adminKey) {
      fetchMemories();
    }
  }, [adminKey]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputKey.trim()) return;
    setAuthLoading(true);
    setAuthError('');
    try {
      // No test entry: auth runs before the lookup, so deleting an id that cannot exist
      // answers 403 (key refused) or 404 (key accepted) without writing anything.
      const r = await fetch('/api/scrapbook/__auth_check__', {
        method: 'DELETE',
        headers: { 'X-Admin-Key': inputKey },
      });
      if (r.status === 404) {
        setAdminKey(inputKey);
      } else if (r.status === 403) {
        const detail = await r
          .json()
          .then((d) => String(d.detail ?? ''))
          .catch(() => '');
        setAuthError(
          detail === 'Admin not configured'
            ? 'L’area admin non è configurata: imposta SCRAPBOOK_ADMIN_KEY in .env.local.'
            : 'Chiave errata.'
        );
      } else {
        setAuthError(`Accesso non riuscito (errore ${r.status}).`);
      }
    } catch {
      setAuthError(`Jarvis non risponde. ${IF_IT_PERSISTS}`);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleDelete = async (m: MemoryEntry) => {
    if (!(await confirm({ title: `Eliminare «${m.title}»?` }))) return;
    setListError('');
    try {
      const r = await fetch(`/api/scrapbook/${encodeURIComponent(m.id)}`, {
        method: 'DELETE',
        headers: { 'X-Admin-Key': adminKey },
      });
      if (!r.ok && r.status !== 404) throw new Error(`HTTP ${r.status}`);
      setMemories((prev) => prev.filter((x) => x.id !== m.id));
    } catch {
      setListError(`«${m.title}» non è stato eliminato. Riprova.`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formBody.trim()) {
      setFormError('Titolo e testo sono obbligatori.');
      return;
    }
    setFormSubmitting(true);
    setFormError('');
    try {
      const payload: Record<string, unknown> = {
        title: formTitle,
        body: formBody,
        weight: formWeight,
      };
      if (formDate) payload.date = formDate;

      const r = await fetch('/api/scrapbook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Key': adminKey,
        },
        body: JSON.stringify(payload),
      });

      if (!r.ok) {
        setFormError(
          r.status === 403
            ? 'La chiave admin non vale più: ricarica la pagina e accedi di nuovo.'
            : `Ricordo non salvato (errore ${r.status}). Riprova.`
        );
        return;
      }

      const created = await r.json();

      if (formPhoto) {
        const fd = new FormData();
        fd.append('file', formPhoto);
        const up = await fetch(`/api/scrapbook/${created.id}/photo`, {
          method: 'POST',
          headers: { 'X-Admin-Key': adminKey },
          body: fd,
        });
        if (!up.ok) {
          const why =
            { 400: 'la foto non si legge, prova con un file JPG', 413: 'la foto supera i 20 MB' }[
              up.status
            ] ?? `errore ${up.status}`;
          setFormError(
            `Ricordo salvato senza foto: ${why}. Per riprovare, eliminalo qui sotto e aggiungilo di nuovo.`
          );
        }
      }

      // Reset form
      setFormTitle('');
      setFormBody('');
      setFormDate('');
      setFormWeight(3);
      setFormPhoto(null);
      if (photoInputRef.current) photoInputRef.current.value = '';

      await fetchMemories();
    } catch {
      setFormError(`Ricordo non salvato: Jarvis non risponde. ${IF_IT_PERSISTS}`);
    } finally {
      setFormSubmitting(false);
    }
  };

  // --- Login screen ---
  if (!adminKey) {
    return (
      <main
        className="flex min-h-screen items-center justify-center"
        style={{ background: 'var(--color-background)' }}
      >
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm rounded-2xl p-8"
          style={{ background: 'var(--color-card)', border: '1px solid var(--brain-border)' }}
        >
          <h1 className="mb-6 text-2xl font-semibold text-[var(--color-foreground)]">
            Admin Ricordi
          </h1>
          <label
            htmlFor="admin-key"
            className="mb-1.5 block text-sm text-[var(--color-muted-foreground)]"
          >
            Chiave admin
          </label>
          <input
            id="admin-key"
            type="password"
            autoComplete="current-password"
            value={inputKey}
            onChange={(e) => setInputKey(e.target.value)}
            className="mb-4 w-full rounded-lg px-4 py-2 text-[var(--color-foreground)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-text)]"
            style={{
              background: 'var(--brain-surface)',
              border: '1px solid var(--brain-border)',
            }}
          />
          {authError && (
            <p role="alert" className="mb-3 text-sm text-[var(--brain-error)]">
              {authError}
            </p>
          )}
          <button
            type="submit"
            disabled={authLoading}
            className="w-full rounded-lg bg-[var(--brand)] py-2 font-semibold text-white transition-colors hover:bg-[var(--brand-hover)] disabled:opacity-50"
          >
            {authLoading ? 'Accesso…' : 'Accedi'}
          </button>
          <Link
            href="/memories"
            className="mt-4 block text-center text-sm text-[var(--brand-text)] hover:underline"
          >
            Torna all’Universo dei Ricordi
          </Link>
        </form>
      </main>
    );
  }

  // --- Admin panel ---
  return (
    <main
      className="min-h-screen p-8 text-[var(--color-foreground)] max-sm:p-4"
      style={{ background: 'var(--color-background)' }}
    >
      <Link
        href="/memories"
        className="mb-4 inline-block text-sm text-[var(--brand-text)] hover:underline"
      >
        <span aria-hidden>← </span>Torna all’Universo dei Ricordi
      </Link>
      <h1 className="mb-8 text-2xl font-semibold text-[var(--color-foreground)]">
        Gestione Ricordi
      </h1>

      {/* Add form */}
      <div
        className="mb-10 rounded-2xl p-6"
        style={{ background: 'var(--color-card)', border: '1px solid var(--brain-border)' }}
      >
        <h2 className="mb-5 text-lg font-semibold text-[var(--color-foreground)]">
          Aggiungi Ricordo
        </h2>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <label htmlFor="f-title" className="-mb-2 text-sm text-[var(--color-muted-foreground)]">
            Titolo
          </label>
          <input
            type="text"
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
            id="f-title"
            placeholder="Titolo"
            className="rounded-lg px-4 py-2 text-[var(--color-foreground)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-text)]"
            style={{
              background: 'var(--brain-surface)',
              border: '1px solid var(--brain-border)',
            }}
          />
          <label htmlFor="f-body" className="-mb-2 text-sm text-[var(--color-muted-foreground)]">
            Testo
          </label>
          <textarea
            value={formBody}
            onChange={(e) => setFormBody(e.target.value)}
            id="f-body"
            placeholder="Testo del ricordo…"
            rows={4}
            className="rounded-lg px-4 py-2 text-[var(--color-foreground)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-text)]"
            style={{
              background: 'var(--brain-surface)',
              border: '1px solid var(--brain-border)',
              resize: 'vertical',
            }}
          />
          <label htmlFor="f-date" className="-mb-2 text-sm text-[var(--color-muted-foreground)]">
            Data (opzionale)
          </label>
          <input
            id="f-date"
            type="date"
            value={formDate}
            onChange={(e) => setFormDate(e.target.value)}
            className="rounded-lg px-4 py-2 text-[var(--color-foreground)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-text)]"
            style={{
              background: 'var(--brain-surface)',
              border: '1px solid var(--brain-border)',
              colorScheme: 'dark',
            }}
          />
          <div className="flex items-center gap-4">
            <label htmlFor="f-weight" className="text-sm text-[var(--color-muted-foreground)]">
              Importanza: {formWeight} su 5
            </label>
            <input
              id="f-weight"
              type="range"
              min={1}
              max={5}
              value={formWeight}
              onChange={(e) => setFormWeight(Number(e.target.value))}
              className="flex-1 accent-[var(--brand)]"
            />
          </div>
          <div>
            <label
              htmlFor="f-photo"
              className="mb-1 block text-sm text-[var(--color-muted-foreground)]"
            >
              Foto (opzionale)
            </label>
            <input
              id="f-photo"
              ref={photoInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => setFormPhoto(e.target.files?.[0] ?? null)}
              className="text-sm text-[var(--color-muted-foreground)]"
            />
          </div>
          {formError && (
            <p role="alert" className="text-sm text-[var(--brain-error)]">
              {formError}
            </p>
          )}
          <button
            type="submit"
            disabled={formSubmitting}
            className="rounded-lg bg-[var(--brand)] py-2 font-semibold text-white transition-colors hover:bg-[var(--brand-hover)] disabled:opacity-50"
          >
            {formSubmitting ? 'Salvo…' : 'Salva Ricordo'}
          </button>
        </form>
      </div>

      {/* Memories list */}
      <div>
        <h2 className="mb-5 text-lg font-semibold text-[var(--color-foreground)]">
          Ricordi Salvati
        </h2>
        {listError && (
          <p role="alert" className="mb-3 text-sm text-[var(--brain-error)]">
            {listError}
          </p>
        )}
        {listLoading ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">Carico…</p>
        ) : memories.length === 0 ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">Nessun ricordo.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {memories.map((m) => (
              <div
                key={m.id}
                className="flex items-start justify-between rounded-xl p-4"
                style={{ background: 'var(--color-card)', border: '1px solid var(--brain-border)' }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 font-semibold break-words text-[var(--color-foreground)]">
                      {m.title}
                    </span>
                    <span
                      className="rounded-full px-2 py-0.5 text-xs text-[var(--brand-text)]"
                      style={{ background: 'var(--brand-tint)' }}
                    >
                      peso {m.weight}
                    </span>
                    {m.has_photo && (
                      <span className="text-xs text-[var(--color-muted-foreground)]">con foto</span>
                    )}
                  </div>
                  {m.date && (
                    <p className="mt-0.5 text-xs text-[var(--color-muted-foreground)]">
                      {new Date(m.date).toLocaleDateString('it-IT')}
                    </p>
                  )}
                  <p className="mt-1 line-clamp-2 text-sm text-[var(--color-muted-foreground)]">
                    {m.body}
                  </p>
                </div>
                <button
                  onClick={() => handleDelete(m)}
                  aria-label={`Elimina ${m.title}`}
                  className="ml-4 shrink-0 rounded-lg px-3 py-1.5 text-sm text-[var(--brain-error)] transition-colors hover:bg-[var(--brain-error)]/10"
                >
                  Elimina
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
      {confirmDialog}
    </main>
  );
}
