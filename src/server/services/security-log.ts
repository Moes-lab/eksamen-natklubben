import "server-only";

// Security events for the operator (OWASP A09, T149): logins that succeed or fail, locked
// accounts, access denied and requests refused by the CSRF check. One line per event on the
// server's output, read with `docker compose logs app`. Never passwords, tokens or cookies.

/** Control characters (line breaks and the like) become "?", so a value cannot forge a log line. */
function withoutControlCharacters(text: string): string {
  return Array.from(text, (char) => {
    const code = char.charCodeAt(0);
    return code < 0x20 || code === 0x7f ? "?" : char;
  }).join("");
}

export function logSecurityEvent(message: string): void {
  console.warn(`${new Date().toISOString()} [security] ${withoutControlCharacters(message)}`);
}
