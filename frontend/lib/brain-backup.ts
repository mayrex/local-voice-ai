// Client-side Brain backup and document reindex, built only on endpoints the backend
// already exposes (there is no /api/brain/export or /api/brain/reindex).

const PAGE = 200; // the list endpoints' maximum page size

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.json() as Promise<T>;
}

async function listAll<T>(path: string, params = ''): Promise<T[]> {
  const items: T[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const sep = params ? `&${params}` : '';
    const page = await getJson<{ items: T[]; total: number }>(
      `${path}?limit=${PAGE}&offset=${offset}${sep}`
    );
    items.push(...page.items);
    if (page.items.length < PAGE || items.length >= page.total) return items;
  }
}

export async function buildBrainBackup() {
  const [active, pending, documents, conversations] = await Promise.all([
    listAll<unknown>('/api/brain/memories', 'status=active'),
    listAll<unknown>('/api/brain/memories', 'status=pending_review'),
    listAll<unknown>('/api/brain/documents'),
    listAll<{ id: string }>('/api/brain/conversations'),
  ]);
  const withMessages = [];
  for (const conv of conversations) {
    const messages = await getJson<unknown[]>(
      `/api/brain/conversations/${encodeURIComponent(conv.id)}/messages`
    );
    withMessages.push({ ...conv, messages });
  }
  return {
    exported_at: new Date().toISOString(),
    memories: [...active, ...pending],
    documents,
    conversations: withMessages,
  };
}

export function downloadJson(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Reindex every document; returns how many succeeded and failed. */
export async function reindexAllDocuments(): Promise<{ ok: number; failed: number }> {
  const docs = await listAll<{ id: string }>('/api/brain/documents');
  let ok = 0;
  let failed = 0;
  for (const doc of docs) {
    const r = await fetch(`/api/brain/documents/${encodeURIComponent(doc.id)}/reindex`, {
      method: 'POST',
    });
    if (r.ok) ok++;
    else failed++;
  }
  return { ok, failed };
}
