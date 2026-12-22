import { useEffect } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

/**
 * Opens the item a search result points to (`?highlight=<id>`), then drops the parameter so
 * the same result can be opened again. The page must sit inside <Suspense> (useSearchParams).
 */
export function useHighlight(open: (id: string) => void) {
  const id = useSearchParams().get('highlight');
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (!id) return;
    open(id);
    router.replace(pathname, { scroll: false });
    // `open` is a new function on every render: only a new id matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
}
