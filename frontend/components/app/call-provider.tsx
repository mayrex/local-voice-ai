'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { TokenSource } from 'livekit-client';
import {
  type ReceivedMessage,
  RoomAudioRenderer,
  SessionProvider,
  StartAudio,
  useSession,
  useSessionContext,
  useSessionMessages,
} from '@livekit/components-react';
import { APP_CONFIG_DEFAULTS } from '@/app-config';
import { CallPill } from '@/components/app/call-pill';
import { Toaster } from '@/components/livekit/toaster';
import { useAgentErrors } from '@/hooks/useAgentErrors';
import { useDebugMode } from '@/hooks/useDebug';
import { duckMusic } from '@/lib/audio-manager';
import { getSandboxTokenSource } from '@/lib/utils';

const IN_DEVELOPMENT = process.env.NODE_ENV !== 'production';

const MessagesContext = createContext<ReceivedMessage[]>([]);

/** Transcript of the current call. Collected here, so it survives a change of page. */
export const useCallMessages = () => useContext(MessagesContext);

function CallSetup() {
  useDebugMode({ enabled: IN_DEVELOPMENT });
  useAgentErrors();
  return null;
}

/** Mounted for the length of one call: each call starts with an empty transcript. */
function ActiveCall({ onMessages }: { onMessages: (messages: ReceivedMessage[]) => void }) {
  const { messages } = useSessionMessages(useSessionContext());
  useEffect(() => onMessages(messages), [messages, onMessages]);
  useEffect(() => {
    duckMusic(true); // the story's music must not cover Jarvis, or reach the microphone
    return () => duckMusic(false);
  }, []);
  return null;
}

/**
 * The one call with Jarvis. It lives in the root layout, above every page, so moving around the
 * app never ends it: Jarvis keeps listening and seeing the screen until she hangs up.
 */
export function CallProvider({ children }: { children: React.ReactNode }) {
  const tokenSource = useMemo(() => {
    return typeof process.env.NEXT_PUBLIC_CONN_DETAILS_ENDPOINT === 'string' ||
      typeof process.env.NEXT_PUBLIC_BACKEND_URL === 'string'
      ? getSandboxTokenSource(APP_CONFIG_DEFAULTS)
      : TokenSource.endpoint('/api/connection-details');
  }, []);
  const { agentName } = APP_CONFIG_DEFAULTS;
  const session = useSession(tokenSource, agentName ? { agentName } : undefined);
  const [messages, setMessages] = useState<ReceivedMessage[]>([]);

  return (
    <SessionProvider session={session}>
      <CallSetup />
      {session.isConnected && <ActiveCall onMessages={setMessages} />}
      <MessagesContext.Provider value={messages}>{children}</MessagesContext.Provider>
      <CallPill />
      <StartAudio
        label="Attiva l’audio"
        className="fixed bottom-20 left-1/2 z-[200] -translate-x-1/2 rounded-full bg-[var(--brand)] px-5 py-2.5 text-sm font-semibold text-white"
      />
      <RoomAudioRenderer />
      <Toaster />
    </SessionProvider>
  );
}
