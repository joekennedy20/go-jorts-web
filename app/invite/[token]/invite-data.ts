/**
 * Shared data layer for the invite page, its Open Graph metadata, and
 * the generated preview image. All three need the same plan summary,
 * so the fetch + formatting helpers live here once.
 */

import { API_URL } from '@/app/api-url';

export { API_URL };

export interface PlanHost {
  name: string;
  picture: string | null;
}

export interface PlanGuest {
  name: string;
  picture: string | null;
}

export interface PlanChange {
  id: string;
  field: 'time' | 'location';
  old: string | null;
  new: string;
  changed_by: string;
  created_at: string | null;
}

/** One night or place the host offered (backend plan_options). */
export interface PlanOptionItem {
  id: string;
  /** Nights. */
  day?: string;
  time?: string | null;
  label?: string;
  /** A night's own place, when each option is a whole outing. */
  place?: { name: string; address?: string | null } | null;
  /** Places. */
  name?: string;
  address?: string | null;
  added_by: string | null;
  count: number;
  voters: { name: string | null; user_id: string | null }[];
}

export interface PlanOptions {
  status: 'open' | 'locked';
  allow_suggestions: boolean;
  times: (PlanOptionItem & { day: string; label: string })[];
  places: (PlanOptionItem & { name: string })[];
  voter_count: number;
  voters: string[];
  leading_time_id: string | null;
  leading_place_id: string | null;
}

export interface PlanSummary {
  name: string;
  day: string;
  time: string | null;
  location: string | null;
  confirmed_names: string[];
  // Live Plan (backend PR #125) — the group can change time/place from
  // this page. Optional so the page renders against an older API.
  state?: string | null;
  /** The host called it off (backend cancel_plan). */
  cancelled?: boolean;
  details_locked?: boolean;
  change_log?: PlanChange[];
  // A few nights and places for the group to pick from (backend
  // plan-options). Open while picking; the page shows the picker.
  options?: PlanOptions | null;
  // Host-card redesign fields (backend PR #111) — optional so the
  // page renders fine against an older API or cached payloads.
  host?: PlanHost | null;
  guests?: PlanGuest[];
  invited_count?: number;
  /** First names of people who have set off or arrived (day-of only). */
  moving?: { here: string[]; on_the_way: string[] } | null;
  // Composer style key ("cocktail", "girldinner", ...) — skins the page
  // to match the invite card the host designed. Missing/unknown = default.
  style?: string | null;
  // The host's invite-card photo (our GCS bucket) — full-bleed page
  // backdrop when present; themed gradient otherwise.
  photo?: string | null;
  // Up to 4 photos — rendered as the polaroid-collage backdrop.
  // Takes precedence over `photo` when it has 2+ entries.
  photos?: string[];
  // The rendered invite-card poster (the design the host built in the
  // composer). When present the page shows it as the hero and drops
  // the redundant text card.
  card?: string | null;
}

export interface ResolveResult {
  type: 'contact' | 'group';
  token?: string;
  plan_id?: string;
  plan?: PlanSummary;
}

export interface ContactInviteData {
  contact_name: string;
  rsvp_status: string;
  plan: PlanSummary;
}

export async function resolveToken(
  token: string
): Promise<ResolveResult | null> {
  try {
    const res = await fetch(`${API_URL}/v1/invites/resolve/${token}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

export async function getContactInvite(
  token: string
): Promise<ContactInviteData | null> {
  try {
    const res = await fetch(`${API_URL}/v1/invites/${token}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

/**
 * One call that works for both invite types — used by generateMetadata
 * and the OG image, which only need the plan, not the RSVP state.
 */
export async function getPlanSummary(
  token: string
): Promise<PlanSummary | null> {
  const resolved = await resolveToken(token);
  if (!resolved) return null;
  if (resolved.type === 'group' && resolved.plan) return resolved.plan;
  if (resolved.type === 'contact') {
    const invite = await getContactInvite(token);
    return invite?.plan ?? null;
  }
  return null;
}

export function formatDay(dayStr: string): string {
  try {
    const [y, m, d] = dayStr.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    return date.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return dayStr;
  }
}

export function attendanceText(names: string[]): string | null {
  if (names.length === 0) return null;
  if (names.length === 1) return `${names[0]} is in`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are in`;
  return `${names[0]}, ${names[1]}, and ${names.length - 2} other${
    names.length - 2 > 1 ? 's' : ''
  } are in`;
}
