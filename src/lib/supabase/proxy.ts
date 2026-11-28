import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { isSupabaseConfigured, supabasePublishableKey, supabaseUrl } from "./env";

/**
 * Refreshes the Supabase auth session cookie on every request.
 * Route protection (redirecting signed-out users) gets added here once auth
 * pages exist.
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
  await supabase.auth.getClaims();

  return response;
}
