'use client';

import { useEffect, useState } from 'react';
import { Database, FloppyDisk, Info } from '@phosphor-icons/react';
import { PageHeader } from '@/components/shared/page-header';

interface BrainStats {
  memory_count: number;
  document_count: number;
  conversation_count: number;
  entity_count: number;
  relationship_count: number;
  total_chunks: number;
  embeddings_enabled: boolean;
  pending_review_count: number;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-[var(--brain-border)] bg-[var(--brain-surface)] p-5">
      <h2 className="mb-4 text-sm font-semibold text-[var(--color-foreground)]">{title}</h2>
      {children}
    </section>
  );
}

function Row({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-t border-[var(--brain-border)] py-3 first:border-0 first:pt-0">
      <div>
        <p className="text-sm text-[var(--color-foreground)]">{label}</p>
        {description && (
          <p className="mt-0.5 text-xs text-[var(--color-muted-foreground)]">{description}</p>
        )}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export default function SettingsPage() {
  const [stats, setStats] = useState<BrainStats | null>(null);
  const [exporting, setExporting] = useState(false);
  const [rebuilding, setRebuilding] = useState(false);

  useEffect(() => {
    fetch('/api/brain/stats')
      .then((r) => r.json())
      .then(setStats)
      .catch(console.error);
  }, []);

  const exportBrain = async () => {
    setExporting(true);
    try {
      const r = await fetch('/api/brain/export');
      if (!r.ok) throw new Error('Export failed');
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `jarvis-brain-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      alert('Esportazione non disponibile al momento.');
    } finally {
      setExporting(false);
    }
  };

  const rebuildIndex = async () => {
    if (!confirm('Ricostruire tutti gli indici FTS? Potrebbe richiedere tempo.')) return;
    setRebuilding(true);
    try {
      await fetch('/api/brain/reindex', { method: 'POST' });
      alert('Reindicizzazione avviata in background.');
    } catch {
      alert('Reindicizzazione non disponibile.');
    } finally {
      setRebuilding(false);
    }
  };

  return (
    <div className="p-6">
      <div className="max-w-2xl space-y-4">
        <PageHeader
          title="Impostazioni"
          description="Configurazione del Personal Brain e dei servizi"
        />

        {/* Brain stats */}
        {stats && (
          <Section title="Stato del database">
            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
              {[
                ['Memorie', stats.memory_count],
                ['Documenti', stats.document_count],
                ['Conversazioni', stats.conversation_count],
                ['Entità grafo', stats.entity_count],
                ['Relazioni', stats.relationship_count],
                ['Chunk indicizzati', stats.total_chunks],
              ].map(([label, value]) => (
                <div
                  key={label as string}
                  className="rounded-lg border border-[var(--brain-border)] p-3"
                >
                  <p className="text-xl font-semibold text-[var(--color-foreground)] tabular-nums">
                    {(value as number).toLocaleString()}
                  </p>
                  <p className="text-[var(--color-muted-foreground)]">{label as string}</p>
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  background: stats.embeddings_enabled
                    ? 'var(--brain-success)'
                    : 'var(--brain-warning)',
                }}
              />
              Embeddings semantici:{' '}
              {stats.embeddings_enabled
                ? 'attivi (google text-embedding-004)'
                : 'disabilitati (solo FTS)'}
            </div>
          </Section>
        )}

        {/* Storage */}
        <Section title="Storage e privacy">
          <Row
            label="Directory del database"
            description="Configurabile tramite JARVIS_BRAIN_DIR in .env.local"
          >
            <code className="rounded bg-[var(--brain-surface)] px-2 py-1 text-xs text-[var(--color-muted-foreground)]">
              ~/.jarvis/brain.db
            </code>
          </Row>
          <Row label="Modalità storage" description="I dati rimangono sul computer locale">
            <span
              className="rounded px-2 py-0.5 text-xs"
              style={{
                background: 'color-mix(in oklch, var(--brain-success) 15%, transparent)',
                color: 'var(--brain-success)',
              }}
            >
              Local-first
            </span>
          </Row>
          <Row
            label="Embeddings"
            description="Invia testo a Google AI per calcolare embedding semantici (richiede GOOGLE_API_KEY)"
          >
            <span
              className="rounded px-2 py-0.5 text-xs"
              style={{
                background: 'color-mix(in oklch, var(--brain-warning) 15%, transparent)',
                color: 'var(--brain-warning)',
              }}
            >
              Opt-in
            </span>
          </Row>
        </Section>

        {/* Maintenance */}
        <Section title="Manutenzione">
          <Row
            label="Esporta Brain"
            description="Scarica un backup JSON di memorie, documenti e conversazioni"
          >
            <button
              onClick={exportBrain}
              disabled={exporting}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--brain-border)] px-3 py-1.5 text-sm text-[var(--color-muted-foreground)] transition-colors hover:border-[var(--brain-accent)] hover:text-[var(--brain-accent)] focus-visible:outline-2 disabled:opacity-50"
            >
              <FloppyDisk size={12} />
              {exporting ? 'Esporto…' : 'Esporta'}
            </button>
          </Row>
          <Row
            label="Reindicizza tutto"
            description="Ricostruisce gli indici FTS per memorie, documenti e conversazioni"
          >
            <button
              onClick={rebuildIndex}
              disabled={rebuilding}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--brain-border)] px-3 py-1.5 text-sm text-[var(--color-muted-foreground)] transition-colors hover:border-[var(--brain-accent)] hover:text-[var(--brain-accent)] focus-visible:outline-2 disabled:opacity-50"
            >
              <Database size={12} />
              {rebuilding ? 'Ricostruisco…' : 'Reindicizza'}
            </button>
          </Row>
        </Section>

        {/* Info */}
        <div className="flex items-start gap-2 rounded-xl border border-[var(--brain-border)] p-4 text-xs text-[var(--color-muted-foreground)]">
          <Info size={14} className="mt-0.5 shrink-0" />
          <p>
            Le informazioni sensibili (password, token, chiavi) non vengono mai indicizzate. Puoi
            modificare o eliminare qualsiasi memoria dal Personal Brain. Le directory di sistema e i
            file di configurazione sono esclusi dall&apos;indicizzazione automatica.
          </p>
        </div>
      </div>
    </div>
  );
}
