---
name: Macro Lenses
version: 2026-12-06b
refresh: yearly
scope: shared reference for every user's portfolio assessment (no user data)
---

# Macro Lenses

A neutral map for placing a portfolio's bets, built on the growth and inflation quadrants that
macro funds use (Bridgewater's All Weather framing is the best-known example). It says which
environments a portfolio is built to do well in. It is not a forecast and it favours no view:
use it to place the holdings, never to judge whether the bet is right.

## 1. The four quadrants

Every asset does best when growth and inflation surprise in a particular direction relative to
what markets already expect.

| Quadrant | Tends to do well | Tends to do poorly |
|---|---|---|
| Rising growth | Stocks (especially cyclicals, small caps), corporate and high-yield credit, industrial metals, emerging markets | Long government bonds, defensives |
| Falling growth | Long government bonds, defensive stocks (staples, utilities, health care), quality, cash | Cyclicals, credit, industrial metals |
| Rising inflation | Commodities (energy, metals, agriculture), inflation-linked bonds, gold, value and real-asset stocks, short duration, inverse bond funds | Long nominal bonds, long-duration growth stocks |
| Falling inflation | Long nominal bonds, long-duration growth stocks | Commodities, inflation-linked bonds, real assets |

The combinations are often named:

- **Goldilocks** (rising growth, falling inflation): stocks, especially growth, and bonds both do well.
- **Reflation / overheating** (rising growth, rising inflation): commodities, value, cyclicals, emerging markets.
- **Stagflation** (falling growth, rising inflation): commodities, gold, short duration, cash; stocks and long bonds both struggle.
- **Deflationary bust / disinflationary slowdown** (falling growth, falling inflation): long government bonds, cash, defensives.

## 2. How to place a portfolio

- Place each holding by `gainsIf` and asset class, then weight by size. Bearish positions count
  for the opposite quadrant (a bought put on cyclicals leans toward falling growth; a long
  inverse bond fund leans toward rising inflation or rising yields).
- Say which quadrant or quadrants the portfolio leans toward, and how strongly (a tilt vs a
  concentrated bet).
- Note which quadrant would hurt it most. A balanced portfolio holds something that does well
  in each; a conventional 60/40 is built mostly for growth and falling inflation.
- A portfolio can hedge one quadrant while betting on another; say so rather than forcing one label.

## 3. Secondary dials

Use these only when the holdings clearly express them.

- **Rates and the yield curve:** short duration or inverse bond funds bet on higher yields; long
  duration bets on lower yields. Betting on long yields rising faster than short ones is a bet
  on a steeper curve (a higher term premium).
- **Credit cycle:** high-yield credit, banks and leveraged companies do well when credit is easy
  and poorly when lending tightens or debt must be refinanced at higher rates. Bearish positions
  on lenders or indebted sectors express a credit-stress view.
- **Liquidity and risk appetite:** in stress, money moves toward what is seen as safe, which can
  leave those assets richly valued. Bets against expensive groups while holding cheaper ones
  express a view that valuations will converge, not a general view on the economy.
- **Currency:** gold, silver and bitcoin are often held as hedges against currency debasement or
  negative real rates. Non-US holdings can express a weaker-dollar view.
- **Valuation and style:** value vs growth, small vs large and US vs rest of world tilts express
  a view that today's leaders are priced above the rest.

## 4. Themes

Name an industry theme (for example energy, metals, electrification or crypto) only when
several holdings share it, and say how large it is. Describe a fund by what it holds, not by
the story in its marketing.
