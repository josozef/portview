/**
 * Value / blend / growth for single stocks, in the spirit of Morningstar's style box:
 * a value score from how cheap the stock is (earnings, book, sales yields and dividend
 * yield) and a growth score from how fast it grows (revenue and earnings), each a
 * percentile rank against a reference universe (the S&P 500's own holdings). The style
 * is growth minus value; the reference universe's thirds set the value and growth cutoffs.
 */
export type StyleInputs = {
  trailing_pe: number | null;
  forward_pe: number | null;
  price_book: number | null;
  price_sales: number | null;
  dividend_yield: number | null;
  revenue_growth: number | null;
  earnings_growth: number | null;
};

export type Style = "value" | "blend" | "growth";
export const STYLES: Style[] = ["value", "blend", "growth"];

type Factors = { value: (number | null)[]; growth: (number | null)[] };

const inverse = (x: number | null) => (x !== null && x > 0 ? 1 / x : null);

function factors(s: StyleInputs): Factors {
  return {
    value: [inverse(s.forward_pe) ?? inverse(s.trailing_pe), inverse(s.price_book), inverse(s.price_sales), s.dividend_yield],
    growth: [s.revenue_growth, s.earnings_growth],
  };
}

/** Share of `sorted` strictly below x, plus half of the ties: 0..1. */
function percentile(sorted: number[], x: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  let ties = lo;
  while (ties < sorted.length && sorted[ties] === x) ties++;
  return sorted.length ? (lo + (ties - lo) / 2) / sorted.length : 0.5;
}

export type StyleModel = { classify: (s: StyleInputs) => Style | null };

/**
 * Build the model from the reference universe. A stock needs at least two value factors and
 * one growth factor to be classified. Null when the universe is too small to rank against.
 */
export function buildStyleModel(reference: StyleInputs[], minReference = 30): StyleModel | null {
  const refFactors = reference.map(factors);
  const columns = (pick: (f: Factors) => (number | null)[], n: number) =>
    Array.from({ length: n }, (_, i) =>
      refFactors
        .map((f) => pick(f)[i])
        .filter((v): v is number => v !== null && Number.isFinite(v))
        .sort((a, b) => a - b),
    );
  const valueCols = columns((f) => f.value, 4);
  const growthCols = columns((f) => f.growth, 2);

  const score = (f: Factors): number | null => {
    const rank = (vals: (number | null)[], cols: number[][]) =>
      vals.flatMap((v, i) => (v !== null && Number.isFinite(v) && cols[i].length >= minReference ? [percentile(cols[i], v)] : []));
    const v = rank(f.value, valueCols);
    const g = rank(f.growth, growthCols);
    if (v.length < 2 || g.length < 1) return null;
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    return mean(g) - mean(v);
  };

  const refScores = refFactors
    .map(score)
    .filter((x): x is number => x !== null)
    .sort((a, b) => a - b);
  if (refScores.length < minReference) return null;
  const lowCut = refScores[Math.floor(refScores.length / 3)];
  const highCut = refScores[Math.floor((2 * refScores.length) / 3)];

  return {
    classify: (s) => {
      const x = score(factors(s));
      if (x === null) return null;
      return x < lowCut ? "value" : x >= highCut ? "growth" : "blend";
    },
  };
}
