"use client";

import { useEffect, useRef, useState } from "react";

/** The element's rendered width in px (0 until measured), kept current on resize. */
export function useRenderedWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/**
 * Which text lines fit in a tile of this size (px). Lines are ~18px plus 16px padding; a
 * line that would be cut through the middle is left out instead.
 */
export function tileLines(widthPx: number, heightPx: number): 0 | 1 | 2 | 3 {
  if (widthPx < 56) return 0;
  const lines = Math.floor((heightPx - 16) / 18);
  return Math.max(0, Math.min(3, lines)) as 0 | 1 | 2 | 3;
}
