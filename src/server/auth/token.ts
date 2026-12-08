import "server-only";
import { createHash, randomBytes } from "node:crypto";

// Session tokens (research R-07): a random 256-bit token lives only in the cookie;
// the database stores the SHA-256 hex of it as sessions.id.

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
