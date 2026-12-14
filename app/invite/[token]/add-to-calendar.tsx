'use client';

import { useState } from 'react';

/**
 * AddToCalendar — post-RSVP "add to calendar" button.
 *
 * Generates an .ics on the fly (no deps, no server round-trip) and
 * triggers a download; iOS Safari opens it straight into the Calendar
 * add-event sheet, which is where most invite recipients are.
 *
 * The plan's `time` is free text ("8pm", "around 9", "8:30 PM") so we
 * parse the common shapes and fall back to an all-day event with the
 * raw text preserved in the notes — a slightly vaguer calendar entry
 * beats a wrong one. Times are written as floating local (no TZID):
 * "8pm Friday" means 8pm on the reader's clock, matching how the
 * invite reads.
 *
 * The entry carries the plan's link (notes + URL field). Without it the
 * calendar copy was a dead end: the one thing still on the guest's
 * phone on the night had no way back to the plan or its changes.
 */

interface AddToCalendarProps {
  planName: string;
  day: string; // YYYY-MM-DD
  time: string | null;
  location: string | null;
}

/** The props plus this page's own address, read at tap time. */
type CalendarEntry = AddToCalendarProps & { url: string };

/** This invite's address without query or hash — what goes in the entry. */
function pageUrl(): string {
  return `${window.location.origin}${window.location.pathname}`;
}

/** The notes line that leads back here. */
function notes(time: string | null, timed: boolean, url: string): string {
  const lines: string[] = [];
  if (time && !timed) lines.push(`Time: ${time}`);
  if (url) lines.push(`Who's in and any changes: ${url}`);
  return lines.join('\n');
}

const DEFAULT_DURATION_HOURS = 3;

/** "8pm" / "8:30 PM" / "20:00" → [hour, minute]; null when unparseable. */
export function parseTime(raw: string): [number, number] | null {
  const m = raw.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/i);
  if (!m) return null;
  let hour = parseInt(m[1], 10);
  const minute = m[2] ? parseInt(m[2], 10) : 0;
  const meridiem = m[3]?.toLowerCase().replace(/\./g, '');
  if (hour > 23 || minute > 59) return null;
  if (meridiem === 'pm' && hour < 12) hour += 12;
  else if (meridiem === 'am' && hour === 12) hour = 0;
  // No am/pm and no colon ("8", "around 9"): too ambiguous — the raw
  // text still lands in the event notes via the all-day fallback.
  else if (!meridiem && !m[2]) return null;
  // No am/pm but has a colon: 24h if 13+ ("20:00"); evening app, so
  // small hours with minutes ("8:30") read as PM.
  else if (!meridiem && hour >= 1 && hour <= 11) hour += 12;
  return [hour, minute];
}

const pad = (n: number) => String(n).padStart(2, '0');

function icsDate(d: Date): string {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
}

/** Escape ICS text values (RFC 5545): backslash, semicolon, comma, newline. */
function esc(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

function buildIcs({ planName, day, time, location, url }: CalendarEntry): string {
  const [y, mo, d] = day.split('-').map(Number);
  const parsed = time ? parseTime(time) : null;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Jorts//Invite//EN',
    'BEGIN:VEVENT',
    `UID:${day}-${planName.replace(/\W/g, '').slice(0, 24)}@jorts`,
    `SUMMARY:${esc(planName)}`,
  ];

  if (parsed) {
    const start = new Date(y, mo - 1, d, parsed[0], parsed[1]);
    const end = new Date(start.getTime() + DEFAULT_DURATION_HOURS * 3600_000);
    lines.push(`DTSTART:${icsDate(start)}`, `DTEND:${icsDate(end)}`);
  } else {
    const next = new Date(y, mo - 1, d + 1);
    lines.push(
      `DTSTART;VALUE=DATE:${y}${pad(mo)}${pad(d)}`,
      `DTEND;VALUE=DATE:${next.getFullYear()}${pad(next.getMonth() + 1)}${pad(next.getDate())}`,
    );
  }

  const description = notes(time, !!parsed, url);
  if (description) lines.push(`DESCRIPTION:${esc(description)}`);
  if (url) lines.push(`URL:${url}`);
  if (location) lines.push(`LOCATION:${esc(location)}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.join('\r\n');
}

/** Google Calendar's "new event" page, pre-filled. Works on any computer
 *  signed in to Google — unlike an .ics download, it visibly DOES
 *  something. Times are floating, like the .ics: Google reads them in the
 *  viewer's own timezone. */
function googleUrl({ planName, day, time, location, url }: CalendarEntry): string {
  const [y, mo, d] = day.split('-').map(Number);
  const parsed = time ? parseTime(time) : null;
  let dates: string;
  if (parsed) {
    const start = new Date(y, mo - 1, d, parsed[0], parsed[1]);
    const end = new Date(start.getTime() + DEFAULT_DURATION_HOURS * 3600_000);
    dates = `${icsDate(start)}/${icsDate(end)}`;
  } else {
    const next = new Date(y, mo - 1, d + 1);
    dates = `${y}${pad(mo)}${pad(d)}/${next.getFullYear()}${pad(next.getMonth() + 1)}${pad(next.getDate())}`;
  }
  const q = new URLSearchParams({ action: 'TEMPLATE', text: planName, dates });
  if (location) q.set('location', location);
  const details = notes(time, !!parsed, url);
  if (details) q.set('details', details);
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

export function AddToCalendar(props: AddToCalendarProps) {
  // On a computer, the .ics download lands silently in Downloads, which
  // reads as "nothing happened" (Joe, 2026-09-14). So the button opens a
  // choice, and the download says where it went.
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);

  const download = () => {
    const blob = new Blob([buildIcs({ ...props, url: pageUrl() })], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'jorts-invite.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Give the browser a beat to start the download before revoking.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    // iPhone opens the Calendar sheet itself; everywhere else, say where
    // the file went.
    if (!/iPhone|iPad|iPod/i.test(navigator.userAgent)) setSaved(true);
  };

  const option: React.CSSProperties = {
    display: 'block',
    width: '100%',
    textAlign: 'left',
    padding: '11px 14px',
    borderRadius: 10,
    fontSize: 15,
    fontWeight: 700,
    color: 'var(--ink, rgba(255,255,255,0.85))',
    background: 'rgba(127,127,127,0.12)',
    textDecoration: 'none',
  };

  return (
    <div className="mt-5">
    <button
      onClick={() => setOpen((v) => !v)}
      aria-expanded={open}
      className="flex items-center gap-2 text-[15px] font-bold active:opacity-70 transition-opacity"
      style={{ color: 'var(--ink, rgba(255,255,255,0.8))' }}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
        <line x1="12" y1="14" x2="12" y2="18" />
        <line x1="10" y1="16" x2="14" y2="16" />
      </svg>
      add to calendar
    </button>
    {open ? (
      <div style={{ marginTop: 10, display: 'grid', gap: 8, maxWidth: 320 }}>
        <button type="button" onClick={download} style={option}>
          Apple Calendar / Outlook
        </button>
        {/* Only rendered once opened by a tap, so window is there. */}
        <a href={googleUrl({ ...props, url: pageUrl() })} target="_blank" rel="noopener noreferrer" style={option}>
          Google Calendar
        </a>
        {saved ? (
          <p style={{ margin: '2px 2px 0', fontSize: 13, lineHeight: 1.45, color: 'var(--ink, rgba(255,255,255,0.7))', opacity: 0.8 }}>
            Saved <b>jorts-invite.ics</b> to your Downloads — open it to add the plan to your calendar.
          </p>
        ) : null}
      </div>
    ) : null}
    </div>
  );
}
