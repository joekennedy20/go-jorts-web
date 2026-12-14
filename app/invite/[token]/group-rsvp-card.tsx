'use client';

import { useEffect, useState } from 'react';
import { AddToCalendar } from './add-to-calendar';
import { GetTheApp } from './get-the-app';
import { loadGuestName, saveGuestName, shareToThread } from './live-plan';

import { API_URL } from '@/app/api-url';

type RSVPStatus = 'in' | 'maybe' | 'no';

const CONFIRM_MSG: Record<RSVPStatus, string> = {
  in: "You're in!",
  maybe: 'Got it \u2014 maybe!',
  no: "No worries, we'll miss you",
};

/** This browser's answer to this invite — only so a return visit can
 *  show it. The server's copy is the real one. */
const answerKey = (token: string) => `jorts.rsvp.${token}`;

function loadAnswer(token: string): RSVPStatus | null {
  try {
    const v = localStorage.getItem(answerKey(token));
    return v === 'in' || v === 'maybe' || v === 'no' ? v : null;
  } catch {
    return null;
  }
}

function saveAnswer(token: string, status: RSVPStatus) {
  try {
    localStorage.setItem(answerKey(token), status);
  } catch {
    /* private mode — they'll just see the form again */
  }
}

interface GroupRSVPCardProps {
  token: string;
  planName: string;
  planDay: string;
  planTime: string | null;
  planLocation: string | null;
  /** First names already confirmed — names who's waiting in the chat. */
  guestNames?: string[];
  /** Who has set off or arrived — the day-of pitch. */
  moving?: { here: string[]; on_the_way: string[] } | null;
  /** Slim variant for the card-hero tab — inline name row, single-row buttons. */
  compact?: boolean;
}

export function GroupRSVPCard({
  token,
  planName,
  planDay,
  planTime,
  planLocation,
  guestNames,
  moving,
  compact,
}: GroupRSVPCardProps) {
  const [step, setStep] = useState<'name' | 'rsvp' | 'submitting' | 'confirmed'>('name');
  const [name, setName] = useState('');
  const [confirmedStatus, setConfirmedStatus] = useState<RSVPStatus | null>(null);

  // "Tap your name" continuity with the Live Plan editor — a guest who
  // RSVP'd earlier shouldn't have to retype who they are.
  useEffect(() => {
    setName((n) => n || loadGuestName());
    // Someone who already answered and comes back — from the thread, or
    // from the link in their calendar on the night — sees their answer
    // and what's happening, not the name form again.
    const answered = loadAnswer(token);
    if (answered) {
      setConfirmedStatus(answered);
      setStep('confirmed');
    }
  }, [token]);

  const handleContinue = () => {
    if (name.trim().length >= 2) {
      saveGuestName(name);
      setStep('rsvp');
    }
  };

  const handleRSVP = async (status: RSVPStatus) => {
    setStep('submitting');
    try {
      const res = await fetch(`${API_URL}/v1/invites/group-rsvp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, name: name.trim(), response: status }),
      });
      if (!res.ok) throw new Error('Failed');
      setConfirmedStatus(status);
      setStep('confirmed');
      saveAnswer(token, status);
    } catch {
      setStep('rsvp');
    }
  };

  // Step 1: Name entry
  if (step === 'name' && compact) {
    return (
      <div className="w-full">
        <div className="flex gap-2">
          <input
            type="text"
            placeholder="Your name — so the group knows"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-10 min-w-0 flex-1 rounded-lg border px-3 text-[13px] placeholder:text-[color:var(--sub,rgba(255,255,255,0.35))] focus:outline-none"
            style={{ borderColor: 'var(--ghost, rgba(255,255,255,0.15))', color: 'var(--ink, #fff)', backgroundColor: 'var(--field, rgba(255,255,255,0.1))' }}
            maxLength={50}
          />
          <button
            onClick={handleContinue}
            disabled={name.trim().length < 2}
            className="h-10 flex-none rounded-lg px-4 font-bold text-[13px] disabled:opacity-40 transition-opacity"
            style={{ backgroundColor: 'var(--accent, #E8A020)', color: 'var(--on-accent, #fff)' }}
          >
            Next
          </button>
        </div>
      </div>
    );
  }
  if (step === 'name') {
    return (
      <div className="w-full mt-5">
        <p className="text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: 'var(--sub, #7f95a3)' }}>
          My RSVP
        </p>
        <p className="mt-1.5 text-[14px]" style={{ color: 'var(--ink, rgba(255,255,255,0.85))' }}>
          What&apos;s your name? So the group knows who&apos;s in.
        </p>
        <input
          type="text"
          placeholder="Your name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full mt-3 rounded-xl border px-4 py-3 text-[15px] placeholder:text-[color:var(--sub,rgba(255,255,255,0.35))] focus:outline-none"
          style={{ borderColor: 'var(--ghost, rgba(255,255,255,0.15))', color: 'var(--ink, #fff)', backgroundColor: 'var(--field, rgba(255,255,255,0.1))' }}
          maxLength={50}
        />
        <button
          onClick={handleContinue}
          disabled={name.trim().length < 2}
          className="w-full mt-2.5 h-12 rounded-xl font-bold text-[15px] disabled:opacity-40 transition-opacity"
          style={{ backgroundColor: 'var(--accent, #E8A020)', color: 'var(--on-accent, #fff)' }}
        >
          Continue
        </button>
      </div>
    );
  }

  // Step 2: RSVP buttons
  if (step === 'rsvp' && compact) {
    return (
      <div className="w-full">
        <p className="text-[12.5px] font-semibold" style={{ color: 'var(--ink, rgba(255,255,255,0.85))' }}>
          Hey {name.split(' ')[0]} — you in?
        </p>
        <div className="mt-2 flex gap-2">
          <button
            onClick={() => handleRSVP('in')}
            className="h-10 flex-[1.4] rounded-lg font-bold text-[13px] active:opacity-80 transition-opacity"
            style={{ backgroundColor: 'var(--accent, #E8A020)', color: 'var(--on-accent, #fff)' }}
          >
            I&apos;m in
          </button>
          <button
            onClick={() => handleRSVP('maybe')}
            className="h-10 flex-1 rounded-lg border-[1.5px] font-bold text-[12px] active:opacity-80 transition-opacity"
            style={{ borderColor: 'var(--accent, #E8A020)', color: 'var(--accent, #E8A020)' }}
          >
            Maybe
          </button>
          <button
            onClick={() => handleRSVP('no')}
            className="h-10 flex-1 rounded-lg border-[1.5px] text-[12px] active:opacity-80 transition-opacity" style={{ borderColor: 'var(--ghost, rgba(255,255,255,0.15))', color: 'var(--sub, rgba(255,255,255,0.6))' }}
          >
            Can&apos;t
          </button>
        </div>
      </div>
    );
  }
  if (step === 'rsvp') {
    return (
      <div className="w-full mt-5">
        <p className="text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: 'var(--sub, #7f95a3)' }}>
          My RSVP
        </p>
        <p className="mt-1.5 text-[14px]" style={{ color: 'var(--ink, rgba(255,255,255,0.85))' }}>
          Hey {name.split(' ')[0]}, are you in?
        </p>
        <div className="flex flex-col gap-2.5 mt-3">
          <button
            onClick={() => handleRSVP('in')}
            className="h-12 rounded-xl font-bold text-[15px] active:opacity-80 transition-opacity"
          style={{ backgroundColor: 'var(--accent, #E8A020)', color: 'var(--on-accent, #fff)' }}
          >
            I&apos;m in
          </button>
          <div className="flex gap-2.5">
            <button
              onClick={() => handleRSVP('maybe')}
              className="h-11 flex-1 rounded-xl border-[1.5px] font-bold text-[13.5px] active:opacity-80 transition-opacity"
            style={{ borderColor: 'var(--accent, #E8A020)', color: 'var(--accent, #E8A020)' }}
            >
              Maybe
            </button>
            <button
              onClick={() => handleRSVP('no')}
              className="h-11 flex-1 rounded-xl border-[1.5px] text-[13.5px] active:opacity-80 transition-opacity" style={{ borderColor: 'var(--ghost, rgba(255,255,255,0.15))', color: 'var(--sub, rgba(255,255,255,0.6))' }}
            >
              Can&apos;t make it
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Submitting
  if (step === 'submitting') {
    return (
      <div className="w-full mt-10 flex justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2" style={{ borderColor: 'var(--hair, rgba(255,255,255,0.3))', borderTopColor: 'var(--accent, #E8A020)' }} />
      </div>
    );
  }

  // Confirmed
  if (step === 'confirmed' && confirmedStatus) {
    return (
      <div className={compact ? 'w-full flex flex-col items-center' : 'w-full mt-5 flex flex-col items-center'}>
        <div className="w-11 h-11 rounded-full flex items-center justify-center mb-3"
          style={{ backgroundColor: 'var(--accent-soft, rgba(232,160,32,0.2))' }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" style={{ stroke: 'var(--accent, #E8A020)' }} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>
        <p className="text-center text-[20px] font-bold" style={{ color: 'var(--ink, #fff)' }}>
          {CONFIRM_MSG[confirmedStatus]}
        </p>
        {confirmedStatus !== 'no' && (
          <>
            {/* The download leads — everything that happens between now
                and the plan happens in the app. The echo below it is
                still the loop that brings the next friend to this page,
                so it stays prominent, just no longer the filled button
                competing with the one action this guest hasn't taken. */}
            <GetTheApp token={token} guests={guestNames} day={planDay} time={planTime} moving={moving} />
            <button
              onClick={() =>
                shareToThread(
                  `🎉 ${name.split(' ')[0] || 'I'}${name ? ' is' : "'m"} in for ${planName} — everything's here: ${window.location.href}`
                )
              }
              className="mt-2.5 h-11 w-full rounded-xl border-[1.5px] font-bold text-[14px] active:opacity-80 transition-opacity"
              style={{ borderColor: 'var(--accent, #E8A020)', color: 'var(--accent, #E8A020)' }}
            >
              📣 Text the group you&apos;re in
            </button>
            <AddToCalendar
              planName={planName}
              day={planDay}
              time={planTime}
              location={planLocation}
            />
          </>
        )}
        <button
          onClick={() => setStep(name.trim().length >= 2 ? 'rsvp' : 'name')}
          className="mt-4 text-[13px] underline underline-offset-2"
          style={{ color: 'var(--sub, rgba(255,255,255,0.4))' }}
        >
          tap to change your answer
        </button>
      </div>
    );
  }

  return null;
}
