/** fetch + JSON that treats a non-2xx response as an error (fetch alone only rejects on network failure). */
export async function fetchJson<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.json() as Promise<T>;
}

/** fetch for writes: resolves with the response only when it is 2xx, throws otherwise. */
export async function sendOk(url: string, init?: RequestInit): Promise<Response> {
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r;
}
