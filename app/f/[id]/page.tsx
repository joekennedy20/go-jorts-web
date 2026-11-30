import type { Metadata } from 'next';
import { DM_Serif_Display, Archivo } from 'next/font/google';

const APP_STORE_ID = '6759267210';
const APP_STORE_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;

const dmSerif = DM_Serif_Display({ subsets: ['latin'], weight: '400' });
const archivo = Archivo({ subsets: ['latin'], weight: ['500', '600', '700'] });

/**
 * The friend link — what "Invite" in the app texts to a contact who
 * isn't on Jorts (Joe, 2026-11-30: "add the ability to invite
 * somebody to jorts as a friend").
 *
 * Anyone who HAS Jorts never sees this: the AASA claims /f/*, so iOS
 * hands the link to the app, which adds the sender as a friend. This
 * page is for the person who doesn't have it yet, and it has one job:
 * get the app, then tap the same link again. The link is what carries
 * who invited them — there's nothing to type and no code to remember —
 * so saying "tap it again" plainly is the whole design.
 *
 * It names nobody. The text it arrived in came from the friend's own
 * number, which already says who's asking; and a page that looked up
 * a name from an id in the URL would be a way to turn ids into names.
 * No API call at all, so it can't be slow or down.
 */
export const metadata: Metadata = {
  title: 'Add me on Jorts',
  description:
    'Jorts is where friends see when each other is free and make plans.',
  openGraph: {
    title: 'Add me on Jorts',
    description:
      'Jorts is where friends see when each other is free and make plans.',
  },
  other: { 'apple-itunes-app': `app-id=${APP_STORE_ID}` },
};

export default function FriendLinkPage({ params }: { params: { id: string } }) {
  const real = /^[a-f0-9]{24}$/i.test(params.id);

  if (!real) {
    return (
      <main style={styles.page}>
        <div style={styles.column}>
          <div style={styles.card}>
            <p style={{ ...styles.eyebrow, ...archivo.style }}>BROKEN LINK</p>
            <h1 style={{ ...styles.title, ...dmSerif.style }}>
              This link is missing a piece
            </h1>
            <p style={{ ...styles.body, ...archivo.style }}>
              It may have been cut off when it was copied. Ask your friend to
              send it again.
            </p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main style={styles.page}>
      <div style={styles.column}>
        <div style={styles.card}>
          <p style={{ ...styles.eyebrow, ...archivo.style }}>A FRIEND ON JORTS</p>
          <h1 style={{ ...styles.title, ...dmSerif.style }}>
            Your friend wants to
            <br />
            <span style={styles.name}>make plans with you</span>
          </h1>
          <p style={{ ...styles.body, ...archivo.style }}>
            Jorts shows friends when each other is free, so making a plan
            takes one tap instead of a group text.
          </p>

          <ol style={{ ...styles.steps, ...archivo.style }}>
            <li style={styles.step}>
              <span style={styles.num}>1</span>
              <span>Get Jorts and sign in.</span>
            </li>
            <li style={styles.step}>
              <span style={styles.num}>2</span>
              <span>
                Come back to your friend&apos;s text and tap this link again.
                It opens in Jorts and adds them.
              </span>
            </li>
          </ol>

          <a href={APP_STORE_URL} style={{ ...styles.cta, ...archivo.style }}>
            Get Jorts
          </a>
          <p style={{ ...styles.footnote, ...archivo.style }}>
            Already have Jorts? Tap the link in your messages, not here, and
            it opens in the app.
          </p>
        </div>
      </div>
    </main>
  );
}

// The same night palette as the group page, so every Jorts link looks
// like it came from the same place.
const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100dvh',
    padding: '28px 18px 48px',
    background: '#0B141D',
    display: 'flex',
    alignItems: 'center',
  },
  column: { width: '100%', maxWidth: 440, margin: '0 auto' },
  card: {
    width: '100%',
    background: '#16222C',
    borderRadius: 20,
    padding: '32px 24px 26px',
    border: '1px solid rgba(246,241,232,0.10)',
    boxSizing: 'border-box',
  },
  eyebrow: {
    margin: 0,
    fontSize: 11.5,
    letterSpacing: '0.16em',
    fontWeight: 700,
    color: '#C9A24B',
  },
  title: {
    margin: '14px 0 0',
    fontSize: 30,
    lineHeight: 1.18,
    color: '#F6F1E8',
    fontWeight: 400,
  },
  name: { color: '#F4B941' },
  body: {
    margin: '14px 0 0',
    fontSize: 15.5,
    lineHeight: 1.5,
    color: 'rgba(246,241,232,0.72)',
    fontWeight: 500,
  },
  steps: { listStyle: 'none', margin: '22px 0 0', padding: 0 },
  step: {
    display: 'flex',
    gap: 12,
    alignItems: 'flex-start',
    marginTop: 12,
    fontSize: 15,
    lineHeight: 1.45,
    color: '#F6F1E8',
    fontWeight: 500,
  },
  num: {
    flex: 'none',
    width: 24,
    height: 24,
    borderRadius: 12,
    background: 'rgba(244,185,65,0.16)',
    color: '#F4B941',
    fontSize: 13,
    fontWeight: 700,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cta: {
    display: 'block',
    marginTop: 24,
    padding: '15px 20px',
    borderRadius: 12,
    background: '#F4B941',
    color: '#0B141D',
    fontSize: 16,
    fontWeight: 700,
    textAlign: 'center',
    textDecoration: 'none',
  },
  footnote: {
    margin: '14px 0 0',
    fontSize: 12.5,
    lineHeight: 1.5,
    color: 'rgba(246,241,232,0.5)',
    fontWeight: 500,
    textAlign: 'center',
  },
};
