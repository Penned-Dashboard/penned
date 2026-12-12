import { cookies } from "next/headers";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { redirect } from "next/navigation";
import { cache } from "react";
import { isRole, rolePath, type Role } from "@/lib/types";
import { allowDemoTools } from "@/lib/env";
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  signSessionToken,
  verifySessionToken,
} from "@/lib/session-token";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export type AppUser = {
  authId: string;
  profileId: string;
  email: string;
  fullName: string;
  role: Role;
  source: "workspace" | "clerk";
  /**
   * True when the account's real role (from `profiles`) is admin or its email is in
   * ADMIN_EMAILS, so Test as role still works after switching away from admin.
   */
  canSwitchRoles?: boolean;
  /** The account's real role in `profiles`, before any Test as role view. */
  realRole?: Role;
};

const PASSWORD_SETUP_MESSAGE =
  "Password sign-in is not ready yet. Run the latest Supabase upgrade SQL.";

export function hasClerkEnv() {
  return Boolean(
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY,
  );
}

// Cached per request: many helpers call this, and the workspace path now reads `profiles`.
export const getCurrentAppUser = cache(loadCurrentAppUser);

async function loadCurrentAppUser(): Promise<AppUser | null> {
  if (hasClerkEnv()) {
    const { currentUser } = await import("@clerk/nextjs/server");
    const user = await currentUser();

    if (!user) {
      return null;
    }

    const primaryEmail =
      user.emailAddresses.find(
        (emailAddress) => emailAddress.id === user.primaryEmailAddressId,
      )?.emailAddress ??
      user.emailAddresses[0]?.emailAddress ??
      `${user.id}@users.penned.local`;
    const fullName =
      [user.firstName, user.lastName].filter(Boolean).join(" ").trim() ||
      user.username ||
      "Penned User";
    const metadataRole = user.publicMetadata.role;
    const roleValue = typeof metadataRole === "string" ? metadataRole : null;
    const role: Role = isRole(roleValue) ? roleValue : "client";
    const profileId = await syncExternalProfile({
      externalAuthId: user.id,
      email: primaryEmail,
      fullName,
      role,
    });

    return {
      authId: user.id,
      profileId,
      email: primaryEmail,
      fullName,
      role,
      source: "clerk",
    };
  }

  const session = await readWorkspaceSession();

  if (!session) {
    return null;
  }

  return session;
}

export async function requireAppUser() {
  const user = await getCurrentAppUser();

  if (user) {
    return user;
  }

  redirect("/sign-in");
}

export async function requireRole(role: Role) {
  const user = await requireAppUser();

  if (user.role !== role) {
    redirect(rolePath(user.role));
  }

  return user;
}

export async function createWorkspaceUser({
  email,
  fullName,
  role,
  companyName,
  password,
  termsAcceptedAt,
  termsVersion,
  isUkCompany,
  billingCountry,
  onboardingAnswers,
}: {
  email: string;
  fullName: string;
  role: Role;
  companyName?: string;
  password: string;
  termsAcceptedAt?: string | null;
  termsVersion?: string | null;
  isUkCompany?: boolean;
  billingCountry?: string | null;
  onboardingAnswers?: Record<string, unknown> | null;
}) {
  const supabase = createServerSupabaseClient();
  const normalizedEmail = email.toLowerCase();
  const resolvedRole = resolveRole(normalizedEmail, role);

  if (!supabase) {
    throw new Error("Supabase must be configured before creating workspace users.");
  }

  const { data: existing, error: existingError } = await supabase
    .from("profiles")
    .select("id, role, email, full_name, password_hash")
    .eq("email", normalizedEmail)
    .maybeSingle();

  ensurePasswordSupport(existing, existingError?.message ?? null);

  if (existing) {
    if (existing.password_hash) {
      if (!verifyPassword(password, existing.password_hash)) {
        throw new Error("An account already exists for that email.");
      }

      const existingRole = resolveRole(existing.email, existing.role);

      if (existingRole !== existing.role) {
        const { data: promoted, error: promoteError } = await supabase
          .from("profiles")
          .update({ role: existingRole })
          .eq("id", existing.id)
          .select("id, role, email, full_name")
          .single();

        if (promoteError || !promoted) {
          throw new Error(promoteError?.message ?? "Could not promote existing account.");
        }

        await setWorkspaceSession({ profileId: promoted.id });

        return promoted;
      }

      await setWorkspaceSession({ profileId: existing.id });

      return {
        id: existing.id,
        role: existing.role,
        email: existing.email,
        full_name: existing.full_name,
      };
    }

    const { data: updated, error: updateError } = await supabase
      .from("profiles")
      .update({
        full_name: fullName,
        role: resolvedRole,
        company_name: companyName || null,
        password_hash: hashPassword(password),
        ...termsFields({
          termsAcceptedAt,
          termsVersion,
          isUkCompany,
          billingCountry,
          onboardingAnswers,
        }),
      })
      .eq("id", existing.id)
      .select("id, role, email, full_name")
      .single();

    if (updateError || !updated) {
      ensureTermsColumns(updateError?.message ?? null);
      throw new Error(updateError?.message ?? "Could not finish account setup.");
    }

    await setWorkspaceSession({ profileId: updated.id });
    return updated;
  }

  const { data, error } = await supabase
    .from("profiles")
    .insert({
      email: normalizedEmail,
      full_name: fullName,
      role: resolvedRole,
      company_name: companyName || null,
      password_hash: hashPassword(password),
      ...termsFields({
        termsAcceptedAt,
        termsVersion,
        isUkCompany,
        billingCountry,
        onboardingAnswers,
      }),
    })
    .select("id, role, email, full_name")
    .single();

  if (error || !data) {
    ensurePasswordSupport(null, error?.message ?? null);
    ensureTermsColumns(error?.message ?? null);
    throw new Error(error?.message ?? "Could not create user.");
  }

  await setWorkspaceSession({ profileId: data.id });

  return data;
}

export async function signInWorkspaceUser(email: string) {
  const supabase = createServerSupabaseClient();

  if (!supabase) {
    throw new Error("Supabase must be configured before sign-in.");
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("id, role, email, full_name, password_hash")
    .eq("email", email.toLowerCase())
    .maybeSingle();

  ensurePasswordSupport(data, error?.message ?? null);

  if (error || !data || !data.password_hash) {
    throw new Error("No workspace account was found for that email.");
  }

  return data;
}

export async function signInWorkspaceUserWithPassword(email: string, password: string) {
  const data = await signInWorkspaceUser(email);

  if (!verifyPassword(password, data.password_hash)) {
    throw new Error("Incorrect email or password.");
  }

  let activeRole = data.role;
  const resolvedRole = resolveRole(data.email, data.role);

  if (resolvedRole !== data.role) {
    const supabase = createServerSupabaseClient();

    if (!supabase) {
      throw new Error("Supabase must be configured before sign-in.");
    }

    const { data: updated, error } = await supabase
      .from("profiles")
      .update({ role: resolvedRole })
      .eq("id", data.id)
      .select("role")
      .single();

    if (error || !updated) {
      throw new Error(error?.message ?? "Could not update admin access.");
    }

    activeRole = updated.role;
  }

  await setWorkspaceSession({ profileId: data.id });

  return {
    ...data,
    role: activeRole,
  };
}

export async function signOutWorkspaceUser() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}

export async function switchWorkspaceRole(nextRole: Role) {
  if (!allowDemoTools()) {
    throw new Error("Role switching is disabled in production.");
  }

  const user = await getCurrentAppUser();

  if (!user || user.source !== "workspace") {
    throw new Error("Sign in before switching roles.");
  }

  // canSwitchRoles is derived from the real `profiles` row on every read, never the cookie.
  if (!user.canSwitchRoles) {
    throw new Error("Role switching is only available for review/admin accounts.");
  }

  // Session-only switch for testing: do not overwrite the account's real DB role,
  // otherwise reviewers get stuck as writer/client and lose the switcher.
  await setWorkspaceSession({
    profileId: user.profileId,
    viewAs: nextRole === user.realRole ? null : nextRole,
  });

  return nextRole;
}

export function canEmailSwitchRoles(email: string | undefined) {
  if (!email) return false;
  const adminEmails = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  return adminEmails.includes(email.toLowerCase());
}

async function syncExternalProfile({
  externalAuthId,
  email,
  fullName,
  role,
}: {
  externalAuthId: string;
  email: string;
  fullName: string;
  role: Role;
}) {
  const supabase = createServerSupabaseClient();

  if (!supabase) {
    throw new Error("Supabase must be configured before external auth is used.");
  }

  const { data: existing } = await supabase
    .from("profiles")
    .select("id")
    .eq("external_auth_id", externalAuthId)
    .maybeSingle();

  if (existing?.id) {
    await supabase
      .from("profiles")
      .update({
        email,
        full_name: fullName,
        role,
      })
      .eq("id", existing.id);

    return existing.id;
  }

  const { data, error } = await supabase
    .from("profiles")
    .insert({
      external_auth_id: externalAuthId,
      email,
      full_name: fullName,
      role,
    })
    .select("id")
    .single();

  if (error || !data?.id) {
    throw new Error(error?.message ?? "Could not sync external profile.");
  }

  return data.id;
}

async function setWorkspaceSession({
  profileId,
  viewAs,
}: {
  profileId: string;
  viewAs?: Role | null;
}) {
  const token = await signSessionToken({ profileId, viewAs });
  const cookieStore = await cookies();

  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure: process.env.NODE_ENV === "production",
  });
}

/**
 * Verifies the signed cookie, then reloads the account from `profiles`. Unsigned
 * (pre-signing) cookies, forged or expired tokens and deleted profiles all read as
 * signed out. The cookie is not deleted here, because that throws during render.
 */
async function readWorkspaceSession(): Promise<AppUser | null> {
  const session = await verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value);

  if (!session) {
    return null;
  }

  const supabase = createServerSupabaseClient();

  if (!supabase) {
    return null;
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("id, email, full_name, role")
    .eq("id", session.pid)
    .maybeSingle();

  if (error || !data || !isRole(data.role)) {
    if (error) console.error("readWorkspaceSession profile lookup failed", error.message);
    return null;
  }

  const realRole: Role = data.role;
  const canSwitchRoles = realRole === "admin" || canEmailSwitchRoles(data.email);
  const role: Role =
    session.viewAs && canSwitchRoles && allowDemoTools() ? session.viewAs : realRole;

  return {
    authId: data.id,
    profileId: data.id,
    email: data.email,
    fullName: data.full_name ?? "",
    role,
    realRole,
    source: "workspace",
    canSwitchRoles,
  };
}

function resolveRole(email: string, requestedRole: Role): Role {
  const adminEmails = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  if (adminEmails.includes(email)) {
    return "admin";
  }

  return requestedRole;
}

function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, storedHash: string) {
  const [salt, originalHash] = storedHash.split(":");

  if (!salt || !originalHash) {
    return false;
  }

  const derived = scryptSync(password, salt, 64);
  const original = Buffer.from(originalHash, "hex");

  if (derived.length !== original.length) {
    return false;
  }

  return timingSafeEqual(derived, original);
}

function ensurePasswordSupport(
  data: { password_hash?: string | null } | null,
  errorMessage: string | null,
) {
  if (
    errorMessage?.includes("password_hash") ||
    (data && !Object.prototype.hasOwnProperty.call(data, "password_hash"))
  ) {
    throw new Error(PASSWORD_SETUP_MESSAGE);
  }
}

function termsFields({
  termsAcceptedAt,
  termsVersion,
  isUkCompany,
  billingCountry,
  onboardingAnswers,
}: {
  termsAcceptedAt?: string | null;
  termsVersion?: string | null;
  isUkCompany?: boolean;
  billingCountry?: string | null;
  onboardingAnswers?: Record<string, unknown> | null;
}) {
  return {
    ...(termsAcceptedAt ? { terms_accepted_at: termsAcceptedAt } : {}),
    ...(termsVersion ? { terms_version: termsVersion } : {}),
    ...(typeof isUkCompany === "boolean" ? { is_uk_company: isUkCompany } : {}),
    ...(billingCountry !== undefined ? { billing_country: billingCountry || null } : {}),
    ...(onboardingAnswers ? { onboarding_answers: onboardingAnswers } : {}),
  };
}

function ensureTermsColumns(errorMessage: string | null) {
  if (
    errorMessage?.includes("terms_accepted_at") ||
    errorMessage?.includes("terms_version") ||
    errorMessage?.includes("is_uk_company") ||
    errorMessage?.includes("billing_country") ||
    errorMessage?.includes("onboarding_answers")
  ) {
    throw new Error(
      "Client terms / VAT columns are missing. Run supabase/client-terms-and-vat.sql, then try again.",
    );
  }
}
