'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Brain,
  CalendarBlank,
  CaretDown,
  ChatsCircle,
  FileText,
  FolderSimple,
  Gear,
  Graph,
  Lightning,
  ListChecks,
  Microphone,
  Robot,
  Sparkle,
} from '@phosphor-icons/react';
import { useDevMode } from '@/lib/dev-mode';
import { cn } from '@/lib/utils';

interface NavItem {
  href: string;
  label: string;
  icon: React.ElementType;
}

// The three primary destinations are a deliberate simplification for Annalisa (commit a10a5db).
const PRIMARY_NAV: NavItem[] = [
  { href: '/voice', label: 'Voce', icon: Microphone },
  { href: '/memories', label: 'Universo dei Ricordi', icon: Sparkle },
];

// Every other exported route stays reachable, tucked behind a collapsed "Altre sezioni" group.
const MORE_NAV: NavItem[] = [
  { href: '/brain', label: 'Memoria di Jarvis', icon: Brain },
  { href: '/conversations', label: 'Conversazioni', icon: ChatsCircle },
  { href: '/documents', label: 'Documenti', icon: FileText },
  { href: '/knowledge-graph', label: 'Mappa della conoscenza', icon: Graph },
  { href: '/projects', label: 'Progetti', icon: FolderSimple },
  { href: '/agents', label: 'Agenti', icon: Robot },
  { href: '/activity', label: 'Attività', icon: ListChecks },
  { href: '/calendar', label: 'Calendario', icon: CalendarBlank },
  { href: '/skills', label: 'Capacità', icon: Lightning },
];

const SETTINGS_NAV: NavItem = { href: '/settings', label: 'Impostazioni', icon: Gear };

/** Route → human title, used for the document title. */
export const ROUTE_TITLES: Record<string, string> = Object.fromEntries(
  [...PRIMARY_NAV, ...MORE_NAV, SETTINGS_NAV].map(({ href, label }) => [href, label])
);

const isActive = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(href + '/');

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  const { href, label, icon: Icon } = item;
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      aria-label={label}
      title={label}
      className={cn(
        'flex h-10 w-full items-center justify-center gap-3 rounded-lg px-3 text-sm transition-colors lg:justify-start',
        active
          ? 'bg-[var(--brand-tint)] font-medium text-[var(--color-foreground)]'
          : 'text-[var(--color-muted-foreground)] hover:bg-[var(--brain-surface-hover)] hover:text-[var(--color-foreground)]'
      )}
    >
      <Icon
        size={18}
        weight={active ? 'fill' : 'regular'}
        aria-hidden
        className={cn('shrink-0', active && 'text-[var(--brand-text)]')}
      />
      <span className="hidden truncate lg:inline">{label}</span>
    </Link>
  );
}

/** Jarvis mark: a tilted ring around a dark core, echoing the black hole of the entry story. */
function JarvisMark() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden className="shrink-0">
      <ellipse
        cx="13"
        cy="13"
        rx="11.5"
        ry="4.6"
        fill="none"
        stroke="var(--brand-text)"
        strokeWidth="1.6"
        transform="rotate(-18 13 13)"
      />
      <circle cx="13" cy="13" r="6" fill="var(--color-background)" stroke="var(--brand-text)" />
    </svg>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const moreActive = MORE_NAV.some(({ href }) => isActive(pathname, href));
  const [moreOpen, setMoreOpen] = useState(moreActive);
  // The technical sections appear only in developer mode (Impostazioni), or when she is
  // already on one of them (from search or a link), so she can see where she is.
  const showMore = useDevMode() || moreActive;

  // Opening a hidden section from search or a link must reveal where the user is.
  useEffect(() => {
    if (moreActive) setMoreOpen(true);
  }, [moreActive]);

  return (
    <aside
      className="fixed inset-y-0 left-0 z-30 flex flex-col border-r border-[var(--brain-border)]"
      style={{ width: 'var(--sidebar-width)', background: 'var(--color-sidebar)' }}
    >
      <Link
        href="/voice"
        aria-label="Jarvis, vai alla voce"
        className="flex h-[var(--topbar-height)] shrink-0 items-center justify-center gap-2.5 border-b border-[var(--brain-border)] px-3 lg:justify-start lg:px-4"
      >
        <JarvisMark />
        <span className="hidden text-[15px] font-bold tracking-tight lg:inline">Jarvis</span>
      </Link>

      <nav aria-label="Navigazione principale" className="flex-1 overflow-y-auto px-2 py-3">
        <ul className="flex flex-col gap-1">
          {PRIMARY_NAV.map((item) => (
            <li key={item.href}>
              <NavLink item={item} active={isActive(pathname, item.href)} />
            </li>
          ))}
        </ul>

        {showMore && (
          <>
            <button
              type="button"
              onClick={() => setMoreOpen((o) => !o)}
              aria-expanded={moreOpen}
              aria-controls="nav-more"
              aria-label="Altre sezioni"
              title="Altre sezioni"
              className="mt-4 flex h-9 w-full items-center justify-center gap-2 rounded-lg px-3 text-xs font-medium text-[var(--color-muted-foreground)] transition-colors hover:text-[var(--color-foreground)] lg:justify-between"
            >
              <span className="hidden lg:inline">Altre sezioni</span>
              <CaretDown
                size={14}
                aria-hidden
                className={cn('transition-transform', moreOpen && 'rotate-180')}
              />
            </button>
            <ul id="nav-more" hidden={!moreOpen} className="mt-1 flex flex-col gap-1">
              {MORE_NAV.map((item) => (
                <li key={item.href}>
                  <NavLink item={item} active={isActive(pathname, item.href)} />
                </li>
              ))}
            </ul>
          </>
        )}
      </nav>

      <div className="shrink-0 border-t border-[var(--brain-border)] p-2">
        <NavLink item={SETTINGS_NAV} active={isActive(pathname, SETTINGS_NAV.href)} />
      </div>
    </aside>
  );
}
