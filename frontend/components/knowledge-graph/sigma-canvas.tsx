'use client';

import { useEffect, useRef } from 'react';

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

interface SigmaCanvasProps {
  graphData: GraphData;
  /** Nodes that pass the search and the type filter; the others stay in place, hidden. */
  visibleIds: Set<string>;
  onNodeClick?: (node: { id: string; name: string; type: string; description?: string }) => void;
}

export const NODE_COLORS: Record<string, string> = {
  memory: '#a78bfa',
  concept: '#4a9eff',
  person: '#10e09a',
  project: '#f59e0b',
  document: '#ec4899',
  conversation: '#8b5cf6',
  decision: '#ef4444',
  procedure: '#84cc16',
  application: '#f97316',
  skill: '#6366f1',
  topic: '#14b8a6',
};

// The canvas cannot read CSS variables: the page's text, background and body font.
const LABEL_COLOR = '#f1f5f9';
const LABEL_FONT = 'Public Sans, system-ui, sans-serif';

export function SigmaCanvas({ graphData, visibleIds, onNodeClick }: SigmaCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const graphRef = useRef<any>(null);
  const visibleRef = useRef(visibleIds);

  useEffect(() => {
    if (!containerRef.current) return;
    if (graphData.nodes.length === 0) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let sigma: any = null;
    let cancelled = false;

    const run = async () => {
      const { default: Graph } = await import('graphology');
      const { default: Sigma, DEFAULT_STYLES } = await import('sigma');
      const { default: forceAtlas2 } = await import('graphology-layout-forceatlas2');

      const graph = new Graph();

      const nodeSet = new Set(graphData.nodes.map((n) => n.id));

      // Start from a spiral, not from random points: the same data always gives the same map.
      graphData.nodes.forEach((node, i) => {
        const label = node.name.length > 20 ? node.name.slice(0, 20) + '…' : node.name;
        graph.addNode(node.id, {
          x: Math.sqrt(i + 1) * Math.cos(i * 2.4),
          y: Math.sqrt(i + 1) * Math.sin(i * 2.4),
          size: 6,
          hidden: !visibleRef.current.has(node.id),
          color: NODE_COLORS[node.type] || '#a78bfa',
          label,
        });
      });

      for (const edge of graphData.edges) {
        if (nodeSet.has(edge.from_entity_id) && nodeSet.has(edge.to_entity_id)) {
          try {
            graph.addEdge(edge.from_entity_id, edge.to_entity_id, {
              color: 'rgba(167,139,250,0.25)',
              size: 1,
            });
          } catch {
            // duplicate edge — skip
          }
        }
      }

      forceAtlas2.assign(graph, {
        iterations: 300,
        settings: { ...forceAtlas2.inferSettings(graph), adjustSizes: true },
      });

      if (cancelled || !containerRef.current) return;

      const hidden = (id: string) => graph.getNodeAttribute(id, 'hidden');
      graphRef.current = graph;
      sigma = new Sigma(graph, containerRef.current, {
        styles: {
          nodes: [
            DEFAULT_STYLES.nodes,
            {
              labelColor: LABEL_COLOR,
              labelFont: LABEL_FONT,
              labelSize: 13,
              backdropColor: '#1b1726',
              visibility: (attributes) => (attributes.hidden ? 'hidden' : 'visible'),
            },
          ],
          edges: [
            DEFAULT_STYLES.edges,
            { visibility: (attributes) => (attributes.hidden ? 'hidden' : 'visible') },
          ],
        },
        // Sizes in screen pixels: on a small map nodes sized like the map cover one another.
        settings: { itemSizesReference: 'screen', stagePadding: 48, labelGridCellSize: 140 },
      });
      graph.updateEachEdgeAttributes((_edge, attributes, from, to) => ({
        ...attributes,
        hidden: hidden(from) || hidden(to),
      }));

      sigma.on('clickNode', ({ node }: { node: string }) => {
        const src = graphData.nodes.find((n) => n.id === node);
        if (src) onNodeClick?.(src);
      });
    };

    run().catch(console.error);

    return () => {
      cancelled = true;
      graphRef.current = null;
      sigma?.kill();
    };
  }, [graphData, onNodeClick]);

  // Filtering hides nodes in place, so the map does not jump while she types.
  useEffect(() => {
    visibleRef.current = visibleIds;
    const graph = graphRef.current;
    if (!graph) return;
    graph.updateEachNodeAttributes((id: string, attributes: object) => ({
      ...attributes,
      hidden: !visibleIds.has(id),
    }));
    graph.updateEachEdgeAttributes(
      (_edge: string, attributes: object, from: string, to: string) => ({
        ...attributes,
        hidden: !visibleIds.has(from) || !visibleIds.has(to),
      })
    );
  }, [visibleIds]);

  if (graphData.nodes.length === 0) {
    return (
      <div
        data-testid="sigma-empty"
        className="flex h-full flex-col items-center justify-center gap-2 text-[var(--color-muted-foreground)]"
      >
        <p className="text-sm">Nessun nodo nel grafo.</p>
        <p className="text-xs">Crea memorie o importa documenti per popolare il grafo.</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      data-testid="sigma-container"
      role="img"
      aria-label={`Mappa con ${visibleIds.size} nodi. Il pulsante Elenco li mostra come testo.`}
      style={{ width: '100%', height: '100%', background: 'var(--color-background)' }}
    />
  );
}
