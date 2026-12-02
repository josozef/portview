import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { routeFor, shouldCheckAllowlist } from "@/lib/auth/paths";

import { isSupabaseConfigured, supabasePublishableKey, supabaseUrl } from "./env";

/**
 * Refreshes the Supabase auth session cookie on every request, redirects
 * signed-out users to /sign-in, and signs out sessions whose email isn't on the
 * allowlist (spec §6.9; covers users created before the auth hook was enabled).
 * Runs for pages, server actions and route handlers alike. RLS stays the data gate.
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

  let allowed: boolean | null = null;
  if (signedIn) {
    if (shouldCheckAllowlist({ method: request.method, isRsc: request.headers.get("rsc") === "1" })) {
      const { data: ok, error } = await supabase.rpc("current_user_is_allowed");
      allowed = error ? null : ok === true;
    } else {
      allowed = true; // checked on the last full page load or action
    }
  }

  const decision = routeFor({ pathname, signedIn, allowed });
  if (decision === "next") return response;
  // signOut writes the cleared cookies onto `response`, which the redirect carries over.
  if (decision.signOut) await supabase.auth.signOut();
  return redirectKeepingCookies(request, response, decision.redirect);
}

/** Redirect while carrying over any refreshed auth cookies set on `response`. */
function redirectKeepingCookies(request: NextRequest, response: NextResponse, to: string) {
  const url = new URL(to, request.nextUrl.origin);
  const redirect = NextResponse.redirect(url);
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}
