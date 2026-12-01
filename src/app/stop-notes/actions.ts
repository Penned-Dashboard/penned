"use server";

import { redirect } from "next/navigation";
import { setFollowUps, stopTokenValid } from "@/lib/first-order-emails";

/** The confirm button on /stop-notes. The link's signature is checked again here. */
export async function stopNotesAction(formData: FormData) {
  const clientId = String(formData.get("c") ?? "");
  const token = String(formData.get("t") ?? "");
  const params = new URLSearchParams({ c: clientId, t: token });

  if (!stopTokenValid(clientId, token)) {
    redirect(`/stop-notes?${params.toString()}`);
  }

  const saved = await setFollowUps(clientId, { followUps: false });
  params.set("done", saved ? "1" : "0");
  redirect(`/stop-notes?${params.toString()}`);
}
