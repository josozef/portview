"use client";

import { useLinkStatus } from "next/link";

/**
 * Put inside a <Link> that has `pendingLinkClass` (link-pending-class.ts): while that link's navigation is pending,
 * the link dims and pulses. Always rendered and hidden, so it causes no layout shift.
 */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return <span hidden data-link-pending={pending || undefined} />;
}

