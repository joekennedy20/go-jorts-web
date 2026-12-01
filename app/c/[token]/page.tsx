import type { Metadata } from 'next';

import { getCalendar, isoDay } from './calendar-data';
import { PickATime } from './pick-a-time';

/**
 * The calendar page — what "Send my calendar" texts out (Joe,
 * 2026-12-01: "similar to calendly which is something they already
 * use and there isnt much social risk").
 *
 * This path is deliberately NOT in the apple-app-site-association
 * file. The person opening it was texted a link by a friend and may
 * or may not have Jorts; either way the page works on its own, in
 * the browser, with no sign-in — which is the whole point.
 *
 * The server only reads enough to title the link preview. The page
 * itself is drawn in the browser, because "today" and "what's already
 * past" are the reader's own clock, which the server doesn't have.
 */
export async function generateMetadata({
  params,
}: {
  params: { token: string };
}): Promise<Metadata> {
  // Eastern is only a guess at the reader's day, and only for the
  // preview's wording.
  const today = isoDay(
    new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' })),
  );
  const page = await getCalendar(params.token, today);
  const title = !page
    ? 'Pick a time — Jorts'
    : page.kind === 'trip' && page.city
      ? `${page.name}'s in ${page.city}. Pick a time`
      : `Pick a time with ${page.name}`;
  const description = 'See when they are free and ask for a time. No app needed.';
  return {
    title,
    description,
    openGraph: { title, description },
    robots: { index: false, follow: false },
  };
}

export default function CalendarLinkPage({ params }: { params: { token: string } }) {
  return <PickATime token={params.token} />;
}
