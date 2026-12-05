import { updateAccount } from "@/app/(app)/settings/actions";
import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { UpdateValueForm } from "@/components/settings/update-value-form";
import type { PortfolioLite } from "@/lib/portfolios/portfolios";
import type { Tables } from "@/types/database";

const TYPE_LABEL: Record<string, string> = {
  brokerage: "Brokerage", ira: "IRA", roth: "Roth IRA", hsa: "HSA", futures: "Futures", other: "Other",
};

export function AccountsList({
  accounts,
  portfolios,
  startValueDate,
}: {
  accounts: Tables<"accounts">[];
  portfolios: PortfolioLite[];
  startValueDate: string;
}) {
  if (!accounts.length) return <p className="text-muted-foreground text-sm">No accounts yet.</p>;
  return (
    <ul className="divide-y">
      {accounts.map((a) => (
        <li key={a.id} className="py-3">
          <form action={updateAccount.bind(null, a.id)} className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <Input name="display_name" defaultValue={a.display_name} aria-label="Account name" className="h-8" />
              <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
                {a.institution && <span>{a.institution}</span>}
                <Badge variant="secondary">{TYPE_LABEL[a.account_type] ?? a.account_type}</Badge>
                {a.source !== "snaptrade" && <Badge variant="outline">Manual</Badge>}
              </div>
            </div>
            <select
              name="portfolio_id"
              defaultValue={a.portfolio_id ?? ""}
              aria-label={`Portfolio for ${a.display_name}`}
              className="border-input bg-transparent h-8 rounded-md border px-2 text-sm shadow-xs sm:w-44"
            >
              <option value="">No portfolio</option>
              {portfolios.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="include_in_totals" defaultChecked={a.include_in_totals} className="size-4" />
              In totals
            </label>
            <SubmitButton size="sm" variant="outline" pendingLabel="Saving…" doneLabel="Saved">
              Save
            </SubmitButton>
          </form>
          {a.source === "snaptrade" && (
            <details className="mt-2 text-sm">
              <summary className="text-muted-foreground cursor-pointer text-xs">Enter past values</summary>
              <p className="text-muted-foreground my-2 text-xs">
                Enter the account&apos;s real value on a date before its first sync (for YTD, December 31; month-ends give the chart its
                shape). Once you enter one, the broker&apos;s estimated history for this account is no longer used.
              </p>
              <UpdateValueForm accountId={a.id} defaultDate={startValueDate} />
            </details>
          )}
        </li>
      ))}
    </ul>
  );
}
