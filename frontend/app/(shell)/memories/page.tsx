'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import MemoryOverlay from '@/components/scrapbook/MemoryOverlay';

const BlackHoleCanvas = dynamic(() => import('@/components/scrapbook/BlackHoleCanvas'), {
  ssr: false,
});

interface MemoryEntry {
  id: string;
  title: string;
  weight: number;
}

interface MemoryDetail {
  id: string;
  title: string;
  body: string;
  date: string | null;
  has_photo: boolean;
}

export default function MemoriesPage() {
  const [entries, setEntries] = useState<MemoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMemory, setSelectedMemory] = useState<MemoryDetail | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/scrapbook')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => setEntries(Array.isArray(data) ? data : (data.items ?? [])))
      .catch((e) => {
        console.error(e);
        setError('Non riesco a caricare i ricordi. Controlla che Jarvis sia avviato e riprova.');
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSelect = async (id: string) => {
    try {
      const r = await fetch(`/api/scrapbook/${encodeURIComponent(id)}`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setSelectedMemory(await r.json());
    } catch (e) {
      console.error(e);
      setError('Questo ricordo non si apre. Riprova tra poco.');
    }
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-sm" style={{ color: 'var(--color-muted-foreground)' }}>
          Caricamento ricordi...
        </p>
      </div>
    );
  }

  return (
    <div
      className="relative"
      style={{ width: '100%', height: 'calc(100dvh - var(--topbar-height))' }}
    >
      <BlackHoleCanvas entries={entries} onSelect={handleSelect} />

      {/* The canvas is pointer-only: this panel names the page and lists every memory as a button. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-4 p-6">
        <div className="pointer-events-auto max-w-xs rounded-xl border border-[var(--brain-border)] bg-[var(--color-background)]/80 p-4 backdrop-blur-sm">
          <h1 className="text-lg font-semibold text-[var(--color-foreground)]">
            Universo dei Ricordi
          </h1>
          <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
            {entries.length === 0
              ? 'Nessun ricordo, per ora.'
              : `${entries.length} ${entries.length === 1 ? 'ricordo' : 'ricordi'} in orbita. Clicca un pianeta, oppure scegli dall'elenco.`}
          </p>
          {entries.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-medium text-[var(--brand-text)]">
                Elenco dei ricordi
              </summary>
              <ul className="mt-2 max-h-[50vh] space-y-1 overflow-y-auto">
                {entries.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => handleSelect(e.id)}
                      className="w-full rounded-md px-2 py-1.5 text-left text-sm text-[var(--color-foreground)] hover:bg-[var(--brain-surface-hover)]"
                    >
                      {e.title}
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="absolute bottom-6 left-1/2 -translate-x-1/2 rounded-lg border border-[var(--brain-error)]/40 bg-[var(--color-background)]/90 px-4 py-2 text-sm text-[var(--color-foreground)]"
        >
          {error}
        </p>
      )}

      {!error && entries.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
          <div className="max-w-sm text-center">
            <p className="text-base font-medium text-[var(--color-foreground)]">
              Qui orbiteranno i vostri ricordi
            </p>
            <p className="mt-2 text-sm text-[var(--color-muted-foreground)]">
              Ogni ricordo aggiunto diventa un pianeta attorno al buco nero.
            </p>
          </div>
        </div>
      )}

      <MemoryOverlay memory={selectedMemory} onClose={() => setSelectedMemory(null)} />
    </div>
  );
}
