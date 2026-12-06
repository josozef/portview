import type { InsightContent } from "./schema";

const NUMBER = /-?\d[\d,]*(?:\.\d+)?%?/g;

const canon = (n: number) => String(Number(n.toFixed(4)));

/** Mix names like "60/40" and source ids like [S2] are labels, not figures. */
const LABELS = /\b\d+\/\d+\b|\[[A-Z]+\d+\]/g;

function tokens(text: string): string[] {
  return text.replace(LABELS, " ").match(NUMBER) ?? [];
}

/** Every way a source number may legitimately appear in prose: as written, rounded, and a fraction shown as a percent. */
function allowedForms(sources: string[]): Set<string> {
  const allowed = new Set<string>();
  for (const t of sources.flatMap(tokens)) {
    const v = Math.abs(Number(t.replace(/[,%]/g, "")));
    if (!Number.isFinite(v)) continue;
    for (const x of [v, v * 100]) {
      allowed.add(canon(x));
      for (let d = 0; d <= 2; d++) allowed.add(canon(Number(x.toFixed(d))));
    }
  }
  return allowed;
}

/** Numbers in the model's text that appear in none of the sources (the summary and the knowledge). */
export function ungroundedNumbers(content: InsightContent, sources: string[]): string[] {
  const text = [
    content.headline,
    content.philosophy,
    ...content.tactical,
    ...content.scorecard,
    ...content.guardrails.flatMap((g) => [g.title, g.detail]),
    ...content.allocation.map((a) => a.note),
    content.riskNote,
    content.allocationNote,
  ].join("\n");
  const allowed = allowedForms(sources);
  const out: string[] = [];
  for (const t of tokens(text)) {
    const isPct = t.endsWith("%");
    const v = Math.abs(Number(t.replace(/[,%]/g, "")));
    if (!Number.isFinite(v)) continue;
    if (!isPct && Number.isInteger(v) && (v < 10 || (v >= 1900 && v <= 2100))) continue;
    if (!allowed.has(canon(v))) out.push(t);
  }
  return [...new Set(out)];
}
