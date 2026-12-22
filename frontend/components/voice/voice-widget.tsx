'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSessionContext } from '@livekit/components-react';
import { Microphone } from '@phosphor-icons/react';

/**
 * Floating shortcut to the voice page. Hidden there, and during a call: CallPill takes its place.
 */
export function VoiceWidget() {
  const pathname = usePathname();
  const { isConnected } = useSessionContext();
  if (pathname === '/voice' || isConnected) return null;

  return (
    <aside aria-label="Chiamata">
      <Link
        href="/voice"
        aria-label="Parla con Jarvis"
        title="Parla con Jarvis"
        className="fixed right-5 bottom-5 z-50 flex size-11 items-center justify-center rounded-full border border-[var(--brand-text)]/40 bg-[var(--brain-surface)] text-[var(--brand-text)] shadow-[0_6px_20px_rgb(0_0_0/0.45)] transition-[border-color,box-shadow] hover:border-[var(--brand-text)] hover:shadow-[0_6px_24px_oklch(0.541_0.247_293/0.45)]"
      >
        <Microphone size={18} aria-hidden />
      </Link>
    </aside>
  );
}
