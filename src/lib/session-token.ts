/**
 * Signed session tokens for the `penned-session` cookie.
 *
 * Format: `v1.<base64url(json payload)>.<base64url(HMAC-SHA256)>`, signed with the
 * server-only `SESSION_SECRET`. The payload carries only the profile id, an expiry and
 * an optional "Test as role" view. Email, name and the real role are always reloaded
 * from `profiles`, never taken from the cookie.
 *
 * This module uses Web Crypto only and must not import `next/headers`, so `proxy.ts`
 * can use it too.
 */
import { isRole, type Role } from "@/lib/types";

export const SESSION_COOKIE = "penned-session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

const TOKEN_VERSION = "v1";
const MIN_SECRET_LENGTH = 32;

export type SessionPayload = {
  /** profiles.id */
  pid: string;
  /** Expiry, seconds since epoch. */
  exp: number;
  /** "Test as role" view. Honoured only for switch-capable accounts in demo environments. */
  viewAs?: Role;
};

export class SessionSecretError extends Error {
  constructor() {
    super(
      `SESSION_SECRET is missing or shorter than ${MIN_SECRET_LENGTH} characters, so sign-in is disabled.`,
    );
    this.name = "SessionSecretError";
  }
}

function getSecret(): string | null {
  const secret = process.env.SESSION_SECRET ?? "";
  return secret.length >= MIN_SECRET_LENGTH ? secret : null;
}

const encoder = new TextEncoder();
let cachedKey: { secret: string; key: Promise<CryptoKey> } | null = null;

function getKey(secret: string) {
  if (!cachedKey || cachedKey.secret !== secret) {
    cachedKey = {
      secret,
      key: crypto.subtle.importKey(
        "raw",
        encoder.encode(secret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign", "verify"],
      ),
    };
  }
  return cachedKey.key;
}

function toBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]*$/.test(value)) return null;
  try {
    const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

export async function signSessionToken(
  input: { profileId: string; viewAs?: Role | null },
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<string> {
  const secret = getSecret();
  if (!secret) throw new SessionSecretError();

  const payload: SessionPayload = { pid: input.profileId, exp: nowSeconds + SESSION_MAX_AGE_SECONDS };
  if (input.viewAs) payload.viewAs = input.viewAs;

  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const signingInput = `${TOKEN_VERSION}.${body}`;
  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", await getKey(secret), encoder.encode(signingInput)),
  );
  return `${signingInput}.${toBase64Url(signature)}`;
}

/** Returns the payload when the token is correctly signed and unexpired, otherwise null. */
export async function verifySessionToken(
  token: string | undefined | null,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<SessionPayload | null> {
  const secret = getSecret();
  if (!secret || !token) return null;

  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== TOKEN_VERSION) return null;

  const signature = fromBase64Url(parts[2]);
  // HMAC-SHA256 is 32 bytes; crypto.subtle.verify compares in constant time.
  if (!signature || signature.length !== 32) return null;

  const valid = await crypto.subtle.verify(
    "HMAC",
    await getKey(secret),
    signature,
    encoder.encode(`${parts[0]}.${parts[1]}`),
  );
  if (!valid) return null;

  const bodyBytes = fromBase64Url(parts[1]);
  if (!bodyBytes) return null;

  try {
    const parsed = JSON.parse(new TextDecoder().decode(bodyBytes)) as Partial<SessionPayload>;
    if (typeof parsed.pid !== "string" || !parsed.pid) return null;
    if (typeof parsed.exp !== "number" || parsed.exp <= nowSeconds) return null;
    return {
      pid: parsed.pid,
      exp: parsed.exp,
      ...(isRole(parsed.viewAs) ? { viewAs: parsed.viewAs } : {}),
    };
  } catch {
    return null;
  }
}
