import { Check, CalendarClock, FolderTree, KeyRound, PencilLine, Sigma, Sunset } from "lucide-react";
import type { Metadata } from "next";
import type { StaticImageData } from "next/image";
import Link from "next/link";

import { Screenshot, screenshots } from "@/components/marketing/screenshot";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Features",
  description:
    "A tour of PortSniper: a dashboard with time-weighted returns and benchmarks, holdings across every account, dividend income, and cash-flow review.",
};

type Feature = { id: string; eyebrow: string; title: string; body: string; points: string[]; image: StaticImageData; alt: string };

const FEATURES: Feature[] = [
  {
    id: "dashboard",
    eyebrow: "Dashboard",
    title: "Your whole portfolio at a glance",
    body: "Total value, the day's change and your year-to-date return sit at the top, with a daily value chart and an allocation breakdown below.",
    points: [
      "Time-weighted returns, net of deposits and withdrawals",
      "Compared with the S&P 500, Nasdaq-100, US bonds and a 60/40 mix over the same dates",
      "Switch between all accounts and the portfolios you define",
      "Allocation across equities, bonds, options and cash, with short options shown as negative",
    ],
    image: screenshots.dashboard,
    alt: "Dashboard with total value, daily change, YTD return, a value chart, returns against benchmarks and allocation bars",
  },
  {
    id: "holdings",
    eyebrow: "Holdings",
    title: "Every position, every account",
    body: "One table for everything you own, with market value, cost basis, unrealized gain and weight in the portfolio.",
    points: [
      "Group by account or portfolio, or see one flat list",
      "Options show the underlying, strike, expiration and days to expiry",
      "Short positions and short options are handled, not hidden",
      "Account totals include cash so the numbers add up",
    ],
    image: screenshots.holdings,
    alt: "Holdings table grouped by account, listing ETFs, stocks and options with market value, cost basis and unrealized gain",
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
  { icon: Sigma, title: "Returns done right", body: "Daily returns are chain-linked so the timing and size of your deposits don't distort performance." },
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
            A tour of the core screens. Every screenshot uses made-up demo data.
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
