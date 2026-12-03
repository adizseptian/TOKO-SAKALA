import { createHmac, timingSafeEqual } from "node:crypto";
import type { IncomingMessage } from "node:http";

export const SESSION_COOKIE = "__Host-toko_sakala_session";
export const DEV_SESSION_COOKIE = "toko_sakala_session";
export const SESSION_TTL_SECONDS = 12 * 60 * 60;

function signature(value: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(value, "utf8").digest();
}

export function isHttpsRequest(request: IncomingMessage): boolean {
  const forwardedProto = request.headers["x-forwarded-proto"];
  const proto = (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto)
    ?.split(",")[0]
    ?.trim()
    ?.toLowerCase();
  if (proto === "https") return true;
  const forwarded = request.headers.forwarded;
  const forwardedValue = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  if (typeof forwardedValue === "string" && /\bproto=https\b/i.test(forwardedValue)) return true;
  const origin = request.headers.origin;
  if (typeof origin === "string" && origin.toLowerCase().startsWith("https://")) return true;
  const referer = request.headers.referer;
  if (typeof referer === "string" && referer.toLowerCase().startsWith("https://")) return true;
  if (proto === "http") return false;
  return Boolean((request.socket as { encrypted?: boolean } | undefined)?.encrypted);
}

export function ownerKeyMatches(supplied: unknown, expected: string): boolean {
  if (typeof supplied !== "string") return false;
  const candidate = Buffer.from(supplied.trim(), "utf8");
  const secret = Buffer.from(expected.trim(), "utf8");
  if (candidate.length === 0 || candidate.length !== secret.length) return false;
  return timingSafeEqual(candidate, secret);
}

export function createSessionToken(secret: string, nowSeconds = Math.floor(Date.now() / 1000)): string {
  const payload = Buffer.from(JSON.stringify({
    sub: "owner",
    exp: nowSeconds + SESSION_TTL_SECONDS,
  }), "utf8").toString("base64url");
  return `${payload}.${signature(payload, secret).toString("base64url")}`;
}

function getCookie(request: IncomingMessage, name: string): string | null {
  const cookieHeader = request.headers.cookie;
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const index = part.indexOf("=");
    if (index >= 0 && part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return null;
}

export function isOwnerSessionValid(
  request: IncomingMessage,
  secret: string | undefined,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  if (!secret?.trim()) return false;
  const token = getCookie(request, SESSION_COOKIE) || getCookie(request, DEV_SESSION_COOKIE);
  if (!token) return false;
  const [payload, suppliedSignature, extra] = token.split(".");
  if (!payload || !suppliedSignature || extra) return false;
  try {
    const expected = signature(payload, secret.trim());
    const supplied = Buffer.from(suppliedSignature, "base64url");
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return false;
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { sub?: unknown; exp?: unknown };
    return decoded.sub === "owner" && Number.isSafeInteger(decoded.exp) && Number(decoded.exp) > nowSeconds;
  } catch {
    return false;
  }
}

export function sessionCookie(token: string, maxAge = SESSION_TTL_SECONDS, isHttps = true): string {
  if (isHttps) {
    return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAge}`;
  }
  return `${DEV_SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}
