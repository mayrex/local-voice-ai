export interface CalendarEvent {
  id: string;
  summary: string;
  description?: string;
  location?: string;
  /** "YYYY-MM-DD" for an all-day event, otherwise a full date and time. */
  start: string;
  /** For an all-day event this is the day after the last one, as Google Calendar does. */
  end: string;
  color?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

// Local calendar date: toISOString() is UTC, so near midnight it returned the previous day.
export function isoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const timeOf = (date: Date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;

export const isAllDay = (evt: Pick<CalendarEvent, 'start'>) => !evt.start.includes('T');

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

export const startOfDay = (date: Date) => new Date(`${isoDate(date)}T00:00:00`);

/** "YYYY-MM-DD" shifted by whole days: all-day ends are exclusive in the API, inclusive on screen. */
export const shiftIsoDate = (iso: string, days: number) =>
  isoDate(addDays(new Date(`${iso.slice(0, 10)}T00:00:00`), days));

/** Every event that touches the day, whichever day it starts on. */
export function eventsForDay(events: CalendarEvent[], date: Date): CalendarEvent[] {
  const day = isoDate(date);
  const from = startOfDay(date).getTime();
  const to = addDays(startOfDay(date), 1).getTime();
  return events.filter((evt) => {
    if (isAllDay(evt)) return evt.start <= day && (day < evt.end || day === evt.start);
    const start = new Date(evt.start).getTime();
    const end = new Date(evt.end).getTime();
    return start < to && (end > from || start >= from);
  });
}

const DEFAULT_FIRST_HOUR = 7;

/** The grid opens at 7, or earlier when something on screen happens before then. */
export function firstHour(events: CalendarEvent[], days: Date[]): number {
  let hour = DEFAULT_FIRST_HOUR;
  for (const day of days) {
    for (const evt of eventsForDay(events, day)) {
      if (isAllDay(evt)) continue;
      const start = new Date(evt.start);
      hour = Math.min(hour, start < startOfDay(day) ? 0 : start.getHours());
    }
  }
  return hour;
}

export interface PlacedEvent {
  evt: CalendarEvent;
  top: number;
  height: number;
  /** Which of `columns` side-by-side columns: events at the same time share the width. */
  column: number;
  columns: number;
}

const MIN_EVENT_PX = 22;

export function layoutDay(
  events: CalendarEvent[],
  day: Date,
  first: number,
  hourPx: number
): PlacedEvent[] {
  const from = startOfDay(day);
  const to = addDays(from, 1);
  const bottomPx = (24 - first) * hourPx;
  const toPx = (d: Date) => {
    if (d <= from) return 0;
    if (d >= to) return bottomPx;
    return Math.max((d.getHours() + d.getMinutes() / 60 - first) * hourPx, 0);
  };
  const placed: PlacedEvent[] = eventsForDay(events, day)
    .filter((evt) => !isAllDay(evt))
    .map((evt) => {
      const top = Math.min(toPx(new Date(evt.start)), bottomPx - MIN_EVENT_PX);
      const height = Math.max(toPx(new Date(evt.end)) - top, MIN_EVENT_PX);
      return { evt, top, height, column: 0, columns: 1 };
    })
    .sort((a, b) => a.top - b.top || b.height - a.height);

  // A group is a run of events that overlap one another; all its members get the same width.
  let group: PlacedEvent[] = [];
  let columnEnds: number[] = [];
  const closeGroup = () => {
    group.forEach((p) => (p.columns = columnEnds.length));
    group = [];
    columnEnds = [];
  };
  for (const p of placed) {
    if (columnEnds.length > 0 && p.top >= Math.max(...columnEnds)) closeGroup();
    const free = columnEnds.findIndex((end) => end <= p.top);
    p.column = free === -1 ? columnEnds.length : free;
    columnEnds[p.column] = p.top + p.height;
    group.push(p);
  }
  closeGroup();
  return placed;
}
