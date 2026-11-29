import { updateAccount } from "@/app/(app)/settings/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Tables } from "@/types/database";

const TYPE_LABEL: Record<string, string> = {
  brokerage: "Brokerage", ira: "IRA", roth: "Roth IRA", hsa: "HSA", futures: "Futures", other: "Other",
};

export function AccountsList({ accounts }: { accounts: Tables<"accounts">[] }) {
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
            <Input
              name="group_name"
              defaultValue={a.group_name ?? ""}
              placeholder="Group (e.g. Safe, Risky)"
              list="account-groups"
              aria-label="Group"
              className="h-8 sm:w-44"
            />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="include_in_totals" defaultChecked={a.include_in_totals} className="size-4" />
              In totals
            </label>
            <Button type="submit" size="sm" variant="outline">
              Save
            </Button>
          </form>
        </li>
      ))}
      <datalist id="account-groups">
        <option value="Safe" />
        <option value="Risky" />
      </datalist>
    </ul>
  );
}
