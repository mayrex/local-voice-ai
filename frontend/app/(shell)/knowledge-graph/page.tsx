'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Graph, List, MagnifyingGlass, X } from '@phosphor-icons/react';
import { GraphCanvas, NODE_COLORS } from '@/components/knowledge-graph/graph-canvas';
import { DetailPanel } from '@/components/shared/detail-panel';
import { EmptyState } from '@/components/shared/empty-state';
import { LoadError } from '@/components/shared/load-error';
import { fetchJson } from '@/lib/fetch-json';

interface GraphData {
  nodes: Array<{
    id: string;
    name: string;
    type: string;
    description?: string;
    created_at: string;
  }>;
  edges: Array<{
    id: string;
    from_entity_id: string;
    to_entity_id: string;
    relation_type: string;
    confidence: number;
  }>;
}

interface NodeDetail {
  id: string;
  name: string;
  type: string;
  description?: string;
}

const ENTITY_TYPES = [
  'memory',
  'concept',
  'person',
  'project',
  'document',
  'conversation',
  'decision',
  'procedure',
  'application',
  'skill',
  'topic',
];

const ENTITY_LABELS: Record<string, string> = {
  memory: 'Memoria',
  concept: 'Concetto',
  person: 'Persona',
  project: 'Progetto',
  document: 'Documento',
  conversation: 'Conversazione',
  decision: 'Decisione',
  procedure: 'Procedura',
  application: 'Applicazione',
  skill: 'Capacità',
  topic: 'Argomento',
};

// Relation types are free text: known ones get an Italian label.
const RELATION_LABELS: Record<string, string> = {
  related_to: 'collegato a',
  part_of: 'parte di',
  belongs_to: 'appartiene a',
  mentions: 'menziona',
  uses: 'usa',
  depends_on: 'dipende da',
};

const relationLabel = (type: string) =>
  RELATION_LABELS[type.toLowerCase()] ?? type.replace(/_/g, ' ').toLowerCase();

const TypeDot = ({ type }: { type: string }) => (
  <span
    aria-hidden
    className="size-2 shrink-0 rounded-full"
    style={{ background: NODE_COLORS[type] ?? NODE_COLORS.memory }}
  />
);

export default function KnowledgeGraphPage() {
  const [graphData, setGraphData] = useState<GraphData>({ nodes: [], edges: [] });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [selectedNode, setSelectedNode] = useState<NodeDetail | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [asList, setAsList] = useState(false);

  const fetchGraph = useCallback(() => {
    setLoading(true);
    setLoadError(false);
    fetchJson<GraphData>('/api/brain/graph?limit=300')
      .then((d) => setGraphData(d))
      .catch((e) => {
        console.error(e);
        setLoadError(true);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchGraph();
  }, [fetchGraph]);

  // The API always returns the whole graph: search and type filter work on what is loaded.
  const visibleNodes = useMemo(() => {
    const query = search.trim().toLowerCase();
    return graphData.nodes.filter(
      (n) =>
        (!typeFilter || n.type === typeFilter) && (!query || n.name.toLowerCase().includes(query))
    );
  }, [graphData, search, typeFilter]);
  const visibleIds = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);
  const visibleEdges = graphData.edges.filter(
    (e) => visibleIds.has(e.from_entity_id) && visibleIds.has(e.to_entity_id)
  ).length;
  const visibleTypes = ENTITY_TYPES.filter((t) => visibleNodes.some((n) => n.type === t));

  return (
    <div
      className="fixed inset-0 flex flex-col"
      style={{ left: 'var(--sidebar-width)', top: 'var(--topbar-height)' }}
    >
      {/* Overlay controls bar */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[var(--brain-border)] p-3">
        <h1 className="mr-1 text-sm font-semibold whitespace-nowrap text-[var(--color-foreground)]">
          Mappa dei concetti
        </h1>
        <div className="flex items-center gap-2 rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 focus-within:ring-2 focus-within:ring-[var(--brand-text)] max-sm:w-full">
          <MagnifyingGlass size={14} aria-hidden className="text-[var(--color-muted-foreground)]" />
          <input
            aria-label="Cerca nodo"
            type="search"
            placeholder="Cerca nodo…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-40 bg-transparent text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus:outline-none max-sm:flex-1"
          />
        </div>
        <select
          aria-label="Filtra per tipo"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] focus-visible:outline-2"
        >
          <option value="">Tutti i tipi</option>
          {ENTITY_TYPES.map((t) => (
            <option key={t} value={t}>
              {ENTITY_LABELS[t] ?? t}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-pressed={asList}
          onClick={() => setAsList((v) => !v)}
          className="flex items-center gap-2 rounded-lg border border-[var(--brain-border)] px-3 py-2 text-sm text-[var(--color-foreground)] transition-colors hover:bg-[var(--brain-surface-hover)] aria-pressed:border-[var(--brand-text)] aria-pressed:text-[var(--brand-text)]"
        >
          <List size={14} aria-hidden />
          Elenco
        </button>
        {!loading && !loadError && (
          <p role="status" className="text-xs text-[var(--color-muted-foreground)] sm:ml-auto">
            {visibleNodes.length} {visibleNodes.length === 1 ? 'nodo' : 'nodi'} · {visibleEdges}{' '}
            {visibleEdges === 1 ? 'relazione' : 'relazioni'}
          </p>
        )}
      </div>

      <div className="flex min-h-0 flex-1">
        {/* Graph canvas */}
        <div className="relative flex min-w-0 flex-1 flex-col">
          {loadError ? (
            <div className="flex h-full items-center justify-center p-6">
              <LoadError what="la mappa" onRetry={fetchGraph} />
            </div>
          ) : loading ? (
            <div className="flex h-full items-center justify-center text-sm text-[var(--color-muted-foreground)]">
              Carico il grafo…
            </div>
          ) : graphData.nodes.length === 0 ? (
            <div className="flex h-full items-center justify-center">
              <EmptyState
                icon={Graph}
                title="La mappa è vuota"
                description="Si riempie da sola con le memorie e i documenti."
              />
            </div>
          ) : asList && visibleNodes.length > 0 ? (
            <ul className="h-full overflow-y-auto p-3 pb-20">
              {visibleNodes.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedNode(n)}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-[var(--brain-surface-hover)]"
                  >
                    <TypeDot type={n.type} />
                    <span className="min-w-0 flex-1 truncate text-[var(--color-foreground)]">
                      {n.name}
                    </span>
                    <span className="shrink-0 text-xs text-[var(--color-muted-foreground)]">
                      {ENTITY_LABELS[n.type] ?? n.type}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <>
              <div className="min-h-0 flex-1">
                <GraphCanvas
                  graphData={graphData}
                  visibleIds={visibleIds}
                  onNodeClick={setSelectedNode}
                />
              </div>
              {visibleNodes.length === 0 ? (
                <div className="absolute inset-0 flex items-center justify-center bg-[var(--color-background)]">
                  <EmptyState
                    icon={MagnifyingGlass}
                    title="Nessun nodo corrisponde"
                    description="Cambia la ricerca o il tipo scelto."
                  />
                </div>
              ) : (
                <ul
                  aria-label="Colori dei tipi"
                  className="flex min-h-16 flex-wrap content-center gap-x-3 gap-y-1 border-t border-[var(--brain-border)] py-2 pr-20 pl-3 text-xs text-[var(--color-muted-foreground)]"
                >
                  {visibleTypes.map((t) => (
                    <li key={t} className="flex items-center gap-1.5">
                      <TypeDot type={t} />
                      {ENTITY_LABELS[t]}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>

        {/* Node detail */}
        {selectedNode && (
          <DetailPanel
            label="Dettaglio del nodo"
            className="lg:static lg:max-h-none lg:self-stretch lg:rounded-none lg:border-y-0 lg:border-r-0"
          >
            <div className="mb-3 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold break-words text-[var(--color-foreground)]">
                  {selectedNode.name}
                </h2>
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {ENTITY_LABELS[selectedNode.type] ?? selectedNode.type}
                </p>
              </div>
              <button
                type="button"
                aria-label="Chiudi dettagli"
                onClick={() => setSelectedNode(null)}
                className="flex size-7 shrink-0 items-center justify-center rounded text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] focus-visible:outline-2"
              >
                <X size={14} aria-hidden />
              </button>
            </div>
            {selectedNode.description && (
              <p className="text-xs leading-relaxed text-[var(--color-foreground)]">
                {selectedNode.description}
              </p>
            )}
            <div className="mt-3">
              <p className="mb-1 text-xs font-medium text-[var(--color-muted-foreground)]">
                Relazioni
              </p>
              <div className="space-y-1">
                {graphData.edges
                  .filter(
                    (e) =>
                      e.from_entity_id === selectedNode.id || e.to_entity_id === selectedNode.id
                  )
                  .slice(0, 8)
                  .map((e) => {
                    const other = graphData.nodes.find(
                      (n) =>
                        n.id ===
                        (e.from_entity_id === selectedNode.id ? e.to_entity_id : e.from_entity_id)
                    );
                    return (
                      <button
                        key={e.id}
                        onClick={() => other && setSelectedNode(other)}
                        className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs transition-colors hover:bg-[var(--brain-surface-hover)] focus-visible:outline-2"
                      >
                        <span className="text-[var(--color-muted-foreground)]">
                          {relationLabel(e.relation_type)}
                        </span>
                        <span className="truncate text-[var(--color-foreground)]">
                          {other?.name || '…'}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>
          </DetailPanel>
        )}
      </div>
    </div>
  );
}
