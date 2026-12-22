'use client';

import { AnimatePresence, motion } from 'motion/react';
import {
  type ReceivedMessage,
  useLocalParticipant,
  useVoiceAssistant,
} from '@livekit/components-react';
import { ShimmerText } from '@/components/livekit/shimmer-text';
import { JARVIS_EXAMPLES } from '@/lib/copy';
import { cn } from '@/lib/utils';

const MotionMessage = motion.create('p');

const VIEW_MOTION_PROPS = {
  variants: {
    visible: {
      opacity: 1,
      transition: {
        ease: 'easeIn',
        duration: 0.5,
        delay: 0.8,
      },
    },
    hidden: {
      opacity: 0,
      transition: {
        ease: 'easeIn',
        duration: 0.5,
        delay: 0,
      },
    },
  },
  initial: 'hidden',
  animate: 'visible',
  exit: 'hidden',
};

export const NOT_HERE_YET = [
  'disconnected',
  'connecting',
  'pre-connect-buffering',
  'initializing',
  'failed',
];

interface PreConnectMessageProps {
  messages?: ReceivedMessage[];
  chatOpen: boolean;
  className?: string;
}

/** What is true right now: Jarvis is on his way, cannot hear her, or is listening. */
export function PreConnectMessage({ className, messages = [], chatOpen }: PreConnectMessageProps) {
  const { state } = useVoiceAssistant();
  const { isMicrophoneEnabled } = useLocalParticipant();

  let status = '';
  let examples = false;
  if (NOT_HERE_YET.includes(state)) {
    status = 'Jarvis sta arrivando…';
  } else if (!isMicrophoneEnabled) {
    status = 'Microfono spento: Jarvis non ti sente';
  } else if (!messages.some((m) => m.from?.isLocal)) {
    // Jarvis greets first: the examples stay until she has said something herself.
    status = 'Jarvis ti ascolta: chiedigli quello che vuoi';
    examples = !chatOpen;
  }
  // Never over the transcript.
  const visible = status !== '' && !(chatOpen && messages.length > 0);

  return (
    <AnimatePresence>
      {visible && (
        <MotionMessage
          {...VIEW_MOTION_PROPS}
          role="status"
          className={cn('pointer-events-none text-center', className)}
        >
          <ShimmerText className="text-sm font-semibold">{status}</ShimmerText>
          {examples && (
            <span className="text-muted-foreground mt-1 block text-sm leading-6">
              {JARVIS_EXAMPLES.map((ex) => (
                <span key={ex} className="block">
                  “{ex}”
                </span>
              ))}
            </span>
          )}
        </MotionMessage>
      )}
    </AnimatePresence>
  );
}
