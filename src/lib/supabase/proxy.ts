import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { isPublicPath } from "@/lib/auth/paths";

import { isSupabaseConfigured, supabasePublishableKey, supabaseUrl } from "./env";

/**
 * Refreshes the Supabase auth session cookie on every request and redirects
 * signed-out users to /sign-in. This is an optimistic check; RLS and the
 * allowlist check in the (app) layout are the real gates.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  // Let the app run before Supabase env vars are set (e.g. first Vercel deploy).
  if (!isSupabaseConfigured) return response;

  const supabase = createServerClient(supabaseUrl!, supabasePublishableKey!, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  // Don't put code between createServerClient and getClaims(): it revalidates
  // the token and writes refreshed cookies onto `response`.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);
  const { pathname } = request.nextUrl;

  if (!signedIn && !isPublicPath(pathname)) return redirectKeepingCookies(request, response, "/sign-in");
  if (signedIn && pathname === "/sign-in") return redirectKeepingCookies(request, response, "/dashboard");

  return response;
}

/** Redirect while carrying over any refreshed auth cookies set on `response`. */
function redirectKeepingCookies(request: NextRequest, response: NextResponse, to: string) {
  const url = request.nextUrl.clone();
  url.pathname = to;
  url.search = "";
  const redirect = NextResponse.redirect(url);
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}
