/**
 * Privacy mode: hides dollar amounts, share counts, account names and the signed-in email so the
 * screen can be shared. Percentages and returns stay visible. It is a per-browser setting kept in
 * localStorage and shown as a `data-privacy` attribute on <html>; the CSS in globals.css does the
 * masking, so server and client components alike only need to wrap values in <Private>.
 */
export const PRIVACY_STORAGE_KEY = "portsniper:privacy";
export const PRIVACY_ATTRIBUTE = "data-privacy";

/** Runs in <head> before first paint, so a reload never flashes real values. */
export const PRIVACY_BOOT_SCRIPT = `try{if(localStorage.getItem(${JSON.stringify(PRIVACY_STORAGE_KEY)})==="on")document.documentElement.setAttribute(${JSON.stringify(PRIVACY_ATTRIBUTE)},"")}catch(e){}`;

/** What a hidden dollar amount or share count reads as. Fixed width, so its size gives nothing away. */
export const MONEY_MASK = "$•••••";
export const NUMBER_MASK = "•••";

export const ACCOUNT_TYPE_LABEL: Record<string, string> = {
  brokerage: "Brokerage",
  ira: "IRA",
  roth: "Roth IRA",
  hsa: "HSA",
  futures: "Futures",
  other: "Other",
};

/** A hidden account name reads as its type ("Roth IRA account"), so grouped views stay readable. */
export function accountMask(accountType: string | null | undefined): string {
  const label = accountType ? ACCOUNT_TYPE_LABEL[accountType] : undefined;
  return label ? `${label} account` : "Account";
}
