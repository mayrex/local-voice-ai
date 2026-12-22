'use client';

import { useSessionContext, useVoiceAssistant } from '@livekit/components-react';
import { APP_CONFIG_DEFAULTS } from '@/app-config';
import { BlackHole } from '@/components/app/black-hole';
import { NOT_HERE_YET } from '@/components/app/preconnect-message';
import { ViewController } from '@/components/app/view-controller';
import { useStackStatus } from '@/hooks/useStackStatus';

// The call itself lives in CallProvider (root layout): leaving this page does not end it.
export default function VoicePage() {
  // While Jarvis is down the page must not look like it is listening; the title only fades to 0.75 so the subtitle stays above 4.5:1.
  const { checked, ready, reachable } = useStackStatus();
  const down = checked && !reachable;
  const { isConnected } = useSessionContext();
  const { state } = useVoiceAssistant();
  // The title says what is true now: "ti ascolta" over an error read as a contradiction.
  const [title, subtitle] = down
    ? ['Jarvis non c’è.', 'Torna appena si riaccende.']
    : checked && !ready
      ? ['Jarvis si sta svegliando.', 'Tra poco è qui per te.']
      : isConnected && NOT_HERE_YET.includes(state)
        ? ['Jarvis sta arrivando.', 'Tra poco è qui per te.']
        : ['Jarvis ti ascolta.', 'Jarvis è qui per te.'];

  // Same black hole and layout as the story's first screen: title above it, action below.
  return (
    <div
      className="relative flex flex-col items-center justify-between overflow-hidden bg-black px-6 py-[clamp(3rem,10vh,6rem)]"
      style={{ minHeight: 'calc(100dvh - var(--topbar-height))' }}
    >
      <div
        className="absolute inset-0 transition-opacity duration-700"
        style={{ opacity: down ? 0.4 : 1 }}
      >
        <BlackHole running={!down} />
      </div>
      <div
        className="relative text-center transition-opacity duration-700"
        style={{ opacity: down ? 0.75 : 1 }}
      >
        <h1
          className="font-black tracking-tight text-[#a78bfa]"
          style={{ fontSize: 'clamp(2.5rem, 6vw, 4.5rem)' }}
        >
          {title}
        </h1>
        <p className="mt-2 text-lg text-[#94a3b8]">{subtitle}</p>
      </div>
      <div className="relative">
        <ViewController appConfig={APP_CONFIG_DEFAULTS} />
      </div>
    </div>
  );
}
