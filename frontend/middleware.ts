import { createServerClient as createCustomServerClient, type CookieToSet } from "./lib/auth/custom-server";
import { NextResponse, type NextRequest } from "next/server";

const HIDDEN = ["/dashboard", "/onboarding", "/explore", "/organization"];

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createCustomServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: CookieToSet[]) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => {
            supabaseResponse.cookies.set(name, value, options as Parameters<typeof supabaseResponse.cookies.set>[2]);
          });
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;

  // Screens from the earlier product are hidden while the simple flow launches.
  if (HIDDEN.some((route) => pathname === route || pathname.startsWith(`${route}/`))) {
    const url = request.nextUrl.clone();
    url.pathname = user ? "/apps" : "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  const isAuthRoute = pathname.startsWith("/auth");
  const isProtectedRoute =
    pathname.startsWith("/apps") ||
    pathname.startsWith("/projects") ||
    pathname.startsWith("/flows") ||
    pathname.startsWith("/executions") ||
    pathname.startsWith("/credentials") ||
    pathname.startsWith("/settings");

  if (isAuthRoute && user) {
    const nextPath = request.nextUrl.searchParams.get("redirect") || "/apps";
    const url = request.nextUrl.clone();
    url.pathname = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/apps";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (isProtectedRoute && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/login";

    if (pathname !== "/apps") {
      url.searchParams.set("redirect", pathname);
    }

    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/auth/:path*",
    "/dashboard/:path*",
    "/explore/:path*",
    "/explore",
    "/apps/:path*",
    "/apps",
    "/onboarding",
    "/projects/:path*",
    "/flows/:path*",
    "/executions/:path*",
    "/credentials/:path*",
    "/organization/:path*",
    "/settings/:path*",
  ],
};
