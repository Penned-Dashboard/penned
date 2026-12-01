"use server";

import { redirect } from "next/navigation";
import { getCurrentAppUser } from "@/lib/auth";
import { writeClientEmailPrefs } from "@/lib/email-prefs";
import {
  acceptSubmission,
  addSubmissionComment,
  createBulkOrders,
  createClientFolder,
  createOrder,
  requestRevision,
  seedWorkspaceReviewData,
  updateClientBillingFlags,
} from "@/lib/orders";
import {
  initialOrderFormState,
  type OrderFormState,
} from "@/lib/order-schema";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function submitOrderAction(
  _previousState: OrderFormState,
  formData: FormData,
): Promise<OrderFormState> {
  const priorityValue = String(formData.get("priority") ?? "");
  const priority =
    priorityValue === "standard" || priorityValue === "priority" || priorityValue === "rush"
      ? priorityValue
      : "standard";

  const result = await createOrder({
    clientLabel: String(formData.get("clientLabel") ?? ""),
    clientFolderId: String(formData.get("clientFolderId") ?? ""),
    title: String(formData.get("title") ?? ""),
    contentTypeId: String(formData.get("contentTypeId") ?? ""),
    serviceTier: (() => {
      const value = String(formData.get("serviceTier") ?? "");
      if (value === "rank") return "rank";
      if (value === "signature") return "signature";
      return "on-demand";
    })(),
    language: String(formData.get("language") ?? ""),
    industry: String(formData.get("industry") ?? ""),
    targetAudience: String(formData.get("targetAudience") ?? ""),
    toneOfVoice: String(formData.get("toneOfVoice") ?? ""),
    targetKeywords: String(formData.get("targetKeywords") ?? ""),
    dueDate: String(formData.get("dueDate") ?? ""),
    wordCount: Number(formData.get("wordCount") ?? "0"),
    priority,
    primaryCta: String(formData.get("primaryCta") ?? ""),
    referenceLinks: String(formData.get("referenceLinks") ?? ""),
    brief: String(formData.get("brief") ?? ""),
    serviceFields: collectServiceFields(formData),
    preferredWriter: String(formData.get("preferredWriter") ?? ""),
  });

  if (!result.ok) {
    return {
      success: false,
      message: result.message,
      errors: result.errors,
    };
  }

  return {
    ...initialOrderFormState,
    success: true,
    message: result.message,
  };
}

export async function requestRevisionAction(formData: FormData) {
  const orderId = String(formData.get("orderId") ?? "");
  const submissionId = String(formData.get("submissionId") ?? "");
  const feedback = String(formData.get("feedback") ?? "");
  await requestRevision(orderId, submissionId, feedback);
}

export async function acceptSubmissionAction(formData: FormData) {
  const orderId = String(formData.get("orderId") ?? "");
  const submissionId = String(formData.get("submissionId") ?? "");
  await acceptSubmission(orderId, submissionId);
}

export async function addSubmissionCommentAction(formData: FormData) {
  const submissionId = String(formData.get("submissionId") ?? "");
  const body = String(formData.get("body") ?? "");
  await addSubmissionComment(submissionId, body);
}

export async function loadSampleClientOrdersAction() {
  const result = await seedWorkspaceReviewData();
  const params = new URLSearchParams({
    sampleState: result.ok ? "success" : "error",
    sampleMessage: result.message,
  });

  redirect(`/client?${params.toString()}#orders`);
}

export async function submitBulkOrdersAction(payload: {
  paymentSource: string;
  rows: {
    client: string;
    contentType: string;
    tier: "on-demand" | "signature" | "rank";
    title: string;
    wordCount: number;
    language: string;
    keywords: string;
    industry?: string;
    folderId: string;
    delivery?: "standard" | "priority" | "rush";
    briefLink?: string;
  }[];
}) {
  return createBulkOrders(payload.rows, payload.paymentSource);
}

export async function updateClientBillingAction(formData: FormData) {
  const user = await getCurrentAppUser();
  if (!user || user.role !== "client") {
    redirect("/sign-in");
  }

  const result = await updateClientBillingFlags(user.profileId, {
    isUkCompany: String(formData.get("isUkCompany") ?? "") === "on",
    billingCountry: String(formData.get("billingCountry") ?? ""),
    vatNumber: String(formData.get("vatNumber") ?? ""),
  });

  redirect(
    result.ok
      ? "/client/settings?billing=saved"
      : `/client/settings?billing=error&message=${encodeURIComponent(result.message)}`,
  );
}

export async function updateClientEmailPrefsAction(formData: FormData) {
  const user = await getCurrentAppUser();
  if (!user || user.role !== "client") {
    redirect("/sign-in");
  }

  const supabase = createServerSupabaseClient();
  if (!supabase) {
    redirect("/client/settings?emails=error#email-notifications");
  }

  const { data, error: readError } = await supabase
    .from("profiles")
    .select("notification_prefs")
    .eq("id", user.profileId)
    .maybeSingle();

  // "How often" is disabled (and so not submitted) while updates are off: keep the saved choice.
  const frequencyValue = formData.get("emailFrequency");
  const next = writeClientEmailPrefs(data?.notification_prefs, {
    enabled: String(formData.get("emailEnabled") ?? "") === "on",
    followUps: String(formData.get("followUpsEnabled") ?? "") === "on",
    ...(frequencyValue === null
      ? {}
      : { frequency: String(frequencyValue) === "daily" ? ("daily" as const) : ("instant" as const) }),
  });

  const { error } = readError
    ? { error: readError }
    : await supabase.from("profiles").update({ notification_prefs: next }).eq("id", user.profileId);

  redirect(
    error
      ? "/client/settings?emails=error#email-notifications"
      : "/client/settings?emails=saved#email-notifications",
  );
}

export async function createClientFolderAction(formData: FormData) {
  const result = await createClientFolder({
    name: String(formData.get("name") ?? ""),
    briefTemplateUrl: String(formData.get("briefTemplateUrl") ?? ""),
    brandNotes: String(formData.get("brandNotes") ?? ""),
    toneGuide: String(formData.get("toneGuide") ?? ""),
    preferredContentTypes: formData
      .getAll("preferredContentTypes")
      .map((value) => String(value).trim())
      .filter(Boolean),
    defaultWordCount: String(formData.get("defaultWordCount") ?? ""),
    targetAudience: String(formData.get("targetAudience") ?? ""),
    complianceNotes: String(formData.get("complianceNotes") ?? ""),
    deliveryPreference: String(formData.get("deliveryPreference") ?? ""),
    contentCalendarNotes: String(formData.get("contentCalendarNotes") ?? ""),
  });

  const params = new URLSearchParams({
    folderState: result.ok ? "success" : "error",
    folderMessage: result.message,
  });
  redirect(`/client/folders?${params.toString()}`);
}

function collectServiceFields(formData: FormData) {
  const fields: Record<string, string> = {};

  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("serviceField__")) {
      continue;
    }

    const normalizedKey = key.replace("serviceField__", "");
    const nextValue = stringifyFormValue(value);
    if (!nextValue) {
      continue;
    }
    fields[normalizedKey] = fields[normalizedKey]
      ? `${fields[normalizedKey]}, ${nextValue}`
      : nextValue;
  }

  const supportingFiles = formData
    .getAll("supportingFiles")
    .map(stringifyFormValue)
    .filter(Boolean);
  if (supportingFiles.length) {
    fields.supporting_files = supportingFiles.join(", ");
  }

  return fields;
}

function stringifyFormValue(value: FormDataEntryValue) {
  if (value instanceof File) {
    return value.name.trim();
  }

  const text = String(value ?? "").trim();
  return text === "[object File]" ? "" : text;
}
