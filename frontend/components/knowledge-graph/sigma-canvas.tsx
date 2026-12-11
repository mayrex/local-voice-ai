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
  onNodeClick?: (node: { id: string; name: string; type: string; description?: string }) => void;
}

const NODE_COLORS: Record<string, string> = {
  memory: '#7c6af7',
  concept: '#4a9eff',
  person: '#10e09a',
  project: '#f59e0b',
  document: '#ec4899',
  conversation: '#06b6d4',
  decision: '#ef4444',
  procedure: '#84cc16',
  application: '#f97316',
  skill: '#6366f1',
  topic: '#14b8a6',
};

export function SigmaCanvas({ graphData, onNodeClick }: SigmaCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    if (graphData.nodes.length === 0) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let sigma: any = null;

    const run = async () => {
      const { default: Graph } = await import('graphology');
      const { default: Sigma } = await import('sigma');
      const { default: forceAtlas2 } = await import('graphology-layout-forceatlas2');

      const graph = new Graph();

      const nodeSet = new Set(graphData.nodes.map((n) => n.id));

      for (const node of graphData.nodes) {
        const label = node.name.length > 20 ? node.name.slice(0, 20) + '…' : node.name;
        graph.addNode(node.id, {
          x: Math.random(),
          y: Math.random(),
          size: 5,
          color: NODE_COLORS[node.type] || '#7c6af7',
          label,
        });
      }

      for (const edge of graphData.edges) {
        if (nodeSet.has(edge.from_entity_id) && nodeSet.has(edge.to_entity_id)) {
          try {
            graph.addEdge(edge.from_entity_id, edge.to_entity_id, {
              color: 'rgba(124,106,247,0.25)',
              size: 1,
            });
          } catch {
            // duplicate edge — skip
          }
        }
      }

      forceAtlas2.assign(graph, { iterations: 100, settings: { gravity: 1 } });

      if (!containerRef.current) return;

      sigma = new Sigma(graph, containerRef.current);

      sigma.on('clickNode', ({ node }: { node: string }) => {
        const src = graphData.nodes.find((n) => n.id === node);
        if (src) onNodeClick?.(src);
      });
    };

    run().catch(console.error);

    return () => {
      sigma?.kill();
    };
  }, [graphData, onNodeClick]);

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
      style={{ width: '100%', height: '100%', background: 'var(--color-background)' }}
    />
  );
}
