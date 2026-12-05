export type Tile<T> = T & { x: number; y: number; w: number; h: number };

/**
 * Squarified treemap (Bruls, Huizing, van Wijk) for a width × height box. Items with a value
 * of zero or less are dropped. Output positions and sizes are percentages of the box (0–100).
 */
export function squarify<T extends { value: number }>(items: T[], width: number, height: number): Tile<T>[] {
  const positive = items.filter((it) => it.value > 0).sort((a, b) => b.value - a.value);
  const total = positive.reduce((s, it) => s + it.value, 0);
  if (!total || width <= 0 || height <= 0) return [];
  const scale = (width * height) / total;
  const queue = positive.map((item) => ({ item, area: item.value * scale }));
  const out: Tile<T>[] = [];
  let x = 0;
  let y = 0;
  let w = width;
  let h = height;

  const worst = (row: { area: number }[], side: number) => {
    const sum = row.reduce((s, r) => s + r.area, 0);
    const max = Math.max(...row.map((r) => r.area));
    const min = Math.min(...row.map((r) => r.area));
    return Math.max((side * side * max) / (sum * sum), (sum * sum) / (side * side * min));
  };

  const place = (row: { item: T; area: number }[]) => {
    const sum = row.reduce((s, r) => s + r.area, 0);
    if (w >= h) {
      const colW = sum / h;
      let cy = y;
      for (const r of row) {
        const rh = r.area / colW;
        out.push({ ...r.item, x: (x / width) * 100, y: (cy / height) * 100, w: (colW / width) * 100, h: (rh / height) * 100 });
        cy += rh;
      }
      x += colW;
      w -= colW;
    } else {
      const rowH = sum / w;
      let cx = x;
      for (const r of row) {
        const rw = r.area / rowH;
        out.push({ ...r.item, x: (cx / width) * 100, y: (y / height) * 100, w: (rw / width) * 100, h: (rowH / height) * 100 });
        cx += rw;
      }
      y += rowH;
      h -= rowH;
    }
  };

  let row: { item: T; area: number }[] = [];
  while (queue.length) {
    const side = Math.min(w, h);
    const next = queue[0];
    if (!row.length || worst([...row, next], side) <= worst(row, side)) {
      row.push(next);
      queue.shift();
    } else {
      place(row);
      row = [];
    }
  }
  if (row.length) place(row);
  return out;
}
