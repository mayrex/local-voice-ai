import { useState } from 'react';
import { CheckIcon, SpinnerIcon } from '@phosphor-icons/react/dist/ssr';
import { Button } from '@/components/livekit/button';
import type { StackChild } from '@/hooks/useStackStatus';

// Human labels for the supervisor's child process names (see /api/status).
const CHILD_LABELS: Record<string, string> = {
  livekit: 'Server audio',
  llama: 'Modello linguistico',
  nemotron: 'Riconoscimento vocale',
  whisper: 'Riconoscimento vocale',
  kokoro: 'Sintesi vocale',
  agent: 'Jarvis',
};

function StackStartupStatus({ services }: { services: StackChild[] }) {
  return (
    <div className="mt-6 w-64 text-left">
      <ul className="space-y-2">
        {services.map((child) => (
          <li key={child.name} className="text-foreground flex items-center gap-2 text-sm">
            {child.ready ? (
              <CheckIcon weight="bold" className="text-fg0 size-4" />
            ) : (
              <SpinnerIcon weight="bold" className="text-muted-foreground size-4 animate-spin" />
            )}
            <span className={child.ready ? '' : 'text-muted-foreground'}>
              {CHILD_LABELS[child.name] ?? child.name}
            </span>
            {!child.ready && child.detail && (
              <span className="text-muted-foreground ml-auto font-mono text-xs tabular-nums">
                {child.detail}
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground mt-4 text-xs leading-5">
        Avvio dei servizi. La prima volta scarica i modelli e può richiedere qualche minuto.
      </p>
    </div>
  );
}

function RetryButton({ onRetry }: { onRetry: () => Promise<void> }) {
  const [retrying, setRetrying] = useState(false);
  return (
    <Button
      variant="outline"
      size="lg"
      disabled={retrying}
      aria-busy={retrying}
      onClick={async () => {
        setRetrying(true);
        await onRetry();
        setRetrying(false);
      }}
      className="h-11 w-64 text-[0.9375rem] font-semibold tracking-normal normal-case"
    >
      {retrying ? 'Riprovo…' : 'Riprova'}
    </Button>
  );
}

interface WelcomeViewProps {
  startButtonText: string;
  onStartCall: () => void;
  connecting: boolean;
  error: string;
  onRetryStatus: () => Promise<void>;
  stackChecked: boolean;
  stackReady: boolean;
  stackReachable: boolean;
  stackChildren: StackChild[];
  wakeWord: boolean;
}

export const WelcomeView = ({
  startButtonText,
  onStartCall,
  connecting,
  error,
  onRetryStatus,
  stackChecked,
  stackReady,
  stackReachable,
  stackChildren,
  wakeWord,
  ref,
}: React.ComponentProps<'div'> & WelcomeViewProps) => {
  return (
    <div ref={ref}>
      <section className="flex flex-col items-center justify-center text-center">
        {stackReady && (
          <p className="text-muted-foreground max-w-prose pt-1 leading-6">
            Premi il pulsante e parla.
          </p>
        )}

        {!stackChecked ? (
          <p role="status" className="text-muted-foreground mt-6 text-sm">
            Mi collego a Jarvis…
          </p>
        ) : !stackReachable ? (
          <div role="alert" className="mt-6 flex max-w-sm flex-col items-center gap-3">
            <p className="text-foreground text-sm leading-6">
              Jarvis non risponde. Chiudi e riapri l’app, poi riprova.
            </p>
            <RetryButton onRetry={onRetryStatus} />
          </div>
        ) : stackReady ? (
          <>
            <Button
              variant="primary"
              size="lg"
              onClick={onStartCall}
              disabled={connecting}
              aria-busy={connecting}
              className="mt-6 h-11 w-64 text-[0.9375rem] font-semibold tracking-normal normal-case"
            >
              {connecting ? 'Mi collego…' : startButtonText}
            </Button>
            <p className="text-muted-foreground mt-3 text-sm">
              Il browser ti chiederà di usare il microfono.
            </p>
            {error && (
              <p role="alert" className="text-foreground mt-3 max-w-sm text-sm leading-6">
                {error}
              </p>
            )}
            {wakeWord && (
              <p className="text-muted-foreground mt-3 text-sm">
                Parola di attivazione attiva: dopo il collegamento, di’{' '}
                <span className="text-foreground font-medium">“Hey LiveKit”</span> per svegliare
                Jarvis.
              </p>
            )}
          </>
        ) : (
          <StackStartupStatus services={stackChildren} />
        )}
      </section>
    </div>
  );
};
