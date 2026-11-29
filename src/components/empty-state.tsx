import Link from "next/link";

import { Card, CardContent } from "@/components/ui/card";

export function EmptyState({ message = "Connect an account in Settings to see your data." }: { message?: string }) {
  return (
    <Card>
      <CardContent className="text-muted-foreground py-10 text-center text-sm">
        {message}{" "}
        <Link href="/settings" className="text-foreground underline underline-offset-4">
          Go to Settings
        </Link>
      </CardContent>
    </Card>
  );
}
