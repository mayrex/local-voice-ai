'use client';

import { useEffect, useState } from 'react';
import { Brain, ChatCircle, Clock, X } from '@phosphor-icons/react';
import { ConversationList } from '@/components/conversations/conversation-list';
import { EmptyState } from '@/components/shared/empty-state';
import { ActionNotice, LoadError } from '@/components/shared/load-error';
import { PageHeader } from '@/components/shared/page-header';
import { fetchJson, sendOk } from '@/lib/fetch-json';

interface Message {
  id: string;
  role: string;
  content: string;
  created_at: string;
}

interface Conversation {
  id: string;
  title?: string;
  summary?: string;
  started_at: string;
  ended_at?: string;
  message_count: number;
}

export default function ConversationsPage() {
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [msgsError, setMsgsError] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!selected) return;
    setLoadingMsgs(true);
    setMsgsError(false);
    fetchJson<Message[] | { items?: Message[] }>(
      `/api/brain/conversations/${encodeURIComponent(selected.id)}/messages`
    )
      // The endpoint returns a bare list; reading `.items` left every conversation empty.
      .then((d) => setMessages(Array.isArray(d) ? d : (d.items ?? [])))
      .catch((e) => {
        console.error(e);
        setMessages([]);
        setMsgsError(true);
      })
      .finally(() => setLoadingMsgs(false));
  }, [selected]);

  const extractMemories = async () => {
    if (!selected) return;
    setExtracting(true);
    setNotice(null);
    try {
      await sendOk(`/api/brain/memories/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversation_id: selected.id }),
      });
      setNotice({
        tone: 'ok',
        text: 'Estrazione avviata. Le nuove memorie arriveranno in “Da rivedere” nella Memoria.',
      });
    } catch (e) {
      console.error(e);
      setNotice({ tone: 'error', text: 'Estrazione non riuscita. Riprova.' });
    } finally {
      setExtracting(false);
    }
  };

  const fmtTime = (iso: string) =>
    new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="p-6">
      <div className="mx-auto flex h-[calc(100vh-var(--topbar-height)-3rem)] max-w-6xl flex-col">
        <PageHeader title="Conversazioni" description="Archivio delle sessioni vocali con Jarvis" />

        {notice && (
          <div className="mb-4">
            <ActionNotice tone={notice.tone} text={notice.text} />
          </div>
        )}

        <div className="flex flex-1 gap-4 overflow-hidden">
          {/* Sidebar list */}
          <div className="w-72 shrink-0 overflow-hidden rounded-xl border border-[var(--brain-border)]">
            <ConversationList
              selectedId={selected?.id}
              onSelect={(c) => setSelected(c as Conversation)}
            />
          </div>

          {/* Detail */}
          <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-[var(--brain-border)] bg-[var(--brain-surface)]">
            {!selected ? (
              <EmptyState
                icon={ChatCircle}
                title="Seleziona una conversazione"
                description="Scegli una conversazione dall’elenco per vedere i messaggi."
              />
            ) : (
              <>
                {/* Header */}
                <div className="flex items-start justify-between border-b border-[var(--brain-border)] p-4">
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold text-[var(--color-foreground)]">
                      {selected.title || 'Conversazione'}
                    </h2>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                      <Clock size={10} />
                      {new Date(selected.started_at).toLocaleString('it-IT', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      <span className="opacity-50">·</span>
                      {selected.message_count} messaggi
                    </div>
                    {selected.summary && (
                      <p className="mt-1.5 line-clamp-2 text-xs text-[var(--color-muted-foreground)]">
                        {selected.summary}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      onClick={extractMemories}
                      disabled={extracting}
                      className="flex items-center gap-1.5 rounded-lg border border-[var(--brain-border)] px-2.5 py-1.5 text-xs text-[var(--color-muted-foreground)] transition-colors hover:border-[var(--brain-accent)] hover:text-[var(--brand-text)] focus-visible:outline-2 disabled:opacity-50"
                    >
                      <Brain size={12} />
                      {extracting ? 'Estraggo…' : 'Estrai memorie'}
                    </button>
                    <button
                      onClick={() => setSelected(null)}
                      className="flex h-7 w-7 items-center justify-center rounded text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] focus-visible:outline-2"
                      aria-label="Chiudi"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>

                {/* Messages */}
                <div className="flex-1 space-y-3 overflow-y-auto p-4">
                  {msgsError ? (
                    <LoadError what="i messaggi" />
                  ) : loadingMsgs ? (
                    <p className="text-sm text-[var(--color-muted-foreground)]">Carico…</p>
                  ) : messages.length === 0 ? (
                    <p className="text-sm text-[var(--color-muted-foreground)]">
                      Nessun messaggio.
                    </p>
                  ) : (
                    messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
                      >
                        <div
                          className={`max-w-[75%] rounded-xl px-3 py-2 text-sm leading-relaxed ${
                            msg.role === 'user'
                              ? 'bg-[var(--brain-accent)] text-white'
                              : 'border border-[var(--brain-border)] bg-[var(--color-card)] text-[var(--color-foreground)]'
                          }`}
                        >
                          {msg.content}
                        </div>
                        <span className="shrink-0 self-end text-xs text-[var(--color-muted-foreground)]">
                          {fmtTime(msg.created_at)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
