import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { signInWithGoogle } from "@/app/auth/actions";
import { BrandWordmark } from "@/components/brand/brand-wordmark";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Sign in" };

const ERROR_COPY: Record<string, string> = {
  "invite-only": "This app is invite-only. Ask Joe to add your Google account.",
};

async function ErrorMessage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  if (!error) return null;
  return <p className="text-loss text-sm">{ERROR_COPY[error] ?? error}</p>;
}

export default function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="text-center">
          <BrandWordmark className="mb-3 justify-self-center text-xl" markClassName="size-11" />
          <CardTitle>Sign in</CardTitle>
          <CardDescription>Use the Google account you were invited with.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Suspense>
            <ErrorMessage searchParams={searchParams} />
          </Suspense>
          <form action={signInWithGoogle}>
            <Button type="submit" className="w-full" disabled={!isSupabaseConfigured}>
              Continue with Google
            </Button>
          </form>
          {!isSupabaseConfigured && (
            <p className="text-muted-foreground text-xs">Supabase isn&apos;t configured yet, so sign-in is disabled.</p>
          )}
        </CardContent>
      </Card>
      <Link href="/" className="text-muted-foreground hover:text-foreground text-sm">
        What is PortSniper?
      </Link>
    </main>
  );
}
