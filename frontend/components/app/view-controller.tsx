'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useSessionContext } from '@livekit/components-react';
import type { AppConfig } from '@/app-config';
import { SessionView } from '@/components/app/session-view';
import { WelcomeView } from '@/components/app/welcome-view';
import { useStackStatus } from '@/hooks/useStackStatus';

const MotionWelcomeView = motion.create(WelcomeView);
const MotionSessionView = motion.create(SessionView);

const VIEW_MOTION_PROPS = {
  variants: {
    visible: {
      opacity: 1,
    },
    hidden: {
      opacity: 0,
    },
  },
  initial: 'hidden',
  animate: 'visible',
  exit: 'hidden',
  transition: {
    duration: 0.5,
    ease: 'linear',
  },
};

/** Italian, actionable message for a failed start: what went wrong and what to do. */
export function describeStartError(e: unknown): string {
  const name = e instanceof Error ? e.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Il microfono è bloccato. Clicca sul lucchetto accanto all’indirizzo, consenti il microfono e premi di nuovo il pulsante.';
  }
  if (name === 'NotFoundError' || name === 'NotReadableError') {
    return 'Non trovo un microfono che funzioni. Collegane uno (o chiudi le app che lo stanno usando) e riprova.';
  }
  return 'Jarvis non risponde. Chiudi e riapri l’app, poi riprova.';
}

interface ViewControllerProps {
  appConfig: AppConfig;
}

export function ViewController({ appConfig }: ViewControllerProps) {
  const { isConnected, start } = useSessionContext();
  const stackStatus = useStackStatus();
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState('');

  // The call (and the browser's microphone prompt) starts only when she presses the button.
  const startCall = async () => {
    setError('');
    setConnecting(true);
    try {
      await start();
    } catch (e) {
      console.error(e);
      setError(describeStartError(e));
    } finally {
      setConnecting(false);
    }
  };

  return (
    <AnimatePresence mode="wait">
      {/* Welcome view */}
      {!isConnected && (
        <MotionWelcomeView
          key="welcome"
          {...VIEW_MOTION_PROPS}
          startButtonText={appConfig.startButtonText}
          onStartCall={startCall}
          connecting={connecting}
          error={error}
          onRetryStatus={stackStatus.retry}
          stackChecked={stackStatus.checked}
          stackReady={stackStatus.ready}
          stackReachable={stackStatus.reachable}
          stackChildren={stackStatus.children}
          wakeWord={stackStatus.wakeWord}
        />
      )}
      {/* Session view */}
      {isConnected && (
        <MotionSessionView key="session-view" {...VIEW_MOTION_PROPS} appConfig={appConfig} />
      )}
    </AnimatePresence>
  );
}
