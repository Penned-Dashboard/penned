import type { Metadata } from "next";
import Link from "next/link";
import { stopNotesAction } from "@/app/stop-notes/actions";
import { PennedLogo } from "@/components/penned-logo";
import { stopTokenValid } from "@/lib/first-order-emails";

export const metadata: Metadata = {
  title: "Stop getting-started notes | Penned",
  robots: { index: false, follow: false },
};

/**
 * Reached from the "Stop them here" link in a getting-started note. It asks
 * for one click to confirm, because mail scanners open links by themselves
 * and a link alone must not change anything.
 */
export default async function StopNotesPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string; t?: string; done?: string }>;
}) {
  const params = await searchParams;
  const clientId = params.c ?? "";
  const token = params.t ?? "";
  const valid = stopTokenValid(clientId, token);

  let heading = "Stop the getting-started notes?";
  let body = "You'll get no more of these notes from Liam. Emails about your orders carry on as normal.";
  if (!valid) {
    heading = "This link isn't valid";
    body = "It may have been cut short when it was copied. You can switch these notes off in your dashboard settings, under Email notifications.";
  } else if (params.done === "1") {
    heading = "Done. No more notes.";
    body = "You'll still get emails about your orders. You can switch these notes back on in your dashboard settings.";
  } else if (params.done === "0") {
    heading = "That didn't save";
    body = "Please try again, or switch these notes off in your dashboard settings, under Email notifications.";
  }

  const showConfirm = valid && params.done !== "1";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--background)] px-4 py-10">
      <div className="w-full max-w-[460px] rounded-[18px] border border-[rgba(23,37,63,0.11)] bg-white p-8">
        <PennedLogo compact />
        <h1 className="mt-6 text-[24px] font-bold leading-tight text-[var(--penned-navy)]">{heading}</h1>
        <p className="mt-3 text-[15px] leading-6 text-slate-600">{body}</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {showConfirm ? (
            <form action={stopNotesAction}>
              <input name="c" type="hidden" value={clientId} />
              <input name="t" type="hidden" value={token} />
              <button className="button-primary" type="submit">
                Stop these notes
              </button>
            </form>
          ) : null}
          <Link className="button-secondary" href="/client/settings#email-notifications">
            Open my settings
          </Link>
        </div>
      </div>
    </main>
  );
}
