/**
 * The card a Jorts invite becomes when it lands in a group text.
 *
 * TALL, like the cards the app makes. The preview used to be
 * 1200x630 because that is what an OG image conventionally is, and
 * everything after that was a consequence of the mismatch: a 9:16
 * card designed in the app had to be letterboxed into a landscape
 * frame, put in a panel with the plan's words beside it, or blown
 * up and blurred to fill the space around itself. All three are
 * ways of apologising for the shape (Joe, 2026-10-26: "can we make
 * all be 9:16?").
 *
 * So the frame is the card's shape and nothing has to be fitted
 * into anything. A designed card is served as itself, pixel for
 * pixel — the app captures at exactly 1080x1920. A plan with no
 * design gets this: the Jorts logo on stitched paper, with the plan
 * at the foot of it (Joe, 2026-11-28, "B" of three mockups, without
 * the word under the logo). It replaced a navy date block across the
 * top half. The app's composer draws the same card as its preview
 * (src/components/invite/DefaultInviteCard.tsx) — keep the two in
 * step.
 *
 * Nothing here says who is in or out. A preview is a frozen PNG and
 * attendance changes all evening, so a card saying "8 going" is a
 * card that will be wrong by nine o'clock. The page one tap away is
 * live and can say it truthfully.
 *
 * Kept apart from opengraph-image.tsx so it can be rendered from a
 * script with fixture data — a card you have only seen in your own
 * head is not a card you have checked.
 */
import type { PlanSummary } from './invite-data';
import { formatDay } from './invite-data';
import { CARD } from '@/app/og-fonts';

export const SIZE = { width: 1080, height: 1920 };

/** The app's own colours, so this matches the composer's preview. */
const PAPER = '#F8F5EF';
const DENIM = '#2F5878';
const GOLD = '#F4B941';
/** The logo's drawn size; the file is 1000x923. */
const LOGO_W = 880;
const LOGO_H = Math.round((LOGO_W * 923) / 1000);

export function inviteCard(plan: PlanSummary | null, lockup: string | null) {
  const name = plan?.name?.trim() || 'You’re invited';
  // Still picking: the day it's parked on isn't the night, so the
  // card names the choices instead of a date.
  const picking = plan?.options?.status === 'open' ? plan.options : null;
  const when = picking
    ? `Pick a night: ${picking.times.map((t) => t.label.split(' ')[0]).join(' · ')}`
    : [plan?.day ? shortDay(plan.day) : '', plan?.time?.trim() || '']
        .filter(Boolean)
        .join(' · ');

  // Plans are very often named after the place — "Kemper's" at
  // Kemper's — and printing it twice reads as a bug in the card
  // rather than a fact about the night.
  const place = picking
    ? (picking.places.length
        ? picking.places.map((p) => p.name)
        : picking.times.map((t) => t.place?.name).filter(Boolean)
      ).join(' or ')
    : plan?.location?.trim();
  const showPlace =
    place && place.toLowerCase() !== name.toLowerCase() ? place : null;

  const host = plan?.host?.name?.trim().split(/\s+/)[0];
  const footer = host
    ? `${host.toUpperCase()}’S PLAN · TAP TO SAY YOU’RE IN`
    : 'TAP TO SAY YOU’RE IN';

  return (
    <div style={shell}>
      {/* The stitching: the pocket seams on the logo, run round the
          card. An SVG because Satori draws a dashed CSS border solid. */}
      <svg
        width={SIZE.width}
        height={SIZE.height}
        viewBox={`0 0 ${SIZE.width} ${SIZE.height}`}
        style={{ position: 'absolute', top: 0, left: 0 }}
      >
        <rect
          x={43}
          y={43}
          width={SIZE.width - 86}
          height={SIZE.height - 86}
          rx={40}
          fill="none"
          stroke={GOLD}
          strokeWidth={10}
          strokeDasharray="44 26"
          strokeLinecap="round"
        />
      </svg>

      {lockup ? (
        <img
          src={lockup}
          width={LOGO_W}
          height={LOGO_H}
          style={{ width: LOGO_W, height: LOGO_H, marginTop: 280 }}
        />
      ) : (
        <div style={{ display: 'flex', height: LOGO_H, marginTop: 280 }} />
      )}

      <div style={foot}>
        <div
          style={{
            ...title,
            // User-typed, so it has to survive "dinner" and "Auburn
            // homecoming tailgate thing" in the same box.
            fontSize: name.length > 30 ? 66 : name.length > 18 ? 80 : 96,
          }}
        >
          {name}
        </div>
        {when ? <div style={line}>{when}</div> : null}
        {showPlace ? <div style={line}>{showPlace}</div> : null}
        <div style={small}>{footer}</div>
      </div>
    </div>
  );
}

/** "Fri, Dec 5" — the long form doesn't fit one line at this size. */
function shortDay(day: string): string {
  const long = formatDay(day);
  const [weekday, rest] = long.split(', ');
  if (!rest) {
    return long;
  }
  const [month, num] = rest.split(' ');
  return `${weekday.slice(0, 3)}, ${month.slice(0, 3)} ${num ?? ''}`.trim();
}

// Satori needs explicit display:flex on anything with children, and no
// shorthand it can't resolve — these are plain objects for that reason.
const shell: React.CSSProperties = {
  width: '100%',
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  backgroundColor: PAPER,
  position: 'relative',
};

const foot: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  position: 'absolute',
  left: 110,
  right: 110,
  bottom: 140,
};

const title: React.CSSProperties = {
  display: 'flex',
  textAlign: 'center',
  justifyContent: 'center',
  fontFamily: CARD,
  fontWeight: 600,
  color: DENIM,
  lineHeight: 1.15,
  letterSpacing: -1,
};

const line: React.CSSProperties = {
  display: 'flex',
  textAlign: 'center',
  fontFamily: CARD,
  fontWeight: 400,
  fontSize: 50,
  color: DENIM,
  marginTop: 22,
};

const small: React.CSSProperties = {
  display: 'flex',
  fontFamily: CARD,
  fontWeight: 400,
  fontSize: 32,
  letterSpacing: 2,
  color: 'rgba(47,88,120,0.7)',
  marginTop: 44,
};
