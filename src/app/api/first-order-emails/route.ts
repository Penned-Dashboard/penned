import { NextResponse } from "next/server";
import { planFirstOrderFollowUps } from "@/lib/first-order-emails";
import { FIRST_ORDER_EMAILS_START } from "@/lib/first-order-schedule";

/**
 * Preview-only dry run: who would get a getting-started note right now.
 * Reads only. Nothing is recorded and nothing is sent.
 * GET /api/first-order-emails?token=EMAIL_SAMPLES_TOKEN[&since=2026-11-01][&at=2026-12-20T10:00:00Z]
 * - Never runs on Production.
 * - `since` stands in for the go-live date; `at` pretends it is that moment.
 */
export const dynamic = "force-dynamic";

function maskEmail(address: string) {
  const [name, domain] = address.split("@");
  return domain ? `${name.slice(0, 2)}…@${domain}` : "…";
}

export async function GET(request: Request) {
  if (process.env.VERCEL_ENV === "production") {
    return NextResponse.json({ ok: false }, { status: 404 });
  }

  const url = new URL(request.url);
  const token = process.env.EMAIL_SAMPLES_TOKEN;
  if (!token || url.searchParams.get("token") !== token) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const atParam = url.searchParams.get("at");
  const at = atParam ? new Date(atParam) : new Date();
  if (!Number.isFinite(at.getTime())) {
    return NextResponse.json({ ok: false, message: "Bad 'at' date." }, { status: 400 });
  }

  const since = url.searchParams.get("since");
  const planned = await planFirstOrderFollowUps(at, since);
  return NextResponse.json({
    ok: true,
    goLiveDate: FIRST_ORDER_EMAILS_START,
    since: since ?? FIRST_ORDER_EMAILS_START,
    at: at.toISOString(),
    due: planned.map((item) => ({
      to: maskEmail(item.email),
      company: item.company,
      note: item.due.kind === "top_up" ? "top-up" : `step ${item.due.step}`,
      subject: item.content.subject,
    })),
  });
}
