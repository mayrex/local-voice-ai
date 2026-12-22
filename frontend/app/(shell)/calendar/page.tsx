'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CaretLeft, CaretRight, Plus, WarningCircle, X } from '@phosphor-icons/react';
import { useConfirm } from '@/components/shared/confirm-dialog';
import { Modal } from '@/components/shared/modal';
import { PageHeader } from '@/components/shared/page-header';
import {
  type CalendarEvent,
  eventsForDay,
  firstHour,
  isAllDay,
  isoDate,
  layoutDay,
  shiftIsoDate,
  timeOf,
} from '@/lib/calendar';
import { IF_IT_PERSISTS } from '@/lib/copy';
import { useDevMode } from '@/lib/dev-mode';

const DAY_NAMES = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];

const HOUR_PX = 48;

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

function eventColor(evt: CalendarEvent): string {
  return evt.color ?? '#7c3aed'; // brand violet-600: white text 5.7:1
}

/** Value for a datetime-local input, in this computer's time zone. */
const localInput = (iso: string) => {
  const d = new Date(iso);
  return `${isoDate(d)}T${timeOf(d)}`;
};

const EMPTY_FORM = {
  summary: '',
  description: '',
  location: '',
  start: '',
  end: '',
  allDay: false,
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
  const devMode = useDevMode();
  const [formError, setFormError] = useState('');
  const { confirm, confirmDialog } = useConfirm();
  const requestId = useRef(0);
  const gridRef = useRef<HTMLDivElement>(null);
  const todayRef = useRef<HTMLDivElement>(null);

  // Fetch the week on screen (it used to fetch "today + 30 days" whatever week was shown,
  // so earlier weeks always looked empty).
  const weekStartKey = isoDate(getWeekDates(anchor)[0]);
  const fetchEvents = useCallback(() => {
    const start = new Date(`${weekStartKey}T00:00:00`);
    const end = new Date(start);
    end.setDate(start.getDate() + 7);
    const params = new URLSearchParams({
      time_min: start.toISOString(),
      time_max: end.toISOString(),
      max_results: '250',
    });
    // Skipping through the weeks must not leave an older week's answer on screen.
    const id = ++requestId.current;
    setLoadError(null);
    fetch(`/api/calendar/events?${params}`)
      .then(async (r) => {
        if (r.status === 401) {
          setUnauthorized(true);
          return [];
        }
        setUnauthorized(false);
        if (id !== requestId.current) return [];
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
                : `Non riesco a caricare gli eventi. ${IF_IT_PERSISTS}`,
            detail,
          });
          return [];
        }
        return r.json();
      })
      .then((d) => {
        if (id !== requestId.current) return;
        if (Array.isArray(d)) setEvents(d);
        else setEvents(d.items ?? []);
      })
      .catch(() => {
        if (id !== requestId.current) return;
        setLoadError({ title: `Non riesco a caricare gli eventi. ${IF_IT_PERSISTS}` });
      })
      .finally(() => {
        if (id === requestId.current) setLoading(false);
      });
  }, [weekStartKey]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  // On a narrow screen the week scrolls sideways: start from today.
  useEffect(() => {
    const grid = gridRef.current;
    const today = todayRef.current;
    if (!loading && grid && today) grid.scrollLeft = today.offsetLeft - 56;
  }, [loading, weekStartKey]);

  const authorize = async () => {
    await fetch('/api/calendar/auth').catch(console.error);
    fetchEvents();
  };

  const weekDates = getWeekDates(anchor);
  const first = firstHour(events, weekDates);
  const hours = Array.from({ length: 24 - first }, (_, i) => first + i);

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

  const openNew = (date?: Date, hour = 9) => {
    if (loadError) return; // it could not be saved
    const dateStr = date ? isoDate(date) : '';
    const hh = (h: number) => String(h).padStart(2, '0');
    setForm({
      ...EMPTY_FORM,
      start: dateStr ? `${dateStr}T${hh(hour)}:00` : '',
      end: dateStr ? `${dateStr}T${hh(Math.min(hour + 1, 23))}:${hour >= 23 ? '59' : '00'}` : '',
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
      ...(isAllDay(evt)
        ? {
            allDay: true,
            start: evt.start,
            end: evt.end > evt.start ? shiftIsoDate(evt.end, -1) : evt.start,
          }
        : { allDay: false, start: localInput(evt.start), end: localInput(evt.end) }),
    });
    setShowNewModal(true);
  };

  const closeModal = () => {
    setShowNewModal(false);
    setEditEvent(null);
    setForm({ ...EMPTY_FORM });
    setFormError('');
  };

  const setAllDay = (allDay: boolean) =>
    setForm((f) => {
      const convert = (value: string, time: string) =>
        value && (allDay ? value.slice(0, 10) : `${value.slice(0, 10)}T${time}`);
      return { ...f, allDay, start: convert(f.start, '09:00'), end: convert(f.end, '10:00') };
    });

  // Same format on both sides, so comparing the strings compares the dates.
  const endsTooEarly =
    !!form.start && !!form.end && (form.allDay ? form.end < form.start : form.end <= form.start);

  const handleSubmit = async () => {
    if (!form.summary.trim() || !form.start || !form.end || endsTooEarly) return;
    const { allDay, ...fields } = form;
    const body = JSON.stringify({
      ...fields,
      start: allDay ? form.start : new Date(form.start).toISOString(),
      end: allDay ? shiftIsoDate(form.end, 1) : new Date(form.end).toISOString(),
    });
    setSubmitting(true);
    setFormError('');
    try {
      let r: Response;
      if (editEvent) {
        r = await fetch(`/api/calendar/events/${encodeURIComponent(editEvent.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body,
        });
      } else {
        r = await fetch('/api/calendar/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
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
    if (!(await confirm({ title: `Eliminare «${editEvent.summary}»?` }))) return;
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
    <div className="p-6 pb-20">
      <div className="mx-auto max-w-6xl">
        <PageHeader
          title="Calendario"
          description="Vista settimanale degli eventi"
          action={
            <button
              onClick={() => openNew()}
              disabled={!!loadError}
              className="flex items-center gap-2 rounded-lg bg-[var(--brain-accent)] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--brain-accent-hover)] disabled:opacity-50"
            >
              <Plus size={14} weight="bold" />
              Nuovo evento
            </button>
          }
        />

        {unauthorized && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--brain-warning)]/40 bg-[var(--brain-warning)]/10 p-4">
            <p className="text-sm text-[var(--color-foreground)]">
              Accesso a Google Calendar non autorizzato.
            </p>
            <button
              type="button"
              onClick={authorize}
              className="rounded-lg bg-[var(--brand)] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[var(--brand-hover)]"
            >
              Autorizza Google Calendar
            </button>
          </div>
        )}

        {loadError && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-[var(--brain-error)]/40 bg-[var(--brain-error)]/10 px-4 py-3"
          >
            <WarningCircle size={16} aria-hidden className="shrink-0 text-[var(--brain-error)]" />
            <div className="min-w-0 flex-1 basis-48">
              <p className="text-sm text-[var(--color-foreground)]">{loadError.title}</p>
              {devMode && loadError.detail && (
                <p className="mt-1 text-xs break-all text-[var(--color-muted-foreground)]">
                  {loadError.detail}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={fetchEvents}
              className="rounded-lg border border-[var(--brain-border)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--brain-surface-hover)]"
            >
              Riprova
            </button>
          </div>
        )}

        {loading ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">Carico…</p>
        ) : (
          <>
            {/* Week navigation */}
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <button
                onClick={prevWeek}
                aria-label="Settimana precedente"
                className="rounded-lg border border-[var(--brain-border)] p-1.5 text-[var(--color-muted-foreground)] transition-colors hover:text-[var(--color-foreground)]"
              >
                <CaretLeft size={14} aria-hidden />
              </button>
              <span className="text-sm text-[var(--color-foreground)] max-sm:order-first max-sm:w-full">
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

            {/* Week grid: hour rows, timed events placed by start and end */}
            <div
              ref={gridRef}
              role="region"
              aria-label="Settimana"
              tabIndex={0} // so the arrow keys can scroll it
              className="relative max-h-[max(24rem,calc(100dvh-var(--topbar-height)-13rem))] overflow-auto rounded-xl border border-[var(--brain-border)]"
            >
              {/* Header row: day, all-day events, keyboard way to add an event */}
              <div className="sticky top-0 z-20 grid min-w-[44rem] grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] border-b border-[var(--brain-border)] bg-[var(--color-card)]">
                <div className="sticky left-0 bg-[var(--color-card)]" />
                {weekDates.map((date, i) => {
                  const isToday = isoDate(date) === isoDate(new Date());
                  const allDay = eventsForDay(events, date).filter(isAllDay);
                  return (
                    <div
                      key={i}
                      ref={isToday ? todayRef : undefined}
                      className="flex min-w-0 flex-col gap-1 border-l border-[var(--brain-border)] px-1.5 py-2"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <p className="text-sm">
                          <span className="text-[var(--color-muted-foreground)]">
                            {DAY_NAMES[i]}{' '}
                          </span>
                          <span
                            className={`font-semibold ${isToday ? 'text-[var(--brand-text)]' : 'text-[var(--color-foreground)]'}`}
                          >
                            {date.getDate()}
                          </span>
                        </p>
                        <button
                          type="button"
                          onClick={() => openNew(date)}
                          disabled={!!loadError}
                          aria-label={`Nuovo evento ${date.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}`}
                          className="flex size-6 items-center justify-center rounded text-[var(--color-muted-foreground)] hover:bg-[var(--brain-surface-hover)] hover:text-[var(--color-foreground)] disabled:opacity-40"
                        >
                          <Plus size={12} aria-hidden />
                        </button>
                      </div>
                      {allDay.map((evt) => (
                        <button
                          key={evt.id}
                          type="button"
                          onClick={() => openEdit(evt)}
                          className="w-full truncate rounded px-1.5 py-0.5 text-left text-xs font-medium text-white hover:opacity-90"
                          style={{ backgroundColor: eventColor(evt) }}
                        >
                          {evt.summary}
                        </button>
                      ))}
                    </div>
                  );
                })}
              </div>

              <div className="grid min-w-[44rem] grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]">
                {/* Hour gutter */}
                <div className="sticky left-0 z-10 bg-[var(--color-background)]">
                  {hours.map((h) => (
                    <div
                      key={h}
                      className="pr-2 text-right text-xs text-[var(--color-muted-foreground)]"
                      style={{ height: HOUR_PX }}
                    >
                      <span className="relative -top-2">{h === first ? '' : `${h}:00`}</span>
                    </div>
                  ))}
                </div>

                {weekDates.map((date, i) => {
                  return (
                    <div
                      key={i}
                      className="relative border-l border-[var(--brain-border)]"
                      style={{ height: hours.length * HOUR_PX }}
                    >
                      {/* Empty hour slots: a click creates an event at that hour (the + above is the keyboard path) */}
                      {hours.map((h) => (
                        <div
                          key={h}
                          onClick={() => openNew(date, h)}
                          className="cursor-pointer border-t border-[var(--brain-border)]/50 transition-colors hover:bg-[var(--brain-surface)]"
                          style={{ height: HOUR_PX }}
                        />
                      ))}
                      {layoutDay(events, date, first, HOUR_PX).map(
                        ({ evt, top, height, column, columns }) => (
                          <button
                            key={evt.id}
                            type="button"
                            onClick={() => openEdit(evt)}
                            title={`${timeOf(new Date(evt.start))} ${evt.summary}`}
                            className="absolute flex flex-col items-stretch justify-start overflow-hidden rounded px-1.5 py-0.5 text-left text-xs font-medium text-white transition-opacity hover:opacity-90"
                            style={{
                              top,
                              height,
                              left: `calc(${(column / columns) * 100}% + 2px)`,
                              width: `calc(${100 / columns}% - 4px)`,
                              backgroundColor: eventColor(evt),
                            }}
                          >
                            <span className="block truncate">{evt.summary}</span>
                            <span className="block">{timeOf(new Date(evt.start))}</span>
                          </button>
                        )
                      )}
                    </div>
                  );
                })}
              </div>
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

              <label className="flex items-center gap-2 text-sm text-[var(--color-foreground)]">
                <input
                  type="checkbox"
                  checked={form.allDay}
                  onChange={(e) => setAllDay(e.target.checked)}
                  className="size-4 accent-[var(--brand)]"
                />
                Tutto il giorno
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="event-2"
                    className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]"
                  >
                    Inizio *
                  </label>
                  <input
                    id="event-2"
                    type={form.allDay ? 'date' : 'datetime-local'}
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
                    type={form.allDay ? 'date' : 'datetime-local'}
                    value={form.end}
                    min={form.start || undefined}
                    aria-invalid={endsTooEarly}
                    aria-describedby={endsTooEarly ? 'event-range-error' : undefined}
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

              {endsTooEarly && (
                <p
                  id="event-range-error"
                  role="alert"
                  className="text-sm text-[var(--brain-error)]"
                >
                  La fine deve venire dopo l’inizio.
                </p>
              )}

              {formError && (
                <p role="alert" className="text-sm text-[var(--brain-error)]">
                  {formError}
                </p>
              )}

              <div className="flex justify-between gap-2 pt-2">
                {editEvent ? (
                  <button
                    onClick={handleDelete}
                    className="rounded-lg border border-[var(--brain-error)]/40 px-3 py-2 text-xs text-[var(--brain-error)] transition-colors hover:bg-[var(--brain-error)]/10"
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
                    disabled={
                      submitting || !form.summary.trim() || !form.start || !form.end || endsTooEarly
                    }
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
      {confirmDialog}
    </div>
  );
}
