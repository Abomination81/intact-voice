import type { Metadata } from "next";
import { Shell } from "@/components/dashboard/Shell";
import { brand } from "@/lib/brand";

export const metadata: Metadata = {
  title: { default: "Dashboard", template: `%s · Dashboard · ${brand.name}` },
  robots: { index: false },
};

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return <Shell>{children}</Shell>;
}
