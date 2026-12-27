'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  API_URL,
  CalendarPage,
  Slot,
  calendarLinks,
  clock,
  dateWords,
  getCalendar,
  isoDay,
  rangeWords,
  slotWords,
  stateWords,
} from './calendar-data';

const APP_STORE_URL = 'https://apps.apple.com/app/id6759267210';
const REFRESH_MS = 30_000;

/** The browser's timezone, when it will say. */
function zone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

function clockNow() {
  const d = new Date();
  return { today: isoDay(d), minute: d.getHours() * 60 + d.getMinutes() };
}

/** Storage can be off (private window); the page works without it. */
function recall(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function remember(key: string, value: string | null) {
  try {
    if (value == null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // nothing to do
  }
}

export function PickATime({ token }: { token: string }) {
  const askKey = `jorts-cal-ask-${token}`;
  const [page, setPage] = useState<CalendarPage | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [today, setToday] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [sending, setSending] = useState(false);
  // An iPhone or iPad: the only place the app can be. Known after
  // the page is up, so the server and the browser draw the same thing.
  const [onIphone, setOnIphone] = useState(false);
  useEffect(() => {
    const ua = window.navigator.userAgent || '';
    setOnIphone(
      /iPhone|iPad|iPod/.test(ua) ||
        (/Macintosh/.test(ua) && window.navigator.maxTouchPoints > 1),
    );
  }, []);
  const [error, setError] = useState<string | null>(null);
  const askId = useRef<string | null>(null);

  const load = useCallback(async () => {
    const now = clockNow();
    setToday(now.today);
    const got = await getCalendar(token, now.today, now.minute, askId.current);
    setPage(got);
    setLoaded(true);
  }, [token]);

  useEffect(() => {
    askId.current = recall(askKey);
    setName(recall('jorts-cal-name') || '');
    load();
    // Counted once per browser, from here rather than from the page
    // fetch, so a link preview isn't somebody looking.
    const openKey = `jorts-cal-open-${token}`;
    if (!recall(openKey)) {
      remember(openKey, '1');
      fetch(`${API_URL}/v1/calendar-link/${encodeURIComponent(token)}/open`, {
        method: 'POST',
      }).catch(() => {});
    }
    const timer = window.setInterval(load, REFRESH_MS);
    const onShow = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onShow);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onShow);
    };
  }, [askKey, load, token]);

  const ask = async () => {
    if (!picked || sending) return;
    const who = name.trim();
    if (!who) {
      setError('Add your name so they know who it is.');
      return;
    }
    setError(null);
    setSending(true);
    try {
      const now = clockNow();
      const res = await fetch(
        `${API_URL}/v1/calendar-link/${encodeURIComponent(token)}/ask`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            slot: picked,
            name: who,
            today: now.today,
            minute: now.minute,
            tz: zone(),
            // The ask this browser already made on this link, if any.
            ...(askId.current ? { mine: askId.current } : {}),
          }),
        },
      );
      if (res.status === 409 || res.status === 410) {
        setError('That time just went. Pick another.');
        setPicked(null);
        await load();
        return;
      }
      if (!res.ok) throw new Error('failed');
      const got = await res.json();
      askId.current = got.id;
      remember(askKey, got.id);
      remember('jorts-cal-name', who);
      setPicked(null);
      await load();
      // The answer is at the top of the page; the row tapped may be a
      // screen below it.
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setError("Couldn't book that. Try again.");
    } finally {
      setSending(false);
    }
  };

  const pickAgain = () => {
    askId.current = null;
    remember(askKey, null);
    load();
  };

  if (!loaded) {
    return (
      <main style={styles.page}>
        <div style={styles.column} />
      </main>
    );
  }

  if (!page) {
    return (
      <Shell eyebrow="BROKEN LINK" title="This calendar isn't here">
        <p style={styles.body}>
          The link may have been cut off when it was copied, or your friend
          took it down. Ask them to send it again.
        </p>
      </Shell>
    );
  }

  const trip = page.kind === 'trip' && !!page.city;
  const eyebrow = trip ? `${rangeWords(page.start_day, page.end_day).toUpperCase()}` : 'PICK A TIME';
  const title = trip ? `${page.name}'s in ${page.city}` : `${page.name}'s calendar`;

  if (page.over) {
    return (
      <Shell eyebrow="ALL DONE" title="These days have passed">
        <p style={styles.body}>
          Ask {page.name} to send a fresh calendar.
        </p>
      </Shell>
    );
  }

  // One plan for several people: a different page (below).
  if ((page.need ?? 0) >= 2) {
    return (
      <Together
        token={token}
        page={page}
        today={today}
        onIphone={onIphone}
        firstName={name}
        mineId={askId.current}
        onAnswered={async id => {
          askId.current = id;
          remember(askKey, id);
          await load();
        }}
      />
    );
  }

  const mine = page.mine;
  const waiting = mine && (mine.status === 'pending' || mine.status === 'confirming');
  const confirmed = mine && mine.status === 'confirmed';
  const declined = mine && (mine.status === 'declined' || mine.status === 'cancelled');
  const cal = confirmed && mine ? calendarLinks(token, mine, page.name) : null;
  const open = page.slots.filter(s => s.state === 'open').length;
  const pickedSlot = page.slots.find(s => s.slot === picked) || null;

  // The name field opens right under the row that was tapped: at the
  // foot of a two-week list it would be a screen away.
  const askBox = pickedSlot ? (
    <div style={styles.askBox}>
      <label htmlFor="who" style={styles.label}>
        Your name
      </label>
      <input
        id="who"
        value={name}
        onChange={e => {
          setName(e.target.value);
          setError(null);
        }}
        maxLength={40}
        autoComplete="given-name"
        placeholder="Sam"
        style={styles.input}
      />
      {error ? <p style={styles.error}>{error}</p> : null}
      <button type="button" onClick={ask} disabled={sending} style={styles.cta}>
        {sending
          ? 'Booking…'
          : `Book ${slotWords(pickedSlot.day, pickedSlot.block, today)}`}
      </button>
    </div>
  ) : null;

  return (
    <Shell eyebrow={eyebrow} title={title} picture={page.picture}>
      {confirmed && mine ? (
        <div style={{ ...styles.notice, ...styles.noticeYes }}>
          <p style={styles.noticeTitle}>
            You&apos;re on for {slotWords(mine.day, mine.block, today)}
          </p>
          <p style={styles.noticeBody}>
            {dateWords(mine.day)}
            {mine.start_minute != null ? ` at ${clock(mine.start_minute)}` : ''} with{' '}
            {page.name}. It&apos;s on their calendar.
          </p>
          {cal ? (
            <>
              <a href={cal.file} style={styles.cta}>
                Add to my calendar
              </a>
              <a href={cal.google} target="_blank" rel="noreferrer" style={styles.second}>
                Add to Google Calendar
              </a>
            </>
          ) : null}
          {/* Somebody who picked and HAS Jorts ended the night on no
              plan, friends with nobody (prod, 2026-12-26): "See the
              plan" is a link to this same site, and Safari keeps
              those in Safari, so the app never opened. The app's own
              address does open it, straight to "Join?". Shown on an
              iPhone only; without the app it does nothing, so it
              says who it is for. */}
          {mine.invite_token && onIphone ? (
            <a href={`jorts://plan-invite/${mine.invite_token}`} style={styles.second}>
              Have Jorts? Open this plan in the app
            </a>
          ) : null}
          {mine.invite_token ? (
            <a href={`/invite/${mine.invite_token}`} style={cal ? styles.second : styles.cta}>
              See the plan
            </a>
          ) : null}
        </div>
      ) : waiting && mine ? (
        <div style={styles.notice}>
          <p style={styles.noticeTitle}>
            Asked for {slotWords(mine.day, mine.block, today)}
          </p>
          <p style={styles.noticeBody}>
            {page.name} has been told. It isn&apos;t set until they confirm, and
            this page will say so when they do.
          </p>
        </div>
      ) : declined && mine ? (
        <div style={styles.notice}>
          <p style={styles.noticeTitle}>
            {page.name} can&apos;t do {slotWords(mine.day, mine.block, today)}
          </p>
          <button type="button" onClick={pickAgain} style={styles.linkButton}>
            Pick another time
          </button>
        </div>
      ) : (
        <p style={styles.body}>
          {open === 0
            ? `Nothing is open right now. Text ${page.name} and they can free something up.`
            : trip
              ? 'Claim a spot. It books right away, and you both get the plan.'
              : 'Tap a time that works for you. It books right away, and you both get the plan.'}
        </p>
      )}

      <ul style={styles.list}>
        {page.slots.map(s => (
          <Row
            key={s.slot}
            slot={s}
            today={today}
            trip={trip}
            selected={picked === s.slot}
            mine={mine?.slot === s.slot && !declined}
            booked={!!confirmed}
            locked={!!waiting || !!confirmed}
            onPick={() => {
              setError(null);
              setPicked(picked === s.slot ? null : s.slot);
            }}
          >
            {picked === s.slot ? askBox : null}
          </Row>
        ))}
      </ul>

      {!pickedSlot && error ? <p style={styles.error}>{error}</p> : null}

    </Shell>
  );
}

/**
 * A calendar that went to several people for one plan (Joe,
 * 2026-12-27: "there's 5 options and both … click on one, that
 * creates a plan when they both choose the same one").
 *
 * Nobody books it alone. You tap every time you can and send them;
 * each row says who else can. When everyone has answered and one time
 * is in all the answers, it is booked and this page says so.
 */
function Together({
  token,
  page,
  today,
  onIphone,
  firstName,
  mineId,
  onAnswered,
}: {
  token: string;
  page: CalendarPage;
  today: string;
  onIphone: boolean;
  firstName: string;
  mineId: string | null;
  onAnswered: (id: string) => Promise<void>;
}) {
  const me = (page.answers || []).find(a => a.me) || null;
  const said = me ? me.slots.join(',') : '';
  const [sel, setSel] = useState<string[]>([]);
  const [name, setName] = useState(firstName);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    // Open on what this browser said last time.
    if (said) setSel(said.split(','));
  }, [said]);
  useEffect(() => {
    if (firstName) setName(firstName);
  }, [firstName]);

  const what = page.title || `a time with ${page.name}`;
  const booked = page.booked || null;
  const open = page.slots.filter(s => s.state === 'open');

  const send = async () => {
    if (!sel.length || sending) return;
    const who = name.trim();
    if (!who) {
      setError('Add your name so they know who it is.');
      return;
    }
    setError(null);
    setSending(true);
    try {
      const now = clockNow();
      const res = await fetch(
        `${API_URL}/v1/calendar-link/${encodeURIComponent(token)}/answer`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            slots: sel,
            name: who,
            today: now.today,
            minute: now.minute,
            tz: zone(),
            ...(mineId ? { mine: mineId } : {}),
          }),
        },
      );
      if (res.status === 409 || res.status === 410) {
        setError('Those times just went. Pick again.');
        setSel([]);
        return;
      }
      if (!res.ok) throw new Error('failed');
      const got = await res.json();
      remember('jorts-cal-name', who);
      setSent(true);
      await onAnswered(got.id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setError("Couldn't send that. Try again.");
    } finally {
      setSending(false);
    }
  };

  if (booked) {
    const cal = calendarLinks(
      token,
      {
        id: 'plan',
        slot: booked.slot,
        day: booked.day,
        block: booked.block,
        status: 'confirmed',
        invite_token: booked.invite_token,
        start_minute: booked.start_minute,
        duration_minutes: booked.duration_minutes,
        tz: booked.tz,
      },
      page.name,
    );
    const going = (page.answers || []).filter(a => a.slots.includes(booked.slot));
    const iAmOn = !!me && me.slots.includes(booked.slot);
    return (
      <Shell eyebrow="IT'S BOOKED" title={page.title || `With ${page.name}`} picture={page.picture}>
        <div style={{ ...styles.notice, ...styles.noticeYes }}>
          <p style={styles.noticeTitle}>
            {iAmOn ? "You're on for " : ''}
            {iAmOn
              ? slotWords(booked.day, booked.block, today)
              : capitalise(slotWords(booked.day, booked.block, today))}
          </p>
          <p style={styles.noticeBody}>
            {dateWords(booked.day)}
            {booked.start_minute != null ? ` at ${clock(booked.start_minute)}` : ''} with{' '}
            {[page.name, ...going.filter(a => !a.me).map(a => a.name)].join(', ')}.
          </p>
          {cal ? (
            <>
              <a href={cal.file} style={styles.cta}>
                Add to my calendar
              </a>
              <a href={cal.google} target="_blank" rel="noreferrer" style={styles.second}>
                Add to Google Calendar
              </a>
            </>
          ) : null}
          {booked.invite_token && onIphone ? (
            <a href={`jorts://plan-invite/${booked.invite_token}`} style={styles.second}>
              Have Jorts? Open this plan in the app
            </a>
          ) : null}
          {booked.invite_token ? (
            <a href={`/invite/${booked.invite_token}`} style={cal ? styles.second : styles.cta}>
              {iAmOn ? 'See the plan' : 'Join the plan'}
            </a>
          ) : null}
        </div>
      </Shell>
    );
  }

  const left = page.waiting ?? 0;
  return (
    <Shell eyebrow="WHEN CAN YOU?" title={page.title || `${page.name}'s calendar`} picture={page.picture}>
      {sent || me ? (
        <div style={styles.notice}>
          <p style={styles.noticeTitle}>
            {left > 0 ? 'Sent. Waiting on the others' : 'No time works for everyone yet'}
          </p>
          <p style={styles.noticeBody}>
            {left > 0
              ? `It's booked as soon as everyone picks the same time, and this page will say so.`
              : `Tap more times you can, or ${page.name} will pick one.`}
          </p>
        </div>
      ) : (
        <p style={styles.body}>
          {open.length === 0
            ? `Nothing is open right now. Text ${page.name} and they can free something up.`
            : `${page.name} wants to do ${what}. Tap every time you can. It's booked when you all pick the same one.`}
        </p>
      )}

      <ul style={styles.list}>
        {open.map(s => {
          const on = sel.includes(s.slot);
          const words = slotWords(s.day, s.block, today);
          const others = (s.can || []).filter(n => !(me && n === me.name));
          return (
            <li key={s.slot} style={styles.item}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setError(null);
                  setSent(false);
                  setSel(on ? sel.filter(x => x !== s.slot) : [...sel, s.slot]);
                }}
                style={{ ...styles.row, ...styles.rowOpen, ...(on ? styles.rowSelected : null) }}
              >
                <span style={styles.rowLeft}>
                  <span style={styles.rowWhen}>{capitalise(words)}</span>
                  <span style={styles.rowDate}>
                    {dateWords(s.day)}
                    {others.length ? ` · ${others.join(', ')} can` : ''}
                  </span>
                </span>
                <span style={styles.rowRight}>{on ? 'I can' : ''}</span>
              </button>
            </li>
          );
        })}
      </ul>

      {open.length ? (
        <div style={styles.askBox}>
          <label htmlFor="who" style={styles.label}>
            Your name
          </label>
          <input
            id="who"
            value={name}
            onChange={e => {
              setName(e.target.value);
              setError(null);
            }}
            maxLength={40}
            autoComplete="given-name"
            placeholder="Sam"
            style={styles.input}
          />
          {error ? <p style={styles.error}>{error}</p> : null}
          <button
            type="button"
            onClick={send}
            disabled={sending || !sel.length}
            style={{ ...styles.cta, ...(sel.length ? null : styles.ctaOff) }}
          >
            {sending
              ? 'Sending…'
              : sel.length
                ? `Send ${sel.length} ${sel.length === 1 ? 'time' : 'times'}`
                : 'Tap every time you can'}
          </button>
        </div>
      ) : null}
    </Shell>
  );
}

function capitalise(words: string): string {
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function Row({
  slot,
  today,
  trip,
  selected,
  mine,
  booked,
  locked,
  onPick,
  children,
}: {
  slot: Slot;
  today: string;
  trip: boolean;
  selected: boolean;
  mine: boolean;
  booked: boolean;
  locked: boolean;
  onPick: () => void;
  children?: React.ReactNode;
}) {
  // On a trip a spot somebody has can still be joined.
  const pickable = !locked && (slot.state === 'open' || (trip && slot.state === 'taken'));
  const words = slotWords(slot.day, slot.block, today);
  const right = mine ? (booked ? 'You’re on' : 'You asked') : stateWords(slot);
  const tone =
    slot.state === 'open' ? styles.rowOpen : slot.state === 'taken' ? styles.rowTaken : styles.rowBusy;
  const inner = (
    <>
      <span style={styles.rowLeft}>
        <span style={styles.rowWhen}>{words.charAt(0).toUpperCase() + words.slice(1)}</span>
        <span style={styles.rowDate}>{dateWords(slot.day)}</span>
      </span>
      <span style={styles.rowRight}>
        {right}
        {trip && slot.asked > 0 && !mine ? ` · ${slot.asked} asked` : ''}
      </span>
    </>
  );
  return (
    <li style={styles.item}>
      {pickable ? (
        <button
          type="button"
          onClick={onPick}
          aria-pressed={selected}
          style={{ ...styles.row, ...tone, ...(selected ? styles.rowSelected : null) }}
        >
          {inner}
        </button>
      ) : (
        <div style={{ ...styles.row, ...tone, ...(mine ? styles.rowSelected : null) }}>{inner}</div>
      )}
      {children}
    </li>
  );
}

function Shell({
  eyebrow,
  title,
  picture,
  children,
}: {
  eyebrow: string;
  title: string;
  picture?: string | null;
  children: React.ReactNode;
}) {
  return (
    <main style={styles.page}>
      <div style={styles.column}>
        {/* The line about the app, first thing on the page with the
            logo beside it (Joe, Dec 16: "keep the copy we had but just
            put it at the top with the jorts logo; don't put a button
            around it"). It was a grey line under the last row. */}
        <p style={styles.getApp}>
          <span aria-hidden style={styles.getAppLogo} />
          <span>
            Sent from Jorts, where friends see when each other is free.{' '}
            <a href={APP_STORE_URL} style={styles.getAppLink}>
              Get the app
            </a>
            .
          </span>
        </p>
        <div style={styles.card}>
          <div style={styles.head}>
            {picture ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={picture} alt="" width={44} height={44} style={styles.face} />
            ) : null}
            <div>
              <p style={styles.eyebrow}>{eyebrow}</p>
              <h1 style={styles.title}>{title}</h1>
            </div>
          </div>
          {children}
        </div>
      </div>
    </main>
  );
}

// The same night palette as the friend and group pages, so every Jorts
// link looks like it came from the same place.
const INK = '#F6F1E8';
const GOLD = '#F4B941';
const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100dvh',
    padding: '28px 16px 48px',
    background: '#0B141D',
    fontFamily:
      'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  },
  column: { width: '100%', maxWidth: 440, margin: '0 auto' },
  card: {
    background: '#16222C',
    borderRadius: 20,
    padding: '26px 18px 22px',
    border: '1px solid rgba(246,241,232,0.10)',
    boxSizing: 'border-box',
  },
  head: { display: 'flex', gap: 12, alignItems: 'center' },
  face: { borderRadius: 22, objectFit: 'cover', flex: 'none' },
  eyebrow: {
    margin: 0,
    fontSize: 11.5,
    letterSpacing: '0.16em',
    fontWeight: 700,
    color: '#C9A24B',
  },
  title: { margin: '6px 0 0', fontSize: 26, lineHeight: 1.18, color: INK, fontWeight: 600 },
  body: {
    margin: '16px 0 0',
    fontSize: 15.5,
    lineHeight: 1.5,
    color: 'rgba(246,241,232,0.72)',
  },
  list: { listStyle: 'none', margin: '18px 0 0', padding: 0 },
  item: { marginTop: 8 },
  row: {
    width: '100%',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    padding: '13px 14px',
    borderRadius: 12,
    border: '1px solid rgba(246,241,232,0.10)',
    background: 'transparent',
    fontFamily: 'inherit',
    textAlign: 'left',
    boxSizing: 'border-box',
    minHeight: 56,
  },
  rowOpen: {
    background: 'rgba(93,202,165,0.12)',
    borderColor: 'rgba(93,202,165,0.45)',
    color: '#9FE1CB',
    cursor: 'pointer',
  },
  rowTaken: { color: 'rgba(246,241,232,0.72)', cursor: 'pointer' },
  rowBusy: { color: 'rgba(246,241,232,0.38)' },
  rowSelected: { borderColor: GOLD, boxShadow: `0 0 0 1px ${GOLD}` },
  rowLeft: { display: 'flex', flexDirection: 'column', gap: 2 },
  rowWhen: { fontSize: 16, fontWeight: 600, color: 'inherit' },
  rowDate: { fontSize: 12.5, color: 'rgba(246,241,232,0.5)' },
  rowRight: { fontSize: 14, fontWeight: 600, textAlign: 'right' },
  askBox: { margin: '10px 0 14px' },
  label: { display: 'block', fontSize: 13, color: 'rgba(246,241,232,0.6)', marginBottom: 6 },
  input: {
    width: '100%',
    boxSizing: 'border-box',
    padding: '13px 14px',
    borderRadius: 12,
    border: '1px solid rgba(246,241,232,0.22)',
    background: '#0B141D',
    color: INK,
    fontSize: 16,
  },
  cta: {
    display: 'block',
    width: '100%',
    boxSizing: 'border-box',
    marginTop: 12,
    padding: '15px 20px',
    borderRadius: 12,
    border: 'none',
    background: GOLD,
    color: '#0B141D',
    fontSize: 16,
    fontWeight: 700,
    textAlign: 'center',
    textDecoration: 'none',
    cursor: 'pointer',
    fontFamily: 'inherit',
  },
  ctaOff: { opacity: 0.45, cursor: 'default' },
  second: {
    display: 'block',
    marginTop: 10,
    padding: '13px 20px',
    borderRadius: 12,
    border: '1px solid rgba(246,241,232,0.22)',
    color: INK,
    fontSize: 15,
    fontWeight: 600,
    textAlign: 'center',
    textDecoration: 'none',
  },
  error: { margin: '10px 0 0', fontSize: 14, color: '#F09595' },
  notice: {
    marginTop: 16,
    padding: '14px 14px',
    borderRadius: 12,
    background: 'rgba(244,185,65,0.10)',
    border: '1px solid rgba(244,185,65,0.35)',
  },
  noticeYes: {
    background: 'rgba(93,202,165,0.12)',
    borderColor: 'rgba(93,202,165,0.45)',
  },
  noticeTitle: { margin: 0, fontSize: 17, fontWeight: 600, color: INK },
  noticeBody: { margin: '6px 0 0', fontSize: 14.5, lineHeight: 1.45, color: 'rgba(246,241,232,0.72)' },
  linkButton: {
    marginTop: 10,
    padding: 0,
    border: 'none',
    background: 'none',
    color: GOLD,
    fontSize: 15,
    fontWeight: 600,
    cursor: 'pointer',
    fontFamily: 'inherit',
  },
  getApp: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    margin: '0 4px 14px',
    fontSize: 14,
    lineHeight: 1.4,
    color: 'rgba(246,241,232,0.8)',
  },
  getAppLink: { color: '#F4B941', fontWeight: 700 },
  getAppLogo: {
    width: 34,
    height: 34,
    flex: 'none',
    backgroundColor: '#F4B941',
    WebkitMask: 'url(/jorts-logo.png) center / contain no-repeat',
    mask: 'url(/jorts-logo.png) center / contain no-repeat',
  },
};
