'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Database, FloppyDisk, Info } from '@phosphor-icons/react';
import { restartStory } from '@/components/app/story-stations';
import { LoadError } from '@/components/shared/load-error';
import { PageHeader } from '@/components/shared/page-header';
import { isMusicMuted, onMusicChange, setMusicMuted } from '@/lib/audio-manager';
import { buildBrainBackup, downloadJson, reindexAllDocuments } from '@/lib/brain-backup';
import { IF_IT_PERSISTS, JARVIS_EXAMPLES } from '@/lib/copy';
import { setDevMode, useDevMode } from '@/lib/dev-mode';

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

function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="relative h-6 w-11 rounded-full border border-[var(--brain-border)] transition-colors focus-visible:outline-2"
      style={{
        background: checked
          ? 'var(--brand)'
          : 'color-mix(in oklch, var(--color-muted-foreground) 35%, transparent)',
      }}
    >
      <span
        aria-hidden
        className="absolute top-0.5 left-0.5 h-4.5 w-4.5 rounded-full bg-white transition-transform"
        style={{ transform: checked ? 'translateX(1.25rem)' : 'none' }}
      />
    </button>
  );
}

// Things she can say to Jarvis, each backed by a real tool (YouTube, memory, screen vision).

export default function SettingsPage() {
  const [stats, setStats] = useState<BrainStats | null>(null);
  const [exporting, setExporting] = useState(false);
  const [rebuilding, setRebuilding] = useState(false);
  const [statsError, setStatsError] = useState(false);
  // Inline result of the last maintenance action (replaces the native alert()).
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const devMode = useDevMode();
  const [musicOn, setMusicOn] = useState(true);

  useEffect(() => {
    const sync = () => setMusicOn(!isMusicMuted());
    sync();
    return onMusicChange(sync);
  }, []);

  const loadStats = () => {
    setStatsError(false);
    fetch('/api/brain/stats')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(setStats)
      .catch((e) => {
        console.error(e);
        setStatsError(true);
      });
  };
  useEffect(loadStats, []);

  const exportBrain = async () => {
    setExporting(true);
    setNotice(null);
    try {
      const backup = await buildBrainBackup();
      downloadJson(backup, `jarvis-backup-${new Date().toISOString().slice(0, 10)}.json`);
      setNotice({
        tone: 'ok',
        text: `Backup scaricato: ${backup.memories.length} memorie, ${backup.documents.length} documenti, ${backup.conversations.length} conversazioni.`,
      });
    } catch (e) {
      console.error(e);
      setNotice({
        tone: 'error',
        text: 'Backup non riuscito. Riprova tra poco. ' + IF_IT_PERSISTS,
      });
    } finally {
      setExporting(false);
    }
  };

  const rebuildIndex = async () => {
    setRebuilding(true);
    setNotice(null);
    try {
      const { ok, failed } = await reindexAllDocuments();
      setNotice(
        failed === 0
          ? {
              tone: 'ok',
              text:
                ok === 0
                  ? 'Non ci sono documenti da reindicizzare.'
                  : `${ok} ${ok === 1 ? 'documento reindicizzato' : 'documenti reindicizzati'}.`,
            }
          : { tone: 'error', text: `${ok} reindicizzati, ${failed} non riusciti. Riprova.` }
      );
    } catch (e) {
      console.error(e);
      setNotice({
        tone: 'error',
        text: 'Reindicizzazione non riuscita. Riprova tra poco. ' + IF_IT_PERSISTS,
      });
    } finally {
      setRebuilding(false);
    }
  };

  return (
    <div className="p-6">
      <div className="mx-auto max-w-3xl space-y-4">
        <PageHeader title="Impostazioni" description="La storia, la musica e cosa ricorda Jarvis" />

        <Section title="Per te">
          <Row label="Rivedi la storia" description="Ricomincia da “Ciao, Annalisa.”">
            <Link
              href="/"
              onClick={() => restartStory()}
              className="rounded-lg bg-[var(--brand)] px-3 py-1.5 text-sm font-medium text-white hover:bg-[var(--brand-hover)] focus-visible:outline-2"
            >
              Rivedi
            </Link>
          </Row>
          <Row
            label="Musica della storia"
            description="Puoi cambiarla anche durante la storia, dal pulsante in basso a sinistra"
          >
            <Switch
              label="Musica della storia"
              checked={musicOn}
              onChange={(on) => setMusicMuted(!on)}
            />
          </Row>
          <div className="border-t border-[var(--brain-border)] pt-3">
            <p className="text-sm text-[var(--color-foreground)]">Cosa chiedere a Jarvis</p>
            <p className="mt-0.5 text-xs text-[var(--color-muted-foreground)]">
              In{' '}
              <Link
                href="/voice"
                className="text-[var(--brand-text)] underline-offset-2 hover:underline"
              >
                Voce
              </Link>
              , premi il pulsante e prova a dire:
            </p>
            <ul className="mt-2 space-y-1.5">
              {JARVIS_EXAMPLES.map((ex) => (
                <li key={ex} className="text-sm text-[var(--color-foreground)]">
                  “{ex}”
                </li>
              ))}
            </ul>
          </div>
        </Section>

        {statsError && <LoadError what="lo stato della memoria" onRetry={loadStats} />}

        {/* Brain stats */}
        {stats && (
          <Section title="Cosa ricorda Jarvis">
            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
              {[
                ['Memorie', stats.memory_count],
                ['Documenti', stats.document_count],
                ['Conversazioni', stats.conversation_count],
                ...(devMode
                  ? [
                      ['Concetti', stats.entity_count],
                      ['Collegamenti', stats.relationship_count],
                      ['Frammenti indicizzati', stats.total_chunks],
                    ]
                  : []),
              ].map(([label, value]) => (
                <div
                  key={label as string}
                  className="rounded-lg border border-[var(--brain-border)] p-3"
                >
                  <p className="text-xl font-semibold text-[var(--color-foreground)] tabular-nums">
                    {(value as number).toLocaleString('it-IT')}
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
              Ricerca per significato:{' '}
              {stats.embeddings_enabled
                ? `attiva${devMode ? ' (Google text-embedding-004)' : ''}`
                : 'disattivata, la ricerca usa solo le parole chiave'}
            </div>
          </Section>
        )}

        {/* Storage */}
        <Section title="Dove sono i dati">
          {devMode && (
            <Row label="Posizione" description="Si cambia con JARVIS_BRAIN_DIR nel file .env.local">
              <code className="rounded bg-[var(--brain-surface)] px-2 py-1 text-xs text-[var(--color-muted-foreground)]">
                ~/.jarvis/brain.db
              </code>
            </Row>
          )}
          <Row
            label="Archiviazione"
            description="Memorie, documenti e conversazioni sono salvati su questo computer"
          >
            <span
              className="rounded px-2 py-0.5 text-xs"
              style={{
                background: 'color-mix(in oklch, var(--brain-success) 15%, transparent)',
                color: 'var(--brain-success)',
              }}
            >
              Su questo computer
            </span>
          </Row>
          <Row
            label="Ricerca per significato"
            description={
              devMode
                ? 'Se attiva, il testo viene inviato a Google AI per capirne il significato (serve GOOGLE_API_KEY)'
                : stats?.embeddings_enabled
                  ? 'Per capirne il significato, il testo viene inviato a Google'
                  : 'Jarvis cerca le parole esatte. Se attiva, il testo viene inviato a Google per capirne il significato'
            }
          >
            <span
              className="rounded px-2 py-0.5 text-xs"
              style={{
                background: 'color-mix(in oklch, var(--color-muted-foreground) 15%, transparent)',
                color: 'var(--color-foreground)',
              }}
            >
              {stats ? (stats.embeddings_enabled ? 'Attiva' : 'Disattivata') : 'Facoltativa'}
            </span>
          </Row>
        </Section>

        {/* Maintenance */}
        <Section title="Manutenzione">
          <Row
            label="Scarica un backup"
            description={
              statsError
                ? 'Non disponibile finché Jarvis non risponde'
                : 'Un file con tutto ciò che Jarvis ricorda: memorie, documenti e conversazioni'
            }
          >
            <button
              onClick={exportBrain}
              disabled={exporting || statsError}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--brain-border)] px-3 py-1.5 text-sm text-[var(--color-muted-foreground)] transition-colors hover:border-[var(--brain-accent)] hover:text-[var(--brand-text)] focus-visible:outline-2 disabled:opacity-50"
            >
              <FloppyDisk size={12} aria-hidden />
              {exporting ? 'Preparo…' : 'Scarica'}
            </button>
          </Row>
          {devMode && (
            <Row
              label="Reindicizza i documenti"
              description="Rilegge ogni documento importato e ne aggiorna l’indice di ricerca"
            >
              <button
                onClick={rebuildIndex}
                disabled={rebuilding}
                className="flex items-center gap-1.5 rounded-lg border border-[var(--brain-border)] px-3 py-1.5 text-sm text-[var(--color-muted-foreground)] transition-colors hover:border-[var(--brain-accent)] hover:text-[var(--brand-text)] focus-visible:outline-2 disabled:opacity-50"
              >
                <Database size={12} aria-hidden />
                {rebuilding ? 'Ricostruisco…' : 'Reindicizza'}
              </button>
            </Row>
          )}
          {notice && (
            <p
              role="status"
              className="mt-3 text-sm"
              style={{
                color: notice.tone === 'ok' ? 'var(--brain-success)' : 'var(--brain-error)',
              }}
            >
              {notice.text}
            </p>
          )}
        </Section>

        <Section title="Modalità sviluppatore">
          <Row
            label="Mostra le sezioni tecniche"
            description="Aggiunge al menu Memoria, Conversazioni, Documenti, Agenti e gli altri strumenti di Jarvis"
          >
            <Switch label="Mostra le sezioni tecniche" checked={devMode} onChange={setDevMode} />
          </Row>
        </Section>

        {/* Info */}
        <div className="flex items-start gap-2 rounded-xl border border-[var(--brain-border)] p-4 text-xs text-[var(--color-muted-foreground)]">
          <Info size={14} aria-hidden className="mt-0.5 shrink-0" />
          <p>
            Le informazioni sensibili (password, token, chiavi) non vengono mai indicizzate.
            {devMode &&
              ' Puoi modificare o eliminare qualsiasi memoria dalla sezione Memoria di Jarvis. Le cartelle di sistema e i file di configurazione sono esclusi dall’indicizzazione automatica.'}
          </p>
        </div>
      </div>
    </div>
  );
}
