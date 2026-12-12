import dynamic from 'next/dynamic';

// AgentInspector uses useParams() at runtime for the actual agent ID.
// Static export requires at least one entry; the SPA router handles all real IDs.
export const dynamicParams = false;

export function generateStaticParams() {
  return [{ id: '_' }];
}

const AgentInspector = dynamic(() =>
  import('@/components/agents/AgentInspector').then((m) => ({ default: m.AgentInspector }))
);

export default function AgentInspectorPage() {
  return <AgentInspector />;
}
