/** Settings for the AI portfolio read. Thresholds are fractions of total value unless noted. */

export const INSIGHTS_MODEL = "claude-opus-5-5";
/** Manual refreshes allowed per user, per scope, per day. */
export const DAILY_REFRESH_CAP = 3;
/** A generation still marked running after this long is treated as dead and may be claimed again. */
export const GENERATION_TIMEOUT_MS = 5 * 60_000;

/**
 * The global market portfolio (State Street, June 2024; Conventional Playbook S1) mapped to the app's
 * asset classes: equities = public equity 44.8 + private equity 5.0; bonds = government, credit,
 * securitized, EM, inflation-linked, high yield, private debt and convertibles; commodities = gold;
 * other = real estate.
 */
export const MARKET_PORTFOLIO = {
  equities: 0.498,
  bonds: 0.427,
  commodities: 0.036,
  other: 0.038,
  currencies: 0,
  cash: 0,
} as const;

export const THRESHOLDS = {
  /** A single holding above this share of value. */
  holdingPct: 0.1,
  /** A sector above this multiple of its benchmark weight. */
  sectorMultiple: 2,
  /** An asset class this far (absolute) from its market-portfolio weight. */
  classGap: 0.15,
  /** Portfolio volatility above this multiple of SPY's reads as risky. */
  volVsSpyHigh: 1.5,
  /** Portfolio volatility below this multiple of 60/40's reads as cautious. */
  volVs6040Low: 0.5,
  betaHigh: 1.3,
  betaLow: 0.5,
  /** Weights are rounded to this bucket for the staleness fingerprint. */
  fingerprintBucket: 0.02,
} as const;

/** True when the server can call the model. The insight UI hides otherwise. */
export function isInsightsConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}
