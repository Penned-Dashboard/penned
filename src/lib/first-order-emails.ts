/**
 * Getting-started notes for clients who have signed up and not ordered.
 * The timing rule is in first-order-schedule.ts and the wording in
 * email-templates.ts; this file looks up who is due and sends.
 *
 * Each note is recorded in notification_log as `client_nudge:{step}:{profileId}`
 * (or `client_nudge:topup:{profileId}`), so it is sent once, and the time it
 * was sent sets the gap to the next one.
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import { emailConfigured, sendEmails, type OutgoingEmail } from "@/lib/email";
import { readClientEmailPrefs, writeClientEmailPrefs } from "@/lib/email-prefs";
import * as templates from "@/lib/email-templates";
import type { EmailContent, FollowUpSource } from "@/lib/email-templates";
import {
  FIRST_ORDER_EMAILS_START,
  FOLLOW_UP_GIVE_UP_DAYS,
  followUpDueNow,
  type FollowUpDue,
} from "@/lib/first-order-schedule";
import { build, claimNotificationKey, urls } from "@/lib/notifications";
import { getContentTypeOptions } from "@/lib/orders";
import { formatUsdFromCents, pricingSettings } from "@/lib/pricing";
import { createServerSupabaseClient } from "@/lib/supabase/server";

type Row = Record<string, unknown>;

const DAY = 24 * 60 * 60 * 1000;
const KEY_PREFIX = "client_nudge:";
const SAMPLES_URL = "https://samples.penned.io/";

function str(value: unknown) {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

function asRecord(value: unknown): Row {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Row) : {};
}

function appBase() {
  const base =
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "https://app.penned.io");
  return base.replace(/\/$/, "");
}

/* ------------------------------------------------------------------ */
/* Stop link                                                           */
/* ------------------------------------------------------------------ */

/**
 * The stop link works without signing in, so it carries a signature only the
 * server can make. The key is the server's database secret, which is set on
 * every deployment and never leaves the server.
 */
export function stopToken(profileId: string) {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret || !profileId) return "";
  return createHmac("sha256", secret).update(`first-order-stop:${profileId}`).digest("hex").slice(0, 40);
}

export function stopTokenValid(profileId: string, token: string) {
  const expected = Buffer.from(stopToken(profileId));
  const given = Buffer.from(token);
  if (!expected.length || given.length !== expected.length) return false;
  return timingSafeEqual(expected, given);
}

export function stopUrl(profileId: string) {
  const params = new URLSearchParams({ c: profileId, t: stopToken(profileId) });
  return `${appBase()}/stop-notes?${params.toString()}`;
}

/** Turn the notes off (the client's own choice) or back on. */
export async function setFollowUps(profileId: string, next: { followUps?: boolean; followUpsPaused?: boolean }) {
  const supabase = createServerSupabaseClient();
  if (!supabase || !profileId) return false;
  const { data, error } = await supabase
    .from("profiles")
    .select("notification_prefs, role")
    .eq("id", profileId)
    .maybeSingle();
  if (error || !data || str((data as Row).role) !== "client") return false;
  const prefs = writeClientEmailPrefs((data as Row).notification_prefs, next);
  const update = await supabase.from("profiles").update({ notification_prefs: prefs }).eq("id", profileId);
  return !update.error;
}

/* ------------------------------------------------------------------ */
/* Who is due                                                          */
/* ------------------------------------------------------------------ */

const STEP_LABELS: Record<string, string> = {
  "1": "hello (day 1)",
  "2": "how a brief works (day 3)",
  "3": "samples (day 7)",
  "4": "pricing (day 14)",
  "5": "last note (day 30)",
  topup: "budget is ready",
};

function parseKey(key: string) {
  const [, step, profileId] = key.split(":");
  return step && profileId ? { step, profileId } : null;
}

function sourceOf(answers: Row): FollowUpSource {
  switch (str(answers.contentSource)) {
    case "Freelancers":
      return "freelancers";
    case "AI tools":
      return "ai";
    case "A content marketplace":
      return "marketplace";
    case "In-house writers":
      return "in-house";
    default:
      return "other";
  }
}

/** Sign-up answer -> how to say it, and the word a matching content type's name contains. */
const NEED_PHRASES: [need: string, phrase: string, typeWord: string][] = [
  ["Blog posts", "a blog post", "blog"],
  ["Articles", "an article", "article"],
  ["Website content", "a web page", "web"],
  ["Press releases", "a press release", "press"],
  ["Thought leadership", "a thought leadership piece", "thought"],
];

/** The first thing they said they need that can be ordered today, else "a first piece". */
function pieceFor(answers: Row, orderableNames: string[]) {
  const needs = Array.isArray(answers.contentNeeds) ? answers.contentNeeds.map(str) : [];
  for (const [need, phrase, typeWord] of NEED_PHRASES) {
    if (needs.includes(need) && orderableNames.some((name) => name.includes(typeWord))) return phrase;
  }
  return "a first piece";
}

export type PlannedFollowUp = {
  profileId: string;
  email: string;
  name: string;
  company: string;
  due: FollowUpDue;
  key: string;
  content: EmailContent;
};

/**
 * Everyone who is due a note right now. Reads only: nothing is recorded or
 * sent. `since` overrides the go-live date (for the preview dry run).
 */
export async function planFirstOrderFollowUps(now: Date, since?: string | null): Promise<PlannedFollowUp[]> {
  const supabase = createServerSupabaseClient();
  const start = since ?? FIRST_ORDER_EMAILS_START;
  if (!supabase || !start) return [];

  const nowMs = now.getTime();
  const startMs = new Date(start).getTime();
  if (!Number.isFinite(startMs)) return [];
  const from = new Date(Math.max(startMs, nowMs - FOLLOW_UP_GIVE_UP_DAYS * DAY)).toISOString();

  const { data: clientData, error } = await supabase
    .from("profiles")
    .select("id, email, full_name, company_name, created_at, notification_prefs, onboarding_answers")
    .eq("role", "client")
    .gte("created_at", from)
    .order("created_at", { ascending: true })
    .limit(1000);
  const clients = (clientData ?? []) as Row[];
  if (error || !clients.length) return [];

  const ids = clients.map((client) => str(client.id));
  const [{ data: orderData }, { data: topUpData }, { data: logData }, contentTypes] = await Promise.all([
    supabase.from("orders").select("client_id").in("client_id", ids).limit(5000),
    supabase
      .from("wallet_ledger")
      .select("client_id, created_at")
      .eq("kind", "top_up")
      .in("client_id", ids)
      .order("created_at", { ascending: true })
      .limit(5000),
    // Bounded by date: the database returns at most 1,000 rows per request.
    supabase.from("notification_log").select("key, sent_at").like("key", `${KEY_PREFIX}%`).gte("sent_at", from).limit(1000),
    getContentTypeOptions().catch(() => []),
  ]);

  const ordered = new Set(((orderData ?? []) as Row[]).map((row) => str(row.client_id)));
  const firstTopUp = new Map<string, number>();
  for (const row of (topUpData ?? []) as Row[]) {
    const id = str(row.client_id);
    const at = new Date(str(row.created_at)).getTime();
    if (!firstTopUp.has(id) && Number.isFinite(at)) firstTopUp.set(id, at);
  }
  const sentBy = new Map<string, { step: string; at: number }[]>();
  for (const row of (logData ?? []) as Row[]) {
    const parsed = parseKey(str(row.key));
    if (!parsed) continue;
    const at = new Date(str(row.sent_at)).getTime();
    sentBy.set(parsed.profileId, [...(sentBy.get(parsed.profileId) ?? []), { step: parsed.step, at }]);
  }
  const orderableNames = contentTypes.filter((type) => type.isOrderable).map((type) => type.name.toLowerCase());

  const standardRate = formatUsdFromCents(pricingSettings.standardCents);
  const examplePrice = formatUsdFromCents(pricingSettings.standardCents * 1000).replace(/\.00$/, "");

  const planned: PlannedFollowUp[] = [];
  for (const client of clients) {
    const id = str(client.id);
    const email = str(client.email).trim();
    if (!id || !email) continue;

    const prefs = readClientEmailPrefs(client.notification_prefs);
    const sent = sentBy.get(id) ?? [];
    const due = followUpDueNow({
      now: nowMs,
      createdAt: new Date(str(client.created_at)).getTime(),
      sent: sent
        .filter((item) => item.step !== "topup")
        .map((item) => ({ step: Number(item.step), at: item.at }))
        .filter((item) => Number.isFinite(item.step) && Number.isFinite(item.at)),
      hasOrder: ordered.has(id),
      optedOut: !prefs.followUps || !prefs.enabled,
      paused: prefs.followUpsPaused,
      topUpAt: firstTopUp.get(id) ?? null,
      topUpNoteSent: sent.some((item) => item.step === "topup"),
    });
    if (!due) continue;

    // The bulk lookup above is capped at 1,000 rows, so one busy client could
    // hide another's orders. Check this client alone before writing to them.
    const own = await supabase.from("orders").select("id").eq("client_id", id).limit(1);
    if (own.error || own.data?.length) continue;

    const fullName = str(client.full_name).trim();
    const base = { firstName: fullName.split(/\s+/)[0] || "there", stopUrl: stopUrl(id) };
    const answers = asRecord(client.onboarding_answers);
    const newOrderUrl = urls.clientNewOrder();

    let content: EmailContent;
    if (due.kind === "top_up") {
      content = templates.firstOrderBudgetReady({ ...base, newOrderUrl });
    } else if (due.step === 1) {
      content = templates.firstOrderHello(base);
    } else if (due.step === 2) {
      content = templates.firstOrderBrief({ ...base, piece: pieceFor(answers, orderableNames), newOrderUrl });
    } else if (due.step === 3) {
      content = templates.firstOrderProof({ ...base, source: sourceOf(answers), standardRate, samplesUrl: SAMPLES_URL });
    } else if (due.step === 4) {
      content = templates.firstOrderPrice({ ...base, standardRate, examplePrice, newOrderUrl });
    } else {
      content = templates.firstOrderLastNote({ ...base, dashboardUrl: `${appBase()}/client` });
    }

    planned.push({
      profileId: id,
      email,
      name: fullName,
      company: str(client.company_name).trim(),
      due,
      key: `${KEY_PREFIX}${due.kind === "top_up" ? "topup" : due.step}:${id}`,
      content,
    });
  }
  return planned;
}

/** Send every note that is due. Called from the 15-minute timer. */
export async function runFirstOrderFollowUps(now: Date = new Date()) {
  if (!emailConfigured() || !FIRST_ORDER_EMAILS_START) return { sent: 0 };
  // Without a signing secret there is no stop link, so nothing goes out.
  if (!stopToken("check")) return { sent: 0 };

  const outbox: OutgoingEmail[] = [];
  for (const item of await planFirstOrderFollowUps(now)) {
    if (await claimNotificationKey(item.key)) outbox.push(build(item.email, item.content));
  }
  if (!outbox.length) return { sent: 0 };
  const result = await sendEmails(outbox);
  return { sent: result.sent };
}

/** For the admin morning summary: notes sent since `sinceIso`. */
export async function recentFollowUpLabels(sinceIso: string): Promise<string[]> {
  const supabase = createServerSupabaseClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("notification_log")
    .select("key, sent_at")
    .like("key", `${KEY_PREFIX}%`)
    .gte("sent_at", sinceIso)
    .limit(200);
  const rows = ((data ?? []) as Row[]).map((row) => parseKey(str(row.key))).filter((row) => row !== null);
  if (!rows.length) return [];

  const { data: people } = await supabase
    .from("profiles")
    .select("id, full_name, company_name, email")
    .in("id", [...new Set(rows.map((row) => row.profileId))]);
  const byId = new Map(((people ?? []) as Row[]).map((person) => [str(person.id), person]));
  return rows.map((row) => {
    const person = byId.get(row.profileId);
    const who = str(person?.company_name) || str(person?.full_name) || str(person?.email) || "A client";
    return `${who}: ${STEP_LABELS[row.step] ?? row.step}`;
  });
}
