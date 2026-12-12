'use client';

import { useCallback, useEffect, useState } from 'react';
import { CaretLeft, CaretRight, Plus, X } from '@phosphor-icons/react';
import { PageHeader } from '@/components/shared/page-header';

interface CalendarEvent {
  id: string;
  summary: string;
  description?: string;
  location?: string;
  start: string;
  end: string;
  color?: string;
}

const DAY_NAMES = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];

function isoDate(date: Date): string {
  return date.toISOString().split('T')[0];
}

function getWeekDates(anchor: Date): Date[] {
  const d = new Date(anchor);
  const day = (d.getDay() + 6) % 7; // Mon=0
  d.setDate(d.getDate() - day);
  return Array.from({ length: 7 }, (_, i) => {
    const copy = new Date(d);
    copy.setDate(d.getDate() + i);
    return copy;
  });
}

function eventsForDay(events: CalendarEvent[], date: Date): CalendarEvent[] {
  const target = isoDate(date);
  return events.filter((e) => e.start.startsWith(target));
}

function eventColor(evt: CalendarEvent): string {
  return evt.color ?? '#7c6af7';
}

const EMPTY_FORM = {
  summary: '',
  description: '',
  location: '',
  start: '',
  end: '',
};

export default function CalendarPage() {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [unauthorized, setUnauthorized] = useState(false);
  const [anchor, setAnchor] = useState<Date>(new Date());

  const [showNewModal, setShowNewModal] = useState(false);
  const [editEvent, setEditEvent] = useState<CalendarEvent | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [submitting, setSubmitting] = useState(false);

  const fetchEvents = useCallback(() => {
    const now = new Date();
    const end = new Date();
    end.setDate(now.getDate() + 30);
    const params = new URLSearchParams({
      start: now.toISOString(),
      end: end.toISOString(),
    });
    fetch(`/api/calendar/events?${params}`)
      .then((r) => {
        if (r.status === 401) {
          setUnauthorized(true);
          return [];
        }
        return r.json();
      })
      .then((d) => {
        if (Array.isArray(d)) setEvents(d);
        else setEvents(d.items ?? []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  const weekDates = getWeekDates(anchor);

  const prevWeek = () => {
    const d = new Date(anchor);
    d.setDate(d.getDate() - 7);
    setAnchor(d);
  };

  const nextWeek = () => {
    const d = new Date(anchor);
    d.setDate(d.getDate() + 7);
    setAnchor(d);
  };

  const openNew = (date?: Date) => {
    const dateStr = date ? isoDate(date) : '';
    setForm({
      ...EMPTY_FORM,
      start: dateStr ? `${dateStr}T09:00` : '',
      end: dateStr ? `${dateStr}T10:00` : '',
    });
    setEditEvent(null);
    setShowNewModal(true);
  };

  const openEdit = (evt: CalendarEvent) => {
    setEditEvent(evt);
    setForm({
      summary: evt.summary,
      description: evt.description ?? '',
      location: evt.location ?? '',
      start: evt.start.slice(0, 16),
      end: evt.end.slice(0, 16),
    });
    setShowNewModal(true);
  };

  const closeModal = () => {
    setShowNewModal(false);
    setEditEvent(null);
    setForm({ ...EMPTY_FORM });
  };

  const handleSubmit = async () => {
    if (!form.summary.trim() || !form.start || !form.end) return;
    setSubmitting(true);
    try {
      if (editEvent) {
        await fetch(`/api/calendar/events/${editEvent.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        });
      } else {
        await fetch('/api/calendar/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        });
      }
      closeModal();
      fetchEvents();
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!editEvent) return;
    if (!confirm('Eliminare questo evento?')) return;
    await fetch(`/api/calendar/events/${editEvent.id}`, { method: 'DELETE' });
    closeModal();
    fetchEvents();
  };

  return (
    <div className="p-6">
      <div className="max-w-6xl">
        <PageHeader
          title="Calendario"
          description="Vista settimanale degli eventi"
          action={
            <button
              onClick={() => openNew()}
              className="flex items-center gap-2 rounded-lg bg-[var(--brain-accent)] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--brain-accent-hover)]"
            >
              <Plus size={14} weight="bold" />
              Nuovo evento
            </button>
          }
        />

        {unauthorized && (
          <div className="mb-6 flex items-center justify-between rounded-xl border border-yellow-500/40 bg-yellow-500/10 p-4">
            <p className="text-sm text-yellow-400">Accesso a Google Calendar non autorizzato.</p>
            <a
              href="/api/calendar/auth"
              className="rounded-lg bg-yellow-500 px-3 py-2 text-xs font-medium text-black transition-opacity hover:opacity-90"
            >
              Autorizza Google Calendar
            </a>
          </div>
        )}

        {loading ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">Carico…</p>
        ) : (
          <>
            {/* Week navigation */}
            <div className="mb-4 flex items-center gap-3">
              <button
                onClick={prevWeek}
                className="rounded-lg border border-[var(--brain-border)] p-1.5 text-[var(--color-muted-foreground)] transition-colors hover:text-[var(--color-foreground)]"
              >
                <CaretLeft size={14} />
              </button>
              <span className="text-sm text-[var(--color-foreground)]">
                {weekDates[0].toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })} —{' '}
                {weekDates[6].toLocaleDateString('it-IT', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </span>
              <button
                onClick={nextWeek}
                className="rounded-lg border border-[var(--brain-border)] p-1.5 text-[var(--color-muted-foreground)] transition-colors hover:text-[var(--color-foreground)]"
              >
                <CaretRight size={14} />
              </button>
              <button
                onClick={() => setAnchor(new Date())}
                className="ml-2 rounded-lg border border-[var(--brain-border)] px-3 py-1.5 text-xs text-[var(--color-muted-foreground)] transition-colors hover:text-[var(--color-foreground)]"
              >
                Oggi
              </button>
            </div>

            {/* Week grid */}
            <div className="grid grid-cols-7 gap-1 overflow-hidden rounded-xl border border-[var(--brain-border)]">
              {/* Header row */}
              {weekDates.map((date, i) => {
                const isToday = isoDate(date) === isoDate(new Date());
                return (
                  <div
                    key={i}
                    className="border-b border-[var(--brain-border)] bg-[var(--brain-surface)] px-2 py-2 text-center"
                  >
                    <p className="text-xs text-[var(--color-muted-foreground)]">{DAY_NAMES[i]}</p>
                    <p
                      className={`text-sm font-semibold ${isToday ? 'text-[var(--brain-accent)]' : 'text-[var(--color-foreground)]'}`}
                    >
                      {date.getDate()}
                    </p>
                  </div>
                );
              })}

              {/* Day columns */}
              {weekDates.map((date, i) => {
                const dayEvents = eventsForDay(events, date);
                return (
                  <div
                    key={i}
                    onClick={() => openNew(date)}
                    className="min-h-[160px] cursor-pointer bg-[var(--color-background)] p-1 transition-colors hover:bg-[var(--brain-surface)]"
                  >
                    <div className="flex flex-col gap-1">
                      {dayEvents.map((evt) => (
                        <button
                          key={evt.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            openEdit(evt);
                          }}
                          className="w-full rounded px-1.5 py-1 text-left text-[10px] font-medium text-white transition-opacity hover:opacity-90"
                          style={{ backgroundColor: eventColor(evt) }}
                        >
                          <span className="block truncate">{evt.summary}</span>
                          {evt.start.includes('T') && (
                            <span className="block opacity-80">{evt.start.slice(11, 16)}</span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Event Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="relative w-full max-w-md rounded-2xl border border-[var(--brain-border)] bg-[var(--color-background)] p-6 shadow-2xl">
            <button
              onClick={closeModal}
              className="absolute top-4 right-4 rounded-lg p-1 text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
            >
              <X size={18} />
            </button>

            <h2 className="mb-4 text-base font-semibold text-[var(--color-foreground)]">
              {editEvent ? 'Modifica evento' : 'Nuovo evento'}
            </h2>

            <div className="flex flex-col gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                  Titolo *
                </label>
                <input
                  type="text"
                  value={form.summary}
                  onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
                  className="w-full rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] focus:border-[var(--brain-accent)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                    Inizio *
                  </label>
                  <input
                    type="datetime-local"
                    value={form.start}
                    onChange={(e) => setForm((f) => ({ ...f, start: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] focus:border-[var(--brain-accent)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                    Fine *
                  </label>
                  <input
                    type="datetime-local"
                    value={form.end}
                    onChange={(e) => setForm((f) => ({ ...f, end: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] focus:border-[var(--brain-accent)] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                  Descrizione
                </label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  rows={3}
                  className="w-full rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] focus:border-[var(--brain-accent)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                  Luogo
                </label>
                <input
                  type="text"
                  value={form.location}
                  onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                  className="w-full rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] focus:border-[var(--brain-accent)] focus:outline-none"
                />
              </div>

              <div className="flex justify-between gap-2 pt-2">
                {editEvent ? (
                  <button
                    onClick={handleDelete}
                    className="rounded-lg border border-red-500/40 px-3 py-2 text-xs text-red-400 transition-colors hover:bg-red-500/10"
                  >
                    Elimina
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <button
                    onClick={closeModal}
                    className="rounded-lg border border-[var(--brain-border)] px-4 py-2 text-sm text-[var(--color-muted-foreground)] transition-colors hover:text-[var(--color-foreground)]"
                  >
                    Annulla
                  </button>
                  <button
                    onClick={handleSubmit}
                    disabled={submitting || !form.summary.trim() || !form.start || !form.end}
                    className="rounded-lg bg-[var(--brain-accent)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--brain-accent-hover)] disabled:opacity-50"
                  >
                    {submitting ? 'Salvo…' : editEvent ? 'Aggiorna' : 'Crea'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
