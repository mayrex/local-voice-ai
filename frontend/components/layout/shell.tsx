'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { VoiceWidget } from '@/components/voice/voice-widget';
import { ROUTE_TITLES, Sidebar } from './sidebar';
import { Topbar } from './topbar';

interface ShellProps {
  children: React.ReactNode;
}

function routeTitle(pathname: string): string {
  if (pathname.startsWith('/agents/')) return 'Agente';
  const base = '/' + (pathname.split('/')[1] ?? '');
  return ROUTE_TITLES[base] ?? '';
}

export function Shell({ children }: ShellProps) {
  const pathname = usePathname();

  // Pages are client components (no per-page metadata), so the shell names the window.
  useEffect(() => {
    const title = routeTitle(pathname);
    document.title = title ? `${title} · Jarvis` : 'Jarvis';
  }, [pathname]);

  return (
    <div className="min-h-screen bg-[var(--color-background)]">
      <Sidebar />
      <Topbar />
      <main
        className="min-h-screen"
        style={{
          paddingLeft: 'var(--sidebar-width)',
          paddingTop: 'var(--topbar-height)',
        }}
      >
        <div className="h-full">{children}</div>
      </main>
      <VoiceWidget />
    </div>
  );
}
