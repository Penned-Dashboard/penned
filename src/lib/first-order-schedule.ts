/**
 * Timing rule for the first-order follow-up emails (decided 1 Dec 2026).
 * Pure functions only, so the rule can be tested without the database.
 *
 * A new client who has not ordered gets five notes, about 1, 3, 7, 14 and 30
 * days after signing up. Each gap counts from the previous note, so nobody
 * gets two close together. Notes go out on weekdays, at the time of day the
 * client signed up (no time zone is stored, so that is the best guess at when
 * they are at their desk).
 *
 * They stop for good when the client orders, opts out, or an admin pauses
 * them. A client who tops up without ordering gets one "budget is ready" note
 * three working days later, in place of the rest.
 */

const DAY = 24 * 60 * 60 * 1000;

/**
 * Only accounts created at or after this moment get follow-ups, so accounts
 * that existed before go-live receive nothing. `null` switches the whole
 * sequence off.
 */
// Accounts created before this get nothing. Moved back on 1 Dec 2026 (Liam's call) so the
// first real client, who signed up 28 Nov 15:09 UTC, joins the sequence; no other client
// was created after 16 Nov.
export const FIRST_ORDER_EMAILS_START: string | null = "2026-11-28T15:00:00Z";

/** Days between one note and the next. Index 0 is sign-up to the first note. */
export const FOLLOW_UP_GAPS_DAYS = [1, 2, 4, 7, 16] as const;
export const FOLLOW_UP_STEPS = FOLLOW_UP_GAPS_DAYS.length;

/** After this long without an order the sequence is abandoned, whatever is left. */
export const FOLLOW_UP_GIVE_UP_DAYS = 75;

export type FollowUpDue = { kind: "step"; step: number } | { kind: "top_up" };

export type FollowUpState = {
  now: number;
  createdAt: number;
  /** Notes already sent: step number (1 to 5) and when. */
  sent: { step: number; at: number }[];
  hasOrder: boolean;
  /** The client clicked "stop", or has order emails switched off. */
  optedOut: boolean;
  /** An admin paused follow-ups for this client. */
  paused: boolean;
  /** First top-up, or null. */
  topUpAt: number | null;
  topUpNoteSent: boolean;
};

function isWeekend(ms: number) {
  const day = new Date(ms).getUTCDay();
  return day === 0 || day === 6;
}

/** Same time of day, moved forward to Monday if it lands on a weekend. */
export function rollToWeekday(ms: number) {
  let value = ms;
  while (isWeekend(value)) value += DAY;
  return value;
}

/** Same time of day, `days` working days later. */
export function addWorkingDays(ms: number, days: number) {
  let value = ms;
  let left = days;
  while (left > 0) {
    value += DAY;
    if (!isWeekend(value)) left -= 1;
  }
  return value;
}

/** When the next note becomes due, or null when nothing more will be sent. */
export function nextFollowUpAt(state: FollowUpState): { due: FollowUpDue; at: number } | null {
  if (state.hasOrder || state.optedOut || state.paused) return null;
  if (!Number.isFinite(state.createdAt)) return null;
  if (state.now - state.createdAt > FOLLOW_UP_GIVE_UP_DAYS * DAY) return null;

  const last = state.sent.reduce<{ step: number; at: number } | null>(
    (latest, item) => (!latest || item.step > latest.step ? item : latest),
    null,
  );

  if (state.topUpAt !== null) {
    if (state.topUpNoteSent) return null;
    const afterTopUp = addWorkingDays(state.topUpAt, 3);
    // Never within a day of the previous note.
    const at = rollToWeekday(Math.max(afterTopUp, last ? last.at + DAY : 0));
    return { due: { kind: "top_up" }, at };
  }

  const lastStep = last?.step ?? 0;
  if (lastStep >= FOLLOW_UP_STEPS) return null;
  const from = last ? last.at : state.createdAt;
  const at = rollToWeekday(from + FOLLOW_UP_GAPS_DAYS[lastStep] * DAY);
  return { due: { kind: "step", step: lastStep + 1 }, at };
}

/** The note to send right now, or null. */
export function followUpDueNow(state: FollowUpState): FollowUpDue | null {
  const next = nextFollowUpAt(state);
  return next && state.now >= next.at ? next.due : null;
}
