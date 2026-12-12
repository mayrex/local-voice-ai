'use client';

import { useEffect, useRef, useState } from 'react';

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

  // Add form state
  const [formTitle, setFormTitle] = useState('');
  const [formBody, setFormBody] = useState('');
  const [formDate, setFormDate] = useState('');
  const [formWeight, setFormWeight] = useState(3);
  const [formPhoto, setFormPhoto] = useState<File | null>(null);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const photoInputRef = useRef<HTMLInputElement>(null);

  const fetchMemories = async () => {
    setListLoading(true);
    try {
      const r = await fetch('/api/scrapbook');
      const data = await r.json();
      setMemories(data.items ?? data ?? []);
    } catch {
      // ignore
    } finally {
      setListLoading(false);
    }
  };

  useEffect(() => {
    if (adminKey) {
      fetchMemories();
    }
  }, [adminKey]);

  const handleLogin = async () => {
    if (!inputKey.trim()) return;
    setAuthLoading(true);
    setAuthError('');
    try {
      const r = await fetch('/api/scrapbook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Key': inputKey,
        },
        body: JSON.stringify({ title: '__auth_test__', body: '', weight: 1 }),
      });
      if (r.status === 403) {
        setAuthError('Password errata.');
        return;
      }
      if (r.status === 201 || r.ok) {
        const created = await r.json();
        // Delete the test entry
        try {
          await fetch(`/api/scrapbook/${created.id}`, {
            method: 'DELETE',
            headers: { 'X-Admin-Key': inputKey },
          });
        } catch {
          // ignore
        }
        setAdminKey(inputKey);
      } else {
        setAuthError('Errore di autenticazione.');
      }
    } catch {
      setAuthError('Errore di rete.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await fetch(`/api/scrapbook/${id}`, {
        method: 'DELETE',
        headers: { 'X-Admin-Key': adminKey },
      });
      setMemories((prev) => prev.filter((m) => m.id !== id));
    } catch {
      // ignore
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
        const err = await r.text();
        setFormError(`Errore: ${err}`);
        return;
      }

      const created = await r.json();

      if (formPhoto) {
        const fd = new FormData();
        fd.append('file', formPhoto);
        await fetch(`/api/scrapbook/${created.id}/photo`, {
          method: 'POST',
          headers: { 'X-Admin-Key': adminKey },
          body: fd,
        });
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
      setFormError('Errore durante il salvataggio.');
    } finally {
      setFormSubmitting(false);
    }
  };

  // --- Login screen ---
  if (!adminKey) {
    return (
      <div
        className="flex min-h-screen items-center justify-center"
        style={{ background: '#0a0a0f' }}
      >
        <div
          className="w-full max-w-sm rounded-2xl p-8"
          style={{ background: '#0f0f1a', border: '1px solid rgba(139,92,246,0.3)' }}
        >
          <h1 className="mb-6 text-2xl font-bold text-violet-400">Admin Ricordi</h1>
          <input
            type="password"
            value={inputKey}
            onChange={(e) => setInputKey(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
            placeholder="Chiave admin"
            className="mb-4 w-full rounded-lg px-4 py-2 text-white outline-none"
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(139,92,246,0.3)',
            }}
          />
          {authError && <p className="mb-3 text-sm text-red-400">{authError}</p>}
          <button
            onClick={handleLogin}
            disabled={authLoading}
            className="w-full rounded-lg py-2 font-semibold text-white transition-opacity disabled:opacity-50"
            style={{ background: 'rgba(139,92,246,0.7)' }}
          >
            {authLoading ? 'Accesso...' : 'Accedi'}
          </button>
        </div>
      </div>
    );
  }

  // --- Admin panel ---
  return (
    <div className="min-h-screen p-8 text-white" style={{ background: '#0a0a0f' }}>
      <h1 className="mb-8 text-2xl font-bold text-violet-400">Gestione Ricordi</h1>

      {/* Add form */}
      <div
        className="mb-10 rounded-2xl p-6"
        style={{ background: '#0f0f1a', border: '1px solid rgba(139,92,246,0.3)' }}
      >
        <h2 className="mb-5 text-lg font-semibold text-violet-300">Aggiungi Ricordo</h2>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <input
            type="text"
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
            placeholder="Titolo"
            className="rounded-lg px-4 py-2 text-white outline-none"
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(139,92,246,0.2)',
            }}
          />
          <textarea
            value={formBody}
            onChange={(e) => setFormBody(e.target.value)}
            placeholder="Testo del ricordo..."
            rows={4}
            className="rounded-lg px-4 py-2 text-white outline-none"
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(139,92,246,0.2)',
              resize: 'vertical',
            }}
          />
          <input
            type="date"
            value={formDate}
            onChange={(e) => setFormDate(e.target.value)}
            className="rounded-lg px-4 py-2 text-white outline-none"
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(139,92,246,0.2)',
              colorScheme: 'dark',
            }}
          />
          <div className="flex items-center gap-4">
            <label className="text-sm text-gray-400">Peso: {formWeight}</label>
            <input
              type="range"
              min={1}
              max={5}
              value={formWeight}
              onChange={(e) => setFormWeight(Number(e.target.value))}
              className="flex-1"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm text-gray-400">Foto (opzionale)</label>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => setFormPhoto(e.target.files?.[0] ?? null)}
              className="text-sm text-gray-300"
            />
          </div>
          {formError && <p className="text-sm text-red-400">{formError}</p>}
          <button
            type="submit"
            disabled={formSubmitting}
            className="rounded-lg py-2 font-semibold text-white transition-opacity disabled:opacity-50"
            style={{ background: 'rgba(139,92,246,0.7)' }}
          >
            {formSubmitting ? 'Salvataggio...' : 'Salva Ricordo'}
          </button>
        </form>
      </div>

      {/* Memories list */}
      <div>
        <h2 className="mb-5 text-lg font-semibold text-violet-300">Ricordi Salvati</h2>
        {listLoading ? (
          <p className="text-sm text-gray-500">Caricamento...</p>
        ) : memories.length === 0 ? (
          <p className="text-sm text-gray-500">Nessun ricordo.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {memories.map((m) => (
              <div
                key={m.id}
                className="flex items-start justify-between rounded-xl p-4"
                style={{ background: '#0f0f1a', border: '1px solid rgba(139,92,246,0.2)' }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-white">{m.title}</span>
                    <span
                      className="rounded-full px-2 py-0.5 text-xs text-violet-300"
                      style={{ background: 'rgba(139,92,246,0.2)' }}
                    >
                      peso {m.weight}
                    </span>
                    {m.has_photo && <span className="text-xs text-gray-500">📷</span>}
                  </div>
                  {m.date && (
                    <p className="mt-0.5 text-xs text-gray-500">
                      {new Date(m.date).toLocaleDateString('it-IT')}
                    </p>
                  )}
                  <p className="mt-1 line-clamp-2 text-sm text-gray-400">{m.body}</p>
                </div>
                <button
                  onClick={() => handleDelete(m.id)}
                  className="ml-4 shrink-0 rounded-lg px-3 py-1.5 text-sm text-red-400 transition-colors hover:bg-red-900/30"
                >
                  Elimina
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
