import type { Parsed } from "@/lib/manual/inputs";

export type PortfolioLite = { id: string; name: string };

export const PORTFOLIO_NAME_MAX = 50;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parsePortfolioName(raw: string): Parsed<string> {
  const name = raw.trim();
  if (!name || name.length > PORTFOLIO_NAME_MAX) return { ok: false, error: `Enter a name of up to ${PORTFOLIO_NAME_MAX} characters.` };
  return { ok: true, value: name };
}

/** A portfolio select's value: blank means no portfolio. */
export function parsePortfolioId(raw: string): Parsed<string | null> {
  const id = raw.trim();
  if (!id) return { ok: true, value: null };
  return UUID.test(id) ? { ok: true, value: id } : { ok: false, error: "Choose a portfolio." };
}

/** Dashboard tabs: portfolios with at least one account, by name. */
export function portfolioTabs(portfolios: PortfolioLite[], accounts: { portfolio_id: string | null }[]): PortfolioLite[] {
  const used = new Set(accounts.map((a) => a.portfolio_id));
  return portfolios
    .filter((p) => used.has(p.id))
    .map(({ id, name }) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
