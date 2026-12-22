'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle, Lightning, MagnifyingGlass, Warning, X } from '@phosphor-icons/react';
import { DetailPanel } from '@/components/shared/detail-panel';
import { EmptyState } from '@/components/shared/empty-state';
import { LoadError } from '@/components/shared/load-error';
import { localizeCapability } from '@/lib/capability-labels';
import { fetchJson } from '@/lib/fetch-json';
import { cn } from '@/lib/utils';

interface Capability {
  id: string;
  name: string;
  description: string;
  category: string;
  status: 'active' | 'available' | 'unavailable' | 'error';
  dependencies: string[];
  last_used?: string;
  error_message?: string;
}

const STATUS_STYLES: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  active: { label: 'Attiva', color: 'var(--brain-success)', icon: CheckCircle },
  available: { label: 'Disponibile', color: 'var(--brand-text)', icon: CheckCircle },
  unavailable: { label: 'Non disponibile', color: 'var(--color-muted-foreground)', icon: X },
  error: { label: 'Errore', color: 'var(--brain-error)', icon: Warning },
};

interface CapabilityCardProps {
  cap: Capability;
  onClick?: () => void;
}

function CapabilityCard({ cap, onClick }: CapabilityCardProps) {
  const style = STATUS_STYLES[cap.status] || STATUS_STYLES.unavailable;
  const StatusIcon = style.icon;

  return (
    <button
      onClick={onClick}
      className={cn(
        'flex min-w-0 flex-col gap-2.5 rounded-xl border border-[var(--brain-border)] bg-[var(--brain-surface)] p-4 text-left',
        'transition-colors hover:bg-[var(--brain-surface-hover)] focus-visible:outline-2 focus-visible:outline-[var(--brand-text)]'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-[var(--color-foreground)]">{cap.name}</p>
          <p className="text-xs text-[var(--color-muted-foreground)]">{cap.category}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <StatusIcon size={12} weight="fill" style={{ color: style.color }} />
          <span className="text-xs" style={{ color: style.color }}>
            {style.label}
          </span>
        </div>
      </div>
      <p className="line-clamp-2 text-xs text-[var(--color-muted-foreground)]">{cap.description}</p>
      {cap.last_used && (
        <p className="text-xs text-[var(--color-muted-foreground)]">
          Ultimo uso: {new Date(cap.last_used).toLocaleDateString('it-IT')}
        </p>
      )}
    </button>
  );
}

export function CapabilityList() {
  const [capabilities, setCapabilities] = useState<Capability[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [selected, setSelected] = useState<Capability | null>(null);

  const fetchCapabilities = useCallback(() => {
    setLoading(true);
    setLoadError(false);
    fetchJson<unknown>('/api/brain/capabilities')
      .then((data) =>
        setCapabilities(Array.isArray(data) ? (data as Capability[]).map(localizeCapability) : [])
      )
      .catch((e) => {
        console.error(e);
        setLoadError(true);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchCapabilities();
  }, [fetchCapabilities]);

  const categories = [...new Set(capabilities.map((c) => c.category))].sort();

  const filtered = capabilities.filter((c) => {
    const q = search.toLowerCase();
    const matchSearch =
      !q || c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q);
    const matchCat = !categoryFilter || c.category === categoryFilter;
    return matchSearch && matchCat;
  });

  const counts = {
    active: capabilities.filter((c) => c.status === 'active').length,
    available: capabilities.filter((c) => c.status === 'available').length,
    unavailable: capabilities.filter((c) => c.status === 'unavailable').length,
  };

  return (
    <div className="flex gap-6">
      {/* Main list */}
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        {/* Summary bar */}
        {!loading && !loadError && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <span style={{ color: 'var(--brain-success)' }}>
              {counts.active} {counts.active === 1 ? 'attiva' : 'attive'}
            </span>
            <span style={{ color: 'var(--brand-text)' }}>
              {counts.available} {counts.available === 1 ? 'disponibile' : 'disponibili'}
            </span>
            <span className="text-[var(--color-muted-foreground)]">
              {counts.unavailable} non disponibili
            </span>
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-wrap gap-2">
          <div className="flex min-w-48 flex-1 items-center gap-2 rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 focus-within:ring-2 focus-within:ring-[var(--brand-text)]">
            <MagnifyingGlass
              size={14}
              aria-hidden
              className="text-[var(--color-muted-foreground)]"
            />
            <input
              aria-label="Cerca capacità"
              type="search"
              placeholder="Cerca capacità…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="flex-1 bg-transparent text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus:outline-none"
            />
          </div>
          <select
            aria-label="Filtra per categoria"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] focus-visible:outline-2"
          >
            <option value="">Tutte le categorie</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {/* Grid */}
        {loadError ? (
          <LoadError what="le capacità" onRetry={fetchCapabilities} />
        ) : loading ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">Carico capacità…</p>
        ) : filtered.length === 0 ? (
          <EmptyState icon={Lightning} title="Nessuna capacità trovata" />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((cap) => (
              <CapabilityCard key={cap.id} cap={cap} onClick={() => setSelected(cap)} />
            ))}
          </div>
        )}
      </div>

      {/* Detail panel */}
      {selected && (
        <DetailPanel label="Dettaglio della capacità">
          <div className="mb-3 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold break-words text-[var(--color-foreground)]">
                {selected.name}
              </h2>
              <p className="text-xs text-[var(--color-muted-foreground)]">{selected.category}</p>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              aria-label="Chiudi dettagli"
              className="flex size-7 shrink-0 items-center justify-center rounded text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] focus-visible:outline-2"
            >
              <X size={14} aria-hidden />
            </button>
          </div>
          <p className="mb-3 text-sm text-[var(--color-foreground)]">{selected.description}</p>
          {selected.dependencies.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-medium text-[var(--color-muted-foreground)]">
                Richiede
              </p>
              <div className="flex flex-wrap gap-1">
                {selected.dependencies.map((d) => (
                  <span
                    key={d}
                    className="rounded bg-[var(--brain-surface)] px-2 py-0.5 text-xs text-[var(--color-muted-foreground)]"
                  >
                    {d}
                  </span>
                ))}
              </div>
            </div>
          )}
          {selected.error_message && (
            <p className="mt-3 text-xs" style={{ color: 'var(--brain-error)' }}>
              {selected.error_message}
            </p>
          )}
        </DetailPanel>
      )}
    </div>
  );
}
