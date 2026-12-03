import { ArrowRight, BarChart3, Layers, Lock, Scale } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Screenshot, screenshots } from "@/components/marketing/screenshot";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: { absolute: "PortSniper · Every account, one honest return" },
  description:
    "PortSniper brings your brokerage accounts together, snapshots them every night, and shows your time-weighted return after deposits and withdrawals, next to the market.",
};

const VALUE_PROPS = [
  {
    icon: Layers,
    title: "All your accounts in one place",
    body: "Brokerage, IRA, Roth and HSA accounts sync through SnapTrade. Anything a broker can't share, like a futures account, goes in as a manual account.",
  },
  {
    icon: Scale,
    title: "Returns you can trust",
    body: "Returns are time-weighted and net of deposits and withdrawals, so a contribution never shows up as a gain and a withdrawal never shows up as a loss.",
  },
  {
    icon: BarChart3,
    title: "Measured against the market",
    body: "See your year-to-date return next to the S&P 500, the Nasdaq-100, US bonds and a 60/40 mix over the exact same dates.",
  },
  {
    icon: Lock,
    title: "Read-only and private",
    body: "Broker connections are read-only, so nothing can trade. Your SnapTrade key is encrypted on the server, and every row of data is locked to your account.",
  },
];

const STEPS = [
  { title: "Connect", body: "Add your SnapTrade key and link your brokerages with read-only access. Add manual accounts for the rest." },
  { title: "Sync every night", body: "Positions, balances, dividends and cash flows are pulled after the close and saved as a daily snapshot." },
  { title: "Review and track", body: "Confirm the few transfers the broker labels unclearly, then watch your real return build over the year." },
];

export default function LandingPage() {
  return (
    <>
      <section className="relative overflow-hidden border-b">
        <div
          className="pointer-events-none absolute inset-0 -z-10 opacity-60"
          style={{ background: "radial-gradient(60% 50% at 50% 0%, color-mix(in oklab, var(--color-brand-accent) 22%, transparent), transparent)" }}
          aria-hidden
        />
        <div className="mx-auto flex max-w-6xl flex-col items-center px-4 pt-16 pb-12 text-center md:px-6 md:pt-24">
          <p className="text-muted-foreground mb-4 text-sm font-medium tracking-wide uppercase">Personal portfolio tracker</p>
          <h1 className="font-brand text-brand max-w-3xl text-4xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl md:text-6xl">
            Every account. One honest return.
          </h1>
          <p className="text-muted-foreground mt-6 max-w-2xl text-lg text-balance">
            PortSniper pulls your positions and balances from every brokerage into one view, snapshots them each night, and shows how
            your money is really doing after deposits and withdrawals, side by side with the market.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" className="bg-brand hover:bg-brand/90 text-white">
              <Link href="/features">
                See the features <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/sign-in">Sign in</Link>
            </Button>
          </div>
          <p className="text-muted-foreground mt-4 text-xs">Invite-only for now.</p>

          <Screenshot
            src={screenshots.dashboard}
            alt="The PortSniper dashboard: total value, daily change, YTD return, a value chart and returns against benchmarks"
            crop="1280 / 790"
            eager
            sizes="(min-width: 1152px) 1088px, 100vw"
            className="mt-14 w-full max-w-5xl text-left"
          />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20 md:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-semibold tracking-tight">Know exactly where you stand</h2>
          <p className="text-muted-foreground mt-4">
            Broker websites show one account at a time and blur gains with contributions. PortSniper puts the whole picture on one
            screen and does the math properly.
          </p>
        </div>
        <ul className="mt-12 grid gap-6 sm:grid-cols-2">
          {VALUE_PROPS.map(({ icon: Icon, title, body }) => (
            <li key={title} className="bg-card rounded-xl border p-6">
              <div className="bg-brand text-brand-accent mb-4 flex size-10 items-center justify-center rounded-lg">
                <Icon className="size-5" aria-hidden />
              </div>
              <h3 className="font-semibold">{title}</h3>
              <p className="text-muted-foreground mt-2 text-sm leading-relaxed">{body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="bg-muted/40 border-y">
        <div className="mx-auto max-w-6xl px-4 py-20 md:px-6">
          <h2 className="text-center text-3xl font-semibold tracking-tight">How it works</h2>
          <ol className="mt-12 grid gap-8 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.title} className="flex flex-col gap-3">
                <span className="border-brand text-brand flex size-9 items-center justify-center rounded-full border-2 font-semibold tabular-nums">
                  {i + 1}
                </span>
                <h3 className="font-semibold">{step.title}</h3>
                <p className="text-muted-foreground text-sm leading-relaxed">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20 md:px-6">
        <div className="bg-brand flex flex-col items-start gap-6 rounded-2xl px-8 py-12 text-white md:flex-row md:items-center md:justify-between md:px-12">
          <div>
            <h2 className="font-brand text-3xl font-semibold tracking-tight">See it in action</h2>
            <p className="mt-2 max-w-xl text-white/75">
              Tour the dashboard, holdings, dividends and cash-flow review, shown with made-up demo data.
            </p>
          </div>
          <Button asChild size="lg" className="bg-brand-accent text-brand hover:bg-brand-accent/90">
            <Link href="/features">
              Explore the features <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>
    </>
  );
}
