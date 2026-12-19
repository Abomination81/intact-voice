import type { LucideIcon } from "lucide-react";
import { AudioLines, ChartColumnStacked, CreditCard, KeyRound, LayoutGrid, ScrollText, Settings, SquareTerminal } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

export const dashNav: { group: string; items: NavItem[] }[] = [
  {
    group: "Monitor",
    items: [
      { href: "/dashboard", label: "Overview", icon: LayoutGrid },
      { href: "/dashboard/usage", label: "Usage", icon: ChartColumnStacked },
      { href: "/dashboard/logs", label: "Logs", icon: ScrollText },
    ],
  },
  {
    group: "Build",
    items: [
      { href: "/dashboard/playground", label: "Playground", icon: SquareTerminal },
      { href: "/dashboard/keys", label: "API keys", icon: KeyRound },
      { href: "/dashboard/voices", label: "Voices", icon: AudioLines },
    ],
  },
  {
    group: "Account",
    items: [
      { href: "/dashboard/billing", label: "Billing", icon: CreditCard },
      { href: "/dashboard/settings", label: "Settings", icon: Settings },
    ],
  },
];

export const flatNav: NavItem[] = dashNav.flatMap((g) => g.items);

export function labelFor(pathname: string) {
  const hit = [...flatNav].sort((a, b) => b.href.length - a.href.length).find((i) => pathname === i.href || pathname.startsWith(i.href + "/"));
  return hit?.label ?? "Overview";
}
