/**
 * Classes for a <Link> that contains <LinkPending />: it dims and pulses while its navigation
 * is pending. Kept out of the "use client" file so server components get the real string.
 */
export const pendingLinkClass = "has-[[data-link-pending]]:animate-pulse has-[[data-link-pending]]:opacity-60";
