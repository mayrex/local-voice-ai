'use client';

import { VoiceWidget } from '@/components/voice/voice-widget';
import { Sidebar } from './sidebar';
import { Topbar } from './topbar';

interface ShellProps {
  children: React.ReactNode;
}

export function Shell({ children }: ShellProps) {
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
