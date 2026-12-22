'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLocalParticipant, useSessionContext } from '@livekit/components-react';
import { Microphone, MicrophoneSlash, PhoneDisconnect } from '@phosphor-icons/react';
import { toastAlert } from '@/components/livekit/alert-toast';
import { describeMicError } from '@/lib/copy';
import { cn } from '@/lib/utils';

const ICON_BTN =
  'flex size-9 items-center justify-center rounded-full transition-colors hover:bg-white/10';

/** The call, on every page but /voice (which has the full controls): it is on, mute it, end it. */
export function CallPill() {
  const pathname = usePathname();
  const { isConnected, end } = useSessionContext();
  const { localParticipant, isMicrophoneEnabled } = useLocalParticipant();
  if (!isConnected || pathname === '/voice') return null;

  const micLabel = isMicrophoneEnabled ? 'Spegni il microfono' : 'Accendi il microfono';
  return (
    <div
      role="region"
      aria-label="Chiamata con Jarvis"
      className={cn(
        'fixed z-[160] flex h-11 items-center gap-0.5 rounded-full border border-violet-400/50 bg-[#0a0614]/90 pr-1 pl-4 text-sm font-semibold text-violet-100 backdrop-blur-sm',
        // On the story, between "Salta la storia" and Indietro / Avanti.
        pathname === '/' ? 'right-4 bottom-17 sm:right-80 sm:bottom-3' : 'right-5 bottom-5'
      )}
    >
      <Link
        href="/voice"
        title="Torna alla chiamata"
        className="mr-1 flex items-center gap-2 hover:underline"
      >
        <span
          aria-hidden
          className={cn(
            'size-2 rounded-full',
            isMicrophoneEnabled ? 'bg-[var(--brain-success)]' : 'bg-[var(--brain-warning)]'
          )}
        />
        <span className="leading-tight">
          {isMicrophoneEnabled ? 'In chiamata' : 'Microfono spento'}
          <span className="block text-xs font-medium text-violet-200/80">
            Jarvis vede lo schermo
          </span>
        </span>
      </Link>
      <button
        type="button"
        className={ICON_BTN}
        aria-label={micLabel}
        title={micLabel}
        onClick={() =>
          localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled).catch((e) => {
            console.error(e);
            toastAlert({ title: 'Jarvis non ti sente', description: describeMicError(e) });
          })
        }
      >
        {isMicrophoneEnabled ? (
          <Microphone size={18} aria-hidden />
        ) : (
          <MicrophoneSlash size={18} aria-hidden />
        )}
      </button>
      <button
        type="button"
        className={cn(ICON_BTN, 'text-red-300')}
        aria-label="Chiudi la chiamata"
        title="Chiudi la chiamata"
        onClick={() => end()}
      >
        <PhoneDisconnect size={18} weight="fill" aria-hidden />
      </button>
    </div>
  );
}
