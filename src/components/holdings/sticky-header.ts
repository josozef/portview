/**
 * Pinned headings for the holdings tables. The column headings stick under the sticky top nav (h-14
 * plus its 1px border), and each group header row (account or portfolio) sticks under them until the
 * next group's tbody takes over; each group must be its own <tbody>.
 *
 * Sticky needs the table container to stop clipping overflow, so from `lg` up the table scrolls with
 * the page; below that it keeps its own horizontal scroll and nothing pins. The table uses separate
 * borders drawn on the cells: collapsed row borders don't move with sticky rows and leave a
 * see-through strip.
 */
export const stickyHeaderContainer = "lg:overflow-visible";
export const stickyTable = "border-separate border-spacing-0 [&_td]:border-b [&_th]:border-b";
export const stickyHeader = "lg:bg-background lg:sticky lg:top-[calc(3.5rem+1px)] lg:z-10";

/** Group header rows: an opaque shade a little darker than row hover, pinned below the headings. */
export const groupHeaderRow =
  "[--group-row:color-mix(in_oklab,var(--foreground)_6%,var(--background))] bg-(--group-row) hover:bg-(--group-row) font-medium lg:sticky lg:top-[calc(3.5rem+1px+2.5rem)] lg:z-[5]";
