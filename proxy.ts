import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/services/local/session-cookie";

// Send signed-in admins straight to the dashboard, so the login page is never
// downloaded or painted for them. If the hint is stale, /admin redirects back
// after clearing it.
export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.redirect(new URL("/admin", request.url));
  }
  return NextResponse.next();
}

export const config = { matcher: "/" };
