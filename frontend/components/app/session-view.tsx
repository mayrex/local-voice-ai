'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { useLocalParticipant, useSessionContext } from '@livekit/components-react';
import type { AppConfig } from '@/app-config';
import { useCallMessages } from '@/components/app/call-provider';
import { ChatTranscript } from '@/components/app/chat-transcript';
import { PreConnectMessage } from '@/components/app/preconnect-message';
import { TileLayout } from '@/components/app/tile-layout';
import {
  AgentControlBar,
  type ControlBarControls,
} from '@/components/livekit/agent-control-bar/agent-control-bar';
import { Button } from '@/components/livekit/button';
import { describeMicError } from '@/lib/copy';
import { cn } from '@/lib/utils';
import { ScrollArea } from '../livekit/scroll-area/scroll-area';

const MotionBottom = motion.create('div');

const BOTTOM_VIEW_MOTION_PROPS = {
  variants: {
    visible: {
      opacity: 1,
      translateY: '0%',
    },
    hidden: {
      opacity: 0,
      translateY: '100%',
    },
  },
  initial: 'hidden',
  animate: 'visible',
  exit: 'hidden',
  transition: {
    duration: 0.3,
    delay: 0.5,
    ease: 'easeOut',
  },
};

interface FadeProps {
  top?: boolean;
  bottom?: boolean;
  className?: string;
}

export function Fade({ top = false, bottom = false, className }: FadeProps) {
  return (
    <div
      className={cn(
        'from-background pointer-events-none h-4 bg-linear-to-b to-transparent',
        top && 'bg-linear-to-b',
        bottom && 'bg-linear-to-t',
        className
      )}
    />
  );
}

/** Stays up while the microphone is off because it failed: without it she would talk to nobody. */
function MicNotice({ error }: { error: Error }) {
  const { localParticipant } = useLocalParticipant();
  const [retrying, setRetrying] = useState(false);
  return (
    <div
      role="alert"
      className="bg-background mx-auto mb-4 flex max-w-2xl flex-col items-center gap-3 rounded-2xl border border-[var(--brain-warning)] p-4 text-center"
    >
      <p className="text-foreground text-sm leading-6">
        Jarvis non ti sente. {describeMicError(error)}
      </p>
      <Button
        variant="outline"
        disabled={retrying}
        aria-busy={retrying}
        className="tracking-normal normal-case"
        onClick={async () => {
          setRetrying(true);
          // A new failure lands in lastMicrophoneError, which this notice shows.
          await localParticipant.setMicrophoneEnabled(true).catch(console.error);
          setRetrying(false);
        }}
      >
        {retrying ? 'Riprovo…' : 'Riprova il microfono'}
      </Button>
    </div>
  );
}

interface SessionViewProps {
  appConfig: AppConfig;
}

export const SessionView = ({
  appConfig,
  ...props
}: React.ComponentProps<'section'> & SessionViewProps) => {
  const session = useSessionContext();
  const messages = useCallMessages();
  const { isMicrophoneEnabled, lastMicrophoneError } = useLocalParticipant();
  const [chatOpen, setChatOpen] = useState(false);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);

  // "Parla con Jarvis" is gone once the call starts: move the focus it held to the microphone.
  useEffect(() => {
    if (document.activeElement === document.body) {
      controlsRef.current?.querySelector<HTMLElement>('[aria-label="Microfono"]')?.focus();
    }
  }, []);

  const controls: ControlBarControls = {
    leave: true,
    microphone: true,
    chat: appConfig.supportsChatInput,
    camera: appConfig.supportsVideoInput,
    screenShare: appConfig.supportsScreenShare,
  };

  useEffect(() => {
    const lastMessage = messages.at(-1);
    const lastMessageIsLocal = lastMessage?.from?.isLocal === true;

    if (scrollAreaRef.current && lastMessageIsLocal) {
      scrollAreaRef.current.scrollTop = scrollAreaRef.current.scrollHeight;
    }
  }, [messages]);

  return (
    <section className="bg-background relative z-10 h-full w-full overflow-hidden" {...props}>
      {/* Chat Transcript */}
      <div
        className={cn(
          'fixed top-[var(--topbar-height)] right-0 bottom-0 left-[var(--sidebar-width)] grid grid-cols-1 grid-rows-1',
          // Opaque: the transcript must not be read over the title and the black hole.
          chatOpen ? 'bg-black' : 'pointer-events-none'
        )}
      >
        {chatOpen && <Fade top className="absolute inset-x-4 top-0 h-40" />}
        <ScrollArea ref={scrollAreaRef} className="px-4 pt-40 pb-[150px] md:px-6 md:pb-[200px]">
          <ChatTranscript
            hidden={!chatOpen}
            messages={messages}
            className="mx-auto max-w-2xl space-y-3 transition-opacity duration-300 ease-out"
          />
        </ScrollArea>
      </div>

      {/* Tile Layout */}
      <TileLayout chatOpen={chatOpen} />

      {/* Bottom */}
      <MotionBottom
        {...BOTTOM_VIEW_MOTION_PROPS}
        className="fixed right-3 bottom-0 left-[calc(var(--sidebar-width)+0.75rem)] z-40 md:right-12 md:left-[calc(var(--sidebar-width)+3rem)]"
      >
        {lastMicrophoneError && !isMicrophoneEnabled ? (
          <MicNotice error={lastMicrophoneError} />
        ) : (
          appConfig.isPreConnectBufferEnabled && (
            <PreConnectMessage messages={messages} chatOpen={chatOpen} className="pb-4" />
          )
        )}
        <div ref={controlsRef} className="bg-background relative mx-auto max-w-2xl pb-3 md:pb-12">
          <Fade bottom className="absolute inset-x-0 top-0 h-4 -translate-y-full" />
          <AgentControlBar
            controls={controls}
            isConnected={session.isConnected}
            onDisconnect={session.end}
            onChatOpenChange={setChatOpen}
          />
        </div>
      </MotionBottom>
    </section>
  );
};
