import { confirmFlow, editFlow, ignoreFlow } from "@/app/(app)/cash-flows/actions";
import { Private } from "@/components/privacy/private";
import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { NUMBER_MASK } from "@/lib/privacy/mode";
import { cn, formatCurrency } from "@/lib/utils";
import type { Tables } from "@/types/database";

export const FLOW_KIND_LABEL: Record<string, string> = {
  deposit: "Deposit",
  withdrawal: "Withdrawal",
  transfer_in: "Transfer in",
  transfer_out: "Transfer out",
  securities_in: "Shares in",
  securities_out: "Shares out",
  internal: "Internal sweep",
};

export function FlowKindSelect({ defaultValue }: { defaultValue?: string }) {
  return (
    <select name="kind" defaultValue={defaultValue} className="border-input h-8 rounded-md border bg-transparent px-2 text-sm">
      {Object.entries(FLOW_KIND_LABEL).map(([value, label]) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </select>
  );
}

/** `accountMask` replaces the account name in privacy mode. */
export function FlowRow({ flow, accountName, accountMask }: { flow: Tables<"cash_flows">; accountName: string; accountMask: string }) {
  const amount = flow.amount === null ? null : Number(flow.amount);
  return (
    <li className="flex flex-col gap-3 py-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium tabular-nums">{flow.flow_date}</span>
        <Private mask={accountMask} className="text-muted-foreground">
          {accountName}
        </Private>
        <Badge variant="secondary">{FLOW_KIND_LABEL[flow.kind] ?? flow.kind}</Badge>
        {flow.status === "needs_review" && <Badge variant="destructive">Needs review</Badge>}
        {/* Broker descriptions often carry account numbers. */}
        <Private mask={flow.description ? NUMBER_MASK : ""} className="text-muted-foreground min-w-0 flex-1 truncate">
          {flow.description}
        </Private>
        <span className={cn("font-medium tabular-nums", amount === null ? "text-loss" : amount >= 0 ? "text-gain" : "text-loss")}>
          {amount === null ? "Needs a value" : <Private>{formatCurrency(amount)}</Private>}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <form action={editFlow.bind(null, flow.id)} className="flex flex-wrap items-center gap-2">
          <Input name="flow_date" type="date" defaultValue={flow.flow_date} className="h-8 w-40" aria-label="Date" />
          <Input name="amount" inputMode="decimal" defaultValue={amount ?? ""} placeholder="Amount (+ in, − out)" className="private-input h-8 w-40" aria-label="Amount" required />
          <FlowKindSelect defaultValue={flow.kind} />
          <SubmitButton size="sm" variant="outline" pendingLabel="Saving…" doneLabel="Saved">
            Save
          </SubmitButton>
        </form>
        {amount !== null && (
          <form action={confirmFlow.bind(null, flow.id)}>
            <SubmitButton size="sm" variant="ghost" pendingLabel="Confirming…">
              Looks right
            </SubmitButton>
          </form>
        )}
        <form action={ignoreFlow.bind(null, flow.id)}>
          <SubmitButton size="sm" variant="ghost" pendingLabel="Removing…">
            Not a cash flow
          </SubmitButton>
        </form>
      </div>
    </li>
  );
}
