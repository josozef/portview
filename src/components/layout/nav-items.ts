import { ArrowLeftRight, LayoutDashboard, PieChart, Settings, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

export const navItems: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/holdings", label: "Holdings", icon: PieChart },
  { href: "/cash-flows", label: "Cash flows", icon: ArrowLeftRight },
  { href: "/settings", label: "Settings", icon: Settings },
];
