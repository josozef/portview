"use client";

import { usePathname } from "next/navigation";

import { isWideRoute } from "@/lib/layout/wide-routes";
import { cn } from "@/lib/utils";

// Width comes from the URL, not the page's DOM: Next keeps visited pages mounted (hidden) after navigation.
export function MainContainer({ children }: { children: React.ReactNode }) {
  const wide = isWideRoute(usePathname());
  return <div className={cn("mx-auto w-full p-4 md:p-8", wide ? "max-w-none md:px-6" : "max-w-6xl")}>{children}</div>;
}
