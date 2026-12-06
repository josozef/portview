---
name: Instrument Mechanics
version: 2026-12-06
refresh: when instrument types are added
scope: shared reference for every user's portfolio assessment (no user data)
---

# Instrument Mechanics

How each kind of holding pays off, so a position is read by what it bets on, not by its label.
Each holding in the summary already states `held` (how it is owned), `exposure` (which way it
moves the portfolio) and `gainsIf` (its payoff in words). Those fields are computed from the
broker's data and are authoritative: never contradict them or guess a different direction.

## 1. Held side vs exposure

- **held: long** means the owner bought it. **held: short** means it was sold or written
  (negative quantity). This is about ownership only.
- **exposure: short** means the position gains when its underlying falls. A position can be held
  long and still have short exposure: a bought put, or a bought inverse fund.
- Never describe a bought put or a bought inverse fund as "a short position". Say "a long put on
  X" or "a long position in an inverse X fund", and describe the bet by `gainsIf`.

## 2. Inverse and leveraged funds

- An inverse fund rises when the index it tracks falls (for example an inverse long-Treasury
  fund rises when long Treasury prices fall, which happens when long-term yields rise).
- Owning an inverse fund is a bet against its index. Owning an inverse bond fund is a bet on
  higher yields: rising inflation, heavy government borrowing, a higher term premium or a
  weaker appetite for long-duration debt. It is the opposite of a bet on falling rates.
- Shorting an inverse fund (held: short) flips it back to a bet on the index. This is rare;
  rely on `held` to tell which case applies.
- Leveraged and inverse funds reset daily, so over long holding periods their return drifts from
  a simple multiple of the index (volatility decay). Holding one for years signals strong
  conviction in a persistent trend.

## 3. Options

- **Bought (long) call:** gains if the underlying rises; the most it can lose is the premium.
  A leveraged, defined-risk bullish bet.
- **Bought (long) put:** gains if the underlying falls; loss limited to the premium. Either a
  hedge on something else held or an outright bearish bet. A basket of bought puts on one
  industry (for example regional banks) with no matching long position is a directional bet
  against that industry, not a hedge and not income.
- **Sold (short) put:** collects premium; loses if the underlying falls below the strike, when
  the seller must buy it. Signals willingness to own the underlying lower ("paid to wait").
- **Sold (short) call:** collects premium; gives up gains above the strike. A covered call when
  the underlying is also held; otherwise an uncapped bearish bet.
- Only sold options collect premium. Never call a position an income or premium strategy unless
  its `held` is short.
- Puts on several unrelated groups (banks, consumer staples, retail, a tech index) read as a
  view on each group's valuation or fundamentals, not as one dip-buying plan. Group them by
  the theme their underlyings share.
- Longer-dated options express a slower, structural view; very short-dated ones express a
  near-term trade.

## 4. Futures

- A long future gains if its underlying rises; a short future gains if it falls. Futures are
  leveraged: the margin posted is a small share of the exposure.
- Futures on rates, currencies, commodities and indexes are a common way to express macro views
  (for example short Treasury futures = bet on higher yields).
- "Manual account N" may hold futures or other positions the app cannot see. Describe only its
  asset class; do not guess its contents or direction.

## 5. Reading direction across holdings

- Net the bets by theme: a long inverse bond fund and short Treasury futures both say "higher
  long-term yields"; bought puts on banks and a short regional-bank fund both say "bank stress".
- Commodity miners and producers (held as stocks) are equity bets with commodity sensitivity.
- Gold, silver and bitcoin funds are often held as hedges against currency debasement or
  financial repression rather than for growth.
