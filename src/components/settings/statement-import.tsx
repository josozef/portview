"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";

import { saveStatementValues } from "@/app/(app)/settings/manual-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseAmount } from "@/lib/manual/inputs";
import { matchAccount, parseStatementText } from "@/lib/statements/parse";

export type ImportAccount = { id: string; name: string; source: string; firstSyncDate: string | null };

type Row = { key: string; file: string; accountId: string; date: string; value: string; note: string | null };

const selectClass = "border-input bg-transparent h-8 rounded-md border px-2 text-sm shadow-xs";

async function pdfText(file: File): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
  const { text } = await extractText(pdf, { mergePages: true });
  return text;
}

/** Why a row can't be saved, or null. Synced accounts keep their own data from the first sync on. */
function rowProblem(row: Row, accounts: ImportAccount[]): string | null {
  const account = accounts.find((a) => a.id === row.accountId);
  if (!account) return "Choose an account";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date)) return "Enter the statement end date";
  const value = parseAmount(row.value);
  if (value === undefined || !Number.isFinite(value)) return "Enter the ending value";
  if (account.source !== "manual" && account.firstSyncDate && row.date >= account.firstSyncDate) {
    return `Skipped: synced from ${account.firstSyncDate}`;
  }
  return null;
}

export function StatementImport({ accounts }: { accounts: ImportAccount[] }) {
  const [defaultAccount, setDefaultAccount] = useState(accounts[0]?.id ?? "");
  const [rows, setRows] = useState<Row[]>([]);
  const [reading, setReading] = useState(false);
  const [result, setResult] = useState<{ error?: string; saved?: number } | null>(null);
  const [pending, startTransition] = useTransition();

  const read = async (files: FileList | null) => {
    if (!files?.length) return;
    setReading(true);
    setResult(null);
    const next: Row[] = [];
    for (const file of Array.from(files)) {
      const key = `${file.name}-${file.size}-${file.lastModified}`;
      try {
        const found = parseStatementText(await pdfText(file));
        const matched = matchAccount(accounts, found.accountTail);
        const missing = [found.date ? null : "date", found.value === null ? "value" : null].filter(Boolean);
        next.push({
          key,
          file: file.name,
          accountId: matched?.id ?? defaultAccount,
          date: found.date ?? "",
          value: found.value === null ? "" : found.value.toFixed(2),
          note: missing.length ? `Couldn't find the ${missing.join(" or ")}; enter it from the statement` : null,
        });
      } catch {
        next.push({ key, file: file.name, accountId: defaultAccount, date: "", value: "", note: "Couldn't read this PDF; enter the values by hand" });
      }
    }
    setRows((rs) => [...rs.filter((r) => !next.some((n) => n.key === r.key)), ...next].sort((a, b) => a.date.localeCompare(b.date)));
    setReading(false);
  };

  const update = (key: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch, note: null } : r)));
  const ready = rows.filter((r) => !rowProblem(r, accounts));

  const save = () =>
    startTransition(async () => {
      const res = await saveStatementValues(
        ready.map((r) => ({ accountId: r.accountId, asOfDate: r.date, totalValue: parseAmount(r.value) as number })),
      );
      setResult(res ?? null);
      if (res?.ok) setRows((rs) => rs.filter((r) => !ready.includes(r)));
    });

  if (!accounts.length) return <p className="text-muted-foreground text-sm">No accounts yet.</p>;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs">
          Account (when the statement doesn&apos;t say)
          <select value={defaultAccount} onChange={(e) => setDefaultAccount(e.target.value)} className={selectClass}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs">
          Statement PDFs
          <Input type="file" accept="application/pdf,.pdf" multiple disabled={reading} onChange={(e) => read(e.target.files)} className="h-8 w-72" />
        </label>
        {reading && <span className="text-muted-foreground text-sm">Reading…</span>}
      </div>

      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-muted-foreground text-left text-xs">
              <tr>
                <th className="py-1 pr-3 font-normal">Statement</th>
                <th className="py-1 pr-3 font-normal">Account</th>
                <th className="py-1 pr-3 font-normal">Period end</th>
                <th className="py-1 pr-3 font-normal">Ending value</th>
                <th className="py-1 font-normal" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const problem = r.note ?? rowProblem(r, accounts);
                return (
                  <tr key={r.key} className="border-t align-top">
                    <td className="max-w-48 truncate py-2 pr-3" title={r.file}>
                      {r.file}
                      {problem && <div className="text-muted-foreground text-xs whitespace-normal">{problem}</div>}
                    </td>
                    <td className="py-2 pr-3">
                      <select value={r.accountId} onChange={(e) => update(r.key, { accountId: e.target.value })} className={selectClass} aria-label="Account">
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 pr-3">
                      <Input type="date" value={r.date} onChange={(e) => update(r.key, { date: e.target.value })} className="h-8 w-40" aria-label="Period end" />
                    </td>
                    <td className="py-2 pr-3">
                      <Input value={r.value} inputMode="decimal" onChange={(e) => update(r.key, { value: e.target.value })} className="h-8 w-36 tabular-nums" aria-label="Ending value" />
                    </td>
                    <td className="py-2">
                      <Button type="button" size="icon" variant="ghost" aria-label="Remove" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>
                        <Trash2 className="size-4" />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {rows.length > 0 && (
        <Button type="button" onClick={save} disabled={pending || !ready.length} className="self-start">
          {pending ? "Saving…" : `Save ${ready.length} value${ready.length === 1 ? "" : "s"}`}
        </Button>
      )}
      {result?.error && <p className="text-loss text-sm">{result.error}</p>}
      {result?.saved && <p className="text-muted-foreground text-sm">Saved {result.saved} values. The dashboard uses them in place of estimated history.</p>}
    </div>
  );
}
