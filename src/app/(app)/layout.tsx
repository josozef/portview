import { AppShell } from "@/components/layout/app-shell";

// The allowlist is enforced in the proxy (src/lib/supabase/proxy.ts), where sign-out can clear cookies.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
