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
  /** Which placement this is, for the funnel breakdown. */
  source?: string;
  /** Plan day (YYYY-MM-DD) and free-text time — decide "is it today". */
  day?: string;
  time?: string | null;
  /** How many have set off or arrived. */
  moving?: { here: number; on_the_way: number } | null;
}

interface Pitch {
  headline: string;
  /** The line on the bar under it. */
  line: string;
}

/** "1 person is here" / "3 people are on the way" */
function movingPart(n: number, what: string): string | null {
  if (!n || n < 1) return null;
  return n === 1 ? `1 person is ${what}` : `${n} people are ${what}`;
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
    movingPart(moving?.here ?? 0, 'here'),
    movingPart(moving?.on_the_way ?? 0, 'on the way'),
  ].filter(Boolean);
  if (parts.length > 0) {
    return {
      headline: parts.join(' · '),
      line: 'Get Jorts to see who they are',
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
    line: 'Get Jorts to see who else is in',
  };
}

/** Fire-and-forget: never block the navigation on our own telemetry.
 *  keepalive so the request survives the page being replaced by the
 *  App Store. */
function recordAppTap(token: string, source: string) {
  try {
    fetch(`${API_URL}/v1/invites/${token}/app-taps`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* no-op */
  }
}

/**
 * The bottom bar's line. Curiosity, not a feature list (Joe, Dec 14):
 * the guest can see a few faces and a count on this page — who else is
 * coming is the thing they'd open an app to find out.
 */
export function FooterGetJorts({
  token,
  line = 'Get Jorts to see who else is in',
  source = 'footer',
  className = 'ml-auto text-right text-[13px]',
}: {
  token: string;
  line?: string;
  source?: string;
  /** Layout + size; the bottom bar's by default. */
  className?: string;
}) {
  return (
    <a
      href={APP_STORE_URL}
      onClick={() => recordAppTap(token, source)}
      className={`${className} font-bold underline-offset-2 active:opacity-70`}
      style={{ color: 'var(--accent, #E8A020)' }}
    >
      {line} &rarr;
    </a>
  );
}

export function GetTheApp({
  token,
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

  // Before the clock is read we don't know which of the two to show.
  if (!now) return null;

  // Any other day there is no news to lead with. This sits where
  // "Text the group you're in" used to (Joe, Dec 16): the guest has
  // just said yes, and what the app adds is who else did and a way to
  // talk to them. The card's bottom bar steps aside so the page still
  // asks once.
  if (!pitch) {
    return (
      <>
        <style>{'.jorts-footer{display:none}'}</style>
        <a
          href={APP_STORE_URL}
          onClick={() => recordAppTap(token, `${source}_join_line`)}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border-[1.5px] px-3 py-2.5 text-center text-[14px] font-bold leading-snug active:opacity-80 transition-opacity"
          style={{ borderColor: 'var(--accent, #E8A020)', color: 'var(--accent, #E8A020)' }}
        >
          <span
            aria-hidden
            className="h-7 w-7 flex-none"
            style={{
              backgroundColor: 'var(--accent, #E8A020)',
              WebkitMask: 'url(/jorts-logo.png) center / contain no-repeat',
              mask: 'url(/jorts-logo.png) center / contain no-repeat',
            }}
          />
          <span>Join Jorts to see who&apos;s going and message the group &rarr;</span>
        </a>
      </>
    );
  }

  // Day of the plan: the news, and the bar moved up to sit right under
  // it (Joe, Dec 14) — no button. The card's own bottom bar steps aside
  // so the page still asks once.
  return (
    <div
      className="mt-5 w-full border-t pt-4"
      style={{ borderColor: 'var(--hair, rgba(255,255,255,0.12))' }}
    >
      <style>{'.jorts-footer{display:none}'}</style>
      <p className="text-center text-[15px] font-bold" style={{ color: 'var(--ink, #fff)' }}>
        {pitch.headline}
      </p>
      <div className="mt-2 flex items-center justify-center gap-2">
        {/* The logo as a mask, so it takes the card's ink on every skin. */}
        <span
          aria-hidden
          className="h-8 w-8 flex-none"
          style={{
            backgroundColor: 'var(--ink, #fff)',
            WebkitMask: 'url(/jorts-logo.png) center / contain no-repeat',
            mask: 'url(/jorts-logo.png) center / contain no-repeat',
          }}
        />
        <FooterGetJorts token={token} line={pitch.line} source={tapSource} className="text-[15px]" />
      </div>
    </div>
  );
}
