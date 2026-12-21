'use client';

import { useCallback, useEffect, useState } from 'react';
import { CaretLeft, CaretRight, Plus, X } from '@phosphor-icons/react';
import { Modal } from '@/components/shared/modal';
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
  return evt.color ?? '#7c3aed'; // brand violet-600: white text 5.7:1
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
  const [loadError, setLoadError] = useState<{ title: string; detail?: string } | null>(null);
  const [formError, setFormError] = useState('');

  // Fetch the week on screen (it used to fetch "today + 30 days" whatever week was shown,
  // so earlier weeks always looked empty).
  const weekStartKey = isoDate(getWeekDates(anchor)[0]);
  const fetchEvents = useCallback(() => {
    const start = new Date(`${weekStartKey}T00:00:00`);
    const end = new Date(start);
    end.setDate(start.getDate() + 7);
    const params = new URLSearchParams({
      start: start.toISOString(),
      end: end.toISOString(),
    });
    setLoadError(null);
    fetch(`/api/calendar/events?${params}`)
      .then(async (r) => {
        if (r.status === 401) {
          setUnauthorized(true);
          return [];
        }
        if (!r.ok) {
          // 503 = calendar not set up on this computer (credentials missing).
          const detail = await r
            .json()
            .then((d) => (typeof d.detail === 'string' ? d.detail : undefined))
            .catch(() => undefined);
          setLoadError({
            title:
              r.status === 503
                ? 'Il calendario non è ancora collegato a Google su questo computer.'
                : 'Non riesco a caricare gli eventi.',
            detail,
          });
          return [];
        }
        return r.json();
      })
      .then((d) => {
        if (Array.isArray(d)) setEvents(d);
        else setEvents(d.items ?? []);
      })
      .catch(() =>
        setLoadError({
          title: 'Non riesco a caricare gli eventi. Controlla che Jarvis sia avviato.',
        })
      )
      .finally(() => setLoading(false));
  }, [weekStartKey]);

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
    setFormError('');
  };

  const handleSubmit = async () => {
    if (!form.summary.trim() || !form.start || !form.end) return;
    setSubmitting(true);
    setFormError('');
    try {
      let r: Response;
      if (editEvent) {
        r = await fetch(`/api/calendar/events/${encodeURIComponent(editEvent.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        });
      } else {
        r = await fetch('/api/calendar/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        });
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      closeModal();
      fetchEvents();
    } catch (err) {
      console.error(err);
      setFormError('Evento non salvato. Controlla che il calendario sia collegato e riprova.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!editEvent) return;
    if (!confirm('Eliminare questo evento?')) return;
    setFormError('');
    const r = await fetch(`/api/calendar/events/${encodeURIComponent(editEvent.id)}`, {
      method: 'DELETE',
    }).catch(() => null);
    if (!r?.ok) {
      setFormError('Evento non eliminato. Riprova.');
      return;
    }
    closeModal();
    fetchEvents();
  };

  return (
    <div className="p-6">
      <div className="mx-auto max-w-6xl">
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

        {loadError && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-[var(--brain-warning)]/40 bg-[var(--brain-warning)]/10 p-4"
          >
            <p className="text-sm text-[var(--color-foreground)]">{loadError.title}</p>
            {loadError.detail && (
              <p className="mt-1 text-xs break-all text-[var(--color-muted-foreground)]">
                {loadError.detail}
              </p>
            )}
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
                aria-label="Settimana precedente"
                className="rounded-lg border border-[var(--brain-border)] p-1.5 text-[var(--color-muted-foreground)] transition-colors hover:text-[var(--color-foreground)]"
              >
                <CaretLeft size={14} aria-hidden />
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
                aria-label="Settimana successiva"
                className="rounded-lg border border-[var(--brain-border)] p-1.5 text-[var(--color-muted-foreground)] transition-colors hover:text-[var(--color-foreground)]"
              >
                <CaretRight size={14} aria-hidden />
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
                      className={`text-sm font-semibold ${isToday ? 'text-[var(--brand-text)]' : 'text-[var(--color-foreground)]'}`}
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
                    className="flex min-h-[160px] cursor-pointer flex-col bg-[var(--color-background)] p-1 transition-colors hover:bg-[var(--brain-surface)]"
                  >
                    <div className="flex flex-col gap-1">
                      {dayEvents.map((evt) => (
                        <button
                          key={evt.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            openEdit(evt);
                          }}
                          className="w-full rounded px-1.5 py-1 text-left text-xs font-medium text-white transition-opacity hover:opacity-90"
                          style={{ backgroundColor: eventColor(evt) }}
                        >
                          <span className="block truncate">{evt.summary}</span>
                          {evt.start.includes('T') && (
                            <span className="block opacity-80">{evt.start.slice(11, 16)}</span>
                          )}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openNew(date);
                      }}
                      aria-label={`Nuovo evento ${date.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}`}
                      className="mt-auto self-end rounded px-1.5 py-0.5 text-xs text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
                    >
                      + Evento
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Event Modal */}
      {showNewModal && (
        <Modal onClose={closeModal} labelledBy="event-modal-title" className="max-w-md">
          <div className="relative w-full rounded-2xl border border-[var(--brain-border)] bg-[var(--color-background)] p-6 shadow-2xl">
            <button
              onClick={closeModal}
              aria-label="Chiudi"
              className="absolute top-4 right-4 rounded-lg p-1 text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
            >
              <X size={18} aria-hidden />
            </button>

            <h2
              id="event-modal-title"
              className="mb-4 text-base font-semibold text-[var(--color-foreground)]"
            >
              {editEvent ? 'Modifica evento' : 'Nuovo evento'}
            </h2>

            <div className="flex flex-col gap-3">
              <div>
                <label
                  htmlFor="event-1"
                  className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                >
                  Titolo *
                </label>
                <input
                  id="event-1"
                  type="text"
                  value={form.summary}
                  onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
                  className="w-full rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] focus:border-[var(--brand-text)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="event-2"
                    className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                  >
                    Inizio *
                  </label>
                  <input
                    id="event-2"
                    type="datetime-local"
                    value={form.start}
                    onChange={(e) => setForm((f) => ({ ...f, start: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] focus:border-[var(--brand-text)] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="event-3"
                    className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                  >
                    Fine *
                  </label>
                  <input
                    id="event-3"
                    type="datetime-local"
                    value={form.end}
                    onChange={(e) => setForm((f) => ({ ...f, end: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] focus:border-[var(--brand-text)] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="event-4"
                  className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                >
                  Descrizione
                </label>
                <textarea
                  id="event-4"
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  rows={3}
                  className="w-full rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] focus:border-[var(--brand-text)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="event-5"
                  className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                >
                  Luogo
                </label>
                <input
                  id="event-5"
                  type="text"
                  value={form.location}
                  onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                  className="w-full rounded-lg border border-[var(--brain-border)] bg-[var(--brain-surface)] px-3 py-2 text-sm text-[var(--color-foreground)] focus:border-[var(--brand-text)] focus:outline-none"
                />
              </div>

              {formError && (
                <p role="alert" className="text-sm text-[var(--brain-error)]">
                  {formError}
                </p>
              )}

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
        </Modal>
      )}
    </div>
  );
}
