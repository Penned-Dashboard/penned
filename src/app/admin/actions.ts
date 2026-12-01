"use server";

import { redirect } from "next/navigation";
import { isRole } from "@/lib/types";
import { requireRole } from "@/lib/auth";
import { setFollowUps } from "@/lib/first-order-emails";
import { approvePayout, refundOrderToClientBudget, updateAdminProfile } from "@/lib/orders";

export async function approvePayoutAction(formData: FormData) {
  const payoutRequestId = String(formData.get("payoutRequestId") ?? "");
  await approvePayout(payoutRequestId);
}

export async function refundOrderAction(formData: FormData) {
  const orderId = String(formData.get("orderId") ?? "");
  const result = await refundOrderToClientBudget(orderId);
  const params = new URLSearchParams({
    notice: result.ok ? "success" : "error",
    noticeMessage: result.message,
  });
  redirect(`/admin/orders/${orderId}?${params.toString()}`);
}

export async function updateAdminProfileAction(formData: FormData) {
  const profileId = String(formData.get("profileId") ?? "");
  const roleValue = String(formData.get("role") ?? "");
  const writerTierValue = String(formData.get("writerTier") ?? "standard");
  const companyName = String(formData.get("companyName") ?? "");

  if (!profileId || !isRole(roleValue)) {
    redirect("/admin/people?notice=error&noticeMessage=Missing+account+details.");
  }

  const result = await updateAdminProfile({
    profileId,
    role: roleValue,
    writerTier:
      writerTierValue === "specialist" ? "specialist" : writerTierValue === "signature" ? "signature" : "standard",
    companyName,
  });

  const params = new URLSearchParams({
    notice: result.ok ? "success" : "error",
    noticeMessage: result.message,
  });
  redirect(`/admin/people?${params.toString()}`);
}

/** Pause or resume the getting-started notes for one client (for example after they reply). */
export async function setClientFollowUpsPausedAction(formData: FormData) {
  await requireRole("admin");
  const clientId = String(formData.get("clientId") ?? "");
  const paused = String(formData.get("paused") ?? "") === "true";
  if (clientId) {
    await setFollowUps(clientId, { followUpsPaused: paused });
  }
  redirect("/admin/clients");
}
