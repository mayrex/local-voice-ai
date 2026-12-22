'use client';

import { useEffect, useState } from 'react';

interface FeedEvent {
  id: string;
  sender?: string;
  message: string;
  timestamp: string;
  type?: string;
}

// Events broadcast by local_voice_ai/api_agents.py.
const EVENT_LABELS: Record<string, string> = {
  run_started: 'Missione avviata',
  run_cancelled: 'Missione annullata',
  agent_created: 'Agente creato',
};

function formatEvent(evt: FeedEvent): string {
  if (evt.sender) {
    return `[${evt.sender}] ${evt.message}`;
  }
  return evt.message;
}

export function ActivityFeed() {
  const [events, setEvents] = useState<FeedEvent[]>([]);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/agents`;
    let ws: WebSocket;
    let closed = false;

    function connect() {
      ws = new WebSocket(wsUrl);

      ws.onopen = () => setConnected(true);
      ws.onclose = () => {
        setConnected(false);
        if (!closed) setTimeout(connect, 3000);
      };
      ws.onerror = () => ws.close();

      ws.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);
          const evt: FeedEvent = {
            id: data.id ?? crypto.randomUUID(),
            sender: data.sender ?? data.agent_name,
            message:
              data.message ??
              data.content ??
              [EVENT_LABELS[data.event] ?? data.event, data.title].filter(Boolean).join(': '),
            timestamp: data.timestamp ?? new Date().toISOString(),
            type: data.type,
          };
          setEvents((prev) => [evt, ...prev].slice(0, 50));
        } catch {
          setEvents((prev) =>
            [
              {
                id: crypto.randomUUID(),
                message: e.data,
                timestamp: new Date().toISOString(),
              },
              ...prev,
            ].slice(0, 50)
          );
        }
      };
    }

    connect();
    return () => {
      closed = true;
      ws?.close();
    };
  }, []);

  // No scrollIntoView here: it scrolled the whole page on mount. The flex-col-reverse list
  // already keeps the newest event in view.

  return (
    <div className="flex flex-col rounded-xl border border-[var(--brain-border)] bg-[var(--brain-surface)]">
      <div className="flex items-center justify-between border-b border-[var(--brain-border)] px-4 py-3">
        <span className="text-sm font-medium text-[var(--color-foreground)]">In tempo reale</span>
        <span
          role="status"
          className="flex items-center gap-1.5 text-xs text-[var(--color-muted-foreground)]"
        >
          <span
            aria-hidden
            className={`inline-block h-1.5 w-1.5 rounded-full ${connected ? 'bg-[var(--brain-success)]' : 'bg-white/30'}`}
          />
          {connected ? 'In diretta' : 'Disconnesso'}
        </span>
      </div>

      <div className="flex h-64 flex-col-reverse overflow-y-auto p-3 font-mono text-xs">
        {events.length === 0 ? (
          <p className="text-center text-[var(--color-muted-foreground)]">In attesa di eventi…</p>
        ) : (
          events.map((evt) => (
            <div key={evt.id} className="mb-1 leading-relaxed">
              <span className="text-[var(--color-muted-foreground)]">
                {new Date(evt.timestamp).toLocaleTimeString('it-IT', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </span>{' '}
              <span
                className={
                  evt.type === 'error'
                    ? 'text-[var(--brain-error)]'
                    : 'text-[var(--color-foreground)]'
                }
              >
                {formatEvent(evt)}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
