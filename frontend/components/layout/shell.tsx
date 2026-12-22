'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { PageErrorBoundary } from '@/components/shared/page-error';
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
      <a
        href="#contenuto"
        className="sr-only rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
      >
        Vai al contenuto
      </a>
      <Sidebar />
      <Topbar />
      <main
        id="contenuto"
        tabIndex={-1}
        className="min-h-screen outline-none"
        style={{
          paddingLeft: 'var(--sidebar-width)',
          paddingTop: 'var(--topbar-height)',
        }}
      >
        <div className="h-full">
          <PageErrorBoundary pathname={pathname}>{children}</PageErrorBoundary>
        </div>
      </main>
      <VoiceWidget />
    </div>
  );
}
