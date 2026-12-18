import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic auth guard — Next.js 16 calls this **Proxy** (it was Middleware
 * before). It answers before the request reaches the app.
 *
 * It is deliberately shallow: it only checks that a session cookie exists and
 * bounces private routes away. Real authorization stays where it belongs, in
 * every route handler and page (`requireUser()` / `getCurrentUser()`), because
 * a cookie being *present* says nothing about it being *valid*. This just makes
 * it impossible to forget a guard on a new page.
 *
 * Runs on the edge runtime, so it must not import anything that touches the
 * database or bcrypt — hence the cookie name being repeated here instead of
 * imported from `src/lib/auth.ts`.
 */
const SESSION_COOKIE = "rg_session";

/** Prefixes of routes that only make sense once signed in. */
const PRIVATE_PREFIXES = [
  "/dashboard",
  "/contracts",
  "/notifications",
  "/profile",
];

/**
 * API routes that require a session. Everything else under `/api` is public on
 * purpose: `/api/auth/*` is how you sign in, `GET /api/users/alias` runs while
 * signing up (there is no session yet) and `/api/cron/*` authenticates with a
 * bearer secret of its own.
 */
const PRIVATE_API = ["/api/contracts", "/api/users/lookup", "/api/users/wallet"];

function isPrivate(pathname: string, prefixes: string[]): boolean {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const needsSession =
    isPrivate(pathname, PRIVATE_PREFIXES) || isPrivate(pathname, PRIVATE_API);
  if (!needsSession) return NextResponse.next();

  if (request.cookies.get(SESSION_COOKIE)?.value) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "You need to sign in", code: "signInRequired" },
      { status: 401 },
    );
  }

  // Send the visitor back where they were headed after signing in.
  const login = new URL("/login", request.url);
  login.searchParams.set("next", pathname);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/contracts/:path*",
    "/notifications/:path*",
    "/profile/:path*",
    "/api/contracts/:path*",
    "/api/users/lookup",
    "/api/users/wallet",
  ],
};
