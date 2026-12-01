import { ArrowLeftRight, LayoutDashboard, PieChart, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

// Settings lives in the avatar menu (user-menu.tsx).
export const navItems: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/holdings", label: "Holdings", icon: PieChart },
  { href: "/cash-flows", label: "Cash flows", icon: ArrowLeftRight },
];
