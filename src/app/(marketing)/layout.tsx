import { SiteFooter, SiteHeader } from "@/components/marketing/site-chrome";

/** Public pages: reachable without signing in (see MARKETING_PATHS in src/lib/auth/paths.ts). */
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
