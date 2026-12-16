"use client";

import { Eye, EyeOff } from "lucide-react";

import { Button } from "@/components/ui/button";
import { setPrivacy, usePrivacy } from "@/lib/privacy/use-privacy";

/** Header button that hides dollar amounts, account names and the email, for sharing the screen. */
export function PrivacyToggle() {
  const on = usePrivacy();
  const label = on ? "Show amounts and account names" : "Hide amounts and account names";
  return (
    <Button
      variant={on ? "secondary" : "ghost"}
      size="sm"
      aria-pressed={on}
      aria-label={label}
      title={label}
      onClick={() => setPrivacy(!on)}
      className="gap-1.5"
    >
      {on ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      <span className="hidden text-xs sm:inline">{on ? "Private" : "Privacy"}</span>
    </Button>
  );
}
