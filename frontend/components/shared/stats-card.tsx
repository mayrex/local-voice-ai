import { type Icon } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';

interface StatsCardProps {
  label: string;
  value: string | number;
  icon: Icon;
  accent?: string;
  trend?: { value: string; positive: boolean };
  onClick?: () => void;
}

export function StatsCard({ label, value, icon: Icon, accent, trend, onClick }: StatsCardProps) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex flex-col gap-3 rounded-xl border border-[var(--brain-border)] p-4 text-left',
        'bg-[var(--brain-surface)] transition-colors duration-150',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brain-accent)]',
        onClick ? 'cursor-pointer hover:bg-[var(--brain-surface-hover)]' : 'cursor-default'
      )}
    >
      <div className="flex items-center justify-between">
        <div
          className="flex h-8 w-8 items-center justify-center rounded-lg"
          style={{ background: accent ? `${accent}/15` : 'var(--brain-accent)/15' }}
        >
          <Icon size={16} weight="fill" style={{ color: accent || 'var(--brain-accent)' }} />
        </div>
        {trend && (
          <span
            className={cn(
              'text-xs font-medium',
              trend.positive ? 'text-[var(--brain-success)]' : 'text-[var(--brain-error)]'
            )}
          >
            {trend.value}
          </span>
        )}
      </div>
      <div>
        <p className="text-2xl font-semibold text-[var(--color-foreground)] tabular-nums">
          {typeof value === 'number' ? value.toLocaleString() : value}
        </p>
        <p className="text-sm text-[var(--color-muted-foreground)]">{label}</p>
      </div>
    </button>
  );
}
