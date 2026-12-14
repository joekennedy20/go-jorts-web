'use client';

/**
 * GetTheApp — the call to action that follows a yes.
 *
 * The moment a guest RSVPs is the highest-intent second in the whole
 * product: they have just committed to a real plan with real friends,
 * on a page we control, without the app. Until now we answered it with
 * a checkmark and an 11px "Get the app →" in the page footer.
 *
 * So this leads with what they're missing by name — the chat and the
 * people already in it — rather than asking them to download something.
 * Shown only after "in" or "maybe"; someone who just said they can't
 * come is not a candidate for anything.
 *
 * The tap is recorded (fire-and-forget) because it is the only part of
 * the install journey we can see. An actual install still isn't
 * attributable without deferred deep linking.
 *
 * On the day of the plan the pitch changes (Joe, Dec 14: guests say the
 * invite is cool and then don't download). "Get the app" two weeks out
 * is an ask with nothing behind it; "Sam is on the way — see the live
 * map" two hours out is the one moment the app does something this
 * page can't. Same button, same place, said when it is true.
 */

import { useEffect, useState } from 'react';

import { API_URL } from '@/app/api-url';
import { parseTime } from './add-to-calendar';
const APP_STORE_URL = 'https://apps.apple.com/app/id6759267210';

interface GetTheAppProps {
  /** Invite token — scopes the recorded tap to this plan. */
  token: string;
  /** First names of people already confirmed, host included. */
  guests?: string[];
  /** Which placement this is, for the funnel breakdown. */
  source?: string;
  /** Plan day (YYYY-MM-DD) and free-text time — decide "is it today". */
  day?: string;
  time?: string | null;
  /** First names who have set off or arrived. */
  moving?: { here: string[]; on_the_way: string[] } | null;
}

interface Pitch {
  headline: string;
  sub: string;
  button: string;
}

/** "Sam is here" / "Sam and Kate are on the way" / "4 are here" */
function movingPart(names: string[], what: string): string | null {
  const n = names.map((x) => x.trim()).filter(Boolean);
  if (n.length === 0) return null;
  if (n.length === 1) return `${n[0]} is ${what}`;
  if (n.length === 2) return `${n[0]} and ${n[1]} are ${what}`;
  return `${n.length} are ${what}`;
}

/**
 * What to say on the day of the plan; null on any other day. `now` is
 * the guest's own clock — the plan's day and time are floating local,
 * the same way the invite reads.
 */
export function dayOfPitch(
  now: Date,
  day: string | undefined,
  time: string | null | undefined,
  moving: GetTheAppProps['moving'],
): Pitch | null {
  if (!day) return null;
  const [y, mo, d] = day.split('-').map(Number);
  if (!y || !mo || !d) return null;
  if (now.getFullYear() !== y || now.getMonth() + 1 !== mo || now.getDate() !== d) return null;

  const parts = [
    movingPart(moving?.here ?? [], 'here'),
    movingPart(moving?.on_the_way ?? [], 'on the way'),
  ].filter(Boolean);
  if (parts.length > 0) {
    return {
      headline: parts.join(' · '),
      sub: 'Get Jorts to see everyone on the live map — and tell them when you set off.',
      button: 'See the live map — get Jorts',
    };
  }

  let headline = "It's today";
  const parsed = time ? parseTime(time) : null;
  if (parsed) {
    const start = new Date(y, mo - 1, d, parsed[0], parsed[1]);
    const mins = Math.round((start.getTime() - now.getTime()) / 60_000);
    if (mins <= 0) headline = "It's happening now";
    else if (mins < 60) headline = `Starts in ${mins} ${mins === 1 ? 'minute' : 'minutes'}`;
    else if (mins <= 360) {
      const hours = Math.round(mins / 60);
      headline = `Starts in about ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
    }
  }
  return {
    headline,
    sub: 'Get Jorts to see when people set off and where they are on the live map.',
    button: 'Get Jorts — free',
  };
}

/** "Sofia's in the chat" / "Sofia and Kate are…" / "Sofia, Kate and 3 others are…" */
function chatLine(guests: string[]): string {
  const names = guests.map((n) => n.trim()).filter(Boolean);
  if (names.length === 0) return 'The chat is in the app';
  if (names.length === 1) return `${names[0]} is in the chat`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are in the chat`;
  const rest = names.length - 2;
  return `${names[0]}, ${names[1]} and ${rest} ${
    rest === 1 ? 'other' : 'others'
  } are in the chat`;
}

export function GetTheApp({
  token,
  guests = [],
  source = 'rsvp_confirmed',
  day,
  time,
  moving,
}: GetTheAppProps) {
  // The clock is read after mount: the server renders in UTC and has no
  // idea what day it is where the guest is standing.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  const pitch = now ? dayOfPitch(now, day, time, moving) : null;
  const tapSource = pitch ? `${source}_day_of` : source;

  const recordTap = () => {
    // Never block the navigation on our own telemetry. keepalive so
    // the request survives the page being replaced by the App Store.
    try {
      fetch(`${API_URL}/v1/invites/${token}/app-taps`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: tapSource }),
        keepalive: true,
      }).catch(() => {});
    } catch {
      /* no-op */
    }
  };

  return (
    <div
      className="mt-5 w-full border-t pt-4"
      style={{ borderColor: 'var(--hair, rgba(255,255,255,0.12))' }}
    >
      <p
        className="text-center text-[15px] font-bold"
        style={{ color: 'var(--ink, #fff)' }}
      >
        {pitch ? pitch.headline : chatLine(guests)}
      </p>
      <p
        className="mt-1 text-center text-[13px] leading-snug"
        style={{ color: 'var(--sub, rgba(255,255,255,0.55))' }}
      >
        {pitch
          ? pitch.sub
          : 'Jorts is the app for making plans with friends — see who\u2019s free, pick a time, and keep up with the group chat.'}
      </p>
      <a
        href={APP_STORE_URL}
        onClick={recordTap}
        className="mt-3 flex h-12 w-full items-center justify-center rounded-xl text-[15px] font-bold transition-opacity active:opacity-80"
        style={{
          backgroundColor: 'var(--accent, #E8A020)',
          color: 'var(--on-accent, #fff)',
        }}
      >
        {pitch ? pitch.button : 'Get Jorts — free'}
      </a>
    </div>
  );
}
