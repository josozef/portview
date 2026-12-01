import Link from "next/link";
import { Suspense } from "react";
import { LineChart } from "lucide-react";

import { MainContainer } from "./main-container";
import { TopNav } from "./top-nav";
import { UserMenu, UserMenuFallback } from "./user-menu";

function Logo() {
  return (
    <Link href="/dashboard" className="flex shrink-0 items-center gap-2 font-semibold">
      <span className="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-md">
        <LineChart className="size-4" />
      </span>
      PortSniper
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-background/95 sticky top-0 z-40 border-b backdrop-blur">
        <div className="flex h-14 items-center gap-6 px-4 md:px-6">
          <Logo />
          <TopNav className="hidden flex-1 md:flex" />
          <div className="ml-auto">
            <Suspense fallback={<UserMenuFallback />}>
              <UserMenu />
            </Suspense>
          </div>
        </div>
        <TopNav className="px-3 pb-2 md:hidden" />
      </header>

      <main className="flex-1 overflow-x-hidden">
        <MainContainer>{children}</MainContainer>
      </main>
    </div>
  );
}
