/**
 * The calendar file behind "Add to calendar" on /c/[token].
 *
 * A pick on that page books a plan, and the person who picked usually
 * has no Jorts account, so their own calendar is where it has to land.
 * A text/calendar response is the one thing iPhone, Mac, Outlook and
 * Google all take: Safari answers it with its own "Add to Calendar"
 * sheet.
 *
 * Everything it needs is in the query — the day, the minute it starts,
 * how long, the timezone, who with — so nothing is looked up and the
 * link works for anybody the page handed it to. It can say nothing the
 * page didn't already show them.
 */

const DAY = /^\d{4}-\d{2}-\d{2}$/;

const two = (n: number) => `${n}`.padStart(2, '0');

/** How far `tz` is from UTC at a given instant, in minutes. */
function offsetMinutes(at: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(at);
  const n = (type: string) => Number(parts.find(p => p.type === type)?.value);
  const there = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second'));
  return Math.round((there - at.getTime()) / 60_000);
}

/** The instant a wall-clock time in `tz` is. */
function instant(day: string, minute: number, tz: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  const wall = Date.UTC(y, m - 1, d, 0, minute);
  // Twice, so the hour either side of a clock change still lands.
  let at = new Date(wall - offsetMinutes(new Date(wall), tz) * 60_000);
  at = new Date(wall - offsetMinutes(at, tz) * 60_000);
  return at;
}

const utcStamp = (d: Date) =>
  `${d.getUTCFullYear()}${two(d.getUTCMonth() + 1)}${two(d.getUTCDate())}` +
  `T${two(d.getUTCHours())}${two(d.getUTCMinutes())}00Z`;

/** No timezone known: a time that means "this hour, wherever you are". */
function floating(day: string, minute: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const at = new Date(Date.UTC(y, m - 1, d, 0, minute));
  return utcStamp(at).slice(0, -1);
}

const text = (s: string) =>
  s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');

export async function GET(
  request: Request,
  { params }: { params: { token: string } },
) {
  const q = new URL(request.url).searchParams;
  const day = q.get('day') || '';
  const start = Number(q.get('start'));
  const length = Number(q.get('dur') || 120);
  const who = (q.get('with') || 'a friend').slice(0, 40);
  const ask = (q.get('id') || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 40);
  const plan = (q.get('plan') || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  let tz = q.get('tz') || '';

  if (
    !DAY.test(day) ||
    !Number.isInteger(start) || start < 0 || start > 1439 ||
    !Number.isInteger(length) || length < 15 || length > 24 * 60
  ) {
    return new Response('Not a time', { status: 400 });
  }
  try {
    if (tz) new Intl.DateTimeFormat('en-US', { timeZone: tz });
  } catch {
    tz = '';
  }

  const from = tz ? utcStamp(instant(day, start, tz)) : floating(day, start);
  const to = tz
    ? utcStamp(new Date(instant(day, start, tz).getTime() + length * 60_000))
    : floating(day, start + length);
  const origin = new URL(request.url).origin;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Jorts//Calendar link//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${ask || `${params.token}-${day}-${start}`}@jorts`,
    `DTSTAMP:${utcStamp(new Date())}`,
    `DTSTART:${from}`,
    `DTEND:${to}`,
    `SUMMARY:${text(`With ${who}`)}`,
    ...(plan ? [`URL:${origin}/invite/${plan}`, `DESCRIPTION:${text(`The plan: ${origin}/invite/${plan}`)}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return new Response(lines.join('\r\n') + '\r\n', {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="jorts-plan.ics"',
      'Cache-Control': 'no-store',
    },
  });
}
