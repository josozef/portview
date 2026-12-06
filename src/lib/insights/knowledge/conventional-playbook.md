---
name: Conventional Playbook
version: 2026-12-05
refresh: yearly
scope: shared reference for every user's portfolio assessment (no user data)
---

# Conventional Playbook

How mainstream advisors, target-date funds and modern portfolio theory (MPT) build and judge a
portfolio. The insights model may quote a number only if it appears here (with its source) or in the
user's computed data. Status: **first draft, researched 2026-12-05; review before release.**

## 1. The MPT baseline: the global market portfolio

MPT's "market portfolio" holds every investable asset in proportion to its market value. It is the
neutral, no-opinion reference point: any deviation from it is an active bet.

Global multi-asset market portfolio, June 2024, USD 175.0 trillion [S1]:

| Asset class | Weight |
|---|---|
| Equity (public) | 44.8% |
| Government bonds | 21.0% |
| Investment-grade credit | 9.2% |
| Securitized debt | 5.0% |
| Private equity | 5.0% |
| Emerging-market debt | 3.9% |
| Real estate | 3.8% |
| Gold | 3.6% |
| Inflation-linked bonds | 1.5% |
| High-yield bonds | 1.0% |
| Private debt | 0.9% |
| Convertibles | 0.2% |

- Bonds are about 42% of the total; equity has ranged 35-45% since 2008 (peak about 59% in 2000) [S1].
- State Street's forward estimate for this portfolio: about 5.3% a year over 10+ years with about
  8.3% standard deviation [S1]. Treat as a forecast, not history.
- Within equity, the app's own sector and region baselines come from SPY / world-index weights
  computed nightly, not from this file.

## 2. How advisors actually allocate

- **60/40 is the archetype.** 60% stocks / 40% bonds, rebalanced about yearly, broad index funds.
- **Long-run 60/40 record (1901-2022, real, annually rebalanced)** [S2]:
  US: 4.89% a year, 13.46% volatility, Sharpe 0.32, worst drawdown -44.88%.
  World: 3.99% a year, 13.29% volatility, Sharpe 0.25, worst drawdown -64.00%.
  Global 60/40, 2004-2022: 4.00% a year, 11.89% volatility, Sharpe 0.45, worst drawdown -23.77%.
- **2022 broke the hedge.** Real stock and bond returns were negative in almost every major market,
  so 60/40 did not protect investors that year; in 2008 bonds rose while stocks fell [S2].
- **Advisor recommendations by risk tolerance** (survey, 65-year-old retired couple) [S3]:
  average stock allocation 48% for moderate risk tolerance (standard deviation 18 points), 30% for low.
  These match Morningstar's moderate (48%) and conservative (32%) Lifetime Allocation glide paths.
  Clients' actual allocations track the advisor's recommendation more than their own wishes [S3].
- **Target-date glide path (Vanguard)** [S4]: about 90% stocks / 10% bonds at age 25, 50/50 at 65,
  30/70 seven years after the target date. Building blocks: US stocks, international stocks, US
  investment-grade bonds, hedged international bonds, inflation-protected bonds, T-bills.

## 3. What advisors call diversification

- Spread across asset classes (stocks, bonds, cash), then within them (US and international,
  large/mid/small, growth and value, sectors), mostly through broad index funds.
- Rebalance back to target on a schedule or when a class drifts.
- Commodities, gold, crypto and leveraged or inverse products are usually small or absent in a
  conventional plan; the market portfolio itself holds gold at 3.6% and no crypto [S1].

## 4. Concentration rules of thumb

- A single position above **about 10% of investable assets** is the common trigger for a closer
  look; a volatile stock is a concern at 10%, a steady dividend payer perhaps only at 20-30% [S5].
- 15% of wealthy investors hold a single stock worth at least 10% of their net worth [S5].

## 5. Why most advisors index: active rarely wins

Share of US active funds that trailed their benchmark, to Dec 31, 2025 [S6]:

| Category | 1 yr | 5 yr | 10 yr | 20 yr |
|---|---|---|---|---|
| All domestic equity | 79.8% | 91.5% | 90.4% | 95.0% |
| Large cap (vs S&P 500) | 78.8% | 89.0% | 85.6% | 92.9% |
| Small cap (vs S&P 600) | 40.7% | 62.7% | 76.0% | 90.3% |

- Winners rarely repeat: of large-cap funds in the top quartile at the start of 2022, none were still
  top quartile two years later; across all domestic equity categories, none stayed top quartile over
  four years from Dec 2020 [S7].

## Sources

- [S1] State Street Global Advisors, "Global Market Portfolio 2024" (data to June 28, 2024).
  https://ssga.com/us/en/institutional/insights/global-market-portfolio-2024
- [S2] Pham, Cui and Ruthbah, "The Performance of the 60/40 Portfolio: A Historical Perspective",
  CFA Institute Research Foundation, Feb 2025.
  https://rpc.cfainstitute.org/sites/default/files/docs/research-reports/monash-report-1_performance-of-the-6040_online.pdf
- [S3] Aubry and Yin, "What Stock Allocations Do Advisors Suggest and Does It Impact Clients?",
  Center for Retirement Research at Boston College, IB 25-19, Sep 16, 2025.
  https://crr.bc.edu/what-stock-allocations-do-advisors-suggest-and-does-it-impact-clients/
- [S4] Vanguard, Target Retirement fund glide path table (data as of Dec 31, 2025).
  https://workplace.vanguard.com/content/dam/inst/iig-transformation/tdf/TDF_table_2026.pdf
- [S5] LPL Financial, "Why Concentrated Stock Positions Are Hard to Find and Delicate to Handle"
  (updated Oct 1, 2026).
  https://www.lpl.com/join-lpl/why-choose-lpl/news-and-insights/why-concentrated-stock-positions-are-hard-to-find-delicate-to-handle.html
- [S6] S&P Dow Jones Indices, SPIVA U.S. Scorecard Year-End 2025.
  https://spglobal.com/spdji/en/documents/spiva/spiva-us-year-end-2025.pdf
- [S7] S&P Dow Jones Indices, U.S. Persistence Scorecard (year-end 2024).
  https://www.spglobal.com/spdji/en/spiva/article/us-persistence-scorecard

## Gaps to fill before release

- US vs international split inside a typical advisor equity sleeve (home bias figure).
- Typical advisor cash and rebalancing-band norms, from a primary survey.
