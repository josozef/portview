import { Check, CalendarClock, FileText, FolderTree, KeyRound, PencilLine, Sunset } from "lucide-react";
import type { Metadata } from "next";
import type { StaticImageData } from "next/image";
import Link from "next/link";

import { Screenshot, screenshots } from "@/components/marketing/screenshot";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Features",
  description:
    "A tour of PortSniper: time-weighted returns and risk against benchmarks, diversification that looks inside your funds, an AI read of your portfolio, holdings across every account, dividend income, and cash-flow review.",
};

type Feature = { id: string; eyebrow: string; title: string; body: string; points: string[]; image: StaticImageData; alt: string };

const FEATURES: Feature[] = [
  {
    id: "performance",
    eyebrow: "Performance",
    title: "Your real return, and the risk behind it",
    body: "Your time-weighted return sits at the top next to the market, with a value chart beside it and a risk table that shows what that return cost you.",
    points: [
      "Time-weighted returns, net of deposits and withdrawals, for YTD, 1Y and since start, plus 3Y and 5Y once your history covers them",
      "Value chart in dollars, with the S&P 500, Nasdaq-100 and a 60/40 mix on a percent axis over the same dates",
      "Sharpe, Sortino, standard deviation, max drawdown, beta and alpha, next to the same figures for each benchmark",
      "Switch between all accounts and the portfolios you define",
    ],
    image: screenshots.dashboard,
    alt: "Dashboard with a YTD return against benchmarks, a value chart with benchmark lines, and a risk table beside a Sharpe ratio chart",
  },
  {
    id: "diversification",
    eyebrow: "Diversification",
    title: "See what you really own",
    body: "Funds hide what's inside them. PortSniper looks through your ETFs and mutual funds to show your true mix of assets, sectors, regions and companies.",
    points: [
      "Asset allocation as a treemap; hover over a tile to see the holdings in it",
      "Long, short, net and gross exposure, with puts and inverse funds counted as short",
      "Sector exposure with your over- and underweights against the S&P 500",
      "Equity style box: large, mid and small by value, blend and growth",
      "Top exposures that add what your funds own to the stocks you hold directly, plus regional exposure",
    ],
    image: screenshots.diversification,
    alt: "Asset allocation treemap, long and short exposure, sector exposure against the S&P 500, an equity style box, top exposures and regional exposure",
  },
  {
    id: "portfolio-read",
    eyebrow: "AI portfolio read",
    title: "What your holdings say about you",
    body: "An AI model reads your holdings and describes, in plain language, the view of the world they express. Then it scores the portfolio against the market, conventional portfolios and top performers.",
    points: [
      "A one-line headline, a short philosophy read and a scorecard",
      "Short notes on the dashboard, and flags where you're far from a market-weighted mix",
      "Insight, not advice: no buy or sell calls and no forecasts",
      "The model sees symbols, asset classes and percentages, never dollar amounts, account numbers or your name. You can turn it off in Settings",
    ],
    image: screenshots.insights,
    alt: "Portfolio read card with a headline, a philosophy paragraph and a three-line scorecard",
  },
  {
    id: "holdings",
    eyebrow: "Holdings",
    title: "Every position, every account",
    body: "One table for everything you own, with asset class, sector, market value, cost basis, unrealized gain and weight in the portfolio.",
    points: [
      "Group by account or portfolio, or see one flat list",
      "Set an asset class right in the table; anything without one is flagged, never guessed",
      "Options show the underlying, strike, expiration and days to expiry",
      "Short positions and short options are handled, not hidden",
      "Account totals include cash so the numbers add up",
    ],
    image: screenshots.holdings,
    alt: "Holdings table grouped by account, listing ETFs, stocks and options with asset class, sector, market value, cost basis and unrealized gain",
  },
  {
    id: "dividends",
    eyebrow: "Dividends",
    title: "See the income your portfolio pays",
    body: "Dividends received are pulled from your brokers, and payout history fills in the rest, so you can see what came in and what's coming.",
    points: [
      "Yield and yield on cost for every dividend payer",
      "Estimated annual income at your current share counts",
      "Received this year plus an estimate for the rest of the year and next year",
    ],
    image: screenshots.dividends,
    alt: "Dividend view with yearly received and estimated totals and a table of yield, yield on cost and estimated income",
  },
  {
    id: "cash-flows",
    eyebrow: "Cash flows",
    title: "Deposits and withdrawals, sorted for you",
    body: "Returns are only as good as the cash flows behind them. PortSniper sorts transfers automatically and asks you about the ones broker labels make unclear.",
    points: [
      "Contributions, withdrawals and share transfers detected on every sync",
      "Unclear ones flagged for a quick review: confirm, fix the amount, or dismiss",
      "Add a cash flow by hand when a sync misses one",
    ],
    image: screenshots.cashFlows,
    alt: "Cash flows page with two transfers flagged for review and a list of recent deposits and withdrawals",
  },
];

const EXTRAS = [
  { icon: CalendarClock, title: "Nightly snapshots", body: "Values are saved every night, so your history builds itself. Past balances are backfilled where brokers allow." },
  { icon: FolderTree, title: "Portfolios", body: "Group accounts into portfolios such as long-term and active, and track each one separately." },
  { icon: PencilLine, title: "Manual accounts", body: "Track accounts no aggregator reaches, such as futures, by entering positions or a value." },
  { icon: FileText, title: "Backfill from statements", body: "Drop in monthly statement PDFs to build value history from before you connected. They're read in your browser." },
  { icon: Sunset, title: "End-of-day data", body: "Built on closing prices and broker-reported values. No intraday noise." },
  { icon: KeyRound, title: "Your key, encrypted", body: "Each user brings a personal SnapTrade key. It's encrypted on the server and connections are read-only." },
];

function FeatureSection({ feature, shaded }: { feature: Feature; shaded: boolean }) {
  return (
    <section id={feature.id} className={cn("scroll-mt-16 border-b", shaded && "bg-muted/40")}>
      <div className="mx-auto max-w-6xl px-4 py-16 md:px-6 lg:py-20">
        <div className="grid gap-6 lg:grid-cols-2 lg:gap-14">
          <div>
            <p className="text-brand text-sm font-semibold tracking-wide uppercase">{feature.eyebrow}</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-balance">{feature.title}</h2>
            <p className="text-muted-foreground mt-4 leading-relaxed">{feature.body}</p>
          </div>
          <ul className="flex flex-col gap-3 lg:pt-8">
            {feature.points.map((point) => (
              <li key={point} className="flex gap-3 text-sm">
                <Check className="text-gain mt-0.5 size-4 shrink-0" aria-hidden />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
        <Screenshot src={feature.image} alt={feature.alt} sizes="(min-width: 1152px) 1088px, 100vw" className="mt-10" />
      </div>
    </section>
  );
}

export default function FeaturesPage() {
  return (
    <>
      <section className="border-b">
        <div className="mx-auto max-w-6xl px-4 py-16 text-center md:px-6 md:py-20">
          <h1 className="font-brand text-brand text-4xl font-semibold tracking-tight sm:text-5xl">Features</h1>
          <p className="text-muted-foreground mx-auto mt-4 max-w-2xl text-lg text-balance">
            A tour of what PortSniper does, from returns and risk to what&apos;s inside your funds. Every screenshot uses made-up demo data.
          </p>
          <nav aria-label="On this page" className="mt-8 flex flex-wrap justify-center gap-2">
            {FEATURES.map((f) => (
              <a key={f.id} href={`#${f.id}`} className="bg-secondary hover:bg-secondary/70 rounded-full px-4 py-1.5 text-sm font-medium">
                {f.eyebrow}
              </a>
            ))}
          </nav>
        </div>
      </section>

      {FEATURES.map((feature, i) => (
        <FeatureSection key={feature.id} feature={feature} shaded={i % 2 === 1} />
      ))}

      <section className="border-b">
        <div className="mx-auto max-w-6xl px-4 py-20 md:px-6">
          <h2 className="text-center text-3xl font-semibold tracking-tight">Also included</h2>
          <ul className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {EXTRAS.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-4">
                <Icon className="text-brand mt-0.5 size-5 shrink-0" aria-hidden />
                <div>
                  <h3 className="font-semibold">{title}</h3>
                  <p className="text-muted-foreground mt-1 text-sm leading-relaxed">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20 text-center md:px-6">
        <h2 className="font-brand text-brand text-3xl font-semibold tracking-tight">Already invited?</h2>
        <p className="text-muted-foreground mt-3">Sign in with the Google account you were invited with.</p>
        <Button asChild size="lg" className="bg-brand hover:bg-brand/90 mt-6 text-white">
          <Link href="/sign-in">Sign in</Link>
        </Button>
      </section>
    </>
  );
}
