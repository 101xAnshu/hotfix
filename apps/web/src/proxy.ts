import { type NextRequest, NextResponse } from "next/server";

// Better Auth session cookie (`__Secure-` prefixed on HTTPS).
const SESSION_COOKIES = ["hotfix.session_token", "__Secure-hotfix.session_token"];
const APP_ROUTES = ["/overview", "/incidents", "/projects", "/settings", "/onboarding"];
const AUTH_ROUTES = ["/login", "/signup"];

/**
 * Optimistic auth redirects based on cookie presence only.
 * The API validates the session on every request; this just avoids flashing pages.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSession = SESSION_COOKIES.some((c) => request.cookies.has(c));

  if (!hasSession && APP_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`))) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  if (hasSession && AUTH_ROUTES.includes(pathname)) {
    return NextResponse.redirect(new URL("/overview", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/overview/:path*",
    "/incidents/:path*",
    "/projects/:path*",
    "/settings/:path*",
    "/onboarding/:path*",
    "/login",
    "/signup",
  ],
};
