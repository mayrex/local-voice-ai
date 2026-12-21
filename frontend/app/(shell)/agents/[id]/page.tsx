import { Suspense } from 'react';
import dynamic from 'next/dynamic';

// The static export has a single page, /agents/_; the real agent id travels as ?id=…
// (a /agents/<id> URL has no exported .html/.txt, so it 404s on refresh and on client navigation).
export const dynamicParams = false;

export function generateStaticParams() {
  return [{ id: '_' }];
}

const AgentInspector = dynamic(() =>
  import('@/components/agents/AgentInspector').then((m) => ({ default: m.AgentInspector }))
);

export default function AgentInspectorPage() {
  return (
    <Suspense>
      <AgentInspector />
    </Suspense>
  );
}
