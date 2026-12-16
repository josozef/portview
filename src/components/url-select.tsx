"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type UrlSelectOption = { value: string; label: React.ReactNode; href: string };

/** A labeled select whose state lives in the URL: picking an option navigates to its href. */
export function UrlSelect({
  label,
  value,
  options,
  className,
}: {
  label: string;
  value: string;
  options: UrlSelectOption[];
  className?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const onValueChange = (v: string) => {
    const option = options.find((o) => o.value === v);
    if (option) startTransition(() => router.push(option.href, { scroll: false }));
  };

  return (
    <div className="flex items-center gap-2">
      <span className="text-muted-foreground text-xs">{label}</span>
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger size="sm" aria-label={label} className={cn(pending && "animate-pulse opacity-60", className)}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="end">
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
