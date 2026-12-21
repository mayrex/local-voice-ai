'use client';

import { useCallback, useEffect, useState } from 'react';
import { Graph, MagnifyingGlass, X } from '@phosphor-icons/react';
import { GraphCanvas } from '@/components/knowledge-graph/graph-canvas';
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

export default function KnowledgeGraphPage() {
  const [graphData, setGraphData] = useState<GraphData>({ nodes: [], edges: [] });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [selectedNode, setSelectedNode] = useState<NodeDetail | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  const fetchGraph = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({ limit: '300' });
    if (typeFilter) params.set('type', typeFilter);
    setLoadError(false);
    fetchJson<GraphData>(`/api/brain/graph?${params}`)
      .then((d) => setGraphData(d))
      .catch((e) => {
        console.error(e);
        setLoadError(true);
      })
      .finally(() => setLoading(false));
  }, [typeFilter]);

  useEffect(() => {
    fetchGraph();
  }, [fetchGraph]);

  const filteredGraph: GraphData = {
    nodes: search
      ? graphData.nodes.filter((n) => n.name.toLowerCase().includes(search.toLowerCase()))
      : graphData.nodes,
    edges: graphData.edges,
  };

  return (
    <div
      className="fixed inset-0"
      style={{ left: 'var(--sidebar-width)', top: 'var(--topbar-height)' }}
    >
      {/* Overlay controls bar */}
      <div className="absolute top-0 right-0 left-0 z-10 flex items-center gap-3 border-b border-[var(--brain-border)] bg-[var(--color-background)]/80 p-3 backdrop-blur-sm">
        <h1 className="mr-1 text-sm font-semibold whitespace-nowrap text-[var(--color-foreground)]">
          Mappa della conoscenza
        </h1>
        <div className="flex items-center gap-2 rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 focus-within:ring-2 focus-within:ring-[var(--brand-text)]">
          <MagnifyingGlass size={14} aria-hidden className="text-[var(--color-muted-foreground)]" />
          <input
            aria-label="Cerca nodo"
            type="search"
            placeholder="Cerca nodo…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-40 bg-transparent text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus:outline-none"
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
        <div className="ml-auto text-xs text-[var(--color-muted-foreground)]">
          {graphData.nodes.length} nodi · {graphData.edges.length} relazioni
        </div>
      </div>

      <div className="absolute top-[49px] right-0 bottom-0 left-0 flex gap-4 overflow-hidden">
        {/* Graph canvas */}
        <div className="flex-1 overflow-hidden rounded-xl border border-[var(--brain-border)]">
          {loadError ? (
            <div className="flex h-full items-center justify-center p-6">
              <LoadError what="la mappa" onRetry={fetchGraph} />
            </div>
          ) : loading ? (
            <div className="flex h-full items-center justify-center text-sm text-[var(--color-muted-foreground)]">
              Carico il grafo…
            </div>
          ) : filteredGraph.nodes.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-[var(--color-muted-foreground)]">
              <Graph size={32} />
              <p className="text-sm">Nessun nodo nel grafo.</p>
              <p className="text-xs">Crea memorie o importa documenti per popolare il grafo.</p>
            </div>
          ) : (
            <GraphCanvas graphData={filteredGraph} onNodeClick={setSelectedNode} />
          )}
        </div>

        {/* Node detail */}
        {selectedNode && (
          <aside className="w-72 shrink-0 overflow-y-auto rounded-xl border border-[var(--brain-border)] bg-[var(--brain-surface)]/90 p-4 backdrop-blur-sm">
            <div className="mb-3 flex items-start justify-between">
              <div>
                <p className="text-sm font-semibold text-[var(--color-foreground)]">
                  {selectedNode.name}
                </p>
                <p className="text-xs text-[var(--color-muted-foreground)] capitalize">
                  {ENTITY_LABELS[selectedNode.type] ?? selectedNode.type}
                </p>
              </div>
              <button
                onClick={() => setSelectedNode(null)}
                className="flex h-6 w-6 items-center justify-center rounded text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] focus-visible:outline-2"
              >
                <X size={12} />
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
                          {e.relation_type.replace(/_/g, ' ').toLowerCase()}
                        </span>
                        <span className="truncate text-[var(--color-foreground)]">
                          {other?.name || '…'}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
