'use client';

import { Component, useEffect } from 'react';
import Link from 'next/link';
import { IF_IT_PERSISTS } from '@/lib/copy';

interface PageErrorProps {
  error: Error;
  reset: () => void;
}

/** Shown in place of a page that crashed. The call (CallProvider, root layout) stays up. */
export function PageError({ error, reset }: PageErrorProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div
      role="alert"
      className="mx-auto flex min-h-[calc(100dvh-var(--topbar-height))] max-w-sm flex-col items-center justify-center gap-6 p-6 text-center"
    >
      <div>
        <h1 className="text-xl font-semibold text-[var(--color-foreground)]">
          Questa pagina si è bloccata
        </h1>
        <p className="mt-2 text-sm text-[var(--color-muted-foreground)]">
          Il resto di Jarvis funziona ancora. Riprova, oppure passa a un’altra sezione.{' '}
          {IF_IT_PERSISTS}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--brand-hover)]"
        >
          Riprova
        </button>
        <Link
          href="/voice"
          className="rounded-lg border border-[var(--brain-border)] px-4 py-2 text-sm text-[var(--color-foreground)] transition-colors hover:bg-[var(--brain-surface-hover)]"
        >
          Vai alla voce
        </Link>
      </div>
    </div>
  );
}

interface PageErrorBoundaryProps {
  /** Leaving the crashed page clears the error. */
  pathname: string;
  children: React.ReactNode;
}

/**
 * Keeps menu, search bar and call alive when a page crashes. A class here and not an error.tsx
 * in the (shell) group: that file made /agents/_ fail to hydrate now and then (React error 418).
 */
export class PageErrorBoundary extends Component<PageErrorBoundaryProps, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidUpdate(prev: PageErrorBoundaryProps) {
    if (prev.pathname !== this.props.pathname && this.state.error) this.setState({ error: null });
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return <PageError error={error} reset={() => this.setState({ error: null })} />;
  }
}
