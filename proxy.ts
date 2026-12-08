import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic redirect only: sends visitors without a session cookie to the
 * sign-in page. The real check (valid session + allowlisted email) runs on
 * the server in requireAdmin() for every admin page and action.
 */
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    const signIn = new URL("/admin/sign-in", request.url);
    const next = request.nextUrl.pathname + request.nextUrl.search;
    if (next !== "/admin") signIn.searchParams.set("next", next);
    return NextResponse.redirect(signIn);
  }
  return NextResponse.next();
}

export const config = {
  // Admin pages, except the signed-out ones.
  matcher: [
    "/admin",
    "/admin/((?!sign-in|sign-up|forgot-password|reset-password|verify-email).*)",
  ],
};
