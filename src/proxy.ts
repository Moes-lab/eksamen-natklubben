import { NextResponse, type NextRequest } from "next/server";

// User experience only (research R-11): pages without a session cookie go to /login.
// The real access control happens in the API.
export function proxy(request: NextRequest) {
  if (request.cookies.has("session")) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  // Excludes /login, /api, Next internals and files with an extension (static assets).
  matcher: ["/((?!(?:login|api|_next)(?:/|$)|.*\\..*).*)"],
};
