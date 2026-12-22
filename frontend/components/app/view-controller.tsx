'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useSessionContext } from '@livekit/components-react';
import type { AppConfig } from '@/app-config';
import { SessionView } from '@/components/app/session-view';
import { WelcomeView } from '@/components/app/welcome-view';
import { useStackStatus } from '@/hooks/useStackStatus';
import { IF_IT_PERSISTS, describeMicError } from '@/lib/copy';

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

const MIC_ERRORS = ['NotAllowedError', 'SecurityError', 'NotFoundError', 'NotReadableError'];

interface ViewControllerProps {
  appConfig: AppConfig;
}

export function ViewController({ appConfig }: ViewControllerProps) {
  const { isConnected, connectionState, start } = useSessionContext();
  const stackStatus = useStackStatus();
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState('');

  // The call connects even without a microphone: from then on SessionView says what is wrong.
  useEffect(() => {
    if (isConnected && error) setError('');
  }, [isConnected, error]);

  // The call (and the microphone) starts only when she presses the button.
  const startCall = async () => {
    setError('');
    setConnecting(true);
    try {
      await start();
    } catch (e) {
      console.error(e);
      setError(
        e instanceof Error && MIC_ERRORS.includes(e.name)
          ? describeMicError(e)
          : `Jarvis non risponde. ${IF_IT_PERSISTS}`
      );
    } finally {
      setConnecting(false);
    }
  };

  return (
    <>
      <AnimatePresence mode="wait">
        {/* Welcome view */}
        {!isConnected && (
          <MotionWelcomeView
            key="welcome"
            {...VIEW_MOTION_PROPS}
            startButtonText={appConfig.startButtonText}
            onStartCall={startCall}
            // The room's own state too: she may leave and come back while it connects.
            connecting={connecting || connectionState === 'connecting'}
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
    </>
  );
}
