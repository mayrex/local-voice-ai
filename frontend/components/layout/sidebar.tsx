'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  Brain,
  CalendarBlank,
  ChatCircle,
  FolderOpen,
  Gear,
  Graph,
  Lightning,
  Microphone,
  Pulse,
  Rocket,
} from '@phosphor-icons/react';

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
  { href: '/knowledge-graph', label: 'Knowledge Graph', icon: Graph },
  { href: '/voice', label: 'Voce', icon: Microphone },
  { href: '/brain', label: 'Personal Brain', icon: Brain },
  { href: '/documents', label: 'Documenti', icon: BookOpen },
  { href: '/conversations', label: 'Conversazioni', icon: ChatCircle },
  { href: '/projects', label: 'Progetti', icon: FolderOpen },
  { href: '/skills', label: 'Capacità', icon: Lightning },
  { href: '/activity', label: 'Attività', icon: Pulse },
  { href: '/agents', label: 'Agenti', icon: Rocket },
  { href: '/calendar', label: 'Calendario', icon: CalendarBlank },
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
      <div className="flex h-[var(--topbar-height)] shrink-0 items-center justify-center border-b border-[var(--brain-border)]">
        <div
          className="flex h-7 w-7 items-center justify-center rounded-lg"
          style={{
            background: 'linear-gradient(135deg, #7c6af7, #4a9eff)',
            borderRadius: '8px',
          }}
        />
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-3">
        <ul className="flex flex-col items-center gap-1">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active =
              pathname === href || (href !== '/knowledge-graph' && pathname.startsWith(href));
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  aria-label={label}
                  className="relative flex h-10 w-10 items-center justify-center rounded-lg transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brain-accent)]"
                  style={
                    active
                      ? {
                          background: 'rgba(124,106,247,0.2)',
                          boxShadow: '0 0 10px rgba(124,106,247,0.3)',
                        }
                      : undefined
                  }
                  onMouseEnter={(e) => {
                    if (!active)
                      (e.currentTarget as HTMLElement).style.background =
                        'var(--brain-surface-hover)';
                  }}
                  onMouseLeave={(e) => {
                    if (!active) (e.currentTarget as HTMLElement).style.background = '';
                  }}
                >
                  <div className="relative">
                    <Icon
                      size={18}
                      weight={active ? 'fill' : 'regular'}
                      title={label}
                      style={{ color: active ? '#7c6af7' : 'var(--color-muted-foreground)' }}
                    />
                    {href === '/brain' && pendingCount > 0 && (
                      <span
                        className="absolute -top-1 -right-1 h-2 w-2 rounded-full"
                        style={{ background: 'var(--brain-warning)' }}
                      />
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Footer */}
      <div className="flex shrink-0 justify-center border-t border-[var(--brain-border)] p-3">
        <Link
          href="/settings"
          aria-label="Impostazioni"
          className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[var(--brain-surface-hover)]"
        >
          <Gear size={18} style={{ color: 'var(--color-muted-foreground)' }} />
        </Link>
      </div>
    </aside>
  );
}
