"use client";

import Link from "next/link";
import { LogOut, Settings } from "lucide-react";

import { signOut } from "@/app/auth/actions";
import { Private } from "@/components/privacy/private";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function UserMenuClient({ email }: { email: string | null }) {
  const initial = email?.[0]?.toUpperCase() ?? "?";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className="focus-visible:ring-ring rounded-full outline-none focus-visible:ring-2"
      >
        <Avatar className="size-8">
          <AvatarFallback className="bg-primary text-primary-foreground text-sm font-medium">
            <Private mask="?">{initial}</Private>
          </AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {email && <DropdownMenuLabel className="text-muted-foreground truncate font-normal">
            <Private mask="Signed in">{email}</Private>
          </DropdownMenuLabel>}
        {email && <DropdownMenuSeparator />}
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings className="size-4" />
            Settings
          </Link>
        </DropdownMenuItem>
        <form action={signOut}>
          <DropdownMenuItem asChild>
            <button type="submit" className="w-full">
              <LogOut className="size-4" />
              Sign out
            </button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
