import Link from "next/link";
import { LineChart } from "lucide-react";

import { SidebarNav } from "./sidebar-nav";

function Logo() {
  return (
    <Link href="/dashboard" className="flex items-center gap-2 font-semibold">
      <span className="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-md">
        <LineChart className="size-4" />
      </span>
      PortView
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      {/* Desktop sidebar */}
      <aside className="bg-sidebar text-sidebar-foreground hidden w-60 shrink-0 flex-col gap-6 border-r p-4 md:flex">
        <Logo />
        <SidebarNav className="flex-col" />
      </aside>

      {/* Mobile top bar */}
      <header className="bg-sidebar flex flex-col gap-3 border-b px-4 py-3 md:hidden">
        <Logo />
        <SidebarNav className="-mx-1 overflow-x-auto" />
      </header>

      <main className="flex-1 overflow-x-hidden">
        <div className="mx-auto w-full max-w-6xl p-4 md:p-8">{children}</div>
      </main>
    </div>
  );
}
