import Link from "next/link";
import { Suspense } from "react";

import { BrandWordmark } from "@/components/brand/brand-wordmark";
import { PrivacyToggle } from "@/components/privacy/privacy-toggle";

import { MainContainer } from "./main-container";
import { TopNav } from "./top-nav";
import { UserMenu, UserMenuFallback } from "./user-menu";

function Logo() {
  return (
    <Link href="/dashboard" className="flex shrink-0 items-center" aria-label="PortSniper home">
      <BrandWordmark />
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
          <div className="ml-auto flex items-center gap-2">
            <PrivacyToggle />
            <Suspense fallback={<UserMenuFallback />}>
              <UserMenu />
            </Suspense>
          </div>
        </div>
        <TopNav className="px-3 pb-2 md:hidden" />
      </header>

      <main className="bg-surface flex-1 overflow-x-clip">
        <MainContainer>{children}</MainContainer>
      </main>
    </div>
  );
}
