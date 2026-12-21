import Link from 'next/link';

// Exported as out/404.html. The FastAPI SPA fallback serves index.html for unknown paths,
// so this is mostly reached through client-side navigation to a route that does not exist.
export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-[var(--color-background)] px-6 text-center">
      <p className="font-mono text-sm text-[var(--brand-text)]">404</p>
      <div className="max-w-sm">
        <h1 className="text-2xl font-semibold text-[var(--color-foreground)]">
          Questa pagina non esiste
        </h1>
        <p className="mt-2 text-sm text-[var(--color-muted-foreground)]">
          L’indirizzo potrebbe essere sbagliato, oppure la pagina è stata spostata.
        </p>
      </div>
      <div className="flex gap-3">
        <Link
          href="/voice"
          className="rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--brand-hover)]"
        >
          Parla con Jarvis
        </Link>
        <Link
          href="/"
          className="rounded-lg border border-[var(--brain-border)] px-4 py-2 text-sm text-[var(--color-foreground)] transition-colors hover:bg-[var(--brain-surface-hover)]"
        >
          Torna all’inizio
        </Link>
      </div>
    </main>
  );
}
