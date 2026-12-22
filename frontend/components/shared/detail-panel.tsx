import { cn } from '@/lib/utils';

interface DetailPanelProps {
  label: string;
  className?: string;
  children: React.ReactNode;
}

/** Detail of the selected item: beside the list on desktop, a sheet at the bottom on small screens. */
export function DetailPanel({ label, className, children }: DetailPanelProps) {
  return (
    <aside
      aria-label={label}
      className={cn(
        'overflow-y-auto rounded-xl border border-[var(--brain-border)] bg-[var(--color-card)] p-4',
        'max-lg:fixed max-lg:right-3 max-lg:bottom-3 max-lg:left-[calc(var(--sidebar-width)+0.75rem)] max-lg:z-[60] max-lg:max-h-[60dvh] max-lg:pb-16 max-lg:shadow-2xl',
        'lg:sticky lg:top-[calc(var(--topbar-height)+1.5rem)] lg:max-h-[calc(100dvh-var(--topbar-height)-3rem)] lg:w-72 lg:shrink-0 lg:self-start',
        className
      )}
    >
      {children}
    </aside>
  );
}
