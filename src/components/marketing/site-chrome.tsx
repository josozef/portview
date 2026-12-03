import Link from "next/link";

import { BrandWordmark } from "@/components/brand/brand-wordmark";
import { Button } from "@/components/ui/button";

/** Header for the public pages (landing, features). Static: it doesn't look at the session. */
export function SiteHeader() {
  return (
    <header className="bg-background/90 sticky top-0 z-40 border-b backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 md:px-6">
        <Link href="/" className="flex shrink-0 items-center" aria-label="PortSniper home">
          <BrandWordmark />
        </Link>
        <nav aria-label="Site" className="ml-auto flex items-center gap-1 sm:gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link href="/features">Features</Link>
          </Button>
          <Button asChild size="sm" className="bg-brand hover:bg-brand/90 text-white">
            <Link href="/sign-in">Sign in</Link>
          </Button>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="text-muted-foreground mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm sm:flex-row sm:items-center sm:justify-between md:px-6">
        <BrandWordmark className="text-foreground text-sm" markClassName="size-6" />
        <nav aria-label="Footer" className="flex gap-6">
          <Link href="/" className="hover:text-foreground">
            Home
          </Link>
          <Link href="/features" className="hover:text-foreground">
            Features
          </Link>
          <Link href="/sign-in" className="hover:text-foreground">
            Sign in
          </Link>
        </nav>
        <p className="text-xs">Screenshots show made-up demo data.</p>
      </div>
    </footer>
  );
}
