'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  Brain,
  ChatCircle,
  FolderOpen,
  Gear,
  Graph,
  House,
  Lightning,
  Microphone,
  Pulse,
} from '@phosphor-icons/react';
import { cn } from '@/lib/utils';

function usePendingCount(): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const fetchCount = () => {
      fetch('/api/brain/memories/pending/count')
        .then((r) => r.json())
        .then((d) => setCount(d.count ?? 0))
        .catch(() => {});
    };
    fetchCount();
    const id = setInterval(fetchCount, 30_000);
    return () => clearInterval(id);
  }, []);
  return count;
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ElementType;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/overview', label: 'Overview', icon: House },
  { href: '/voice', label: 'Voce', icon: Microphone },
  { href: '/brain', label: 'Personal Brain', icon: Brain },
  { href: '/knowledge-graph', label: 'Knowledge Graph', icon: Graph },
  { href: '/documents', label: 'Documenti', icon: BookOpen },
  { href: '/conversations', label: 'Conversazioni', icon: ChatCircle },
  { href: '/projects', label: 'Progetti', icon: FolderOpen },
  { href: '/skills', label: 'Capacità', icon: Lightning },
  { href: '/activity', label: 'Attività', icon: Pulse },
  { href: '/settings', label: 'Impostazioni', icon: Gear },
];

export function Sidebar() {
  const pathname = usePathname();
  const pendingCount = usePendingCount();

  return (
    <aside
      className="fixed inset-y-0 left-0 z-30 flex flex-col border-r border-[var(--brain-border)]"
      style={{ width: 'var(--sidebar-width)', background: 'var(--color-sidebar)' }}
    >
      {/* Logo */}
      <div className="flex h-[var(--topbar-height)] shrink-0 items-center gap-2.5 border-b border-[var(--brain-border)] px-4">
        <div
          className="flex h-7 w-7 items-center justify-center rounded-lg"
          style={{ background: 'var(--brain-accent)' }}
        >
          <Brain size={16} weight="fill" className="text-white" />
        </div>
        <span className="text-sm font-semibold tracking-tight text-[var(--color-foreground)]">
          Jarvis
        </span>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-3">
        <ul className="space-y-0.5 px-2">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || (href !== '/overview' && pathname.startsWith(href));
            return (
              <li key={href}>
                <Link
                  href={href}
                  className={cn(
                    'group flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors duration-150',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brain-accent)]',
                    active
                      ? 'bg-[var(--brain-accent)]/15 text-[var(--brain-accent)]'
                      : 'text-[var(--color-muted-foreground)] hover:bg-[var(--brain-surface-hover)] hover:text-[var(--color-foreground)]'
                  )}
                >
                  <div className="relative shrink-0">
                    <Icon
                      size={16}
                      weight={active ? 'fill' : 'regular'}
                      className={cn(active ? 'text-[var(--brain-accent)]' : 'text-current')}
                    />
                    {href === '/brain' && pendingCount > 0 && (
                      <span
                        className="absolute -top-1 -right-1 h-2 w-2 rounded-full"
                        style={{ background: 'var(--brain-warning)' }}
                      />
                    )}
                  </div>
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Footer */}
      <div className="shrink-0 border-t border-[var(--brain-border)] p-3">
        <p className="text-center text-[11px] text-[var(--color-muted-foreground)]">
          Personal Brain
        </p>
      </div>
    </aside>
  );
}
