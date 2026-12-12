import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { hasClerkEnv } from "@/lib/auth";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session-token";
const isProtectedRoute = createRouteMatcher([
  "/dashboard(.*)",
  "/client(.*)",
  "/writer",
  "/writer/(.*)",
  "/admin(.*)",
]);

const clerkProxy = clerkMiddleware(async (auth, req) => {
  if (isProtectedRoute(req)) {
    await auth.protect();
  }
});

export default async function proxy(request: NextRequest, event: NextFetchEvent) {
  if (hasClerkEnv()) {
    return clerkProxy(request, event);
  }

  const { pathname } = request.nextUrl;
  const isProtected =
    pathname === "/dashboard" ||
    pathname.startsWith("/client") ||
    pathname === "/writer" ||
    pathname.startsWith("/writer/") ||
    pathname.startsWith("/admin");

  // Signature and expiry only (no DB here). Pages and actions still check the
  // profile server-side through getCurrentAppUser; this just bounces forged,
  // expired or old unsigned cookies early and clears them.
  if (isProtected) {
    const rawSession = request.cookies.get(SESSION_COOKIE)?.value;
    const session = await verifySessionToken(rawSession);

    if (!session) {
      const response = NextResponse.redirect(new URL("/sign-in", request.url));
      if (rawSession) response.cookies.delete(SESSION_COOKIE);
      return response;
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
