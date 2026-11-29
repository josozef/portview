"use client";

import { useActionState } from "react";

import { saveSnapTradeKey, type ActionState } from "@/app/(app)/settings/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ConnectionForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveSnapTradeKey, null);
  return (
    <form action={action} className="flex max-w-md flex-col gap-4">
      <p className="text-muted-foreground text-sm">
        Paste the keys from your SnapTrade dashboard. The Consumer Key is encrypted before it&apos;s stored and never
        sent back to your browser.
      </p>
      <div className="flex flex-col gap-2">
        <Label htmlFor="clientId">Client ID</Label>
        <Input id="clientId" name="clientId" autoComplete="off" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="consumerKey">Consumer Key</Label>
        <Input id="consumerKey" name="consumerKey" type="password" autoComplete="off" required />
      </div>
      {state?.error && <p className="text-loss text-sm">{state.error}</p>}
      <Button type="submit" disabled={pending} className="self-start">
        {pending ? "Checking…" : "Save keys"}
      </Button>
    </form>
  );
}
