/**
 * Data for the calendar page (/c/[token]) — what "Send my calendar" in
 * the app texts out. A friend opens it, sees when the sender is open,
 * and picks a time. No account. A pick books the plan at once, and the
 * page hands them the time for their own calendar.
 */

import { API_URL } from '@/app/api-url';

export { API_URL };

export type Block = 'morning' | 'lunch' | 'afternoon' | 'day' | 'evening';

export interface Slot {
  /** "2026-12-13:evening" */
  slot: string;
  day: string;
  block: Block;
  state: 'open' | 'busy' | 'taken';
  start_minute: number | null;
  /** Who has it, and how many are waiting. Only ever set on a trip. */
  by: string[];
  asked: number;
  /** One plan for several people: who has said they can do this. */
  can?: string[];
}

/** A calendar sent to several people for ONE plan: everyone taps all
 *  the times they can, and it books when they pick the same one. */
export interface GroupAnswer {
  name: string;
  slots: string[];
  me: boolean;
}
export interface GroupBooked {
  slot: string;
  day: string;
  block: Block;
  invite_token: string | null;
  start_minute?: number | null;
  duration_minutes?: number | null;
  tz?: string | null;
}

export interface MyAsk {
  id: string;
  slot: string;
  day: string;
  block: Block;
  status: 'pending' | 'confirming' | 'confirmed' | 'declined' | 'cancelled' | null;
  invite_token: string | null;
  /** Set once it's booked: when the plan is, for their calendar. */
  start_minute?: number | null;
  duration_minutes?: number | null;
  tz?: string | null;
}

export interface CalendarPage {
  name: string;
  picture: string | null;
  kind: 'days' | 'trip';
  city: string | null;
  start_day: string;
  end_day: string;
  over: boolean;
  slots: Slot[];
  mine: MyAsk | null;
  /** 2 or more: one plan for several people. 0 on a plain calendar. */
  need?: number;
  title?: string | null;
  answers?: GroupAnswer[];
  waiting?: number;
  booked?: GroupBooked | null;
}

export function isoDay(d: Date): string {
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export async function getCalendar(
  token: string,
  today: string,
  minute?: number,
  mine?: string | null,
): Promise<CalendarPage | null> {
  try {
    const q = new URLSearchParams({ today });
    if (minute != null) q.set('minute', `${minute}`);
    if (mine) q.set('mine', mine);
    const res = await fetch(
      `${API_URL}/v1/calendar-link/${encodeURIComponent(token)}?${q}`,
      { cache: 'no-store' },
    );
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

function parse(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}

const BLOCK_WORD: Record<Block, string> = {
  morning: 'morning',
  lunch: 'lunch',
  afternoon: 'afternoon',
  day: 'daytime',
  evening: 'night',
};

/** "Sat night" · "Fri morning" · "tonight" · "this afternoon" */
export function slotWords(day: string, block: Block, today: string): string {
  if (day === today) {
    if (block === 'evening') return 'tonight';
    if (block === 'morning' || block === 'afternoon') return `this ${BLOCK_WORD[block]}`;
    return `${BLOCK_WORD[block]} today`;
  }
  const wd = parse(day).toLocaleDateString('en-US', { weekday: 'short' });
  return `${wd} ${BLOCK_WORD[block]}`;
}

/** "Dec 13" */
export function dateWords(day: string): string {
  return parse(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** "Dec 12 to 15" · "Dec 30 to Jan 2" · "Dec 12" */
export function rangeWords(start: string, end: string): string {
  if (start === end) return dateWords(start);
  const a = parse(start);
  const b = parse(end);
  if (a.getMonth() === b.getMonth()) return `${dateWords(start)} to ${b.getDate()}`;
  return `${dateWords(start)} to ${dateWords(end)}`;
}

/** 1140 → "7 PM" */
export function clock(minute: number): string {
  const h = Math.floor(minute / 60) % 24;
  const m = minute % 60;
  const half = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 || 12;
  return m === 0 ? `${h12} ${half}` : `${h12}:${`${m}`.padStart(2, '0')} ${half}`;
}

export function listNames(people: string[]): string {
  if (people.length <= 2) return people.join(' and ');
  return `${people.slice(0, 2).join(', ')} +${people.length - 2}`;
}

/** The right-hand side of a row. */
export function stateWords(s: Slot): string {
  if (s.state === 'taken') {
    return s.by.length === 1 ? `${s.by[0]} has it` : listNames(s.by);
  }
  if (s.state === 'busy') return 'Busy';
  if (s.block === 'evening' && s.start_minute != null && s.start_minute > 19 * 60) {
    return `Open after ${clock(s.start_minute)}`;
  }
  return 'Open';
}

/** Where the plan is, as the two calendar links need it. */
export function calendarLinks(
  token: string,
  ask: MyAsk,
  withName: string,
): { file: string; google: string } | null {
  if (ask.start_minute == null) return null;
  const length = ask.duration_minutes || 120;
  const q = new URLSearchParams({
    day: ask.day,
    start: `${ask.start_minute}`,
    dur: `${length}`,
    with: withName,
    id: ask.id,
  });
  if (ask.tz) q.set('tz', ask.tz);
  if (ask.invite_token) q.set('plan', ask.invite_token);

  // Google takes a wall-clock time and the zone it's in.
  const [y, m, d] = ask.day.split('-').map(Number);
  const stamp = (minute: number) => {
    const at = new Date(Date.UTC(y, m - 1, d, 0, minute));
    const two = (n: number) => `${n}`.padStart(2, '0');
    return (
      `${at.getUTCFullYear()}${two(at.getUTCMonth() + 1)}${two(at.getUTCDate())}` +
      `T${two(at.getUTCHours())}${two(at.getUTCMinutes())}00`
    );
  };
  const g = new URLSearchParams({
    action: 'TEMPLATE',
    text: `With ${withName}`,
    dates: `${stamp(ask.start_minute)}/${stamp(ask.start_minute + length)}`,
  });
  if (ask.tz) g.set('ctz', ask.tz);
  return {
    file: `/c/${encodeURIComponent(token)}/ics?${q}`,
    google: `https://calendar.google.com/calendar/render?${g}`,
  };
}
