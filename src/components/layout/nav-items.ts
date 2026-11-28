import { ArrowLeftRight, LayoutDashboard, PieChart, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

export const navItems: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/holdings", label: "Holdings", icon: PieChart },
  { href: "/transactions", label: "Transactions", icon: ArrowLeftRight },
];
