"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { LinkPending } from "@/components/link-pending";
import { pendingLinkClass } from "@/components/link-pending-class";
import { cn } from "@/lib/utils";
import { navItems } from "./nav-items";

export function TopNav({ className }: { className?: string }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Main" className={cn("flex items-center gap-1 overflow-x-auto", className)}>
      {navItems.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              pendingLinkClass,
              active
                ? "bg-accent text-accent-foreground"
                : "text-muted-foreground hover:bg-accent/60 hover:text-accent-foreground",
            )}
          >
            <Icon className="size-4" />
            {label}
            <LinkPending />
          </Link>
        );
      })}
    </nav>
  );
}
