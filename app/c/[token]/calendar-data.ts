/**
 * Data for the calendar page (/c/[token]) — what "Send my calendar" in
 * the app texts out. A friend opens it, sees when the sender is open,
 * and asks for a time. No account, and nothing is booked until the
 * sender confirms it in the app.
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
}

export interface MyAsk {
  id: string;
  slot: string;
  day: string;
  block: Block;
  status: 'pending' | 'confirming' | 'confirmed' | 'declined' | null;
  invite_token: string | null;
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
