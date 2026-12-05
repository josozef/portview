import type { ExposureSummary } from "@/lib/allocation/exposure";

const pct = new Intl.NumberFormat("en-US", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Long, short, net and gross exposure as shares of total value, with a bar split at zero. Sits inside the allocation card. */
export function LongShort({ exposure }: { exposure: ExposureSummary }) {
  const { longPct, shortPct, netPct, grossPct } = exposure;
  const span = Math.max(longPct - shortPct, 0.0001);
  const zero = (-shortPct / span) * 100;
  const net = Math.min(100, Math.max(0, ((netPct - shortPct) / span) * 100));
  const stats = [
    { label: "Net", value: netPct },
    { label: "Gross", value: grossPct },
    { label: "Long", value: longPct, swatch: "var(--viz-6)" },
    { label: "Short", value: shortPct, swatch: "var(--viz-short)" },
  ];

  return (
    <section className="flex flex-col gap-3.5 border-t pt-4">
      <div>
        <h3 className="text-sm font-semibold">Long / short exposure</h3>
        <p className="text-muted-foreground text-xs">
          Market value as a share of total value. Cash excluded. Puts and inverse funds count as short; futures exposure isn&apos;t included.
        </p>
      </div>
      <dl className="grid grid-cols-4 gap-3 tabular-nums">
        {stats.map((s) => (
          <div key={s.label}>
            <dt className="text-muted-foreground flex items-center gap-1.5 text-xs">
              {s.swatch && <span className="inline-block size-2 rounded-[2px]" style={{ background: s.swatch }} aria-hidden />}
              {s.label}
            </dt>
            <dd className="text-[22px] font-semibold tracking-tight">{pct.format(s.value)}</dd>
          </div>
        ))}
      </dl>
      <div
        role="img"
        aria-label={`Short exposure ${pct.format(shortPct)}, long exposure ${pct.format(longPct)}, net ${pct.format(netPct)}`}
        className="relative pt-[18px]"
      >
        <div className="flex h-3.5 gap-0.5">
          {zero > 0 && <div className="rounded-l" style={{ width: `${zero}%`, background: "var(--viz-short)" }} />}
          <div className={zero > 0 ? "flex-1 rounded-r" : "flex-1 rounded"} style={{ background: "var(--viz-6)" }} />
        </div>
        <div className="bg-foreground absolute top-3 -bottom-1 -ml-px w-0.5" style={{ left: `${zero}%` }} />
        <span className="text-muted-foreground absolute top-0 -translate-x-1/2 text-[11px]" style={{ left: `${zero}%` }}>
          0
        </span>
        {Math.abs(net - zero) > 6 && (
          <>
            <div className="bg-background ring-foreground absolute top-3 -bottom-1 -ml-px w-0.5 ring-1" style={{ left: `${net}%` }} />
            <span className="absolute top-0 -translate-x-1/2 text-[11px] font-semibold whitespace-nowrap tabular-nums" style={{ left: `${Math.min(net, 92)}%` }}>
              Net {pct.format(netPct)}
            </span>
          </>
        )}
      </div>
    </section>
  );
}
