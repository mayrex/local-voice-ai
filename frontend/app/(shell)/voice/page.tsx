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
      <div
        className="flex flex-col items-center justify-center gap-6"
        style={{ height: 'calc(100vh - var(--topbar-height))' }}
      >
        <div className="text-center">
          <h1 className="text-4xl font-bold text-violet-300">Ciao, Annalisa.</h1>
          <p className="mt-2 text-lg text-slate-400">Jarvis è qui per te.</p>
        </div>
        <ViewController appConfig={appConfig} />
      </div>
      <StartAudio label="Start Audio" />
      <RoomAudioRenderer />
      <Toaster />
    </SessionProvider>
  );
}

export default function VoicePage() {
  return (
    <div className="p-6">
      <VoiceInner />
    </div>
  );
}
