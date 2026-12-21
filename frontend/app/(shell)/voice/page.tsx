'use client';

import { useMemo } from 'react';
import { TokenSource } from 'livekit-client';
import {
  RoomAudioRenderer,
  SessionProvider,
  StartAudio,
  useSession,
} from '@livekit/components-react';
import { APP_CONFIG_DEFAULTS } from '@/app-config';
import { BlackHole } from '@/components/app/black-hole';
import { ViewController } from '@/components/app/view-controller';
import { Toaster } from '@/components/livekit/toaster';
import { useAgentErrors } from '@/hooks/useAgentErrors';
import { useDebugMode } from '@/hooks/useDebug';
import { getSandboxTokenSource } from '@/lib/utils';

const IN_DEVELOPMENT = process.env.NODE_ENV !== 'production';

function VoiceSetup() {
  useDebugMode({ enabled: IN_DEVELOPMENT });
  useAgentErrors();
  return null;
}

function VoiceInner() {
  const appConfig = APP_CONFIG_DEFAULTS;
  const tokenSource = useMemo(() => {
    return typeof process.env.NEXT_PUBLIC_CONN_DETAILS_ENDPOINT === 'string' ||
      typeof process.env.NEXT_PUBLIC_BACKEND_URL === 'string'
      ? getSandboxTokenSource(appConfig)
      : TokenSource.endpoint('/api/connection-details');
  }, [appConfig]);

  const session = useSession(
    tokenSource,
    appConfig.agentName ? { agentName: appConfig.agentName } : undefined
  );

  return (
    <SessionProvider session={session}>
      <VoiceSetup />
      {/* Same black hole and layout as the story's first screen: title above it, action below. */}
      <div
        className="relative flex flex-col items-center justify-between overflow-hidden bg-black px-6 py-[clamp(3rem,10vh,6rem)]"
        style={{ minHeight: 'calc(100dvh - var(--topbar-height))' }}
      >
        <BlackHole />
        <div className="relative text-center">
          <h1
            className="font-black tracking-tight text-[#a78bfa]"
            style={{ fontSize: 'clamp(2.5rem, 6vw, 4.5rem)' }}
          >
            Jarvis ti ascolta.
          </h1>
          <p className="mt-2 text-lg text-[#94a3b8]">Jarvis è qui per te.</p>
        </div>
        <div className="relative">
          <ViewController appConfig={appConfig} />
        </div>
      </div>
      <StartAudio label="Attiva l’audio" />
      <RoomAudioRenderer />
      <Toaster />
    </SessionProvider>
  );
}

export default function VoicePage() {
  return <VoiceInner />;
}
