import { THRESHOLDS } from "./config";
import type { InsightInput } from "./summary";

export type GuardrailGap = {
  /** `${kind}:${key}`, unique within one input. */
  id: string;
  kind: "class" | "sector" | "holding" | "volatility" | "beta";
  key: string;
  /** The portfolio's figure: a weight (fraction), a volatility or a beta. */
  pct: number;
  /** What it is compared with, in the same unit; null when there is none. */
  reference: number | null;
  severity: "info" | "warn";
  direction: "over" | "under" | "risky" | "cautious";
};

type Base = Omit<InsightInput, "gaps">;

const gap = (g: Omit<GuardrailGap, "id">): GuardrailGap => ({ id: `${g.kind}:${g.key}`, ...g });

/**
 * Deterministic checks the model only explains, never invents: concentration in one holding or sector,
 * asset classes far from the global market portfolio, and volatility or beta far from the benchmarks.
 */
export function computeGaps(input: Base): GuardrailGap[] {
  const out: GuardrailGap[] = [];
  if (input.holdings.length === 0) return out;

  // Concentration is about single companies (direct or through funds), not diversified funds like VTI.
  for (const h of input.topExposures) {
    if (h.pct > THRESHOLDS.holdingPct) {
      out.push(gap({ kind: "holding", key: h.symbol, pct: h.pct, reference: THRESHOLDS.holdingPct, severity: "warn", direction: "over" }));
    }
  }

  for (const s of input.sectors) {
    if (s.benchmarkPct !== null && s.benchmarkPct > 0 && s.pct > s.benchmarkPct * THRESHOLDS.sectorMultiple) {
      out.push(gap({ kind: "sector", key: s.key, pct: s.pct, reference: s.benchmarkPct, severity: "warn", direction: "over" }));
    }
  }

  for (const c of input.classes) {
    if (c.marketPortfolio === null) continue;
    const diff = c.pct - c.marketPortfolio;
    if (Math.abs(diff) >= THRESHOLDS.classGap) {
      out.push(gap({ kind: "class", key: c.key, pct: c.pct, reference: c.marketPortfolio, severity: "warn", direction: diff > 0 ? "over" : "under" }));
    }
  }

  const stats = (id: string) => input.risk.find((r) => r.id === id)?.stats ?? null;
  const mine = stats("portfolio");
  const spy = stats("SPY");
  const balanced = stats("60/40");
  if (mine?.volatility != null) {
    if (spy?.volatility != null && mine.volatility > spy.volatility * THRESHOLDS.volVsSpyHigh) {
      out.push(gap({ kind: "volatility", key: "portfolio", pct: mine.volatility, reference: spy.volatility, severity: "warn", direction: "risky" }));
    } else if (balanced?.volatility != null && mine.volatility < balanced.volatility * THRESHOLDS.volVs6040Low) {
      out.push(gap({ kind: "volatility", key: "portfolio", pct: mine.volatility, reference: balanced.volatility, severity: "info", direction: "cautious" }));
    }
  }
  if (mine?.beta != null) {
    if (mine.beta > THRESHOLDS.betaHigh) {
      out.push(gap({ kind: "beta", key: "portfolio", pct: mine.beta, reference: 1, severity: "warn", direction: "risky" }));
    } else if (mine.beta < THRESHOLDS.betaLow) {
      out.push(gap({ kind: "beta", key: "portfolio", pct: mine.beta, reference: 1, severity: "info", direction: "cautious" }));
    }
  }
  return out;
}
