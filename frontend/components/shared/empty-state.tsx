import { type Icon } from '@phosphor-icons/react';

interface EmptyStateProps {
  icon: Icon;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--brain-surface)]">
        <Icon size={24} className="text-[var(--color-muted-foreground)]" />
      </div>
      <div className="max-w-xs text-balance">
        <p className="font-medium text-[var(--color-foreground)]">{title}</p>
        {description && (
          <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">{description}</p>
        )}
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
