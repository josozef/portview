"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import type { FlowKind } from "@/types/database";

const KINDS: FlowKind[] = ["deposit", "withdrawal", "transfer_in", "transfer_out", "securities_in", "securities_out", "internal"];

function revalidate() {
  revalidatePath("/cash-flows");
  revalidatePath("/dashboard");
}

async function setStatus(id: string, status: "confirmed" | "ignored") {
  const supabase = await createClient();
  const { error } = await supabase.from("cash_flows").update({ status }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidate();
}

export async function confirmFlow(id: string): Promise<void> {
  await setStatus(id, "confirmed");
}

export async function ignoreFlow(id: string): Promise<void> {
  await setStatus(id, "ignored");
}

function parseFlowForm(form: FormData) {
  const amount = Number(String(form.get("amount") ?? "").replace(/[$,\s]/g, ""));
  const flowDate = String(form.get("flow_date") ?? "");
  const kind = String(form.get("kind") ?? "") as FlowKind;
  if (!Number.isFinite(amount)) throw new Error("Amount must be a number.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(flowDate)) throw new Error("Date must be YYYY-MM-DD.");
  if (!KINDS.includes(kind)) throw new Error("Unknown flow type.");
  return { amount, flow_date: flowDate, kind };
}

export async function editFlow(id: string, form: FormData): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("cash_flows").update({ ...parseFlowForm(form), status: "confirmed" }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidate();
}

export async function addFlow(accountId: string, form: FormData): Promise<void> {
  const supabase = await createClient();
  const description = String(form.get("description") ?? "").trim() || null;
  const { error } = await supabase.from("cash_flows").insert({
    account_id: accountId,
    ...parseFlowForm(form),
    status: "confirmed",
    external_txn_id: `manual:${crypto.randomUUID()}`,
    description,
  });
  if (error) throw new Error(error.message);
  revalidate();
}
