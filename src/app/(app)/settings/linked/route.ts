import { NextResponse, type NextRequest } from "next/server";

import { syncUserConnection } from "@/lib/sync/run-for-user";

export const maxDuration = 300;

/** SnapTrade's connection portal returns here: sync with backfill, then go back to Settings. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const connectionId = searchParams.get("c");
  if (!connectionId) return NextResponse.redirect(`${origin}/settings`);
  try {
    const result = await syncUserConnection(connectionId, { backfill: true });
    const params = new URLSearchParams(
      result.ok
        ? { linked: "1", ...(result.historyAvailable === false ? { history: "0" } : {}) }
        : { error: result.error ?? "Sync failed" },
    );
    return NextResponse.redirect(`${origin}/settings?${params}`);
  } catch (e) {
    return NextResponse.redirect(`${origin}/settings?error=${encodeURIComponent(e instanceof Error ? e.message : "Sync failed")}`);
  }
}
