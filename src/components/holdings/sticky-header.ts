/**
 * Pin a table's column headings under the sticky top nav (h-14 plus its 1px border) while the page
 * scrolls. Sticky needs the table container to stop clipping overflow, so from `lg` up the table
 * scrolls with the page; below that it keeps its own horizontal scroll and the header scrolls away.
 * The bottom rule is a shadow because collapsed table borders don't stick.
 */
export const stickyHeaderContainer = "lg:overflow-visible";
export const stickyHeader =
  "lg:bg-background lg:sticky lg:top-[calc(3.5rem+1px)] lg:z-10 lg:[&_th]:shadow-[inset_0_-1px_0_var(--color-border)]";

/**
 * Group header rows (account or portfolio): an opaque shade a little darker than row hover, pinned
 * just under the column headings until the next group's tbody pushes it out. Each group must be its
 * own <tbody> so the row only sticks within its group.
 */
export const groupHeaderRow =
  "bg-[color-mix(in_oklab,var(--foreground)_6%,var(--background))] hover:bg-[color-mix(in_oklab,var(--foreground)_6%,var(--background))] font-medium lg:sticky lg:top-[calc(3.5rem+1px+2.5rem)] lg:z-[5] lg:[&_td]:shadow-[inset_0_-1px_0_var(--color-border)]";
