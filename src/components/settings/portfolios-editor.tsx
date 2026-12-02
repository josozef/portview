"use client";

import { Trash2 } from "lucide-react";
import { useActionState } from "react";

import type { ActionState } from "@/app/(app)/settings/actions";
import { createPortfolio, deletePortfolio, renamePortfolio } from "@/app/(app)/settings/portfolio-actions";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { PORTFOLIO_NAME_MAX } from "@/lib/portfolios/portfolios";

export type PortfolioWithCount = { id: string; name: string; accountCount: number };

const countLabel = (n: number) => (n === 0 ? "No accounts" : n === 1 ? "1 account" : `${n} accounts`);

function PortfolioRow({ portfolio }: { portfolio: PortfolioWithCount }) {
  const [renameState, rename] = useActionState<ActionState, FormData>(renamePortfolio.bind(null, portfolio.id), null);
  const [deleteState, remove] = useActionState<ActionState, FormData>(() => deletePortfolio(portfolio.id), null);
  const error = renameState?.error ?? deleteState?.error;

  return (
    <li className="flex flex-col gap-1 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <form action={rename} className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <Input
            name="name"
            defaultValue={portfolio.name}
            maxLength={PORTFOLIO_NAME_MAX}
            required
            aria-label={`Name of ${portfolio.name}`}
            className="h-8 w-56"
          />
          <span className="text-muted-foreground text-xs">{countLabel(portfolio.accountCount)}</span>
          <SubmitButton size="sm" variant="outline" pendingLabel="Saving…" doneLabel="Saved" className="ml-auto">
            Rename
          </SubmitButton>
        </form>
        <form action={remove}>
          <SubmitButton
            size="sm"
            variant="ghost"
            pendingLabel="Deleting…"
            aria-label={`Delete ${portfolio.name}`}
            onClick={(e) => {
              const note = portfolio.accountCount ? " Its accounts become unassigned." : "";
              if (!window.confirm(`Delete the "${portfolio.name}" portfolio?${note}`)) e.preventDefault();
            }}
          >
            <Trash2 aria-hidden />
            Delete
          </SubmitButton>
        </form>
      </div>
      {error && <p className="text-loss text-sm">{error}</p>}
    </li>
  );
}

export function PortfoliosEditor({ portfolios }: { portfolios: PortfolioWithCount[] }) {
  const [state, add] = useActionState<ActionState, FormData>(createPortfolio, null);
  return (
    <div className="flex flex-col gap-4">
      {portfolios.length ? (
        <ul className="divide-y">
          {portfolios.map((p) => (
            <PortfolioRow key={p.id} portfolio={p} />
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground text-sm">No portfolios yet. Add one, then choose it for each account below.</p>
      )}
      <form action={add} className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <Input name="name" placeholder="New portfolio, e.g. Safe" maxLength={PORTFOLIO_NAME_MAX} required aria-label="New portfolio name" className="h-8 w-56" />
          <SubmitButton size="sm" pendingLabel="Adding…" doneLabel="Added">
            Add portfolio
          </SubmitButton>
        </div>
        {state?.error && <p className="text-loss text-sm">{state.error}</p>}
      </form>
    </div>
  );
}
